import type { Complex } from '../engine/complex';

export interface BranchHarmonic {
  omega: number;
  /** RMS complex voltage V(pin0) - V(pin1) for passives, or V(pos) - V(neg) for sources */
  voltage: Complex;
  /** RMS complex current pin0 -> pin1 (for sources: leaving + / head) */
  current: Complex;
  /** Impedance at this omega if passive */
  impedance?: Complex;
  /** Active power P [W] */
  activePower: number;
  /** Reactive power Q [var] */
  reactivePower: number;
  /** Apparent power |S| [VA] */
  apparentPower: number;
}

export interface BranchResult {
  componentId: string;
  label: string;
  kind: string;
  /** Primary harmonic (or DC if omega=0) */
  voltage: Complex;
  current: Complex;
  impedance?: Complex;
  activePower: number;
  reactivePower: number;
  apparentPower: number;
  /** All frequency components (for multi-frequency superposition like Lista 2 Zad 4) */
  harmonics: BranchHarmonic[];
  /** Formatted time-domain expressions u(t) and i(t) */
  voltageTimeLatex: string;
  currentTimeLatex: string;
  voltageTimeExpr: string;
  currentTimeExpr: string;
  /** Evaluator fn for plotting */
  evalVoltage: (t: number) => number;
  evalCurrent: (t: number) => number;
}

export interface NodeResult {
  nodeId: number;
  name: string;
  isGround: boolean;
  /** Primary harmonic potential */
  potential: Complex;
  harmonics: Array<{ omega: number; potential: Complex }>;
  timeLatex: string;
  evalPotential: (t: number) => number;
  /** World coordinates of one representative point for on-canvas label */
  anchor: { x: number; y: number };
}

export interface CircuitSimResult {
  ok: boolean;
  mode: 'dc' | 'ac' | 'multi_freq';
  omega: number;
  frequencies: number[];
  error?: string;
  warnings: string[];
  nodes: NodeResult[];
  branches: Record<string, BranchResult>;
  totalActivePower: number;
  totalReactivePower: number;
  totalApparentPower: number;
  powerFactor: number;
  /** Map from pin key "compId:pinIdx" to nodeId */
  pinToNode: Record<string, number>;
  /** Map from wire id to nodeId */
  wireToNode: Record<string, number>;
  /** Junction coordinates where >=3 segments meet */
  junctions: Array<{ x: number; y: number; nodeId: number }>;
}

export interface TwoPortResult {
  ok: boolean;
  error?: string;
  terminalA: string;
  terminalB: string;
  omega: number;
  /** Open-circuit Thevenin voltage phasor Eg (V_A - V_B) */
  eg: Complex;
  egTimeLatex: string;
  /** Short-circuit Norton current phasor Ig (from A to B through short) */
  ig: Complex;
  igTimeLatex: string;
  /** Equivalent impedance Zg and admittance Yg */
  zg: Complex;
  yg: Complex;
  /** Exact symbolic Z_AB(R) or Z_AB(s) or Z_AB(jω) if applicable */
  symbolicRLatex?: string;
  symbolicZjwLatex?: string;
  symbolicYjwLatex?: string;
  symbolicZsLatex?: string;
  /** Step-by-step series/parallel reduction notes if passive */
  reductionSteps: string[];
  /** Maximum active power transfer (conjugate match) */
  matching?: {
    z0: Complex;
    y0: Complex;
    pMax: number;
    series: {
      r0: number;
      elementKind: 'L' | 'C' | 'none';
      elementValue: number;
      latex: string;
    };
    parallel: {
      r0: number;
      elementKind: 'L' | 'C' | 'none';
      elementValue: number;
      latex: string;
    };
  };
}

export interface MethodsResult {
  ok: boolean;
  error?: string;
  omega: number;
  isAC: boolean;
  mnw: {
    refNode: string;
    unknowns: string[];
    equationsLatex: string[];
    matrixLatex: string;
    solutionsLatex: string[];
  };
  mpo: {
    meshes: Array<{
      id: string;
      name: string;
      orientation: 'cw' | 'ccw';
      componentIds: string[];
      nodeIds: number[];
      current: Complex;
      currentLatex: string;
    }>;
    equationsLatex: string[];
    branchMappingLatex: string[];
    notes: string[];
  };
  superposition: {
    sources: Array<{
      sourceId: string;
      sourceLabel: string;
      omega: number;
      branchCurrents: Record<string, { label: string; value: Complex; latex: string }>;
      branchVoltages: Record<string, { label: string; value: Complex; latex: string }>;
    }>;
    totals: Record<string, { label: string; currentLatex: string; voltageLatex: string }>;
  };
}

export interface LaplaceTerm {
  delay: number;
  coeff: number;
  /** 'delta' | 'delta_d1' | 'exp' | 't_exp' | 'exp_cos' | 'exp_sin' | 't_exp_cos' | 't_exp_sin' */
  kind: string;
  alpha: number;
  beta: number;
  power: number;
  isSteadyState: boolean;
}

export interface PoleZero {
  re: number;
  im: number;
  multiplicity: number;
}

export interface LaplaceBranchResult {
  targetLabel: string;
  targetKind: 'voltage' | 'current' | 'node';
  sDomainLatex: string;
  pfeLatex: string;
  timeDomainLatex: string;
  steadyStateLatex: string;
  transientLatex: string;
  hasImpulse: boolean;
  impulseLatex?: string;
  poles: PoleZero[];
  zeros: PoleZero[];
  evalTime: (t: number) => number;
  evalSteady: (t: number) => number;
  evalTransient: (t: number) => number;
}

export interface LaplaceCircuitResult {
  ok: boolean;
  error?: string;
  initialConditions: Array<{
    componentId: string;
    label: string;
    kind: 'inductor' | 'capacitor';
    value: number;
    symbolLatex: string;
    source: 'steady_state' | 'zero' | 'explicit';
  }>;
  operatorModelsLatex: string[];
  /** Computed results keyed by "V:nodeName", "U:compLabel", "I:compLabel" */
  signals: Record<string, LaplaceBranchResult>;
  availableKeys: Array<{ key: string; label: string; group: 'node' | 'voltage' | 'current' }>;
}
