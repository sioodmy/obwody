import {
  type CircuitComponent,
  type CircuitData,
  type ComponentKind,
  type MutualCoupling,
  type SourceConfig,
  type SwitchSpdtMode,
  type SwitchSpstMode,
  type Wire,
  GRID_SIZE,
  getComponentWorldPins,
} from '../../types/circuit';

export interface ScriptCircuitElement {
  id: string;
  label: string;
  kind: ComponentKind;
  nodes: string[];
  valueExpr: string;
  source?: SourceConfig;
  controlRef?: string;
  controlPolarity?: 1 | -1;
  switchMode?: SwitchSpstMode;
  spdtMode?: SwitchSpdtMode;
  terminalRole?: 'A' | 'B' | 'node';
  initialExpr?: string;
  useExplicitInitial?: boolean;
  dotPin?: 0 | 1;
  /** Optional explicit placement when preserving hand-drawn schematics */
  placement?: { x: number; y: number; rotation: 0 | 90 | 180 | 270 };
}

export interface ScriptCoupling {
  id: string;
  label: string;
  l1: string;
  l2: string;
  mExpr: string;
  dot1: 0 | 1;
  dot2: 0 | 1;
}

export interface ScriptWire {
  points: Array<{ x: number; y: number }>;
}

const GROUND_NAMES = new Set(['0', 'gnd', 'ground', 'masa', 'earth']);

export function isGroundNodeName(name: string): boolean {
  return GROUND_NAMES.has(name.trim().toLowerCase());
}

function snap(v: number): number {
  return Math.round(v / GRID_SIZE) * GRID_SIZE;
}

/**
 * Determine whether pin 0 or pin 1 maps to nodes[0] for a 2-terminal element.
 * Voltage-type sources (V, VCVS, CCVS) use netlist order [+, -], while in CircuitData
 * pin 0 is tail (-) and pin 1 is head (+).
 */
function pin0NodeIndex(kind: ComponentKind): 0 | 1 {
  if (kind === 'voltage_source' || kind === 'vcvs' || kind === 'ccvs') {
    return 1; // nodes[1] is '-', which is pin 0
  }
  return 0; // nodes[0] is pin 0
}

/**
 * Given desired world locations for nodes[0] and nodes[1] (either 'top'/'bottom' or 'left'/'right'),
 * return the exact rotation so pin0 & pin1 land on the right ends.
 */
function verticalRotation(kind: ComponentKind, node0AtTop: boolean): 90 | 270 {
  // At rot=90: pin0=(0, -40) TOP, pin1=(0, +40) BOTTOM
  // At rot=270: pin0=(0, +40) BOTTOM, pin1=(0, -40) TOP
  const p0Idx = pin0NodeIndex(kind);
  const pin0AtTop = p0Idx === 0 ? node0AtTop : !node0AtTop;
  return pin0AtTop ? 90 : 270;
}

function horizontalRotation(kind: ComponentKind, node0AtLeft: boolean): 0 | 180 {
  // At rot=0: pin0=(-40, 0) LEFT, pin1=(+40, 0) RIGHT
  // At rot=180: pin0=(+40, 0) RIGHT, pin1=(-40, 0) LEFT
  const p0Idx = pin0NodeIndex(kind);
  const pin0AtLeft = p0Idx === 0 ? node0AtLeft : !node0AtLeft;
  return pin0AtLeft ? 0 : 180;
}

function normalizeNode(name: string): string {
  return isGroundNodeName(name) ? '0' : name.trim();
}

export interface AutoLayoutInput {
  elements: ScriptCircuitElement[];
  couplings: ScriptCoupling[];
  explicitWires?: ScriptWire[];
  defaultOmegaExpr: string;
  laplaceInitMode: 'steady_state' | 'zero';
}

export interface AutoLayoutResult {
  circuit: CircuitData;
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
}

/**
 * Convert logical (or explicitly placed) ObwodyScript circuit elements into a
 * clean, grid-aligned, non-overlapping CircuitData with exact orthogonal wires.
 */
