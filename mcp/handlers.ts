import { analyzeCircuitMethods } from '../src/engine/circuit/methods';
import { solveCircuitLaplace } from '../src/engine/circuit/laplaceCircuit';
import { simulateCircuitSteadyState } from '../src/engine/circuit/mna';
import { diagnoseCircuit } from '../src/engine/circuit/diagnostics';
import {
  NetlistError,
  parseLogicalCircuit,
  resolveNodeId,
  type ParsedCircuit,
} from '../src/engine/circuit/logicalNetlist';
import { analyzeTwoPort } from '../src/engine/circuit/twoPort';
import {
  extractMathVariables,
  evaluateWorksheet,
  evalSimpleExprToReal,
  type CircuitBindings,
} from '../src/engine/math/evaluator';
import { compileObwodyScript, encodeScriptForHash } from '../src/engine/script/compiler';
import { DIM_NONE, DIM_OHM, DIM_V, DIM_A, DIM_WATT } from '../src/engine/units';
import { c } from '../src/engine/complex';
import { formatLaplace, formatMethods, formatSimulation, formatTwoPort, roundValue } from './format';
import { GUIDE } from './guide';

export interface ToolDefinition {
  name: string;
  title: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

type JsonRecord = Record<string, unknown>;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const ELEMENT_SCHEMA: Record<string, unknown> = {
  type: 'object',
  description:
    'One circuit element. Type aliases: R, L, C, V, I, E/VCVS, G/VCCS, H/CCVS, F/CCCS, SW, SW3, A, VM.',
  properties: {
    id: { type: 'string', description: 'Unique id, e.g. "R1". Generated when omitted.' },
    label: { type: 'string', description: 'Display label; defaults to id.' },
    type: {
      type: 'string',
      description: 'R, L, C, V, I, E (VCVS), G (VCCS), H (CCVS), F (CCCS), SW, SW3, A or VM.',
    },
    nodes: {
      type: 'array',
      items: { type: 'string' },
      minItems: 2,
      maxItems: 3,
      description:
        'Node names in pin order. "0"/gnd/ground is the reference. Voltage source: [+, -]; current source: arrow [from, to] (current injected into the second node); SW3: [common, 1, 2].',
    },
    value: {
      type: ['string', 'number'],
      description: 'R/L/C value or controlled-source gain. Expressions like "1k", "10u", "2*pi*50" are allowed.',
    },
    gain: { type: ['string', 'number'], description: 'Alias for value on controlled sources.' },
    control: {
      type: 'string',
      description: 'For E/G/H/F: id or label of the element whose voltage/current controls this source.',
    },
    polarity: { type: 'number', enum: [1, -1], description: 'Control polarity; default 1.' },
    dc: { type: ['string', 'number'], description: 'DC value for a V/I source.' },
    ac: {
      type: 'object',
      description: 'Sinusoidal source. amp is a peak value; omega is rad/s.',
      properties: {
        amp: { type: ['string', 'number'] },
        amplitude: { type: ['string', 'number'] },
        omega: { type: ['string', 'number'] },
        freq: { type: ['string', 'number'], description: 'Frequency in Hz; converted to omega.' },
        phase: { type: ['string', 'number'], description: 'Phase in radians.' },
        wave: { type: 'string', enum: ['sin', 'cos'] },
      },
    },
    phasor: {
      type: ['string', 'number'],
      description: 'Complex RMS phasor, e.g. "12*exp(-j*pi/4)" or "3+4j".',
    },
    time: {
      type: 'string',
      description: 'Time-domain expression for Laplace analysis, e.g. "10*u(t)" or "5*exp(-t)*u(t)".',
    },
    omega: { type: ['string', 'number'], description: 'Angular frequency for a phasor source.' },
    mode: {
      type: 'string',
      description:
        'Switch mode. SPST: closed, open, open_at_t0, close_at_t0. SPDT: pos1, pos2, 1_to_2_at_t0, 2_to_1_at_t0.',
    },
    initial: { type: ['string', 'number'], description: 'Explicit initial condition u_C(0-) or i_L(0-).' },
    useInitial: { type: 'boolean' },
    dot: { type: 'number', enum: [0, 1], description: 'Dot pin for a coupled inductor.' },
    source: { type: 'object', description: 'Native SourceConfig form (kind, dcExpr, amplitudeExpr, ...).' },
  },
  required: ['type', 'nodes'],
};

const COUPLING_SCHEMA: Record<string, unknown> = {
  type: 'object',
  description: 'Mutual inductance between two inductors. m is M in henries.',
  properties: {
    id: { type: 'string' },
    label: { type: 'string' },
    l1: { type: 'string', description: 'First inductor id or label.' },
    l2: { type: 'string', description: 'Second inductor id or label.' },
    m: { type: ['string', 'number'], description: 'Mutual inductance M [H].' },
    dot1: { type: 'number', enum: [0, 1] },
    dot2: { type: 'number', enum: [0, 1] },
  },
  required: ['l1', 'l2', 'm'],
};

function circuitProperties(extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    elements: {
      type: 'array',
      description: 'Logical circuit elements. Provide this or "schematic".',
      items: ELEMENT_SCHEMA,
    },
    schematic: {
      type: 'object',
      description:
        'Native obwody CircuitData (components/wires/couplings) or a WorkspaceDocument containing "circuit".',
    },
    nodes: {
      type: 'array',
      items: { type: 'string' },
      description: 'Optional explicit node list; otherwise inferred from elements.',
    },
    ground: {
      type: 'string',
      description: 'Node name to use as the 0 V reference. Defaults to "0"/gnd/ground, else the first node.',
    },
    omega: {
      type: ['string', 'number'],
      description: 'Default angular frequency [rad/s], e.g. "2*pi*50". Used for AC/phasor and reactive two-ports.',
    },
    env: {
      type: 'object',
      description: 'Extra numeric symbols for expressions, e.g. { "R": 15, "w": 3140 }.',
    },
    laplaceInitMode: {
      type: 'string',
      enum: ['steady_state', 'zero'],
      description: 'Initial-condition mode for transient analysis.',
    },
    couplings: { type: 'array', items: COUPLING_SCHEMA },
    ...extra,
  };
}

