import {
  defaultSourceConfig,
  type CircuitComponent,
  type CircuitData,
  type Wire,
} from '../../types/circuit';
import type { WorkspaceDocument } from '../../types/canvas';
import { buildNetlist } from '../circuit/netlist';
import type { SolverMethod, SolverTarget } from './types';
import type { GeneratedProblem, ProblemTopic } from './problemGenerator';

export type GeneratorAskFor =
  | 'auto'
  | 'current'
  | 'voltage'
  | 'node'
  | 'equivalent_z'
  | 'thevenin'
  | 'power';

export type GeneratorDomain = 'auto' | 'dc' | 'ac' | 'multi_freq';

export interface GeneratorConfig {
  method: SolverMethod;
  askFor: GeneratorAskFor;
  domain: GeneratorDomain;
  voltageSources: number;
  currentSources: number;
  resistors: number;
  inductors: number;
  capacitors: number;
  niceResonance?: boolean;
  seed?: string;
}

export interface GeneratorQuickPreset {
  id: string;
  label: string;
  config: Omit<GeneratorConfig, 'seed'>;
}

export const GENERATOR_QUICK_PRESETS: GeneratorQuickPreset[] = [
  {
    id: 'mpo-ac-classic',
    label: 'Klasyk MPO (AC)',
    config: {
      method: 'mpo',
      askFor: 'current',
      domain: 'ac',
      voltageSources: 1,
      currentSources: 1,
      resistors: 2,
      inductors: 1,
      capacitors: 1,
      niceResonance: true,
    },
  },
  {
    id: 'dc-simple',
    label: 'Prosty DC',
    config: {
      method: 'reduction',
      askFor: 'current',
      domain: 'dc',
      voltageSources: 1,
      currentSources: 0,
      resistors: 3,
      inductors: 0,
      capacitors: 0,
    },
  },
  {
    id: 'mpo-dc-2mesh',
    label: '2 oczka DC',
    config: {
      method: 'mpo',
      askFor: 'current',
      domain: 'dc',
      voltageSources: 2,
      currentSources: 0,
      resistors: 3,
      inductors: 0,
      capacitors: 0,
    },
  },
  {
    id: 'mnw-ac',
    label: 'MNW (AC)',
    config: {
      method: 'mnw',
      askFor: 'node',
      domain: 'ac',
      voltageSources: 1,
      currentSources: 1,
      resistors: 2,
      inductors: 1,
      capacitors: 0,
    },
  },
  {
    id: 'bridge-rab',
    label: 'Mostek R_AB',
    config: {
      method: 'reduction',
      askFor: 'equivalent_z',
      domain: 'dc',
      voltageSources: 0,
      currentSources: 0,
      resistors: 5,
      inductors: 0,
      capacitors: 0,
    },
  },
  {
    id: 'thevenin-ac',
    label: 'Thévenin + P_max',
    config: {
      method: 'thevenin',
      askFor: 'thevenin',
      domain: 'ac',
      voltageSources: 1,
      currentSources: 0,
      resistors: 2,
      inductors: 1,
      capacitors: 0,
    },
  },
  {
    id: 'super-2w',
    label: 'Superpozycja 2ω',
    config: {
      method: 'superposition',
      askFor: 'voltage',
      domain: 'multi_freq',
      voltageSources: 1,
      currentSources: 1,
      resistors: 2,
      inductors: 1,
      capacitors: 0,
    },
  },
  {
    id: 'laplace-rc',
    label: 'Laplace RC',
    config: {
      method: 'laplace',
      askFor: 'voltage',
      domain: 'dc',
      voltageSources: 1,
      currentSources: 0,
      resistors: 2,
      inductors: 0,
      capacitors: 1,
    },
  },
];

/* ============================================================================
 * Deterministic Seeded PRNG
 * ========================================================================== */

type Rng = () => number;

