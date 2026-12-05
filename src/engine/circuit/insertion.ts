import {
  type CircuitComponent,
  type CircuitData,
  type ComponentKind,
  type Wire,
  type WirePoint,
  GRID_SIZE,
  getComponentLocalPins,
  getComponentWorldPins,
  rotateOffset,
} from '../../types/circuit';
import { buildNetlist } from './netlist';

export interface WireInsertion {
  wireId: string;
  segmentIndex: number;
  x: number;
  y: number;
  rotation: CircuitComponent['rotation'];
  start: WirePoint;
  end: WirePoint;
  blockedReason?: string;
}

const snap = (value: number) => Math.round(value / GRID_SIZE) * GRID_SIZE;
const samePoint = (a: WirePoint, b: WirePoint) => a.x === b.x && a.y === b.y;

/** Collapse straight runs so an extra vertex does not prevent insertion. */
function insertionWireVertices(wire: Wire) {
  const vertices: Array<{ point: WirePoint; index: number }> = [];
  for (const [index, point] of wire.points.entries()) {
    if (vertices.length && samePoint(vertices[vertices.length - 1].point, point)) continue;
    while (vertices.length >= 2) {
      const a = vertices[vertices.length - 2].point;
      const b = vertices[vertices.length - 1].point;
      if (!((a.x === b.x && b.x === point.x && (b.y - a.y) * (point.y - b.y) >= 0) ||
        (a.y === b.y && b.y === point.y && (b.x - a.x) * (point.x - b.x) >= 0))) break;
      vertices.pop();
    }
    vertices.push({ point, index });
  }
  return vertices;
}

/** Find the closest straight wire run and fit the entire 80 px element on it. */
export function findWireInsertion(
  circuit: CircuitData,
  kind: ComponentKind,
  point: WirePoint,
  rotation: CircuitComponent['rotation'] = 0,
  tolerance = GRID_SIZE / 2,
  wireId?: string,
): WireInsertion | null {
  if (getComponentLocalPins(kind).length !== 2) return null;
  let closest: WireInsertion | null = null;
  let distance = Infinity;
  for (const wire of circuit.wires) {
    if (wireId && wire.id !== wireId) continue;
    const points = insertionWireVertices(wire).map(vertex => vertex.point);
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i];
      const b = points[i + 1];
      const horizontal = a.y === b.y;
      if (!horizontal && a.x !== b.x) continue;
      const min = Math.min(horizontal ? a.x : a.y, horizontal ? b.x : b.y);
      const max = Math.max(horizontal ? a.x : a.y, horizontal ? b.x : b.y);
      const along = horizontal ? point.x : point.y;
      const across = horizontal ? point.y - a.y : point.x - a.x;
      const d = Math.hypot(across, Math.max(min - along, 0, along - max));
      if (d > tolerance || d >= distance) continue;
      distance = d;
      const center = Math.max(min + 40, Math.min(max - 40, snap(along)));
      const x = horizontal ? center : a.x;
      const y = horizontal ? a.y : center;
      closest = {
        wireId: wire.id, segmentIndex: i, x, y,
        rotation: (horizontal ? (rotation >= 180 ? 180 : 0) : (rotation >= 180 ? 270 : 90)),
        start: horizontal ? { x: x - 40, y } : { x, y: y - 40 },
        end: horizontal ? { x: x + 40, y } : { x, y: y + 40 },
        blockedReason: max - min < 80 ? 'Za krótki odcinek — wybierz prosty fragment o długości co najmniej 4 kratek.' : undefined,
      };
    }
  }
  if (!closest || closest.blockedReason) return closest;
  const target = closest;
  const horizontal = target.start.y === target.end.y;
  const inside = (p: WirePoint) => horizontal
    ? p.y === target.y && p.x > target.start.x && p.x < target.end.x
    : p.x === target.x && p.y > target.start.y && p.y < target.end.y;
  if (circuit.components.some(comp => getComponentWorldPins(comp).some(inside))) {
    target.blockedReason = 'W tym miejscu jest podłączony pin — wybierz fragment między połączeniami.';
  }
  for (const wire of circuit.wires) {
    const points = insertionWireVertices(wire).map(vertex => vertex.point);
    for (let i = 0; i < points.length - 1; i++) {
      if (wire.id === target.wireId && i === target.segmentIndex) continue;
      const a = points[i];
      const b = points[i + 1];
      // Reject branches, crossings and overlapping wires in the gap rather than silently disconnecting them.
      const low = horizontal ? target.start.x : target.start.y;
      const high = horizontal ? target.end.x : target.end.y;
      const aAlong = horizontal ? a.x : a.y;
      const bAlong = horizontal ? b.x : b.y;
      const aAcross = horizontal ? a.y : a.x;
      const bAcross = horizontal ? b.y : b.x;
      const line = horizontal ? target.y : target.x;
      const t = (line - aAcross) / (bAcross - aAcross);
      const intersection = aAlong + t * (bAlong - aAlong);
      const crosses = Number.isFinite(t) && t >= 0 && t <= 1 && intersection > low && intersection < high;
      const overlaps = aAcross === line && bAcross === line &&
        Math.max(Math.min(aAlong, bAlong), low) < Math.min(Math.max(aAlong, bAlong), high);
      if (inside(a) || inside(b) || crosses || overlaps) {
        target.blockedReason = 'W tym miejscu jest odgałęzienie lub skrzyżowanie — wybierz wolny fragment przewodu.';
      }
    }
  }
  return target;
}

