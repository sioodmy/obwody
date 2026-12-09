import type { Complex } from '../complex';

export type SolverMethod =
  | 'auto'
  | 'mpo'
  | 'mnw'
  | 'reduction'
  | 'thevenin'
  | 'superposition'
  | 'laplace';

export type ResolvedSolverMethod = Exclude<SolverMethod, 'auto'>;

export type SolverTarget =
  | { kind: 'branch_current'; componentId: string; direction: 1 | -1 }
  | { kind: 'branch_voltage'; componentId: string; polarity: 1 | -1 }
  | { kind: 'node_voltage'; nodeId: number; nodeName: string }
  | { kind: 'equivalent_z'; nodeA?: number; nodeB?: number }
  | { kind: 'thevenin'; nodeA?: number; nodeB?: number }
  | { kind: 'power'; componentId?: string }
  | { kind: 'all' };

export type StepBranchKind =
  | 'resistor'
  | 'inductor'
  | 'capacitor'
  | 'impedance'
  | 'voltage_source'
  | 'current_source'
  | 'dep_v'
  | 'dep_i'
  | 'short'
  | 'open'
  | 'load'
  | 'switch';

export interface StepDiagramNode {
  id: number;
  label: string;
  isGround?: boolean;
  isTerminalA?: boolean;
  isTerminalB?: boolean;
  potentialBadge?: string;
  /** Optional relative position from original schematic for layout continuity */
  hintX?: number;
  hintY?: number;
}

export interface StepDiagramBranch {
  id: string;
  kind: StepBranchKind;
  label: string;
  /** Value text rendered next to symbol, e.g. "4 Ω", "j4 Ω", "2 − j2 Ω", "10 + j10 V" */
  sublabel?: string;
  fromNode: number;
  toNode: number;
  /** Highlight style for Photomath visual focus */
  highlight?: 'none' | 'changed' | 'target' | 'muted' | 'active_source';
  /** Current arrow label drawn along this branch (e.g. "i_L") */
  currentArrow?: {
    label: string;
    /** +1 = fromNode -> toNode, -1 = toNode -> fromNode */
    dir: 1 | -1;
  };
  /** Optional original component center for layout hints */
  hintX?: number;
  hintY?: number;
}

export interface StepDiagramMeshOverlay {
  label: string;
  branchIds: string[];
  color?: string;
  orientation?: 'cw' | 'ccw';
}

export interface StepDiagram {
  title: string;
  mode: 'dc' | 'phasor' | 'laplace' | 'time';
  nodes: StepDiagramNode[];
  branches: StepDiagramBranch[];
  meshes?: StepDiagramMeshOverlay[];
  caption?: string;
}

export interface SolutionStep {
  id: string;
  index: number;
  /** Short category pill, e.g. "Dane i wskazy", "Redukcja równoległa", "Zamiana źródła", "MPO" */
  badge: string;
  title: string;
  /** Friendly Polish explanation (supports inline $LaTeX$) */
  commentary: string;
  /** Optional exam/intuition tip callout */
  tip?: string;
  /** Primary KaTeX equations for this step */
  equations: string[];
  /** Collapsible Photomath-style intermediate algebra / complex arithmetic */
  detailsLatex?: string[];
  /** Optional simplified / annotated circuit diagram for this step */
  diagram?: StepDiagram;
}

export interface FinalAnswer {
  /** Headline KaTeX expression, e.g. "i_L(t) = 5\\sin(20t - \\frac{\\pi}{4})\\,\\text{A}" */
  primaryLatex: string;
  /** Supporting forms (e.g. rectangular & polar phasor, RMS value, power breakdown) */
  secondaryLatex: string[];
  /** Plain numeric or complex value for automated answer verification */
  complexValue?: Complex;
  realValue?: number;
  unit?: string;
  /** Time-domain waveform evaluator if applicable */
  evalTime?: (t: number) => number;
  /** Optional target symbol for plotting */
  plotTarget?: {
    kind: 'time' | 'phasor';
    title: string;
    series: Array<{ expr: string; label: string; color: string }>;
    xMax: number;
  };
}

export interface SolvedTaskResult {
  ok: boolean;
  error?: string;
  methodRequested: SolverMethod;
  methodUsed: ResolvedSolverMethod;
  methodLabel: string;
  domain: 'dc' | 'ac' | 'multi_freq' | 'laplace';
  omega: number;
  targetSummary: string;
  finalAnswer?: FinalAnswer;
  steps: SolutionStep[];
}
