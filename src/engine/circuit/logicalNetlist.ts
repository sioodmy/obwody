import type {
  CircuitComponent,
  CircuitData,
  ComponentKind,
  MutualCoupling,
  SourceConfig,
  SourceKind,
  SwitchSpdtMode,
  SwitchSpstMode,
} from '../../types/circuit';
import { defaultSourceConfig } from '../../types/circuit';
import { evalSimpleExprToComplex, evalSimpleExprToReal } from '../math/evaluator';
import type { RealEnv } from '../math/laplace';
import { buildNetlist, type Netlist, type NetlistNode } from './netlist';

/**
 * A compact, geometry-free circuit description intended for agents and scripts.
 * Elements reference named nodes; the parser builds the synthetic netlist the
 * solver needs, so no canvas coordinates or wires are required.
 */
export interface LogicalElementInput {
  id?: string;
  label?: string;
  type: string;
  nodes: string[];
  value?: string | number;
  gain?: string | number;
  control?: string;
  polarity?: 1 | -1;
  /** Voltage/current source forms (choose one) */
  dc?: string | number;
  ac?: {
    amp?: string | number;
    amplitude?: string | number;
    value?: string | number;
    omega?: string | number;
    freq?: string | number;
    phase?: string | number;
    wave?: 'sin' | 'cos';
  };
  phasor?: string | number;
  /** Time-domain expression for Laplace analysis, e.g. "10*exp(-t)*u(t)" */
  time?: string;
  /** Angular frequency for a phasor source (or default omega on the netlist) */
  omega?: string | number;
  /** Native source config, if the caller already uses the app schema */
  source?: Partial<SourceConfig> & Record<string, unknown>;
  /** switch_spst / switch_spdt mode */
  mode?: string;
  initial?: string | number;
  useInitial?: boolean;
  dot?: 0 | 1;
  [key: string]: unknown;
}

export interface LogicalCouplingInput {
  id?: string;
  label?: string;
  l1: string;
  l2: string;
  m?: string | number;
  value?: string | number;
  mExpr?: string | number;
  dot1?: 0 | 1;
  dot2?: 0 | 1;
  [key: string]: unknown;
}

export interface LogicalCircuitInput {
  elements?: LogicalElementInput[];
  couplings?: LogicalCouplingInput[];
  /** Explicit list of node names; optional, inferred from elements */
  nodes?: string[];
  /** Node to use as the 0 V reference. Defaults to "0"/gnd/ground, else first node. */
  ground?: string;
  /** Default angular frequency (expression) for AC/phasor analyses */
  omega?: string | number;
  defaultOmega?: string | number;
  laplaceInitMode?: 'steady_state' | 'zero';
  env?: Record<string, number | string>;
  /** Native obwody schematic (CircuitData) or a whole WorkspaceDocument */
  schematic?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface ParsedCircuit {
  circuit: CircuitData;
  netlist: Netlist;
  env: RealEnv;
  /** Node name -> synthetic netlist node id (0 is ground) */
  nodeIds: Record<string, number>;
  groundName: string;
  warnings: string[];
  source: 'logical' | 'schematic';
  /** For logical netlists: element id -> node names exactly as supplied by the caller */
  displayNodes?: Record<string, string[]>;
}

export interface ParseOptions {
  /** Warn when a numeric expression cannot be evaluated with the supplied env. */
  checkExpressions?: boolean;
}

export class NetlistError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NetlistError';
  }
}

type JsonRecord = Record<string, unknown>;

const GROUND_ALIASES = new Set(['0', 'gnd', 'ground', 'masa', 'earth']);