/** Replace only the selected run; retain bends, endpoints and the rest of the circuit. */
export function splitWireForInsertion(wires: Wire[], target: WireInsertion, componentId: string): Wire[] {
  if (target.blockedReason) return wires;
  return wires.flatMap(wire => {
    if (wire.id !== target.wireId) return [wire];
    const vertices = insertionWireVertices(wire);
    const from = vertices[target.segmentIndex];
    const to = vertices[target.segmentIndex + 1];
    const a = from.point;
    const b = to.point;
    const forward = a.x === b.x ? a.y < b.y : a.x < b.x;
    const entry = forward ? target.start : target.end;
    const exit = forward ? target.end : target.start;
    const distance = (point: WirePoint) => Math.abs(point.x - a.x) + Math.abs(point.y - a.y);
    const run = wire.points.slice(from.index, to.index + 1);
    // Keep original vertices outside the gap: they may define junctions with other wires.
    const before = [...wire.points.slice(0, from.index), ...run.filter(p => distance(p) < distance(entry)), entry];
    const after = [exit, ...run.filter(p => distance(p) > distance(exit)), ...wire.points.slice(to.index + 1)];
    return [before, after]
      .map(pts => pts.filter((p, i) => i === 0 || !samePoint(p, pts[i - 1])))
      .filter(pts => pts.length >= 2)
      .map((pts, i) => ({ id: i === 0 ? wire.id : `${wire.id}_${componentId}`, points: pts }));
  });
}

/** Segment/rectangle intersection, including diagonal wires created by dragging. */
function hitsBox(a: WirePoint, b: WirePoint, x: number, y: number, halfX: number, halfY: number): boolean {
  let low = 0;
  let high = 1;
  for (const [origin, delta, min, max] of [
    [a.x, b.x - a.x, x - halfX, x + halfX],
    [a.y, b.y - a.y, y - halfY, y + halfY],
  ]) {
    if (delta === 0) {
      if (origin < min || origin > max) return false;
    } else {
      low = Math.max(low, Math.min((min - origin) / delta, (max - origin) / delta));
      high = Math.min(high, Math.max((min - origin) / delta, (max - origin) / delta));
    }
  }
  return low <= high;
}

/** Place a voltmeter beside a two-terminal element without connecting to unrelated nodes. */
export function findParallelVoltmeter(circuit: CircuitData, componentId: string) {
  const component = circuit.components.find(comp => comp.id === componentId);
  if (!component || getComponentLocalPins(component.kind).length !== 2) return null;
  const pins = getComponentWorldPins(component);
  const netlist = buildNetlist(circuit);
  const vertical = component.rotation % 180 !== 0;
  const halfX = vertical ? 24 : 38;
  const halfY = vertical ? 38 : 24;
  for (const distance of [80, -80, 120, -120, 160, -160]) {
    const offset = rotateOffset(0, -distance, component.rotation);
    const x = component.x + offset.dx;
    const y = component.y + offset.dy;
    const wires = pins.map(pin => [
      { x: pin.x, y: pin.y },
      { x: pin.x + offset.dx, y: pin.y + offset.dy },
    ]);
    const bodyOverlaps = circuit.components.some(comp => {
      const small = comp.kind === 'ground' || comp.kind === 'terminal';
      const compHalfX = small ? 16 : comp.rotation % 180 ? 20 : 40;
      const compHalfY = small ? 16 : comp.rotation % 180 ? 40 : 20;
      return Math.abs(x - comp.x) < halfX + compHalfX && Math.abs(y - comp.y) < halfY + compHalfY;
    });
    if (bodyOverlaps) continue;
    const collision = circuit.wires.some(wire => wire.points.some((b, i) => {
      if (i === 0) return false;
      const a = wire.points[i - 1];
      if (hitsBox(a, b, x, y, halfX, halfY)) return true;
      return wires.some(([start, end], pin) => {
        if (netlist.wireToNode[wire.id] === netlist.compNodes[componentId][pin]) return false;
        return hitsBox(a, b, (start.x + end.x) / 2, (start.y + end.y) / 2,
          Math.abs(end.x - start.x) / 2, Math.abs(end.y - start.y) / 2);
      });
    }));
    if (collision) continue;
    const connectorCollision = circuit.components.some(comp => {
      if (comp.id === componentId) return false;
      const compVertical = comp.rotation % 180 !== 0;
      return wires.some(([start, end], pin) =>
        hitsBox(start, end, comp.x, comp.y, compVertical ? 18 : 34, compVertical ? 34 : 18) ||
        getComponentWorldPins(comp).some(otherPin =>
          netlist.compNodes[comp.id][otherPin.index] !== netlist.compNodes[componentId][pin] &&
          hitsBox(start, end, otherPin.x, otherPin.y, 0, 0)));
    });
    if (!connectorCollision) {
      // The solver measures V(pin1)-V(pin0) for meters/sources, and the reverse for passives.
      const sourcePolarity = ['voltage_source', 'current_source', 'vcvs', 'vccs', 'ccvs', 'cccs', 'voltmeter'].includes(component.kind);
      const rotation = (sourcePolarity ? component.rotation : (component.rotation + 180) % 360) as CircuitComponent['rotation'];
      return { x, y, rotation, wires };
    }
  }
  return null;
}