export function layoutScriptCircuit(input: AutoLayoutInput): AutoLayoutResult {
  const { elements, couplings, explicitWires = [], defaultOmegaExpr, laplaceInitMode } = input;

  if (elements.length === 0) {
    return {
      circuit: {
        components: [],
        wires: [],
        couplings: [],
        defaultOmegaExpr,
        laplaceInitMode,
      },
      bounds: { minX: 60, minY: 80, maxX: 60, maxY: 80 },
    };
  }

  // Fast path: if ALL elements have explicit placements (round-tripped schematic)
  if (elements.every((e) => e.placement)) {
    const components: CircuitComponent[] = elements.map((e) => buildComponent(e, e.placement!.x, e.placement!.y, e.placement!.rotation));
    const wires: Wire[] = explicitWires.map((w, idx) => ({
      id: `w${idx + 1}`,
      points: w.points.map((p) => ({ x: snap(p.x), y: snap(p.y) })),
    }));
    const resolvedCouplings = resolveCouplings(couplings, components);
    return {
      circuit: { components, wires, couplings: resolvedCouplings, defaultOmegaExpr, laplaceInitMode },
      bounds: computeBounds(components, wires),
    };
  }

  // Logical netlist auto-layout!
  const nonGroundNodes: string[] = [];
  const nodeSet = new Set<string>();
  const addNode = (raw: string) => {
    const n = normalizeNode(raw);
    if (n === '0') return;
    if (!nodeSet.has(n)) {
      nodeSet.add(n);
      nonGroundNodes.push(n);
    }
  };

  // Build adjacency for BFS ordering (sources first, terminals last)
  const adj = new Map<string, Set<string>>();
  const linkAdj = (a: string, b: string) => {
    if (a === '0' || b === '0' || a === b) return;
    if (!adj.has(a)) adj.set(a, new Set());
    if (!adj.has(b)) adj.set(b, new Set());
    adj.get(a)!.add(b);
    adj.get(b)!.add(a);
  };

  let hasGroundRef = false;
  for (const el of elements) {
    const normNodes = el.nodes.map(normalizeNode);
    for (const n of normNodes) {
      if (n === '0') hasGroundRef = true;
      else addNode(n);
    }
    if (normNodes.length >= 2) {
      for (let i = 0; i < normNodes.length; i++) {
        for (let j = i + 1; j < normNodes.length; j++) {
          linkAdj(normNodes[i], normNodes[j]);
        }
      }
    }
  }

  // Order non-ground nodes left-to-right via BFS starting from independent sources
  const sourceStartNodes: string[] = [];
  for (const el of elements) {
    if (el.kind === 'voltage_source' || el.kind === 'current_source') {
      for (const raw of el.nodes) {
        const n = normalizeNode(raw);
        if (n !== '0' && !sourceStartNodes.includes(n)) sourceStartNodes.push(n);
      }
    }
  }

  const orderedNodes: string[] = [];
  const visited = new Set<string>();
  const enqueueOrder = [...sourceStartNodes, ...nonGroundNodes];
  for (const seed of enqueueOrder) {
    if (visited.has(seed)) continue;
    const queue = [seed];
    visited.add(seed);
    while (queue.length > 0) {
      const cur = queue.shift()!;
      orderedNodes.push(cur);
      const neighbors = Array.from(adj.get(cur) ?? []);
      // Push terminal nodes slightly later so A/B naturally appear on the right
      neighbors.sort((a, b) => {
        const aTerm = a === 'A' || a === 'B' || a.toLowerCase() === 'out' ? 1 : 0;
        const bTerm = b === 'A' || b === 'B' || b.toLowerCase() === 'out' ? 1 : 0;
        return aTerm - bTerm;
      });
      for (const nb of neighbors) {
        if (!visited.has(nb)) {
          visited.add(nb);
          queue.push(nb);
        }
      }
    }
  }

  // Fallback if circuit only has ground nodes (edge case)
  const colIndex = new Map<string, number>();
  orderedNodes.forEach((n, idx) => colIndex.set(n, idx));

  // Classify elements
  const shuntsByNode = new Map<string, ScriptCircuitElement[]>();
  const adjSeriesByPair = new Map<string, ScriptCircuitElement[]>();
  const bridges: ScriptCircuitElement[] = [];
  const spdts: ScriptCircuitElement[] = [];
  const terminals: ScriptCircuitElement[] = [];
  const explicitGrounds: ScriptCircuitElement[] = [];

  for (const el of elements) {
    if (el.kind === 'ground') {
      explicitGrounds.push(el);
      hasGroundRef = true;
      continue;
    }
    if (el.kind === 'terminal') {
      terminals.push(el);
      continue;
    }
    if (el.kind === 'switch_spdt') {
      spdts.push(el);
      continue;
    }
    const n0 = normalizeNode(el.nodes[0] ?? '0');
    const n1 = normalizeNode(el.nodes[1] ?? '0');
    if (n0 === '0' && n1 !== '0') {
      const arr = shuntsByNode.get(n1) ?? [];
      arr.push(el);
      shuntsByNode.set(n1, arr);
    } else if (n1 === '0' && n0 !== '0') {
      const arr = shuntsByNode.get(n0) ?? [];
      arr.push(el);
      shuntsByNode.set(n0, arr);
    } else if (n0 !== '0' && n1 !== '0') {
      const c0 = colIndex.get(n0) ?? 0;
      const c1 = colIndex.get(n1) ?? 0;
      if (Math.abs(c0 - c1) === 1) {
        const leftIdx = Math.min(c0, c1);
        const key = `${leftIdx}-${leftIdx + 1}`;
        const arr = adjSeriesByPair.get(key) ?? [];
        arr.push(el);
        adjSeriesByPair.set(key, arr);
      } else {
        bridges.push(el);
      }
    } else {
      // Both ground (degenerate) — place as shunt on first node or x=100
      const arr = shuntsByNode.get('0') ?? [];
      arr.push(el);
      shuntsByNode.set('0', arr);
    }
  }

  // Sort shunts in each node so sources appear on the left, passives on the right
  const shuntPriority = (kind: ComponentKind) => {
    if (kind === 'voltage_source' || kind === 'current_source') return 0;
    if (kind === 'vcvs' || kind === 'vccs' || kind === 'ccvs' || kind === 'cccs') return 1;
    if (kind === 'voltmeter') return 3;
    return 2;
  };
  for (const arr of shuntsByNode.values()) {
    arr.sort((a, b) => shuntPriority(a.kind) - shuntPriority(b.kind));
  }

  // Compute X span for each non-ground node
  const Y_TOP = 160;
  const Y_MID = 240;
  const Y_BOT = 320;
  const SHUNT_GAP = 100;
  const SERIES_SPAN = 140; // fits 80px component + 30px wire stubs on each side

  const nodeLeftX = new Map<string, number>();
  const nodeRightX = new Map<string, number>();

  let curX = 100;
  for (let i = 0; i < orderedNodes.length; i++) {
    const n = orderedNodes[i];
    const shunts = shuntsByNode.get(n) ?? [];
    const shuntCount = shunts.length;
    const width = shuntCount > 1 ? (shuntCount - 1) * SHUNT_GAP : 0;
    nodeLeftX.set(n, curX);
    nodeRightX.set(n, curX + width);
    curX = curX + width + SERIES_SPAN;
  }

  const components: CircuitComponent[] = [];
  const wires: Wire[] = [];
  let wireSeq = 1;
  const pushWire = (pts: Array<[number, number]>) => {
    const clean: Array<{ x: number; y: number }> = [];
    for (const [x, y] of pts) {
      const sx = snap(x);
      const sy = snap(y);
      const prev = clean[clean.length - 1];
      if (!prev || prev.x !== sx || prev.y !== sy) {
        clean.push({ x: sx, y: sy });
      }
    }
    if (clean.length >= 2) {
      wires.push({ id: `w${wireSeq++}`, points: clean });
    }
  };

  // Track ground x-coordinates so we can draw one clean bottom rail
  const groundTouchXs: number[] = [];

  // 1. Place shunt elements and horizontal top buses for each node
  for (const n of orderedNodes) {
    const lx = nodeLeftX.get(n)!;
    const rx = nodeRightX.get(n)!;
    const shunts = shuntsByNode.get(n) ?? [];

    if (rx > lx) {
      pushWire([[lx, Y_TOP], [rx, Y_TOP]]);
    }

    shunts.forEach((el, idx) => {
      const sx = lx + idx * SHUNT_GAP;
      const n0 = normalizeNode(el.nodes[0] ?? '0');
      const rot = verticalRotation(el.kind, n0 === n);
      components.push(buildComponent(el, sx, Y_MID, rot));
      // Top stub: (sx, Y_TOP) -> (sx, Y_MID - 40)
      pushWire([[sx, Y_TOP], [sx, Y_MID - 40]]);
      // Bottom stub: (sx, Y_MID + 40) -> (sx, Y_BOT)
      pushWire([[sx, Y_MID + 40], [sx, Y_BOT]]);
      groundTouchXs.push(sx);
    });
  }

  // 2. Place adjacent series elements
  let maxParallelStack = 0;
  for (let i = 0; i < orderedNodes.length - 1; i++) {
    const key = `${i}-${i + 1}`;
    const list = adjSeriesByPair.get(key) ?? [];
    if (list.length === 0) continue;
    maxParallelStack = Math.max(maxParallelStack, list.length - 1);

    const nLeft = orderedNodes[i];
    const nRight = orderedNodes[i + 1];
    const xL = nodeRightX.get(nLeft)!;
    const xR = nodeLeftX.get(nRight)!;
    const cx = snap((xL + xR) / 2);

    list.forEach((el, idx) => {
      const y = Y_TOP - idx * 80;
      const n0 = normalizeNode(el.nodes[0] ?? '');
      const rot = horizontalRotation(el.kind, n0 === nLeft);
      components.push(buildComponent(el, cx, y, rot));

      if (idx === 0) {
        pushWire([[xL, Y_TOP], [cx - 40, Y_TOP]]);
        pushWire([[cx + 40, Y_TOP], [xR, Y_TOP]]);
      } else {
        pushWire([[xL, Y_TOP], [xL, y], [cx - 40, y]]);
        pushWire([[cx + 40, y], [xR, y], [xR, Y_TOP]]);
      }
    });
  }

  // 3. Place bridge / non-adjacent elements on elevated horizontal tracks
  // Track starts safely above any parallel adjacent stack
  let nextBridgeTrack = maxParallelStack + 1;
  for (const el of bridges) {
    const n0 = normalizeNode(el.nodes[0] ?? '');
    const n1 = normalizeNode(el.nodes[1] ?? '');
    const c0 = colIndex.get(n0) ?? 0;
    const c1 = colIndex.get(n1) ?? 0;
    const leftNode = c0 < c1 ? n0 : n1;
    const rightNode = c0 < c1 ? n1 : n0;

    // Attach to left side of leftNode and left side of rightNode (always on their buses)
    const xL = nodeLeftX.get(leftNode)!;
    const xR = nodeLeftX.get(rightNode)!;
    const cx = snap((xL + xR) / 2);
    const y = Y_TOP - nextBridgeTrack * 80;
    nextBridgeTrack++;

    const rot = horizontalRotation(el.kind, n0 === leftNode);
    components.push(buildComponent(el, cx, y, rot));

    pushWire([[xL, Y_TOP], [xL, y], [cx - 40, y]]);
    pushWire([[cx + 40, y], [xR, y], [xR, Y_TOP]]);
  }

  // 4. Place 3-terminal SPDT switches (SW3) on dedicated elevated tracks
  // SPDT local pins at rot=0: c=(-40, 0), 1=(+40, -20), 2=(+40, +20)
  for (const el of spdts) {
    const nC = normalizeNode(el.nodes[0] ?? '0');
    const n1 = normalizeNode(el.nodes[1] ?? '0');
    const n2 = normalizeNode(el.nodes[2] ?? '0');

    const y = Y_TOP - nextBridgeTrack * 80 - 20;
    nextBridgeTrack += 1.5;

    const targetXs = [nC, n1, n2]
      .filter((n) => n !== '0')
      .map((n) => nodeLeftX.get(n) ?? 100);
    const cx = snap(
      targetXs.length > 0 ? targetXs.reduce((a, b) => a + b, 0) / targetXs.length : 160
    );

    const comp = buildComponent(el, cx, snap(y), 0);
    components.push(comp);
    const pins = getComponentWorldPins(comp);

    const connectPinToNode = (pin: { x: number; y: number }, nodeName: string, jogOffset: number) => {
      if (nodeName === '0') {
        const gx = groundTouchXs.length > 0 ? groundTouchXs[groundTouchXs.length - 1] : 100;
        const dropX = snap(Math.max(curX, gx + 80));
        pushWire([[pin.x, pin.y], [dropX, pin.y], [dropX, Y_BOT]]);
        groundTouchXs.push(dropX);
      } else {
        const tx = nodeLeftX.get(nodeName)!;
        const midY = snap(pin.y + jogOffset);
        if (midY === pin.y) {
          pushWire([[pin.x, pin.y], [tx, pin.y], [tx, Y_TOP]]);
        } else {
          pushWire([[pin.x, pin.y], [pin.x + 20, pin.y], [pin.x + 20, midY], [tx, midY], [tx, Y_TOP]]);
        }
      }
    };

    connectPinToNode(pins[0], nC, 0);
    connectPinToNode(pins[1], n1, -20);
    connectPinToNode(pins[2], n2, 20);
  }

  // 5. Place terminals (A, B, or named probe nodes)
  for (const el of terminals) {
    const targetNode = normalizeNode(el.nodes[0] ?? '0');
    const role = el.terminalRole ?? (el.label === 'A' ? 'A' : el.label === 'B' ? 'B' : 'node');
    if (targetNode === '0') {
      const maxGx = groundTouchXs.length > 0 ? Math.max(...groundTouchXs) : 100;
      const tx = maxGx + 40;
      // Terminal pin at rot=0 is at (comp.x - 20, comp.y) -> attach at (tx, Y_BOT)
      components.push(buildComponent({ ...el, terminalRole: role }, tx + 20, Y_BOT, 0));
      pushWire([[maxGx, Y_BOT], [tx, Y_BOT]]);
      groundTouchXs.push(tx);
      hasGroundRef = true;
    } else {
      const idx = colIndex.get(targetNode) ?? 0;
      const isRightmost = idx === orderedNodes.length - 1;
      const rx = nodeRightX.get(targetNode) ?? 100;
      if (isRightmost) {
        const tx = rx + 40;
        components.push(buildComponent({ ...el, terminalRole: role }, tx + 20, Y_TOP, 0));
        pushWire([[rx, Y_TOP], [tx, Y_TOP]]);
      } else {
        // Place terminal pointing UP slightly above the node junction so it doesn't collide with series wires
        // At rot=270: local (-20, 0) rotates to (0, +20), so pin is at (comp.x, comp.y + 20)
        components.push(buildComponent({ ...el, terminalRole: role }, rx, Y_TOP - 40, 270));
        pushWire([[rx, Y_TOP], [rx, Y_TOP - 20]]);
      }
    }
  }

  // 6. Connect bottom ground rail & attach GND symbol
  if (hasGroundRef) {
    if (groundTouchXs.length === 0) {
      groundTouchXs.push(100);
    }
    const minGx = Math.min(...groundTouchXs);
    const maxGx = Math.max(...groundTouchXs);
    if (maxGx > minGx) {
      pushWire([[minGx, Y_BOT], [maxGx, Y_BOT]]);
    }
    // Place ground component at leftmost ground touch point (pin is at comp.y - 20 -> Y_BOT)
    const gndEl = explicitGrounds[0];
    components.push({
      id: gndEl?.id ?? 'gnd1',
      kind: 'ground',
      label: 'GND',
      x: snap(minGx),
      y: snap(Y_BOT + 20),
      rotation: 0,
      valueExpr: '',
    });
  }

  const resolvedCouplings = resolveCouplings(couplings, components);
  const circuit: CircuitData = {
    components,
    wires,
    couplings: resolvedCouplings,
    defaultOmegaExpr,
    laplaceInitMode,
  };

  return {
    circuit,
    bounds: computeBounds(components, wires),
  };
}

