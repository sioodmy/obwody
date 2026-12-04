import {
  type CircuitData,
  type CircuitComponent,
  getComponentWorldPins,
} from '../../types/circuit';

export type SwitchPhase = 'dc_ac' | 't_before' | 't_after';

export interface NetlistNode {
  id: number;
  name: string;
  isGround: boolean;
  anchor: { x: number; y: number };
  terminalLabels: string[];
}

export interface Netlist {
  nodes: NetlistNode[];
  /** "compId:pinIdx" -> nodeId */
  pinToNode: Record<string, number>;
  /** wireId -> nodeId */
  wireToNode: Record<string, number>;
  /** Visual T-junction / 3+ junction dots */
  junctions: Array<{ x: number; y: number; nodeId: number }>;
  /** Whether an explicit GND component was present */
  hasExplicitGround: boolean;
  /** Component pin nodes convenience map: compId -> [node0, node1, ...] */
  compNodes: Record<string, number[]>;
}

class UnionFind {
  private parent: number[];
  constructor(n: number) {
    this.parent = Array.from({ length: n }, (_, i) => i);
  }
  find(x: number): number {
    while (this.parent[x] !== x) {
      this.parent[x] = this.parent[this.parent[x]];
      x = this.parent[x];
    }
    return x;
  }
  union(a: number, b: number): void {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) this.parent[rb] = ra;
  }
}

function pointKey(x: number, y: number): string {
  return `${Math.round(x)},${Math.round(y)}`;
}

/** Check if point P lies on segment AB (inclusive, with 1px tolerance) */
function isPointOnSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): boolean {
  const minX = Math.min(ax, bx) - 1;
  const maxX = Math.max(ax, bx) + 1;
  const minY = Math.min(ay, by) - 1;
  const maxY = Math.max(ay, by) + 1;
  if (px < minX || px > maxX || py < minY || py > maxY) return false;
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return Math.hypot(px - ax, py - ay) <= 1;
  const cross = Math.abs((px - ax) * dy - (py - ay) * dx);
  return cross / Math.sqrt(lenSq) <= 1.0;
}

function isPointStrictlyInsideSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): boolean {
  if (Math.hypot(px - ax, py - ay) <= 1 || Math.hypot(px - bx, py - by) <= 1) return false;
  return isPointOnSegment(px, py, ax, ay, bx, by);
}

export function isSpstClosed(comp: CircuitComponent, phase: SwitchPhase): boolean {
  const mode = comp.switchMode ?? 'closed';
  if (mode === 'closed') return true;
  if (mode === 'open') return false;
  if (phase === 't_before') return mode === 'open_at_t0';
  return mode === 'close_at_t0';
}

export function getSpdtActivePin(comp: CircuitComponent, phase: SwitchPhase): 1 | 2 {
  const mode = comp.spdtMode ?? 'pos1';
  if (mode === 'pos1') return 1;
  if (mode === 'pos2') return 2;
  if (phase === 't_before') return mode === '1_to_2_at_t0' ? 1 : 2;
  return mode === '1_to_2_at_t0' ? 2 : 1;
}

/**
 * Extract electrical netlist from geometric components and wires.
 */