const CIRCUIT_DESCRIPTION = `Logical netlist of a linear circuit. Use named nodes; node "0" (aliases gnd/ground) is the 0 V reference. Elements: R, L, C, V, I, E (VCVS), G (VCCS), H (CCVS), F (CCCS), SW (SPST), SW3 (SPDT), A (ammeter), VM (voltmeter). Values are expressions such as "1k", "10u", "2*pi*50". Sources use {"dc":"12"}, {"ac":{"amp":"10","omega":"314"}}, {"phasor":"12*exp(-j*pi/4)","omega":"1000"}, or {"time":"10*u(t)"}.`; 

export const TOOLS: ToolDefinition[] = [
  {
    name: 'simulate_circuit',
    title: 'Simulate circuit (DC / AC steady state)',
    description: `${CIRCUIT_DESCRIPTION} Returns node voltages, branch currents/voltages, impedances, powers P/Q/S and time-domain expressions. Automatically handles DC, single-frequency AC, and multi-frequency superposition. Ideal voltage sources cannot be parallel or shorted; current sources need a closed path.`,
    inputSchema: {
      type: 'object',
      properties: circuitProperties(),
    },
  },
  {
    name: 'simulate_transient',
    title: 'Transient response (Laplace, t >= 0)',
    description: `${CIRCUIT_DESCRIPTION} Solves the s-domain circuit for t >= 0 with exact initial conditions, switches at t=0, and delayed/Laplace sources. Returns u(t)/i(t) expressions, initial conditions, poles/zeros, and optionally numeric samples. Use "signals" to filter results (e.g. ["u_C1(t)","I:L1"] or ["C1"]) and "times" for samples, e.g. [0, 0.001, 0.002].`,
    inputSchema: {
      type: 'object',
      properties: circuitProperties({
        signals: {
          type: 'array',
          items: { type: 'string' },
          description:
            'Optional signal keys/labels to return, e.g. ["u_C1(t)", "I:L1", "C1"]. Empty means all.',
        },
        times: {
          type: 'array',
          items: { type: 'number' },
          description: 'Optional sample times in seconds for every returned signal (max 2000).',
        },
      }),
    },
  },
  {
    name: 'analyze_methods',
    title: 'Step-by-step nodal / mesh / superposition analysis',
    description: `${CIRCUIT_DESCRIPTION} Produces textbook MNW (nodal analysis), MPO (mesh analysis), and superposition solutions as LaTeX equations plus numeric results. Useful for homework and explaining a circuit, not just getting the final numbers.`,
    inputSchema: {
      type: 'object',
      properties: circuitProperties(),
    },
  },
  {
    name: 'analyze_two_port',
    title: 'Thévenin / Norton / two-port equivalent',
    description: `${CIRCUIT_DESCRIPTION} Computes the Thévenin voltage Eg, Norton current Ig, equivalent impedance Zg/Yg, symbolic Z_AB(jω) / Z_AB(s) when possible, series/parallel reduction steps, and maximum-power matching. For logical netlists pass "port": {"a":"<node>","b":"<node>"}; native schematics may use A/B terminal symbols instead.`,
    inputSchema: {
      type: 'object',
      properties: circuitProperties({
        port: {
          type: 'object',
          description: 'Port nodes for a logical netlist, e.g. { "a": "out", "b": "0" }.',
          properties: {
            a: { type: 'string' },
            b: { type: 'string' },
          },
          required: ['a', 'b'],
        },
      }),
    },
  },
  {
    name: 'check_circuit',
    title: 'Validate a circuit netlist',
    description: `${CIRCUIT_DESCRIPTION} Validates element references, node usage, ground, controlled-source targets, and catches common topology errors (shorted/parallel ideal voltage sources, open current-source branches, disconnected islands). Always safe to call before a simulation.`,
    inputSchema: {
      type: 'object',
      properties: circuitProperties(),
    },
  },
  {
    name: 'circuit_guide',
    title: 'Netlist format and usage guide',
    description:
      'Returns a compact reference for the netlist format, element types, source forms, sign conventions, and worked examples. Call this when unsure how to describe a circuit.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'evaluate_script',
    title: 'Compile, simulate, and verify an ObwodyScript (.obw) worksheet',
    description:
      'Compiles an ObwodyScript (.obw) document into a schematic + symbolic math blocks + plots, runs circuit simulation and diagnostics, evaluates every symbolic math and matrix block, and returns verified results plus a shareHash (#/script=...) that opens directly in the Obwody web app.',
    inputSchema: {
      type: 'object',
      properties: {
        script: {
          type: 'string',
          description: 'Full ObwodyScript (.obw) source text.',
        },
      },
      required: ['script'],
    },
  },
];