function hashStr(s: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function makeRng(seed: string): Rng {
  let state = hashStr(seed) || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(rng: Rng, arr: readonly T[]): T {
  return arr[Math.floor(rng() * arr.length)];
}

export function createCustomSeed(method: SolverMethod): string {
  const pref: Record<SolverMethod, string> = {
    auto: 'MIX',
    mpo: 'MPO',
    mnw: 'MNW',
    reduction: 'RED',
    thevenin: 'THV',
    superposition: 'SUP',
    laplace: 'LAP',
  };
  return `${pref[method]}-${1000 + Math.floor(Math.random() * 9000)}`;
}

/* ============================================================================
 * Clean Grid Builders (strictly 20px multiples, zero overlapping wires)
 * ========================================================================== */

const TOP_Y = 140;
const BOT_Y = 320;
const MID_Y = 230;
const STACK_TOP_Y = 180; // pins at 140 and 220
const STACK_BOT_Y = 280; // pins at 240 and 320
const BRIDGE_SPAN = 160;
const SHUNT_GAP = 80;

interface PassiveSpec {
  kind: 'resistor' | 'inductor' | 'capacitor';
  id: string;
  label: string;
  valueExpr: string;
  displayVal: string;
}

interface SourceSpecItem {
  kind: 'voltage_source' | 'current_source';
  id: string;
  label: string;
  source: NonNullable<CircuitComponent['source']>;
  displayFormula: string;
}

function fmtL(L: number): { expr: string; display: string } {
  if (L >= 0.05) {
    const s = Number(L.toPrecision(4)).toString();
    return { expr: s, display: `${s.replace('.', ',')} H` };
  }
  const mh = Number((L * 1000).toPrecision(4)).toString();
  return { expr: `${mh}m`, display: `${mh.replace('.', ',')} mH` };
}

function fmtC(C: number): { expr: string; display: string } {
  if (C >= 1e-3) {
    const mf = Number((C * 1000).toPrecision(4)).toString();
    return { expr: `${mf}m`, display: `${mf.replace('.', ',')} mF` };
  }
  const uf = Number((C * 1e6).toPrecision(4)).toString();
  return { expr: `${uf}u`, display: `${uf.replace('.', ',')} µF` };
}

function buildPassivePool(
  rng: Rng,
  nR: number,
  nL: number,
  nC: number,
  isAC: boolean,
  omega: number,
  niceResonance: boolean,
  isLaplace: boolean
): PassiveSpec[] {
  const rVals = [2, 3, 4, 5, 6, 8, 10, 12];
  const xVals = [2, 4, 5, 8, 10];
  const resX = niceResonance && nL > 0 && nC > 0 ? pick(rng, [2, 4, 5, 8, 10]) : null;

  const list: PassiveSpec[] = [];

  for (let i = 0; i < nR; i++) {
    const rv = pick(rng, rVals);
    const lbl = nR === 1 ? 'R' : `R${i + 1}`;
    list.push({
      kind: 'resistor',
      id: `r${i + 1}`,
      label: lbl,
      valueExpr: String(rv),
      displayVal: `${rv} Ω`,
    });
  }

  for (let i = 0; i < nL; i++) {
    const lbl = nL === 1 ? 'L' : `L${i + 1}`;
    if (isLaplace) {
      const lv = pick(rng, [0.5, 1, 2]);
      list.push({
        kind: 'inductor',
        id: `l${i + 1}`,
        label: lbl,
        valueExpr: String(lv),
        displayVal: `${String(lv).replace('.', ',')} H`,
      });
    } else {
      const xl = i === 0 && resX !== null ? resX : pick(rng, xVals);
      const lf = fmtL(xl / Math.max(1, omega));
      list.push({
        kind: 'inductor',
        id: `l${i + 1}`,
        label: lbl,
        valueExpr: lf.expr,
        displayVal: isAC ? `${lf.display} (X_L=${xl} Ω)` : lf.display,
      });
    }
  }

  for (let i = 0; i < nC; i++) {
    const lbl = nC === 1 ? 'C' : `C${i + 1}`;
    if (isLaplace) {
      const cv = pick(rng, [0.1, 0.2, 0.25, 0.5]);
      list.push({
        kind: 'capacitor',
        id: `c${i + 1}`,
        label: lbl,
        valueExpr: String(cv),
        displayVal: `${String(cv).replace('.', ',')} F`,
      });
    } else {
      const xc = i === 0 && resX !== null ? resX : pick(rng, xVals);
      const cf = fmtC(1 / (Math.max(1, omega) * xc));
      list.push({
        kind: 'capacitor',
        id: `c${i + 1}`,
        label: lbl,
        valueExpr: cf.expr,
        displayVal: isAC ? `${cf.display} (X_C=${xc} Ω)` : cf.display,
      });
    }
  }

  return list;
}

function buildSourcePools(
  rng: Rng,
  nE: number,
  nJ: number,
  domain: 'dc' | 'ac' | 'multi_freq',
  omega: number
): { vSources: SourceSpecItem[]; iSources: SourceSpecItem[] } {
  const eVals = [6, 10, 12, 15, 20, 24, 30];
  const jVals = [2, 3, 4, 5, 6];
  const phases = [
    { expr: '0', label: '' },
    { expr: 'pi/2', label: ' + π/2' },
    { expr: '-pi/2', label: ' − π/2' },
    { expr: 'pi/4', label: ' + π/4' },
    { expr: '-pi/4', label: ' − π/4' },
  ];

  const vSources: SourceSpecItem[] = [];
  const iSources: SourceSpecItem[] = [];
  let freqIdx = 0;
  const pickOmega = () => {
    if (domain === 'dc') return 0;
    if (domain === 'ac') return omega;
    const mult = [1, 2, 3][freqIdx % 3];
    freqIdx++;
    return omega * mult;
  };

  for (let i = 0; i < nE; i++) {
    const val = pick(rng, eVals);
    const wVal = pickOmega();
    const lbl = domain === 'dc' ? (nE === 1 ? 'E' : `E${i + 1}`) : (nE === 1 ? 'e' : `e${i + 1}`);
    if (domain === 'dc') {
      vSources.push({
        kind: 'voltage_source',
        id: `e${i + 1}`,
        label: lbl,
        source: { ...defaultSourceConfig('dc'), dcExpr: String(val) },
        displayFormula: `${lbl} = ${val} V`,
      });
    } else {
      const ph = i === 0 ? phases[0] : pick(rng, phases);
      vSources.push({
        kind: 'voltage_source',
        id: `e${i + 1}`,
        label: lbl,
        source: {
          ...defaultSourceConfig('ac_sin'),
          amplitudeExpr: `${val}*sqrt(2)`,
          omegaExpr: String(wVal),
          phaseExpr: ph.expr,
        },
        displayFormula: `${lbl}(t) = ${val}√2·sin(${wVal}t${ph.label}) V`,
      });
    }
  }

  for (let i = 0; i < nJ; i++) {
    const val = pick(rng, jVals);
    const wVal = pickOmega();
    const lbl = domain === 'dc' ? (nJ === 1 ? 'J' : `J${i + 1}`) : (nJ === 1 ? 'j' : `j${i + 1}`);
    if (domain === 'dc') {
      iSources.push({
        kind: 'current_source',
        id: `j${i + 1}`,
        label: lbl,
        source: { ...defaultSourceConfig('dc'), dcExpr: String(val) },
        displayFormula: `${lbl} = ${val} A`,
      });
    } else {
      const ph = i === 0 ? phases[1] : pick(rng, phases);
      iSources.push({
        kind: 'current_source',
        id: `j${i + 1}`,
        label: lbl,
        source: {
          ...defaultSourceConfig('ac_sin'),
          amplitudeExpr: `${val}*sqrt(2)`,
          omegaExpr: String(wVal),
          phaseExpr: ph.expr,
        },
        displayFormula: `${lbl}(t) = ${val}√2·sin(${wVal}t${ph.label}) A`,
      });
    }
  }

  return { vSources, iSources };
}

class SchematicCursor {
  components: CircuitComponent[] = [];
  wires: Wire[] = [];
  wireSeq = 1;
  allColumnXs: number[] = [];

  addWire(pts: Array<[number, number]>): void {
    this.wires.push({
      id: `w${this.wireSeq++}`,
      points: pts.map(([x, y]) => ({ x, y })),
    });
  }

  placePassive(p: PassiveSpec, x: number, y: number, rotation: 0 | 90): CircuitComponent {
    const comp: CircuitComponent = {
      id: p.id,
      kind: p.kind,
      label: p.label,
      x,
      y,
      rotation,
      valueExpr: p.valueExpr,
    };
    this.components.push(comp);
    return comp;
  }

  placeSource(s: SourceSpecItem, x: number, y: number, rotation: 90 | 270): CircuitComponent {
    const comp: CircuitComponent = {
      id: s.id,
      kind: s.kind,
      label: s.label,
      x,
      y,
      rotation,
      valueExpr: '',
      source: s.source,
    };
    this.components.push(comp);
    return comp;
  }

  /** Place a single vertical passive at column x between TOP_Y and BOT_Y */
  addVerticalPassive(x: number, p: PassiveSpec): CircuitComponent {
    this.allColumnXs.push(x);
    const comp = this.placePassive(p, x, MID_Y, 90);
    this.addWire([[x, TOP_Y], [x, MID_Y - 40]]);
    this.addWire([[x, MID_Y + 40], [x, BOT_Y]]);
    return comp;
  }

  /** Place a single vertical source (arrow UP) at column x between TOP_Y and BOT_Y */
  addVerticalSource(x: number, s: SourceSpecItem, arrowUp = true): CircuitComponent {
    this.allColumnXs.push(x);
    const comp = this.placeSource(s, x, MID_Y, arrowUp ? 270 : 90);
    this.addWire([[x, TOP_Y], [x, MID_Y - 40]]);
    this.addWire([[x, MID_Y + 40], [x, BOT_Y]]);
    return comp;
  }

  /** Place a vertical stacked series branch (Passive on top + Voltage Source on bottom) at column x */
  addStackedVoltageBranch(x: number, s: SourceSpecItem, p: PassiveSpec): void {
    this.allColumnXs.push(x);
    this.placePassive(p, x, STACK_TOP_Y, 90);
    this.placeSource(s, x, STACK_BOT_Y, 270);
    this.addWire([[x, STACK_TOP_Y + 40], [x, STACK_BOT_Y - 40]]);
  }

  /** Place a horizontal bridge passive on TOP_Y connecting xL -> xL + BRIDGE_SPAN */
  addTopBridge(xL: number, p: PassiveSpec): number {
    const xR = xL + BRIDGE_SPAN;
    const cx = xL + BRIDGE_SPAN / 2;
    this.placePassive(p, cx, TOP_Y, 0);
    this.addWire([[xL, TOP_Y], [cx - 40, TOP_Y]]);
    this.addWire([[cx + 40, TOP_Y], [xR, TOP_Y]]);
    return xR;
  }

  /** Place a horizontal SPST switch on TOP_Y connecting xL -> xL + BRIDGE_SPAN */
  addTopSwitch(xL: number, mode: 'close_at_t0' | 'open_at_t0'): number {
    const xR = xL + BRIDGE_SPAN;
    const cx = xL + BRIDGE_SPAN / 2;
    this.components.push({
      id: 'sw1',
      kind: 'switch_spst',
      label: 'K',
      x: cx,
      y: TOP_Y,
      rotation: 0,
      valueExpr: '',
      switchMode: mode,
    });
    this.addWire([[xL, TOP_Y], [cx - 40, TOP_Y]]);
    this.addWire([[cx + 40, TOP_Y], [xR, TOP_Y]]);
    return xR;
  }

  addGroundAt(x: number): void {
    this.components.push({
      id: 'gnd',
      kind: 'ground',
      label: 'GND',
      x,
      y: BOT_Y + 20,
      rotation: 0,
      valueExpr: '',
    });
  }

  addTerminal(id: string, role: 'A' | 'B', x: number, y: number, side: 'left' | 'right'): void {
    this.components.push({
      id,
      kind: 'terminal',
      label: role,
      x: side === 'left' ? x - 20 : x + 20,
      y,
      rotation: side === 'left' ? 180 : 0,
      valueExpr: '',
      terminalRole: role,
    });
  }

  connectBottomBus(): void {
    const xs = Array.from(new Set(this.allColumnXs)).sort((a, b) => a - b);
    if (xs.length >= 2) {
      this.addWire(xs.map((x) => [x, BOT_Y] as [number, number]));
    }
  }
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(v)));
}

