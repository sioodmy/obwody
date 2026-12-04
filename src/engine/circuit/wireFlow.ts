import {
  type CircuitData,
  type CircuitComponent,
  getComponentWorldPins,
} from '../../types/circuit';
import { solveRealLinearSystem } from '../complex';
import { buildNetlist, isSpstClosed, getSpdtActivePin, type Netlist, type SwitchPhase } from './netlist';

export interface AtomicWireSegment {
  id: string;
  nodeId: number;
  ax: number;
  ay: number;
  bx: number;
  by: number;
  length: number;
  /** Exact KCL linear combination: I_seg(t) (flowing a -> b) = sum(coeff * I_comp(t)) */
  contributors: Array<{ compId: string; coeff: number }>;
}

export interface WireFlowModel {
  segments: AtomicWireSegment[];
}

function ptKey(x: number, y: number): string {
  return `${Math.round(x)},${Math.round(y)}`;
}

function isStrictlyOnSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): boolean {
  if (Math.hypot(px - ax, py - ay) <= 1 || Math.hypot(px - bx, py - by) <= 1) return false;
  const minX = Math.min(ax, bx) - 1;
  const maxX = Math.max(ax, bx) + 1;
  const minY = Math.min(ay, by) - 1;
  const maxY = Math.max(ay, by) + 1;
  if (px < minX || px > maxX || py < minY || py > maxY) return false;
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return false;
  return Math.abs((px - ax) * dy - (py - ay) * dx) / len <= 1.0;
}

/**
 * Split all wire polylines at every T-junction / pin / wire vertex, then solve the tiny
 * per-node KCL graph Laplacian so EVERY wire segment knows its exact current as a linear
 * combination of component branch currents.
 */