export function buildNetlist(circuit: CircuitData, phase: SwitchPhase = 'dc_ac'): Netlist {
  // Collect all unique coordinate points (all pins + all wire vertices)
  const ptIdByKey = new Map<string, number>();
  const coords: Array<{ x: number; y: number }> = [];

  const getPtId = (x: number, y: number): number => {
    const rx = Math.round(x);
    const ry = Math.round(y);
    const k = pointKey(rx, ry);
    let id = ptIdByKey.get(k);
    if (id === undefined) {
      id = coords.length;
      ptIdByKey.set(k, id);
      coords.push({ x: rx, y: ry });
    }
    return id;
  };

  // Register all component pins
  const pinPts: Array<{ comp: CircuitComponent; pinIndex: number; ptId: number; x: number; y: number }> = [];
  for (const comp of circuit.components) {
    const wPins = getComponentWorldPins(comp);
    for (const p of wPins) {
      const ptId = getPtId(p.x, p.y);
      pinPts.push({ comp, pinIndex: p.index, ptId, x: p.x, y: p.y });
    }
  }

  // Register all wire segments
  const wireSegments: Array<{ wireId: string; a: { x: number; y: number; ptId: number }; b: { x: number; y: number; ptId: number } }> = [];
  for (const wire of circuit.wires) {
    for (let i = 0; i < wire.points.length; i++) {
      getPtId(wire.points[i].x, wire.points[i].y);
    }
    for (let i = 0; i < wire.points.length - 1; i++) {
      const pa = wire.points[i];
      const pb = wire.points[i + 1];
      wireSegments.push({
        wireId: wire.id,
        a: { x: Math.round(pa.x), y: Math.round(pa.y), ptId: getPtId(pa.x, pa.y) },
        b: { x: Math.round(pb.x), y: Math.round(pb.y), ptId: getPtId(pb.x, pb.y) },
      });
    }
  }

  const uf = new UnionFind(coords.length);

  // Union consecutive points of each wire
  for (const seg of wireSegments) {
    uf.union(seg.a.ptId, seg.b.ptId);
  }

  // Track visual T-junctions & degree count at every coordinate
  const degreeAtKey = new Map<string, number>();
  const bumpDeg = (x: number, y: number) => {
    const k = pointKey(x, y);
    degreeAtKey.set(k, (degreeAtKey.get(k) ?? 0) + 1);
  };
  for (const seg of wireSegments) {
    bumpDeg(seg.a.x, seg.a.y);
    bumpDeg(seg.b.x, seg.b.y);
  }
  for (const pp of pinPts) {
    bumpDeg(pp.x, pp.y);
  }

  const tJunctionPtIds = new Set<number>();

  // Union any pin or wire vertex lying ON a wire segment (T-junction support!)
  for (let ptId = 0; ptId < coords.length; ptId++) {
    const pt = coords[ptId];
    for (const seg of wireSegments) {
      if (isPointStrictlyInsideSegment(pt.x, pt.y, seg.a.x, seg.a.y, seg.b.x, seg.b.y)) {
        uf.union(ptId, seg.a.ptId);
        tJunctionPtIds.add(ptId);
      }
    }
  }

  // Note: switches are NOT merged directly in netlist — they are stamped as 0V closed branches in MNA
  // so we can measure current through closed switches and keep node identities consistent!
  void phase;

  // Group point roots -> temporary node indices
  const rootMembers = new Map<number, number[]>();
  for (let ptId = 0; ptId < coords.length; ptId++) {
    const r = uf.find(ptId);
    const arr = rootMembers.get(r) ?? [];
    arr.push(ptId);
    rootMembers.set(r, arr);
  }

  // Find explicit ground roots and terminal labels
  const groundRoots = new Set<number>();
  const terminalLabelsByRoot = new Map<number, string[]>();
  let terminalBRoot: number | null = null;

  for (const pp of pinPts) {
    const r = uf.find(pp.ptId);
    if (pp.comp.kind === 'ground') {
      groundRoots.add(r);
    } else if (pp.comp.kind === 'terminal') {
      const list = terminalLabelsByRoot.get(r) ?? [];
      if (pp.comp.label && !list.includes(pp.comp.label)) {
        list.push(pp.comp.label);
      }
      terminalLabelsByRoot.set(r, list);
      if (pp.comp.terminalRole === 'B' || pp.comp.label.toUpperCase() === 'B') {
        terminalBRoot = r;
      }
    }
  }

  // Merge all explicit ground roots together into node 0
  const hasExplicitGround = groundRoots.size > 0;
  let canonicalGroundRoot: number | null = null;
  if (hasExplicitGround) {
    const gList = Array.from(groundRoots);
    canonicalGroundRoot = gList[0];
    for (let i = 1; i < gList.length; i++) {
      uf.union(canonicalGroundRoot, gList[i]);
    }
    canonicalGroundRoot = uf.find(canonicalGroundRoot);
  } else if (terminalBRoot !== null) {
    canonicalGroundRoot = uf.find(terminalBRoot);
  } else if (coords.length > 0) {
    // Pick bottom-most node (largest y), breaking ties by highest connectivity
    let bestRoot = uf.find(0);
    let bestScore = -Infinity;
    const rootsSeen = new Set<number>();
    for (let i = 0; i < coords.length; i++) {
      const r = uf.find(i);
      if (rootsSeen.has(r)) continue;
      rootsSeen.add(r);
      const members = rootMembers.get(r) ?? [];
      const maxY = members.reduce((m, id) => Math.max(m, coords[id].y), -Infinity);
      const score = maxY * 10 + members.length;
      if (score > bestScore) {
        bestScore = score;
        bestRoot = r;
      }
    }
    canonicalGroundRoot = bestRoot;
  }

  // Re-collect final root groups after merging grounds
  const finalRootToNodeId = new Map<number, number>();
  const nodes: NetlistNode[] = [];

  const getAnchorForRoot = (root: number): { x: number; y: number } => {
    let bestX = 0, bestY = 0;
    let found = false;
    for (let i = 0; i < coords.length; i++) {
      if (uf.find(i) !== root) continue;
      if (!found || coords[i].y < bestY || (coords[i].y === bestY && coords[i].x < bestX)) {
        bestX = coords[i].x;
        bestY = coords[i].y;
        found = true;
      }
    }
    return { x: bestX, y: bestY };
  };

  // Assign nodeId 0 to ground
  if (canonicalGroundRoot !== null) {
    finalRootToNodeId.set(canonicalGroundRoot, 0);
    const tLabels = terminalLabelsByRoot.get(canonicalGroundRoot) ?? [];
    nodes.push({
      id: 0,
      name: tLabels[0] ?? '0',
      isGround: true,
      anchor: getAnchorForRoot(canonicalGroundRoot),
      terminalLabels: tLabels,
    });
  }

  // Assign deterministic nodeIds 1..N sorted top-to-bottom, left-to-right
  const otherRoots: Array<{ root: number; anchor: { x: number; y: number } }> = [];
  const seen = new Set<number>(canonicalGroundRoot !== null ? [canonicalGroundRoot] : []);
  for (let i = 0; i < coords.length; i++) {
    const r = uf.find(i);
    if (seen.has(r)) continue;
    seen.add(r);
    otherRoots.push({ root: r, anchor: getAnchorForRoot(r) });
  }
  otherRoots.sort((a, b) => {
    if (Math.abs(a.anchor.y - b.anchor.y) > 10) return a.anchor.y - b.anchor.y;
    return a.anchor.x - b.anchor.x;
  });

  for (const { root, anchor } of otherRoots) {
    const id = nodes.length;
    finalRootToNodeId.set(root, id);
    // Gather any terminal labels belonging to merged roots
    const tLabels: string[] = [];
    for (const pp of pinPts) {
      if (pp.comp.kind === 'terminal' && uf.find(pp.ptId) === root) {
        if (pp.comp.label && !tLabels.includes(pp.comp.label)) tLabels.push(pp.comp.label);
      }
    }
    nodes.push({
      id,
      name: tLabels[0] ?? `V${id}`,
      isGround: false,
      anchor,
      terminalLabels: tLabels,
    });
  }

  // Build mappings
  const pinToNode: Record<string, number> = {};
  const compNodes: Record<string, number[]> = {};
  for (const comp of circuit.components) {
    const wPins = getComponentWorldPins(comp);
    compNodes[comp.id] = wPins.map((p) => {
      const ptId = ptIdByKey.get(pointKey(p.x, p.y))!;
      const nid = finalRootToNodeId.get(uf.find(ptId)) ?? 0;
      pinToNode[`${comp.id}:${p.index}`] = nid;
      return nid;
    });
  }

  const wireToNode: Record<string, number> = {};
  for (const wire of circuit.wires) {
    if (wire.points.length > 0) {
      const ptId = ptIdByKey.get(pointKey(wire.points[0].x, wire.points[0].y));
      if (ptId !== undefined) {
        wireToNode[wire.id] = finalRootToNodeId.get(uf.find(ptId)) ?? 0;
      }
    }
  }

  // Visual junction dots: where degree >= 3 OR T-junction occurred
  const junctions: Array<{ x: number; y: number; nodeId: number }> = [];
  for (let ptId = 0; ptId < coords.length; ptId++) {
    const pt = coords[ptId];
    const deg = degreeAtKey.get(pointKey(pt.x, pt.y)) ?? 0;
    if (deg >= 3 || tJunctionPtIds.has(ptId)) {
      const nid = finalRootToNodeId.get(uf.find(ptId)) ?? 0;
      junctions.push({ x: pt.x, y: pt.y, nodeId: nid });
    }
  }

  return {
    nodes,
    pinToNode,
    wireToNode,
    junctions,
    hasExplicitGround,
    compNodes,
  };
}