function parseArgs(args: unknown, checkExpressions = true): ParsedCircuit {
  if (!isRecord(args)) throw new NetlistError('Tool arguments must be a JSON object.');
  return parseLogicalCircuit(args, { checkExpressions });
}

function timeSourceWarning(parsed: ParsedCircuit): string | null {
  const labels = parsed.circuit.components
    .filter((comp) => comp.source?.kind === 'time_expr')
    .map((comp) => comp.label || comp.id);
  if (labels.length === 0) return null;
  return `Time-domain sources (${labels.join(', ')}) are only used by simulate_transient; steady-state simulation ignores their waveform and may report zero.`;
}

function stringArray(value: unknown, field: string, max = 500): string[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
    throw new NetlistError(`"${field}" must be an array of strings.`);
  }
  if (value.length > max) throw new NetlistError(`"${field}" is limited to ${max} entries.`);
  return value as string[];
}

function numberArray(value: unknown, field: string, max = 2000): number[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'number' || !Number.isFinite(item))) {
    throw new NetlistError(`"${field}" must be an array of finite numbers.`);
  }
  if (value.length > max) throw new NetlistError(`"${field}" is limited to ${max} entries.`);
  return value as number[];
}

interface Issue {
  severity: 'error' | 'warning' | 'info';
  code: string;
  message: string;
  components?: string[];
  nodes?: string[];
}