const TYPE_ALIASES: Record<string, ComponentKind> = {
  r: 'resistor',
  res: 'resistor',
  resistor: 'resistor',
  rezystor: 'resistor',
  l: 'inductor',
  ind: 'inductor',
  inductor: 'inductor',
  coil: 'inductor',
  c: 'capacitor',
  cap: 'capacitor',
  capacitor: 'capacitor',
  cond: 'capacitor',
  v: 'voltage_source',
  vs: 'voltage_source',
  vsrc: 'voltage_source',
  voltage: 'voltage_source',
  voltage_source: 'voltage_source',
  voltagegenerator: 'voltage_source',
  i: 'current_source',
  is: 'current_source',
  isrc: 'current_source',
  j: 'current_source',
  current: 'current_source',
  current_source: 'current_source',
  currentgenerator: 'current_source',
  e: 'vcvs',
  vcvs: 'vcvs',
  voltage_controlled_voltage_source: 'vcvs',
  g: 'vccs',
  vccs: 'vccs',
  voltage_controlled_current_source: 'vccs',
  h: 'ccvs',
  ccvs: 'ccvs',
  current_controlled_voltage_source: 'ccvs',
  f: 'cccs',
  cccs: 'cccs',
  current_controlled_current_source: 'cccs',
  sw: 'switch_spst',
  s: 'switch_spst',
  switch: 'switch_spst',
  spst: 'switch_spst',
  switch_spst: 'switch_spst',
  sw3: 'switch_spdt',
  spdt: 'switch_spdt',
  switch_spdt: 'switch_spdt',
  a: 'ammeter',
  am: 'ammeter',
  ammeter: 'ammeter',
  vm: 'voltmeter',
  voltmeter: 'voltmeter',
  vmeter: 'voltmeter',
};

const SOURCE_KIND_ALIASES: Record<string, SourceKind> = {
  dc: 'dc',
  constant: 'dc',
  ac: 'ac_sin',
  ac_sin: 'ac_sin',
  sin: 'ac_sin',
  sine: 'ac_sin',
  sinusoidal: 'ac_sin',
  ac_cos: 'ac_cos',
  cos: 'ac_cos',
  cosine: 'ac_cos',
  phasor: 'phasor',
  complex: 'phasor',
  time: 'time_expr',
  time_expr: 'time_expr',
  transient: 'time_expr',
  expr: 'time_expr',
  expression: 'time_expr',
};

const SPST_MODES: Record<string, SwitchSpstMode> = {
  closed: 'closed',
  close: 'closed',
  on: 'closed',
  open: 'open',
  off: 'open',
  open_at_t0: 'open_at_t0',
  opening: 'open_at_t0',
  open_at_0: 'open_at_t0',
  close_at_t0: 'close_at_t0',
  closing: 'close_at_t0',
  close_at_0: 'close_at_t0',
};

const SPDT_MODES: Record<string, SwitchSpdtMode> = {
  pos1: 'pos1',
  position1: 'pos1',
  pos2: 'pos2',
  position2: 'pos2',
  '1_to_2_at_t0': '1_to_2_at_t0',
  '2_to_1_at_t0': '2_to_1_at_t0',
};

const ID_PREFIX: Record<ComponentKind, string> = {
  resistor: 'R',
  inductor: 'L',
  capacitor: 'C',
  voltage_source: 'V',
  current_source: 'I',
  vcvs: 'E',
  vccs: 'G',
  ccvs: 'H',
  cccs: 'F',
  switch_spst: 'SW',
  switch_spdt: 'SW3',
  ground: 'GND',
  terminal: 'T',
  voltmeter: 'VM',
  ammeter: 'A',
};

/**
 * These elements expose their voltage as V(nodes[0]) - V(nodes[1]) in the
 * logical format (the intuitive "red probe first" / SPICE order). Internally
 * the engine stores pin0 as the negative/tail terminal, so the pins are
 * reversed when building the synthetic netlist.
 */
const POSITIVE_NODE_FIRST = new Set<ComponentKind>([
  'voltage_source',
  'vcvs',
  'ccvs',
  'voltmeter',
]);

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asString(value: unknown): string | undefined {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return undefined;
}

function asNumberOrExpression(value: unknown, fallback: string, what: string): string {
  const text = asString(value);
  if (text === undefined || text.trim() === '') return fallback;
  return text.trim();
}

function requireNodeName(value: unknown, context: string): string {
  const name = asString(value)?.trim();
  if (!name) throw new NetlistError(`${context}: every node name must be a non-empty string.`);
  return name;
}

function normalizeElementType(raw: unknown): ComponentKind {
  const text = asString(raw)?.trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (!text) throw new NetlistError('Each element needs a non-empty "type".');
  const kind = TYPE_ALIASES[text];
  if (!kind) {
    throw new NetlistError(
      `Unknown element type "${String(raw)}". Supported types: R, L, C, V, I, E (VCVS), G (VCCS), H (CCVS), F (CCCS), SW (SPST), SW3 (SPDT), A (ammeter), VM (voltmeter).`
    );
  }
  return kind;
}