function buildComponent(
  el: ScriptCircuitElement,
  x: number,
  y: number,
  rotation: 0 | 90 | 180 | 270
): CircuitComponent {
  return {
    id: el.id,
    kind: el.kind,
    label: el.label,
    x: snap(x),
    y: snap(y),
    rotation,
    valueExpr: el.valueExpr,
    source: el.source,
    controlRef: el.controlRef,
    controlPolarity: el.controlPolarity,
    switchMode: el.switchMode,
    spdtMode: el.spdtMode,
    terminalRole: el.terminalRole,
    initialExpr: el.initialExpr,
    useExplicitInitial: el.useExplicitInitial,
    dotPin: el.dotPin,
  };
}

function resolveCouplings(couplings: ScriptCoupling[], components: CircuitComponent[]): MutualCoupling[] {
  const byLabelOrId = new Map<string, CircuitComponent>();
  for (const comp of components) {
    byLabelOrId.set(comp.id, comp);
    if (comp.label) byLabelOrId.set(comp.label, comp);
  }
  const out: MutualCoupling[] = [];
  for (const cp of couplings) {
    const c1 = byLabelOrId.get(cp.l1);
    const c2 = byLabelOrId.get(cp.l2);
    if (!c1 || !c2) continue;
    out.push({
      id: cp.id,
      label: cp.label,
      l1Id: c1.id,
      l2Id: c2.id,
      mExpr: cp.mExpr,
      dot1: cp.dot1,
      dot2: cp.dot2,
    });
  }
  return out;
}

function computeBounds(components: CircuitComponent[], wires: Wire[]) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const c of components) {
    minX = Math.min(minX, c.x - 50);
    minY = Math.min(minY, c.y - 50);
    maxX = Math.max(maxX, c.x + 50);
    maxY = Math.max(maxY, c.y + 50);
  }
  for (const w of wires) {
    for (const p of w.points) {
      minX = Math.min(minX, p.x - 10);
      minY = Math.min(minY, p.y - 10);
      maxX = Math.max(maxX, p.x + 10);
      maxY = Math.max(maxY, p.y + 10);
    }
  }
  if (!Number.isFinite(minX)) return { minX: 60, minY: 80, maxX: 60, maxY: 80 };
  return { minX, minY, maxX, maxY };
}