function inspectCircuit(parsed: ParsedCircuit): Issue[] {
  const { netlist, circuit } = parsed;
  const issues: Issue[] = [];
  const nodeName = (id: number): string => netlist.nodes[id]?.name ?? `#${id}`;

  const groundConnected = Object.values(netlist.compNodes).some((nodes) => nodes.includes(0));
  if (!groundConnected) {
    issues.push({
      severity: 'error',
      code: 'ground-unconnected',
      message: `Ground node "${parsed.groundName}" is not connected to any element.`,
    });
  }

  const idealVoltageKinds = new Set(['voltage_source', 'vcvs', 'ccvs']);
  for (const comp of circuit.components) {
    const nodes = netlist.compNodes[comp.id] ?? [];
    if (idealVoltageKinds.has(comp.kind) && nodes.length >= 2 && nodes[0] === nodes[1]) {
      issues.push({
        severity: 'error',
        code: 'shorted-voltage-source',
        message: `Ideal voltage source ${comp.label} is shorted (both pins on node "${nodeName(nodes[0])}").`,
        components: [comp.id],
      });
    }
  }

  const voltagePairs = new Map<string, string[]>();
  for (const comp of circuit.components) {
    if (comp.kind !== 'voltage_source') continue;
    const nodes = netlist.compNodes[comp.id] ?? [];
    if (nodes.length < 2 || nodes[0] === nodes[1]) continue;
    const key = `${Math.min(nodes[0], nodes[1])}:${Math.max(nodes[0], nodes[1])}`;
    voltagePairs.set(key, [...(voltagePairs.get(key) ?? []), comp.label]);
  }
  for (const [pair, labels] of voltagePairs) {
    if (labels.length < 2) continue;
    const [a, b] = pair.split(':').map(Number);
    issues.push({
      severity: 'error',
      code: 'parallel-voltage-sources',
      message: `Ideal voltage sources ${labels.join(', ')} are connected in parallel between nodes "${nodeName(a)}" and "${nodeName(b)}". Add series resistance or combine them.`,
      components: circuit.components.filter((comp) => labels.includes(comp.label)).map((comp) => comp.id),
    });
  }

  // Conductive degree for open-branch checks (voltmeters draw no current).
  const degree = new Map<number, number>();
  const bump = (id: number): void => {
    degree.set(id, (degree.get(id) ?? 0) + 1);
  };
  for (const comp of circuit.components) {
    if (comp.kind === 'voltmeter') continue;
    const nodes = netlist.compNodes[comp.id] ?? [];
    if (comp.kind === 'switch_spst') {
      if (comp.switchMode === 'open' || comp.switchMode === 'open_at_t0') continue;
      if (nodes[0] !== undefined) bump(nodes[0]);
      if (nodes[1] !== undefined) bump(nodes[1]);
      continue;
    }
    if (comp.kind === 'switch_spdt') {
      const mode = comp.spdtMode ?? 'pos1';
      const active = mode === 'pos2' || mode === '1_to_2_at_t0' ? 2 : 1;
      if (nodes[0] !== undefined) bump(nodes[0]);
      if (nodes[active] !== undefined) bump(nodes[active]);
      continue;
    }
    for (const id of nodes) bump(id);
  }

  for (const comp of circuit.components) {
    if (!['current_source', 'vccs', 'cccs'].includes(comp.kind)) continue;
    const nodes = netlist.compNodes[comp.id] ?? [];
    if (nodes.length < 2 || nodes[0] === nodes[1]) continue;
    const openAt = nodes.filter((id) => (degree.get(id) ?? 0) <= 1);
    if (openAt.length > 0) {
      issues.push({
        severity: 'error',
        code: 'open-current-source',
        message: `Current source ${comp.label} has an open branch at node "${nodeName(openAt[0])}". Its current needs a closed path.`,
        components: [comp.id],
        nodes: openAt.map(nodeName),
      });
    }
  }

  // Report disconnected islands among conductive elements.
  const adjacency = new Map<number, Set<number>>();
  const addEdge = (a: number, b: number): void => {
    if (a === b) return;
    if (!adjacency.has(a)) adjacency.set(a, new Set());
    if (!adjacency.has(b)) adjacency.set(b, new Set());
    adjacency.get(a)!.add(b);
    adjacency.get(b)!.add(a);
  };
  for (const comp of circuit.components) {
    if (comp.kind === 'voltmeter') continue;
    const nodes = netlist.compNodes[comp.id] ?? [];
    if (comp.kind === 'switch_spst') {
      if (comp.switchMode === 'open') continue;
      if (nodes[0] !== undefined && nodes[1] !== undefined) addEdge(nodes[0], nodes[1]);
      continue;
    }
    if (comp.kind === 'switch_spdt') {
      const mode = comp.spdtMode ?? 'pos1';
      const active = mode === 'pos2' || mode === '1_to_2_at_t0' ? 2 : 1;
      if (nodes[0] !== undefined && nodes[active] !== undefined) addEdge(nodes[0], nodes[active]);
      continue;
    }
    if (nodes.length >= 2) addEdge(nodes[0], nodes[1]);
  }
  const visited = new Set<number>();
  const islands: number[][] = [];
  for (const start of adjacency.keys()) {
    if (visited.has(start)) continue;
    const island: number[] = [];
    const stack = [start];
    visited.add(start);
    while (stack.length > 0) {
      const current = stack.pop()!;
      island.push(current);
      for (const next of adjacency.get(current) ?? []) {
        if (!visited.has(next)) {
          visited.add(next);
          stack.push(next);
        }
      }
    }
    islands.push(island);
  }
  if (islands.length > 1) {
    const withoutGround = islands.filter((island) => !island.includes(0));
    if (withoutGround.length > 0) {
      issues.push({
        severity: 'warning',
        code: 'disconnected-islands',
        message: `${islands.length} galvanically disconnected islands found. Untethered islands are pinned to a virtual reference by the solver and their absolute voltages are arbitrary.`,
        nodes: withoutGround.map((island) => island.map(nodeName).join(',')),
      });
    }
  }

  return issues;
}