function parseEnv(raw: unknown): RealEnv {
  if (raw === undefined || raw === null) return {};
  if (!isRecord(raw)) throw new NetlistError('"env" must be an object mapping variable names to numbers.');
  const env: RealEnv = {};
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value === 'number' && Number.isFinite(value)) {
      env[key] = value;
      continue;
    }
    const asText = asString(value);
    const parsed = asText === undefined ? null : Number(asText);
    if (parsed === null || !Number.isFinite(parsed)) {
      throw new NetlistError(`env.${key} must be a finite number (got ${JSON.stringify(value)}).`);
    }
    env[key] = parsed;
  }
  return env;
}

function normalizeSourceConfig(raw: JsonRecord, defaultOmega: string): SourceConfig {
  const kindText = (asString(raw.kind) ?? 'dc').trim().toLowerCase();
  const kind = SOURCE_KIND_ALIASES[kindText];
  if (!kind) {
    throw new NetlistError(
      `Unknown source kind "${String(raw.kind)}". Use dc, ac_sin, ac_cos, phasor, or time_expr.`
    );
  }
  const base = defaultSourceConfig(kind);
  const omegaText =
    asString(raw.omegaExpr) ??
    asString(raw.omega) ??
    (raw.freq !== undefined ? `2*pi*${asNumberOrExpression(raw.freq, '1', 'freq')}` : undefined) ??
    defaultOmega;

  return {
    kind,
    dcExpr: asString(raw.dcExpr) ?? asString(raw.dc) ?? asString(raw.value) ?? base.dcExpr,
    amplitudeExpr:
      asString(raw.amplitudeExpr) ??
      asString(raw.amplitude) ??
      asString(raw.amp) ??
      asString(raw.value) ??
      base.amplitudeExpr,
    omegaExpr: omegaText,
    phaseExpr: asString(raw.phaseExpr) ?? asString(raw.phase) ?? base.phaseExpr,
    phasorExpr:
      asString(raw.phasorExpr) ?? asString(raw.phasor) ?? asString(raw.value) ?? base.phasorExpr,
    timeExpr:
      asString(raw.timeExpr) ?? asString(raw.time) ?? asString(raw.expr) ?? asString(raw.value) ?? base.timeExpr,
  };
}

function sourceFromElement(el: LogicalElementInput, defaultOmega: string): SourceConfig | undefined {
  const directAc = isRecord(el.ac) ? el.ac : null;
  if (directAc) {
    const wave = (asString(directAc.wave) ?? 'sin').toLowerCase();
    if (wave !== 'sin' && wave !== 'cos') {
      throw new NetlistError(`Element ${el.id ?? ''}: ac.wave must be "sin" or "cos".`);
    }
    const base = defaultSourceConfig(wave === 'cos' ? 'ac_cos' : 'ac_sin');
    const omegaValue =
      asString(directAc.omega) ??
      (directAc.freq !== undefined ? `2*pi*${asNumberOrExpression(directAc.freq, '1', 'ac.freq')}` : undefined) ??
      asString(el.omega) ??
      defaultOmega;
    return {
      ...base,
      amplitudeExpr:
        asString(directAc.amp) ?? asString(directAc.amplitude) ?? asString(directAc.value) ?? base.amplitudeExpr,
      omegaExpr: omegaValue,
      phaseExpr: asString(directAc.phase) ?? base.phaseExpr,
    };
  }

  if (el.phasor !== undefined) {
    const base = defaultSourceConfig('phasor');
    return {
      ...base,
      phasorExpr: asNumberOrExpression(el.phasor, '0', 'phasor'),
      omegaExpr: asString(el.omega) ?? defaultOmega,
    };
  }

  if (el.time !== undefined) {
    const base = defaultSourceConfig('time_expr');
    return {
      ...base,
      timeExpr: asNumberOrExpression(el.time, '0', 'time'),
    };
  }

  if (isRecord(el.source)) {
    return normalizeSourceConfig(el.source, defaultOmega);
  }

  if (el.dc !== undefined || el.value !== undefined) {
    const base = defaultSourceConfig('dc');
    return {
      ...base,
      kind: 'dc',
      dcExpr: asNumberOrExpression(el.dc ?? el.value, '0', 'dc value'),
    };
  }

  return undefined;
}

