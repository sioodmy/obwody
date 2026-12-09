import type { CircuitData } from './circuit';

export type ToolMode =
  | 'select'
  | 'pan'
  | 'wire'
  | 'resistor'
  | 'inductor'
  | 'capacitor'
  | 'voltage_source'
  | 'current_source'
  | 'vcvs'
  | 'vccs'
  | 'ccvs'
  | 'cccs'
  | 'switch_spst'
  | 'switch_spdt'
  | 'ground'
  | 'terminal'
  | 'voltmeter'
  | 'ammeter'
  | 'math'
  | 'plot'
  | 'note';

export type AnalysisTab = 'solver' | 'sim' | 'twoport' | 'methods' | 'laplace';

export interface MathBlock {
  id: string;
  x: number;
  y: number;
  /** Raw user expression, e.g. "R1 := 100 Ω", "ilaplace((2*s+3)/(s^2+s+2))" */
  expr: string;
  /** Optional pinned text comment attached directly to this math block (supports inline $LaTeX$) */
  comment?: string;
  /** Optional interactive slider bounds for numeric assignments */
  slider?: {
    enabled: boolean;
    min: number;
    max: number;
    step: number;
  };
  /** Display preference for complex results */
  complexFormat?: 'both' | 'rect' | 'polar';
}

export type PlotKind = 'time' | 'phasor' | 'bode' | 'polezero';

export interface PlotSeriesConfig {
  id: string;
  /** Math expression in t (or ω for bode), OR circuit probe like "u(R2)", "i(L1)", "V(A)", "p(R2)" */
  expr: string;
  label?: string;
  color: string;
}

export interface PlotBlock {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  title: string;
  kind: PlotKind;
  series: PlotSeriesConfig[];
  /** Domain range [min, max] for t (time) or ω (bode) */
  xMin: number;
  xMax: number;
  /** For Bode plot: log frequency scale */
  logX?: boolean;
  /** For Laplace time plot: overlay steady-state & transient components */
  showDecomposition?: boolean;
}

export interface NoteBlock {
  id: string;
  x: number;
  y: number;
  width: number;
  text: string;
  format?: 'solution';
  fontSize?: 'sm' | 'md' | 'lg';
}

export interface Viewport {
  x: number;
  y: number;
  zoom: number;
}

export interface WorkspaceDocument {
  id: string;
  title: string;
  circuit: CircuitData;
  mathBlocks: MathBlock[];
  plotBlocks: PlotBlock[];
  noteBlocks: NoteBlock[];
  viewport: Viewport;
}