function checkCircuit(args: unknown): JsonRecord {
  const parsed = parseArgs(args, true);
  const issues = inspectCircuit(parsed);
  const hasErrors = issues.some((issue) => issue.severity === 'error');
  const nodeName = (id: number): string => parsed.netlist.nodes[id]?.name ?? `#${id}`;
  return {
    ok: !hasErrors,
    ground: parsed.groundName,
    nodes: parsed.netlist.nodes.map((node) => ({
      id: node.id,
      name: node.name,
      isGround: node.isGround,
      connections: parsed.circuit.components.filter((comp) =>
        (parsed.netlist.compNodes[comp.id] ?? []).includes(node.id)
      ).length,
    })),
    elements: parsed.circuit.components.map((comp) => {
      const nodes =
        parsed.displayNodes?.[comp.id] ??
        (parsed.netlist.compNodes[comp.id] ?? []).map(nodeName);
      return {
        id: comp.id,
        label: comp.label,
        kind: comp.kind,
        nodes,
        ...(comp.valueExpr ? { value: comp.valueExpr } : {}),
        ...(comp.controlRef ? { control: comp.controlRef, polarity: comp.controlPolarity ?? 1 } : {}),
        ...(comp.source ? { source: comp.source } : {}),
        ...(comp.switchMode ? { mode: comp.switchMode } : {}),
        ...(comp.spdtMode ? { mode: comp.spdtMode } : {}),
      };
    }),
    couplings: parsed.circuit.couplings,
    issues,
    warnings: parsed.warnings,
  };
}