function checkExpression(
  expression: string,
  env: RealEnv,
  context: string,
  warnings: string[],
  complex = false
): void {
  const trimmed = expression.trim();
  if (!trimmed) return;
  const value = complex ? evalSimpleExprToComplex(trimmed, env) : evalSimpleExprToReal(trimmed, env);
  if (value === null) {
    warnings.push(
      `${context}: expression "${trimmed}" could not be evaluated. It will fall back to a default; add missing symbols to "env" or fix the expression.`
    );
  }
}

function makeSyntheticNetlist(
  components: CircuitComponent[],
  compNodeIds: Map<string, number[]>,
  nodeNames: string[]
): Netlist {
  const nodes: NetlistNode[] = nodeNames.map((name, id) => ({
    id,
    name,
    isGround: id === 0,
    anchor: { x: id * 400, y: 600 },
    terminalLabels: [],
  }));

  const pinToNode: Record<string, number> = {};
  const compNodes: Record<string, number[]> = {};
  for (const comp of components) {
    const ids = compNodeIds.get(comp.id) ?? [];
    compNodes[comp.id] = ids;
    ids.forEach((nodeId, pinIndex) => {
      pinToNode[`${comp.id}:${pinIndex}`] = nodeId;
    });
  }

  return {
    nodes,
    pinToNode,
    wireToNode: {},
    junctions: [],
    hasExplicitGround: true,
    compNodes,
  };
}

function parseSchematic(
  raw: JsonRecord,
  input: LogicalCircuitInput,
  options: ParseOptions
): ParsedCircuit {
  const candidate = isRecord(raw.circuit) && !Array.isArray(raw.components) ? raw.circuit : raw;
  if (!isRecord(candidate) || !Array.isArray(candidate.components)) {
    throw new NetlistError('"schematic" must be a CircuitData object with a "components" array.');
  }

  const env = parseEnv(input.env);
  const warnings: string[] = [];
  const circuit: CircuitData = {
    components: candidate.components as CircuitComponent[],
    wires: Array.isArray(candidate.wires) ? (candidate.wires as CircuitData['wires']) : [],
    couplings: Array.isArray(candidate.couplings) ? (candidate.couplings as MutualCoupling[]) : [],
    defaultOmegaExpr: asString(candidate.defaultOmegaExpr) ?? asString(input.omega) ?? '1',
    laplaceInitMode: candidate.laplaceInitMode === 'zero' ? 'zero' : 'steady_state',
  };

  const netlist = buildNetlist(circuit, 'dc_ac');
  if (!netlist.hasExplicitGround && circuit.components.length > 0) {
    warnings.push(
      `Schematic has no explicit GND symbol; the solver used node "${netlist.nodes[0]?.name ?? '0'}" as the 0 V reference.`
    );
  }

  if (options.checkExpressions) {
    for (const comp of circuit.components) {
      if (['resistor', 'inductor', 'capacitor'].includes(comp.kind) && comp.valueExpr) {
        checkExpression(comp.valueExpr, env, `Element ${comp.label || comp.id}`, warnings);
      }
    }
  }

  const nodeIds: Record<string, number> = {};
  for (const node of netlist.nodes) nodeIds[node.name] = node.id;

  return {
    circuit,
    netlist,
    env,
    nodeIds,
    groundName: netlist.nodes[0]?.name ?? '0',
    warnings,
    source: 'schematic',
  };
}

/**
 * Parse a logical netlist into the CircuitData + Netlist pair used by the
 * solvers. Throws NetlistError with an actionable message on invalid input.
 */