export function buildWireFlowModel(
  circuit: CircuitData,
  phase: SwitchPhase = 'dc_ac',
  existingNetlist?: Netlist
): WireFlowModel {
  const netlist = existingNetlist ?? buildNetlist(circuit, phase);

  // 1. Collect all split candidate coordinates (all pins + all wire vertices)
  const allPts: Array<{ x: number; y: number }> = [];
  const seenPt = new Set<string>();
  const addPt = (x: number, y: number) => {
    const rx = Math.round(x);
    const ry = Math.round(y);
    const k = ptKey(rx, ry);
    if (!seenPt.has(k)) {
      seenPt.add(k);
      allPts.push({ x: rx, y: ry });
    }
  };

  for (const comp of circuit.components) {
    for (const p of getComponentWorldPins(comp)) addPt(p.x, p.y);
  }
  for (const wire of circuit.wires) {
    for (const p of wire.points) addPt(p.x, p.y);
  }

  // 2. Split every raw wire segment at all interior candidate points and deduplicate coincident edges
  const rawAtomic: Array<{ id: string; nodeId: number; ax: number; ay: number; bx: number; by: number; length: number }> = [];
  const seenEdge = new Set<string>();

  for (const wire of circuit.wires) {
    const nodeId = netlist.wireToNode[wire.id] ?? 0;
    for (let i = 0; i < wire.points.length - 1; i++) {
      const a = { x: Math.round(wire.points[i].x), y: Math.round(wire.points[i].y) };
      const b = { x: Math.round(wire.points[i + 1].x), y: Math.round(wire.points[i + 1].y) };
      if (a.x === b.x && a.y === b.y) continue;

      const splitPts: Array<{ x: number; y: number; t: number }> = [
        { x: a.x, y: a.y, t: 0 },
        { x: b.x, y: b.y, t: 1 },
      ];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const lenSq = dx * dx + dy * dy;

      for (const cand of allPts) {
        if (isStrictlyOnSegment(cand.x, cand.y, a.x, a.y, b.x, b.y)) {
          const t = ((cand.x - a.x) * dx + (cand.y - a.y) * dy) / lenSq;
          splitPts.push({ x: cand.x, y: cand.y, t });
        }
      }
      splitPts.sort((p1, p2) => p1.t - p2.t);

      for (let j = 0; j < splitPts.length - 1; j++) {
        const p1 = splitPts[j];
        const p2 = splitPts[j + 1];
        const segLen = Math.hypot(p2.x - p1.x, p2.y - p1.y);
        if (segLen < 1) continue;
        const k1 = ptKey(p1.x, p1.y);
        const k2 = ptKey(p2.x, p2.y);
        const edgeKey = k1 < k2 ? `${k1}|${k2}` : `${k2}|${k1}`;
        if (seenEdge.has(edgeKey)) continue;
        seenEdge.add(edgeKey);
        rawAtomic.push({
          id: `${wire.id}_${i}_${j}`,
          nodeId,
          ax: p1.x,
          ay: p1.y,
          bx: p2.x,
          by: p2.y,
          length: segLen,
        });
      }
    }
  }

  // 3. Collect all component pin current injections:
  //    In our MNA convention (for BOTH passives and sources!), branch current I flows pin0 -> pin1 inside component:
  //    - leaves wire vertex at pin0 (-1 * I)
  //    - enters wire vertex at pin1 (+1 * I)
  interface PinInjection {
    compId: string;
    x: number;
    y: number;
    nodeId: number;
    sign: 1 | -1;
  }
  const pinInjections: PinInjection[] = [];
  for (const comp of circuit.components) {
    if (comp.kind === 'ground' || comp.kind === 'terminal' || comp.kind === 'voltmeter') continue;
    if (comp.kind === 'switch_spst' && !isSpstClosed(comp, phase)) continue;
    const wPins = getComponentWorldPins(comp);
    const cn = netlist.compNodes[comp.id] ?? [];
    if (comp.kind === 'switch_spdt') {
      const act = getSpdtActivePin(comp, phase);
      pinInjections.push({ compId: comp.id, x: wPins[0].x, y: wPins[0].y, nodeId: cn[0], sign: -1 });
      pinInjections.push({ compId: comp.id, x: wPins[act].x, y: wPins[act].y, nodeId: cn[act], sign: 1 });
    } else if (wPins.length >= 2) {
      pinInjections.push({ compId: comp.id, x: wPins[0].x, y: wPins[0].y, nodeId: cn[0], sign: -1 });
      pinInjections.push({ compId: comp.id, x: wPins[1].x, y: wPins[1].y, nodeId: cn[1], sign: 1 });
    }
  }

  // 4. Group atomic segments by connected geometric component within each nodeId
  const segmentsByNode = new Map<number, typeof rawAtomic>();
  for (const seg of rawAtomic) {
    const arr = segmentsByNode.get(seg.nodeId) ?? [];
    arr.push(seg);
    segmentsByNode.set(seg.nodeId, arr);
  }

  const finalSegments: AtomicWireSegment[] = [];

  for (const [nodeId, segs] of segmentsByNode.entries()) {
    // Map geometric vertices in this node
    const vIdxByKey = new Map<string, number>();
    const getV = (x: number, y: number): number => {
      const k = ptKey(x, y);
      let idx = vIdxByKey.get(k);
      if (idx === undefined) {
        idx = vIdxByKey.size;
        vIdxByKey.set(k, idx);
      }
      return idx;
    };

    const edgeIndices = segs.map((s) => ({
      seg: s,
      u: getV(s.ax, s.ay),
      v: getV(s.bx, s.by),
    }));

    const numV = vIdxByKey.size;
    if (numV <= 1) continue;

    // Find connected sub-components of vertices (e.g. if two separate GND symbols were merged into node 0)
    const adj: number[][] = Array.from({ length: numV }, () => []);
    for (const e of edgeIndices) {
      adj[e.u].push(e.v);
      adj[e.v].push(e.u);
    }

    const compOfV = new Array<number>(numV).fill(-1);
    let numSub = 0;
    for (let v = 0; v < numV; v++) {
      if (compOfV[v] !== -1) continue;
      const q = [v];
      compOfV[v] = numSub;
      while (q.length > 0) {
        const cur = q.shift()!;
        for (const nxt of adj[cur]) {
          if (compOfV[nxt] === -1) {
            compOfV[nxt] = numSub;
            q.push(nxt);
          }
        }
      }
      numSub++;
    }

    // Solve Laplacian flow per connected wire sub-component
    const nodePins = pinInjections.filter((p) => p.nodeId === nodeId);

    for (let sub = 0; sub < numSub; sub++) {
      const subVerts: number[] = [];
      const localOfGlobal = new Map<number, number>();
      for (let v = 0; v < numV; v++) {
        if (compOfV[v] === sub) {
          localOfGlobal.set(v, subVerts.length);
          subVerts.push(v);
        }
      }
      const subEdges = edgeIndices.filter((e) => compOfV[e.u] === sub);
      const k = subVerts.length;
      if (k <= 1 || subEdges.length === 0) continue;

      // Ground local vertex 0 -> solve (k-1) x (k-1) SPD Laplacian
      const m = k - 1;
      const L: number[][] = Array.from({ length: m }, () => new Array<number>(m).fill(0));
      for (const e of subEdges) {
        const lu = localOfGlobal.get(e.u)!;
        const lv = localOfGlobal.get(e.v)!;
        const g = 1; // unit conductance -> exact unique flow on trees, minimum-norm split on wire loops
        if (lu > 0) L[lu - 1][lu - 1] += g;
        if (lv > 0) L[lv - 1][lv - 1] += g;
        if (lu > 0 && lv > 0) {
          L[lu - 1][lv - 1] -= g;
          L[lv - 1][lu - 1] -= g;
        }
      }

      // Accumulate linear transfer coefficients from each component's current to each subEdge
      const segContribMaps: Array<Map<string, number>> = subEdges.map(() => new Map());

      // Collect pins belonging to this wire sub-component
      const localPins: Array<{ compId: string; localV: number; sign: 1 | -1 }> = [];
      for (const p of nodePins) {
        const gv = vIdxByKey.get(ptKey(p.x, p.y));
        if (gv === undefined || compOfV[gv] !== sub) continue;
        localPins.push({ compId: p.compId, localV: localOfGlobal.get(gv)!, sign: p.sign });
      }

      // Cache Laplacian solves per unique non-zero local vertex
      const phiCache = new Map<number, number[]>();
      const getPhiForUnitInjection = (lv: number): number[] => {
        if (lv === 0) return new Array<number>(k).fill(0);
        const cached = phiCache.get(lv);
        if (cached) return cached;
        const rhs = new Array<number>(m).fill(0);
        rhs[lv - 1] = 1;
        const sol = solveRealLinearSystem(L, rhs);
        const phi = [0, ...(sol.ok ? sol.x : new Array<number>(m).fill(0))];
        phiCache.set(lv, phi);
        return phi;
      };

      for (const lp of localPins) {
        const phi = getPhiForUnitInjection(lp.localV);
        for (let ei = 0; ei < subEdges.length; ei++) {
          const lu = localOfGlobal.get(subEdges[ei].u)!;
          const lv = localOfGlobal.get(subEdges[ei].v)!;
          const flow = lp.sign * (phi[lu] - phi[lv]);
          if (Math.abs(flow) > 1e-9) {
            const cur = segContribMaps[ei].get(lp.compId) ?? 0;
            segContribMaps[ei].set(lp.compId, cur + flow);
          }
        }
      }

      for (let ei = 0; ei < subEdges.length; ei++) {
        const contributors: Array<{ compId: string; coeff: number }> = [];
        for (const [compId, coeff] of segContribMaps[ei].entries()) {
          if (Math.abs(coeff) > 1e-7) contributors.push({ compId, coeff });
        }
        finalSegments.push({
          ...subEdges[ei].seg,
          contributors,
        });
      }
    }
  }

  return { segments: finalSegments };
}

/**
 * Evaluate exact instantaneous current on an atomic wire segment given instantaneous component currents.
 */
export function evaluateSegmentCurrent(
  seg: AtomicWireSegment,
  compCurrents: Record<string, number>
): number {
  let sum = 0;
  for (const c of seg.contributors) {
    sum += c.coeff * (compCurrents[c.compId] ?? 0);
  }
  return sum;
}

export type { CircuitComponent };