export function callTool(name: string, args: unknown): JsonRecord {
  try {
    switch (name) {
      case 'simulate_circuit': {
        const parsed = parseArgs(args, true);
        const sim = simulateCircuitSteadyState(parsed.circuit, parsed.env, parsed.netlist);
        const warnings = [...parsed.warnings, ...sim.warnings];
        const timeWarning = timeSourceWarning(parsed);
        if (timeWarning) warnings.push(timeWarning);
        if (!sim.ok) {
          return {
            ok: false,
            error: sim.error ?? 'Circuit could not be solved.',
            warnings,
            hint: 'Call check_circuit to find topology problems, then verify values and node names.',
          };
        }
        return { ...formatSimulation(sim), warnings };
      }

      case 'simulate_transient': {
        const parsed = parseArgs(args, false);
        const input = isRecord(args) ? args : {};
        const signals = stringArray(input.signals, 'signals');
        const times = numberArray(input.times, 'times');
        const result = solveCircuitLaplace(parsed.circuit, parsed.env, parsed.netlist);
        if (!result.ok) {
          return {
            ok: false,
            error: result.error ?? 'Transient analysis failed.',
            warnings: parsed.warnings,
            hint: 'Use a time-domain source ({"time":"10*u(t)"}), check the ground and initial conditions, then retry.',
          };
        }
        return {
          ...formatLaplace(result, { signals, times }),
          warnings: parsed.warnings,
        };
      }

      case 'analyze_methods': {
        const parsed = parseArgs(args, true);
        const result = analyzeCircuitMethods(parsed.circuit, parsed.env, parsed.netlist);
        if (!result.ok) {
          return {
            ok: false,
            error: result.error ?? 'Analysis failed.',
            warnings: parsed.warnings,
          };
        }
        return { ...formatMethods(result), warnings: parsed.warnings };
      }

      case 'analyze_two_port': {
        const parsed = parseArgs(args, false);
        const input = isRecord(args) ? args : {};
        let nodeA: number | undefined;
        let nodeB: number | undefined;
        const port = isRecord(input.port) ? input.port : null;
        const portA = typeof port?.a === 'string' ? port.a : typeof input.portA === 'string' ? input.portA : undefined;
        const portB = typeof port?.b === 'string' ? port.b : typeof input.portB === 'string' ? input.portB : undefined;
        if (Boolean(portA) !== Boolean(portB)) {
          throw new NetlistError('Provide both port.a and port.b (node names), or neither.');
        }
        if (portA && portB) {
          nodeA = resolveNodeId(parsed, portA);
          nodeB = resolveNodeId(parsed, portB);
          if (nodeA === undefined) {
            throw new NetlistError(
              `Port node "${portA}" does not exist. Available nodes: ${Object.keys(parsed.nodeIds).join(', ')}.`
            );
          }
          if (nodeB === undefined) {
            throw new NetlistError(
              `Port node "${portB}" does not exist. Available nodes: ${Object.keys(parsed.nodeIds).join(', ')}.`
            );
          }
          if (nodeA === nodeB) {
            throw new NetlistError('Port nodes a and b must be different nodes.');
          }
        }
        const result = analyzeTwoPort(parsed.circuit, parsed.env, nodeA, nodeB, parsed.netlist);
        if (!result.ok) {
          return {
            ok: false,
            error: result.error ?? 'Two-port analysis failed.',
            warnings: parsed.warnings,
            hint: 'For a logical netlist pass "port": {"a":"<node>","b":"<node>"}. For a schematic, place A/B terminal symbols or pass explicit port nodes.',
          };
        }
        return { ...formatTwoPort(result), warnings: parsed.warnings };
      }

      case 'check_circuit':
        return checkCircuit(args);

      case 'circuit_guide':
        return { ok: true, guide: GUIDE };

      case 'evaluate_script':
        return evaluateObwodyScriptTool(args);

      default:
        throw new NetlistError(`Unknown tool "${name}".`);
    }
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

function evaluateObwodyScriptTool(args: unknown): Record<string, unknown> {
  if (!isRecord(args) || typeof args.script !== 'string') {
    throw new NetlistError('Expected { "script": "<ObwodyScript source>" }.');
  }
  const source = args.script;
  const compiled = compileObwodyScript(source);
  if (!compiled.ok || !compiled.doc) {
    return {
      ok: false,
      compileErrors: compiled.errors,
      warnings: compiled.warnings,
    };
  }

  const doc = compiled.doc;
  const mathRealEnv = extractMathVariables(doc.mathBlocks);
  const hasCircuit = doc.circuit.components.length > 0;
  const simResult = hasCircuit ? simulateCircuitSteadyState(doc.circuit, mathRealEnv) : null;
  const twoPortResult = hasCircuit ? analyzeTwoPort(doc.circuit, mathRealEnv) : null;
  const diag = hasCircuit && simResult && twoPortResult
    ? diagnoseCircuit(doc.circuit, simResult, twoPortResult, mathRealEnv)
    : null;

  let bindings: CircuitBindings | undefined;
  if (hasCircuit && simResult && twoPortResult) {
    const componentValues: Record<string, number> = {};
    for (const comp of doc.circuit.components) {
      if (['resistor', 'inductor', 'capacitor'].includes(comp.kind) && comp.label) {
        const v = evalSimpleExprToReal(comp.valueExpr, mathRealEnv);
        if (v !== null && !(comp.label in mathRealEnv)) {
          componentValues[comp.label] = v;
        }
      }
    }
    const findBranchByLabel = (lbl: string) => {
      const comp = doc.circuit.components.find((x) => x.label === lbl);
      return comp ? simResult.branches[comp.id] : undefined;
    };
    const specials: CircuitBindings['specials'] = {};
    if (twoPortResult.ok) {
      specials['Z_AB'] = { val: twoPortResult.zg, dim: DIM_OHM };
      specials['R_AB'] = { val: twoPortResult.zg, dim: DIM_OHM };
      specials['Y_AB'] = { val: twoPortResult.yg, dim: DIM_NONE };
      specials['Z_g'] = { val: twoPortResult.zg, dim: DIM_OHM };
      specials['Y_g'] = { val: twoPortResult.yg, dim: DIM_NONE };
      specials['E_g'] = { val: twoPortResult.eg, dim: DIM_V };
      specials['I_g'] = { val: twoPortResult.ig, dim: DIM_A };
      if (twoPortResult.matching) {
        specials['P_max'] = { val: c(twoPortResult.matching.pMax, 0), dim: DIM_WATT };
        specials['P_dys'] = { val: c(twoPortResult.matching.pMax, 0), dim: DIM_WATT };
        specials['Z_0'] = { val: twoPortResult.matching.z0, dim: DIM_OHM };
      }
    }
    bindings = {
      componentValues,
      specials,
      probeNode: (lbl) => simResult.nodes.find((nd) => nd.name === lbl)?.potential ?? null,
      probeVoltage: (lbl) => findBranchByLabel(lbl)?.voltage ?? null,
      probeCurrent: (lbl) => findBranchByLabel(lbl)?.current ?? null,
      probeImpedance: (lbl) => findBranchByLabel(lbl)?.impedance ?? null,
      probePower: (lbl) => findBranchByLabel(lbl)?.activePower ?? null,
    };
  }

  const ws = evaluateWorksheet(doc.mathBlocks, bindings);
  const mathResults = doc.mathBlocks.map((b) => {
    const r = ws.results[b.id];
    return {
      expr: b.expr,
      resultLatex: r?.resultLatex ?? '',
      ...(r?.secondaryLatex ? { secondaryLatex: r.secondaryLatex } : {}),
      ...(r?.detailsLatex ? { detailsLatex: r.detailsLatex } : {}),
      ...(r?.error ? { error: r.error } : {}),
    };
  });

  const mathErrors = mathResults.filter((m) => m.error);
  const circuitErrors = diag ? diag.items.filter((it) => it.severity === 'error') : [];
  const ok = mathErrors.length === 0 && circuitErrors.length === 0;

  return {
    ok,
    title: doc.title,
    summary: {
      components: doc.circuit.components.length,
      wires: doc.circuit.wires.length,
      mathBlocks: doc.mathBlocks.length,
      noteBlocks: doc.noteBlocks.length,
      plotBlocks: doc.plotBlocks.length,
    },
    shareHash: `#/script=${encodeScriptForHash(source)}&split=1`,
    mathResults,
    ...(hasCircuit && simResult
      ? {
          circuit: {
            ok: simResult.ok,
            mode: simResult.mode,
            omega: simResult.omega,
            error: simResult.error,
            diagnostics: diag?.items.map((it) => ({
              severity: it.severity,
              code: it.id,
              title: it.title,
              detail: it.detail,
            })),
          },
        }
      : {}),
    ...(twoPortResult?.ok ? { twoPort: formatTwoPort(twoPortResult) } : {}),
  };
}

export function toolNames(): string[] {
  return TOOLS.map((tool) => tool.name);
}

export { roundValue };