export function parseLogicalCircuit(input: unknown, options: ParseOptions = {}): ParsedCircuit {
  if (!isRecord(input)) {
    throw new NetlistError('Expected an object with an "elements" array (or a "schematic" object).');
  }

  if (isRecord(input.schematic)) {
    return parseSchematic(input.schematic, input as LogicalCircuitInput, options);
  }

  const logical = input as LogicalCircuitInput;
  if (!Array.isArray(logical.elements) || logical.elements.length === 0) {
    throw new NetlistError(
      'Provide "elements": a non-empty array of circuit elements, or a native "schematic" object.'
    );
  }

  const env = parseEnv(logical.env);
  const warnings: string[] = [];
  const checkExpressions = options.checkExpressions ?? true;
  const defaultOmega = asNumberOrExpression(logical.omega ?? logical.defaultOmega, '1', 'omega');

  const nodesInput: string[] = [];
  if (logical.nodes !== undefined) {
    if (!Array.isArray(logical.nodes)) throw new NetlistError('"nodes" must be an array of node names.');
    for (const node of logical.nodes) nodesInput.push(requireNodeName(node, 'nodes'));
  }

  const referenced: string[] = [];
  for (let index = 0; index < logical.elements.length; index++) {
    const el = logical.elements[index];
    if (!isRecord(el)) throw new NetlistError(`elements[${index}] must be an object.`);
    if (!Array.isArray(el.nodes) || el.nodes.length === 0) {
      throw new NetlistError(`Element ${String(el.id ?? index)}: "nodes" must be a non-empty array of node names.`);
    }
    for (const node of el.nodes) referenced.push(requireNodeName(node, `Element ${String(el.id ?? index)}`));
  }

  const explicitGround = logical.ground?.trim();
  const aliasGround = referenced.find((name) => GROUND_ALIASES.has(name.toLowerCase()));
  const groundName = explicitGround || aliasGround || nodesInput[0] || referenced[0] || '0';
  const groundWasExplicit = Boolean(explicitGround || aliasGround);

  const canonicalNode = (name: string): string =>
    GROUND_ALIASES.has(name.toLowerCase()) ? groundName : name;

  const orderedNodes: string[] = [];
  const addNode = (name: string): void => {
    const canonical = canonicalNode(name);
    if (!orderedNodes.includes(canonical)) orderedNodes.push(canonical);
  };
  nodesInput.forEach(addNode);
  referenced.forEach(addNode);
  addNode(groundName);

  const nodeNames = [groundName, ...orderedNodes.filter((name) => name !== groundName)];
  const nodeIdByName = new Map<string, number>(nodeNames.map((name, id) => [name, id]));
  const nodeIds: Record<string, number> = {};
  for (const [name, id] of nodeIdByName) nodeIds[name] = id;

  if (!groundWasExplicit) {
    warnings.push(
      `No ground node was specified; node "${groundName}" was used as the 0 V reference. Pass "ground": "<node>" or name a node "0" to choose explicitly.`
    );
  }
  if (!referenced.some((name) => canonicalNode(name) === groundName)) {
    warnings.push(`Ground node "${groundName}" is not connected to any element.`);
  }
  for (const name of nodesInput) {
    if (!referenced.some((ref) => canonicalNode(ref) === canonicalNode(name))) {
      warnings.push(`Node "${name}" is declared but not used by any element.`);
    }
  }

  const components: CircuitComponent[] = [];
  const compNodeIds = new Map<string, number[]>();
  const displayNodes: Record<string, string[]> = {};
  const usedIds = new Set<string>();
  const labelToId = new Map<string, string>();
  const counters = new Map<string, number>();

  const nextId = (kind: ComponentKind): string => {
    const prefix = ID_PREFIX[kind] ?? 'X';
    let counter = counters.get(prefix) ?? 0;
    let candidate = '';
    do {
      counter += 1;
      candidate = `${prefix}${counter}`;
    } while (usedIds.has(candidate));
    counters.set(prefix, counter);
    return candidate;
  };

  logical.elements.forEach((el, index) => {
    if (!isRecord(el)) throw new NetlistError(`elements[${index}] must be an object.`);
    const kind = normalizeElementType(el.type);
    if (!Array.isArray(el.nodes)) {
      throw new NetlistError(`Element ${String(el.id ?? index)}: "nodes" must be an array.`);
    }
    const expectedPins = kind === 'switch_spdt' ? 3 : 2;
    if (el.nodes.length !== expectedPins) {
      throw new NetlistError(
        `Element ${String(el.id ?? index)} (${kind}) needs exactly ${expectedPins} nodes, got ${el.nodes.length}.`
      );
    }

    const id = asString(el.id)?.trim() || nextId(kind);
    if (usedIds.has(id)) throw new NetlistError(`Duplicate element id "${id}".`);
    usedIds.add(id);

    const label = asString(el.label)?.trim() || id;
    const previous = labelToId.get(label);
    if (previous && previous !== id) {
      throw new NetlistError(
        `Duplicate element label "${label}" (ids "${previous}" and "${id}"). Labels must be unique because controlled sources and results refer to them.`
      );
    }
    labelToId.set(label, id);

    const pinNodes = el.nodes.map((node) => canonicalNode(requireNodeName(node, `Element ${id}`)));
    const positionIndex = components.length;
    const comp: CircuitComponent = {
      id,
      kind,
      label,
      x: 100 + (positionIndex % 200) * 400,
      y: 100 + Math.floor(positionIndex / 200) * 400,
      rotation: 0,
      valueExpr: '',
    };

    if (kind === 'resistor' || kind === 'inductor' || kind === 'capacitor') {
      const valueText = asString(el.value);
      if (valueText === undefined || valueText.trim() === '') {
        throw new NetlistError(`Element ${label} (${kind}) needs a "value", e.g. "1k", "10u", or "2*pi*50".`);
      }
      comp.valueExpr = valueText.trim();
      if (checkExpressions) checkExpression(comp.valueExpr, env, `Element ${label}`, warnings);
    } else if (kind === 'vcvs' || kind === 'vccs' || kind === 'ccvs' || kind === 'cccs') {
      const gainText = asString(el.value) ?? asString(el.gain);
      if (gainText === undefined || gainText.trim() === '') {
        throw new NetlistError(`Controlled source ${label} needs a "value" or "gain" (e.g. "2.5").`);
      }
      comp.valueExpr = gainText.trim();
      const control = asString(el.control)?.trim();
      if (!control) {
        throw new NetlistError(
          `Controlled source ${label} needs "control": the id or label of the element whose voltage/current drives it.`
        );
      }
      comp.controlRef = control;
      comp.controlPolarity = el.polarity === -1 ? -1 : 1;
      if (checkExpressions) checkExpression(comp.valueExpr, env, `Controlled source ${label}`, warnings);
    } else if (kind === 'voltage_source' || kind === 'current_source') {
      const source = sourceFromElement(el, defaultOmega);
      if (!source) {
        throw new NetlistError(
          `Source ${label} needs a value: use "value"/"dc", "ac", "phasor", or "time".`
        );
      }
      comp.source = source;
      if (checkExpressions) {
        if (source.kind === 'dc') {
          checkExpression(source.dcExpr, env, `Source ${label}`, warnings);
        } else if (source.kind === 'ac_sin' || source.kind === 'ac_cos') {
          checkExpression(source.amplitudeExpr, env, `Source ${label} amplitude`, warnings);
          checkExpression(source.omegaExpr, env, `Source ${label} omega`, warnings);
          checkExpression(source.phaseExpr, env, `Source ${label} phase`, warnings);
        } else if (source.kind === 'phasor') {
          checkExpression(source.phasorExpr, env, `Source ${label} phasor`, warnings, true);
          checkExpression(source.omegaExpr, env, `Source ${label} omega`, warnings);
        }
      }
    } else if (kind === 'switch_spst') {
      const modeText = (asString(el.mode) ?? asString(el.switchMode) ?? 'closed').trim().toLowerCase();
      const mode = SPST_MODES[modeText];
      if (!mode) {
        throw new NetlistError(
          `Switch ${label}: unknown mode "${modeText}". Use closed, open, open_at_t0, or close_at_t0.`
        );
      }
      comp.switchMode = mode;
    } else if (kind === 'switch_spdt') {
      const modeText = (asString(el.mode) ?? asString(el.spdtMode) ?? 'pos1').trim().toLowerCase();
      const mode = SPDT_MODES[modeText];
      if (!mode) {
        throw new NetlistError(
          `SPDT switch ${label}: unknown mode "${modeText}". Use pos1, pos2, 1_to_2_at_t0, or 2_to_1_at_t0.`
        );
      }
      comp.spdtMode = mode;
    }

    if (kind === 'inductor' && (el.dot === 0 || el.dot === 1)) comp.dotPin = el.dot;
    if (el.initial !== undefined) {
      comp.initialExpr = asNumberOrExpression(el.initial, '0', 'initial');
      comp.useExplicitInitial = el.useInitial !== false;
    }

    components.push(comp);
    displayNodes[id] = pinNodes;
    const internalNodes = POSITIVE_NODE_FIRST.has(kind) ? [...pinNodes].reverse() : pinNodes;
    compNodeIds.set(id, internalNodes.map((name) => nodeIdByName.get(name)!));
  });

  const resolveComponent = (ref: string): CircuitComponent | undefined => {
    const byId = components.find((comp) => comp.id === ref);
    if (byId) return byId;
    return components.find((comp) => comp.label === ref);
  };

  const couplings: MutualCoupling[] = [];
  const rawCouplings = logical.couplings ?? [];
  if (!Array.isArray(rawCouplings)) throw new NetlistError('"couplings" must be an array.');
  rawCouplings.forEach((raw, index) => {
    if (!isRecord(raw)) throw new NetlistError(`couplings[${index}] must be an object.`);
    const l1Ref = asString(raw.l1)?.trim();
    const l2Ref = asString(raw.l2)?.trim();
    if (!l1Ref || !l2Ref) {
      throw new NetlistError(`couplings[${index}] needs "l1" and "l2" (inductor ids or labels).`);
    }
    const l1 = resolveComponent(l1Ref);
    const l2 = resolveComponent(l2Ref);
    if (!l1 || l1.kind !== 'inductor') {
      throw new NetlistError(`couplings[${index}].l1 = "${l1Ref}" does not resolve to an inductor.`);
    }
    if (!l2 || l2.kind !== 'inductor') {
      throw new NetlistError(`couplings[${index}].l2 = "${l2Ref}" does not resolve to an inductor.`);
    }
    if (l1.id === l2.id) throw new NetlistError(`couplings[${index}] couples an inductor to itself.`);
    const mText = asString(raw.m) ?? asString(raw.value) ?? asString(raw.mExpr);
    if (mText === undefined || mText.trim() === '') {
      throw new NetlistError(`couplings[${index}] needs "m" (mutual inductance in henries).`);
    }
    const coupling: MutualCoupling = {
      id: asString(raw.id)?.trim() || `M${index + 1}`,
      label: asString(raw.label)?.trim() || `M${index + 1}`,
      l1Id: l1.id,
      l2Id: l2.id,
      mExpr: mText.trim(),
      dot1: raw.dot1 === 1 ? 1 : raw.dot1 === 0 ? 0 : l1.dotPin ?? 0,
      dot2: raw.dot2 === 1 ? 1 : raw.dot2 === 0 ? 0 : l2.dotPin ?? 0,
    };
    if (checkExpressions) checkExpression(coupling.mExpr, env, `Coupling ${coupling.label}`, warnings);
    couplings.push(coupling);
  });

  for (const comp of components) {
    if (!comp.controlRef) continue;
    const target = resolveComponent(comp.controlRef);
    if (!target) {
      throw new NetlistError(
        `Controlled source ${comp.label}: control target "${comp.controlRef}" does not exist.`
      );
    }
    comp.controlRef = target.id;
  }

  const circuit: CircuitData = {
    components,
    wires: [],
    couplings,
    defaultOmegaExpr: defaultOmega,
    laplaceInitMode: logical.laplaceInitMode === 'zero' ? 'zero' : 'steady_state',
  };

  const netlist = makeSyntheticNetlist(components, compNodeIds, nodeNames);
  return {
    circuit,
    netlist,
    env,
    nodeIds,
    groundName,
    warnings,
    source: 'logical',
    displayNodes,
  };
}

/** Resolve a node reference from a tool argument (exact, then ground aliases). */
export function resolveNodeId(parsed: ParsedCircuit, name: string): number | undefined {
  const text = name.trim();
  if (!text) return undefined;
  if (parsed.nodeIds[text] !== undefined) return parsed.nodeIds[text];
  if (GROUND_ALIASES.has(text.toLowerCase())) {
    const ground = parsed.nodeIds[parsed.groundName];
    if (ground !== undefined) return ground;
    return 0;
  }
  const lower = text.toLowerCase();
  const matches = Object.keys(parsed.nodeIds).filter((node) => node.toLowerCase() === lower);
  return matches.length === 1 ? parsed.nodeIds[matches[0]] : undefined;
}