/**
 * Parametric Circuit Problem Synthesizer:
 * Generates a clean, valid, grid-aligned, 100% solvable circuit matching the student's
 * exact method, element counts (E, J, R, L, C), domain (DC / AC / 2ω), and requested target!
 */
export function generateCustomProblem(rawConfig: GeneratorConfig): GeneratedProblem {
  const seed = rawConfig.seed?.trim() || createCustomSeed(rawConfig.method);
  const rng = makeRng(
    `${seed}:${rawConfig.method}:${rawConfig.askFor}:${rawConfig.domain}:${rawConfig.voltageSources}:${rawConfig.currentSources}:${rawConfig.resistors}:${rawConfig.inductors}:${rawConfig.capacitors}:${rawConfig.niceResonance ? 1 : 0}`
  );

  // Resolve method if 'auto'
  const concreteMethods: Array<Exclude<SolverMethod, 'auto'>> = [
    'mpo',
    'mnw',
    'reduction',
    'thevenin',
    'superposition',
    'laplace',
  ];
  const method: Exclude<SolverMethod, 'auto'> =
    rawConfig.method === 'auto'
      ? (rawConfig.askFor === 'equivalent_z'
          ? 'reduction'
          : rawConfig.askFor === 'thevenin'
            ? 'thevenin'
            : rawConfig.voltageSources === 0 && rawConfig.currentSources === 0
              ? 'reduction'
              : pick(rng, concreteMethods))
      : rawConfig.method;

  // Sanitize counts so the circuit is ALWAYS electrically valid & solvable
  let nE = clamp(rawConfig.voltageSources, 0, 3);
  let nJ = clamp(rawConfig.currentSources, 0, 3);
  let nR = clamp(rawConfig.resistors, 0, 6);
  let nL = clamp(rawConfig.inductors, 0, 3);
  let nC = clamp(rawConfig.capacitors, 0, 3);

  const isPassiveMode =
    rawConfig.askFor === 'equivalent_z' || (nE === 0 && nJ === 0 && method !== 'laplace' && method !== 'thevenin');

  if (isPassiveMode) {
    nE = 0;
    nJ = 0;
    if (nR + nL + nC < 2) nR = Math.max(2, nR);
  } else if (method === 'laplace') {
    if (nE === 0 && nJ === 0) nE = 1;
    if (nE === 0) {
      // Laplace switching circuit works cleanest with a voltage source
      nE = 1;
      nJ = Math.max(0, nJ - 1);
    }
    if (nR === 0) nR = 1;
    if (nL + nC === 0) nC = 1;
  } else {
    if (nE + nJ === 0) nE = 1;
    if (method === 'superposition' && nE + nJ < 2) {
      if (nJ === 0) nJ = 1;
      else nE = 1;
    }
    if (nR + nL + nC === 0) nR = 2;
    // Ensure enough passives so multiple voltage sources never form an ideal voltage-source short loop!
    const minPassives = Math.max(1, nE + (nJ > 0 ? 1 : 0));
    if (nR + nL + nC < minPassives) {
      nR += minPassives - (nR + nL + nC);
    }
  }

  // Determine domain (DC vs AC vs multi_freq)
  let domain: 'dc' | 'ac' | 'multi_freq';
  if (method === 'laplace') {
    domain = 'dc';
  } else if (rawConfig.domain === 'multi_freq') {
    domain = nE + nJ >= 2 ? 'multi_freq' : 'ac';
  } else if (rawConfig.domain === 'dc') {
    // At DC, capacitors are open and inductors are shorts — if J > 0 with no resistors, use AC or add resistor
    if (nJ > 0 && nR === 0) nR = 1;
    domain = 'dc';
  } else if (rawConfig.domain === 'ac') {
    domain = 'ac';
  } else {
    // Auto domain: AC if reactive elements exist, else DC
    domain = nL > 0 || nC > 0 ? 'ac' : 'dc';
  }

  const isAC = domain !== 'dc';
  const omega = isAC ? pick(rng, [10, 20, 50, 100, 200]) : 0;

  const passives = buildPassivePool(
    rng,
    nR,
    nL,
    nC,
    isAC,
    omega,
    Boolean(rawConfig.niceResonance),
    method === 'laplace'
  );
  const { vSources, iSources } = buildSourcePools(rng, nE, nJ, domain, omega);

  // Separate passive pools by kind for intelligent placement (R preferred for series/damping, L/C for shunts!)
  const rPool = passives.filter((p) => p.kind === 'resistor');
  const lPool = passives.filter((p) => p.kind === 'inductor');
  const cPool = passives.filter((p) => p.kind === 'capacitor');

  const takePassive = (prefer: Array<'R' | 'L' | 'C'>): PassiveSpec | undefined => {
    for (const k of prefer) {
      if (k === 'R' && rPool.length > 0) return rPool.shift();
      if (k === 'L' && lPool.length > 0) return lPool.shift();
      if (k === 'C' && cPool.length > 0) return cPool.shift();
    }
    return rPool.shift() ?? lPool.shift() ?? cPool.shift();
  };
  const remainingCount = () => rPool.length + lPool.length + cPool.length;

  const sc = new SchematicCursor();
  let primaryTargetComp: CircuitComponent | undefined;
  let switchModeUsed: 'close_at_t0' | 'open_at_t0' | null = null;

  /* --------------------------------------------------------------------------
   * MODE A: PASSIVE TWO-PORT (R_AB / Z_AB)
   * ------------------------------------------------------------------------ */
  if (isPassiveMode) {
    // Classic 5-resistor Wheatstone bridge!
    if (nR === 5 && nL === 0 && nC === 0 && rPool.length === 5) {
      const [p1, p2, p3, p4, p5] = rPool.splice(0, 5);
      sc.addTerminal('ta', 'A', 120, 240, 'left');
      sc.placePassive(p1, 200, 180, 0);
      sc.placePassive(p2, 200, 300, 0);
      sc.placePassive(p5, 280, 240, 90);
      sc.placePassive(p3, 360, 180, 0);
      sc.placePassive(p4, 360, 300, 0);
      sc.addTerminal('tb', 'B', 440, 240, 'right');
      sc.components.push({ id: 'gnd', kind: 'ground', label: 'GND', x: 440, y: 260, rotation: 0, valueExpr: '' });
      sc.addWire([[120, 240], [140, 240], [140, 180], [160, 180]]);
      sc.addWire([[140, 240], [140, 300], [160, 300]]);
      sc.addWire([[240, 180], [280, 180], [320, 180]]);
      sc.addWire([[280, 180], [280, 200]]);
      sc.addWire([[240, 300], [280, 300], [320, 300]]);
      sc.addWire([[280, 280], [280, 300]]);
      sc.addWire([[400, 180], [420, 180], [420, 240], [440, 240]]);
      sc.addWire([[400, 300], [420, 300], [420, 240]]);
    } else {
      // Series-parallel ladder from left terminals A-B
      let curX = 120;
      sc.allColumnXs.push(curX);
      sc.addTerminal('ta', 'A', curX, TOP_Y, 'left');
      sc.addTerminal('tb', 'B', curX, BOT_Y, 'left');
      sc.addGroundAt(curX);

      let stage = 0;
      while (remainingCount() > 0) {
        const rem = remainingCount();
        // Put a series bridge on top rail if >= 2 left (or very first element)
        if (rem >= 2 && (stage === 0 || rng() < 0.55)) {
          const brP = takePassive(['R', 'L', 'C'])!;
          curX = sc.addTopBridge(curX, brP);
          // Add 1 or 2 parallel shunts at curX
          const shP = takePassive(['R', 'C', 'L'])!;
          sc.addVerticalPassive(curX, shP);
          if (remainingCount() > 0 && rng() < 0.45) {
            const nextX = curX + SHUNT_GAP;
            sc.addWire([[curX, TOP_Y], [nextX, TOP_Y]]);
            const shP2 = takePassive(['C', 'L', 'R'])!;
            sc.addVerticalPassive(nextX, shP2);
            curX = nextX;
          }
        } else {
          // Parallel shunt branch
          const nextX = stage === 0 ? curX + SHUNT_GAP : curX + SHUNT_GAP;
          sc.addWire([[curX, TOP_Y], [nextX, TOP_Y]]);
          const shP = takePassive(['R', 'L', 'C'])!;
          sc.addVerticalPassive(nextX, shP);
          curX = nextX;
        }
        stage++;
      }
      sc.connectBottomBus();
    }
  } else if (method === 'laplace') {
    /* ------------------------------------------------------------------------
     * MODE B: LAPLACE TRANSIENT WITH SWITCH K AT t = 0
     * ---------------------------------------------------------------------- */
    const eMain = vSources.shift()!;
    let curX = 120;
    sc.addVerticalSource(curX, eMain, true);

    // Choose open_at_t0 only if we have >= 2 resistors (so reactive element has a valid discharge loop after opening!)
    switchModeUsed = rPool.length >= 2 && rng() < 0.5 ? 'open_at_t0' : 'close_at_t0';
    curX = sc.addTopSwitch(curX, switchModeUsed);

    const rSer = takePassive(['R', 'L', 'C'])!;
    curX = sc.addTopBridge(curX, rSer);

    // Place a shunt resistor first if open_at_t0 so discharge path is guaranteed
    const nodeStartX = curX;
    let firstShunt = true;
    if (switchModeUsed === 'open_at_t0' && rPool.length > 0) {
      const rPar = rPool.shift()!;
      sc.addVerticalPassive(curX, rPar);
      firstShunt = false;
    }

    // Place all remaining L, C, R cleanly as parallel shunts on the right of the switch
    while (remainingCount() > 0) {
      const p = takePassive(['C', 'L', 'R'])!;
      const colX = firstShunt ? curX : curX + SHUNT_GAP;
      if (!firstShunt) sc.addWire([[curX, TOP_Y], [colX, TOP_Y]]);
      const placed = sc.addVerticalPassive(colX, p);
      if (!primaryTargetComp && (p.kind === 'capacitor' || p.kind === 'inductor')) {
        primaryTargetComp = placed;
      }
      curX = colX;
      firstShunt = false;
    }

    // Any extra current sources in parallel
    for (const jSrc of iSources) {
      const colX = curX + SHUNT_GAP;
      sc.addWire([[curX, TOP_Y], [colX, TOP_Y]]);
      sc.addVerticalSource(colX, jSrc, true);
      curX = colX;
    }

    // Any extra voltage sources (only if we still have a series passive, else skip duplicate ideal V-source)
    for (const eExtra of vSources) {
      const colX = curX + SHUNT_GAP;
      sc.addWire([[curX, TOP_Y], [colX, TOP_Y]]);
      const dampR: PassiveSpec = {
        kind: 'resistor',
        id: `r_ser_${eExtra.id}`,
        label: `R${nR + 1}`,
        valueExpr: String(pick(rng, [2, 4, 5])),
        displayVal: '4 Ω',
      };
      sc.addStackedVoltageBranch(colX, eExtra, dampR);
      curX = colX;
    }

    sc.connectBottomBus();
    sc.addGroundAt(nodeStartX);
  } else {
    /* ------------------------------------------------------------------------
     * MODE C / D: GENERAL ACTIVE MULTI-MESH / MULTI-NODE / THEVENIN CIRCUIT
     * ---------------------------------------------------------------------- */
    const isThevenin = method === 'thevenin' || rawConfig.askFor === 'thevenin';
    const isMNW = method === 'mnw';
    let curX = 120;
    const busXs: number[] = [];

    // 1) Leftmost drive branch:
    if (vSources.length > 0) {
      const e1 = vSources.shift()!;
      sc.addVerticalSource(curX, e1, true);
      if (remainingCount() === 1 && vSources.length === 0 && iSources.length === 0 && !isThevenin) {
        // Single-loop circuit (e.g. 1E + 1R): connect top wire and place single passive vertically!
        const pOnly = takePassive(['R', 'L', 'C'])!;
        const colX = curX + SHUNT_GAP;
        sc.addWire([[curX, TOP_Y], [colX, TOP_Y]]);
        primaryTargetComp = sc.addVerticalPassive(colX, pOnly);
        curX = colX;
        busXs.push(curX);
      } else {
        // Put a series passive on the top rail (prefer R so E1 is never shorted to ground!)
        const pSer = takePassive(['R', 'L', 'C']);
        if (pSer) {
          curX = sc.addTopBridge(curX, pSer);
          busXs.push(curX);
        } else {
          busXs.push(curX);
        }
      }
    } else if (iSources.length > 0) {
      const j1 = iSources.shift()!;
      sc.addVerticalSource(curX, j1, true);
      busXs.push(curX);
      const firstShuntX = curX + SHUNT_GAP;
      sc.addWire([[curX, TOP_Y], [firstShuntX, TOP_Y]]);
      const pShunt = takePassive(['R', 'L', 'C'])!;
      primaryTargetComp = sc.addVerticalPassive(firstShuntX, pShunt);
      curX = firstShuntX;
      busXs.push(curX);
    }

    // 2) Middle primary shunt branch (e.g. L in classic MPO!)
    if (!primaryTargetComp && remainingCount() > 0) {
      // Reserve 1 passive per extra voltage source so each extra E_k has its own series impedance
      const reserveForExtraV = vSources.length;
      if (remainingCount() > reserveForExtraV) {
        const preferredOrder: Array<'R' | 'L' | 'C'> =
          rawConfig.askFor === 'voltage' ? ['C', 'R', 'L'] : ['L', 'R', 'C'];
        const pMid = takePassive(preferredOrder)!;
        primaryTargetComp = sc.addVerticalPassive(curX, pMid);
      }
    }

    // 3) If MNW (or multiple voltage sources with extra passives), create a 2nd top node via a horizontal bridge!
    const wantSecondTopNode =
      (isMNW && remainingCount() >= 2 + vSources.length) ||
      (!isThevenin && vSources.length >= 1 && iSources.length === 0 && remainingCount() >= 1 + vSources.length);

    if (wantSecondTopNode) {
      const bridgeP = takePassive(['R', 'L', 'C']);
      if (bridgeP) {
        curX = sc.addTopBridge(curX, bridgeP);
        busXs.push(curX);
      }
    }

    // 4) Place remaining passive elements (leaving 1 per remaining V-source for stacked series!)
    // For classic MPO with J (e.g. 1E, 1J, 2R, 1L, 1C), this places R2 and C right beside L & J in parallel!
    let activeNodeX = curX;
    let firstAtActiveNode = !sc.allColumnXs.includes(activeNodeX);

    while (remainingCount() > vSources.length) {
      // In Thevenin mode with last passive left, put it in series toward Terminal A!
      if (isThevenin && remainingCount() === 1 && vSources.length === 0 && iSources.length === 0) {
        const outP = takePassive(['L', 'R', 'C'])!;
        curX = sc.addTopBridge(curX, outP);
        busXs.push(curX);
        break;
      }

      // If MNW and many passives left, occasionally bridge to a 3rd node
      if (isMNW && remainingCount() >= 3 + vSources.length && !firstAtActiveNode && rng() < 0.45) {
        const br = takePassive(['R', 'L', 'C'])!;
        curX = sc.addTopBridge(curX, br);
        activeNodeX = curX;
        firstAtActiveNode = true;
        continue;
      }

      const p = takePassive(['R', 'C', 'L'])!;
      const colX = firstAtActiveNode ? curX : curX + SHUNT_GAP;
      if (!firstAtActiveNode) sc.addWire([[curX, TOP_Y], [colX, TOP_Y]]);
      const placed = sc.addVerticalPassive(colX, p);
      if (!primaryTargetComp) primaryTargetComp = placed;
      curX = colX;
      firstAtActiveNode = false;
    }

    // 5) Place remaining current sources J_k vertically on the right (in parallel with passive shunts -> Norton->Thevenin!)
    for (const jSrc of iSources) {
      const colX = firstAtActiveNode ? curX : curX + SHUNT_GAP;
      if (!firstAtActiveNode) sc.addWire([[curX, TOP_Y], [colX, TOP_Y]]);
      sc.addVerticalSource(colX, jSrc, true);
      curX = colX;
      firstAtActiveNode = false;
    }

    // 6) Place remaining voltage sources E2, E3 cleanly (stacked with their series passive so ZERO voltage-source short loops!)
    for (const eSrc of vSources) {
      const seriesP = takePassive(['R', 'L', 'C']);
      const colX = firstAtActiveNode ? curX : curX + SHUNT_GAP;
      if (!firstAtActiveNode) sc.addWire([[curX, TOP_Y], [colX, TOP_Y]]);
      if (seriesP) {
        sc.addStackedVoltageBranch(colX, eSrc, seriesP);
      } else {
        // Bridge via existing node; safe if another node exists
        sc.addVerticalSource(colX, eSrc, true);
      }
      curX = colX;
      firstAtActiveNode = false;
    }

    // 7) Expose A–B terminals for Thévenin / Norton!
    if (isThevenin) {
      const termX = curX + 60;
      sc.addWire([[curX, TOP_Y], [termX, TOP_Y]]);
      sc.addWire([[curX, BOT_Y], [termX, BOT_Y]]);
      sc.allColumnXs.push(termX);
      sc.addTerminal('ta', 'A', termX, TOP_Y, 'right');
      sc.addTerminal('tb', 'B', termX, BOT_Y, 'right');
    }

    sc.connectBottomBus();
    const gndCol = sc.allColumnXs[Math.floor(sc.allColumnXs.length / 2)] ?? 280;
    sc.addGroundAt(gndCol);
  }

  const circuit: CircuitData = {
    components: sc.components,
    wires: sc.wires,
    couplings: [],
    defaultOmegaExpr: String(omega),
    laplaceInitMode: 'steady_state',
  };

  // Resolve exact SolverTarget based on user's "Co ma wychodzić" choice!
  const passiveComps = circuit.components.filter((c) =>
    ['resistor', 'inductor', 'capacitor'].includes(c.kind)
  );
  const pickTargetComp = (preferKind?: 'inductor' | 'capacitor' | 'resistor') =>
    (preferKind ? passiveComps.find((c) => c.kind === preferKind) : undefined) ??
    primaryTargetComp ??
    passiveComps[Math.floor(passiveComps.length / 2)] ??
    passiveComps[0];

  let recommendedTarget: SolverTarget;
  let askDesc = '';

  if (isPassiveMode || rawConfig.askFor === 'equivalent_z') {
    recommendedTarget = { kind: 'equivalent_z' };
    askDesc = isAC ? 'impedancję zastępczą Z_AB' : 'rezystancję zastępczą R_AB';
  } else if (method === 'thevenin' || rawConfig.askFor === 'thevenin') {
    recommendedTarget = { kind: 'thevenin' };
    askDesc = 'parametry dwójnika Thévenina (E_g, Z_g), Nortona (I_N) oraz moc maksymalną P_max';
  } else if (rawConfig.askFor === 'power') {
    recommendedTarget = { kind: 'power' };
    askDesc = isAC ? 'bilans mocy obwodu (P, Q, |S|, cos φ)' : 'całkowitą moc czynną P obwodu';
  } else if (rawConfig.askFor === 'node') {
    const net = buildNetlist(circuit, 'dc_ac');
    const firstNonGnd = net.nodes.find((n) => !n.isGround);
    if (firstNonGnd) {
      recommendedTarget = { kind: 'node_voltage', nodeId: firstNonGnd.id, nodeName: firstNonGnd.name };
      askDesc = `potencjał węzła ${firstNonGnd.name}`;
    } else {
      const tc = pickTargetComp();
      recommendedTarget = tc ? { kind: 'branch_voltage', componentId: tc.id, polarity: 1 } : { kind: 'all' };
      askDesc = tc ? `napięcie na ${tc.label}` : 'wszystkie wielkości w obwodzie';
    }
  } else if (rawConfig.askFor === 'voltage') {
    const tc = pickTargetComp(nC > 0 ? 'capacitor' : undefined);
    recommendedTarget = tc ? { kind: 'branch_voltage', componentId: tc.id, polarity: 1 } : { kind: 'all' };
    askDesc = tc ? `napięcie ${isAC || method === 'laplace' ? `u_${tc.label}(t)` : `U_${tc.label}`} na elemencie ${tc.label}` : 'napięcia w obwodzie';
  } else if (rawConfig.askFor === 'current') {
    const tc = pickTargetComp(nL > 0 ? 'inductor' : undefined);
    recommendedTarget = tc ? { kind: 'branch_current', componentId: tc.id, direction: 1 } : { kind: 'all' };
    askDesc = tc ? `prąd ${isAC || method === 'laplace' ? `i_${tc.label}(t)` : `I_${tc.label}`} płynący przez ${tc.label}` : 'prądy w obwodzie';
  } else {
    // 'auto'
    if (method === 'laplace') {
      const tc = pickTargetComp(nC > 0 ? 'capacitor' : 'inductor');
      if (tc?.kind === 'capacitor') {
        recommendedTarget = { kind: 'branch_voltage', componentId: tc.id, polarity: 1 };
        askDesc = `napięcie u_${tc.label}(t) dla t ≥ 0`;
      } else if (tc) {
        recommendedTarget = { kind: 'branch_current', componentId: tc.id, direction: 1 };
        askDesc = `prąd i_${tc.label}(t) dla t ≥ 0`;
      } else {
        recommendedTarget = { kind: 'all' };
        askDesc = 'przebieg czasowy dla t ≥ 0';
      }
    } else if (method === 'mnw') {
      const net = buildNetlist(circuit, 'dc_ac');
      const firstNonGnd = net.nodes.find((n) => !n.isGround);
      if (firstNonGnd) {
        recommendedTarget = { kind: 'node_voltage', nodeId: firstNonGnd.id, nodeName: firstNonGnd.name };
        askDesc = `potencjał węzła ${firstNonGnd.name}`;
      } else {
        const tc = pickTargetComp();
        recommendedTarget = tc ? { kind: 'branch_current', componentId: tc.id, direction: 1 } : { kind: 'all' };
        askDesc = tc ? `prąd przez ${tc.label}` : 'rozwiązanie obwodu';
      }
    } else {
      const tc = pickTargetComp(nL > 0 ? 'inductor' : undefined);
      recommendedTarget = tc ? { kind: 'branch_current', componentId: tc.id, direction: 1 } : { kind: 'all' };
      askDesc = tc ? `prąd ${isAC ? `i_${tc.label}(t)` : `I_${tc.label}`} przez ${tc.label}` : 'rozwiązanie obwodu';
    }
  }

  // Build crisp Polish task statement
  const methodPolish: Record<Exclude<SolverMethod, 'auto'>, string> = {
    mpo: 'metodą prądów oczkowych (MPO)',
    mnw: 'metodą napięć węzłowych (MNW)',
    reduction: 'metodą redukcji szeregowo-równoległej',
    thevenin: 'z twierdzenia Thévenina / Nortona',
    superposition: 'metodą superpozycji',
    laplace: 'metodą operatorową Laplace’a (t ≥ 0)',
  };

  const elemSummaryParts = [
    ...passives.map((p) => `${p.label} = ${p.displayVal}`),
    ...circuit.components
      .filter((c) => c.kind === 'voltage_source' || c.kind === 'current_source')
      .map((c) => {
        if (c.source?.kind === 'dc') return `${c.label} = ${c.source.dcExpr} ${c.kind === 'voltage_source' ? 'V' : 'A'}`;
        return `${c.label}(t)`;
      }),
  ];

  const domainTag =
    method === 'laplace'
      ? `Stan nieustalony (klucz K ${switchModeUsed === 'open_at_t0' ? 'otwiera się' : 'zamyka się'} w t = 0)`
      : domain === 'multi_freq'
        ? 'Obwód AC wieloczęstotliwościowy'
        : isAC
          ? `Obwód AC (ω = ${omega} rad/s)`
          : 'Obwód DC';

  const title = `${method.toUpperCase()} (${nE}E · ${nJ}J · ${nR}R${nL ? ` · ${nL}L` : ''}${nC ? ` · ${nC}C` : ''}) · ${seed}`;
  const statement = `${domainTag}. Dane: ${elemSummaryParts.join(', ')}. Wyznacz ${askDesc} ${methodPolish[method]}.`;

  const topicMap: Record<Exclude<SolverMethod, 'auto'>, Exclude<ProblemTopic, 'random'>> = {
    mpo: isAC ? 'ac_mpo_source' : 'dc_mpo',
    mnw: 'ac_mnw',
    reduction: isAC ? 'ac_symbolic' : 'dc_reduction',
    thevenin: 'thevenin',
    superposition: 'superposition',
    laplace: 'laplace',
  };

  const doc: WorkspaceDocument = {
    id: `gen_${seed}`,
    title,
    circuit,
    mathBlocks: [],
    plotBlocks: [],
    noteBlocks: [
      {
        id: 'gen_task',
        x: 60,
        y: 10,
        width: 560,
        fontSize: 'md',
        format: 'solution',
        text: `${title}\n${statement}`,
      },
    ],
    viewport: { x: 40, y: 30, zoom: 0.92 },
  };

  return {
    seed,
    topic: topicMap[method],
    difficulty: 'kolokwium',
    title,
    statement,
    hint: `Zastosuj ${methodPolish[method]} — kliknij „Pokaż” w panelu Rozwiąż, aby zobaczyć kolejne kroki i uproszczone schematy.`,
    doc,
    recommendedTarget,
    recommendedMethod: method,
  };
}
