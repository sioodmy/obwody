export type ComponentKind =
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
  | 'ammeter';

export type SourceKind = 'dc' | 'ac_sin' | 'ac_cos' | 'phasor' | 'time_expr';

export type SwitchSpstMode = 'closed' | 'open' | 'open_at_t0' | 'close_at_t0';
export type SwitchSpdtMode = 'pos1' | 'pos2' | '1_to_2_at_t0' | '2_to_1_at_t0';

export interface SourceConfig {
  kind: SourceKind;
  /** DC value or expression, e.g. "12", "E", "10m" */
  dcExpr: string;
  /** Peak amplitude Um for ac_sin / ac_cos, e.g. "10", "3*sqrt(2)" */
  amplitudeExpr: string;
  /** Angular frequency ω [rad/s], e.g. "2", "1000", "2*pi*3000" */
  omegaExpr: string;
  /** Initial phase φ [rad], e.g. "0", "pi/4", "-75*deg" */
  phaseExpr: string;
  /** Complex RMS phasor expression, e.g. "2 + 2j", "12*exp(-j*7*pi/12)" */
  phasorExpr: string;
  /** Time-domain expression for Laplace/Transient, e.g. "5*exp(-t)*u(t)", "(t-1)*u(t-1)" */
  timeExpr: string;
}

export interface CircuitComponent {
  id: string;
  kind: ComponentKind;
  label: string;
  /** Grid-aligned center coordinate in world pixels */
  x: number;
  y: number;
  /** Rotation in degrees: 0, 90, 180, 270 */
  rotation: 0 | 90 | 180 | 270;
  /** Value expression for R [Ω], L [H], C [F], or gain for controlled sources */
  valueExpr: string;
  /** Optional unit hint */
  unit?: string;
  /** For voltage_source / current_source */
  source?: SourceConfig;
  /** For vcvs, vccs, ccvs, cccs: label or id of controlling component */
  controlRef?: string;
  /** +1 = standard pin0->pin1 current / V(pin0)-V(pin1); -1 = reversed */
  controlPolarity?: 1 | -1;
  /** For switch_spst */
  switchMode?: SwitchSpstMode;
  /** For switch_spdt */
  spdtMode?: SwitchSpdtMode;
  /** For terminal */
  terminalRole?: 'A' | 'B' | 'node';
  /** Optional explicit initial condition override (u_C(0-) for C, i_L(0-) for L) */
  initialExpr?: string;
  /** If true, use explicit initialExpr instead of t<0 steady state */
  useExplicitInitial?: boolean;
  /** Optional dot polarity marker for inductor (0 or 1) */
  dotPin?: 0 | 1;
}

export interface WirePoint {
  x: number;
  y: number;
}

export interface Wire {
  id: string;
  points: WirePoint[];
}

export interface MutualCoupling {
  id: string;
  label: string;
  l1Id: string;
  l2Id: string;
  /** Mutual inductance M [H] expression */
  mExpr: string;
  /** Pin index of dot on L1 (0 or 1) */
  dot1: 0 | 1;
  /** Pin index of dot on L2 (0 or 1) */
  dot2: 0 | 1;
}

export interface CircuitData {
  components: CircuitComponent[];
  wires: Wire[];
  couplings: MutualCoupling[];
  /** Global default angular frequency ω [rad/s] for phasor / AC impedance analysis */
  defaultOmegaExpr: string;
  /** Global Laplace initial condition mode: auto steady-state t<0 or zero initial conditions */
  laplaceInitMode: 'steady_state' | 'zero';
}

export interface PinDef {
  index: number;
  name: string;
  /** Local offset from component center at rotation=0 (in px, multiples of 20) */
  dx: number;
  dy: number;
}

export const GRID_SIZE = 20;

export function getComponentLocalPins(kind: ComponentKind): PinDef[] {
  switch (kind) {
    case 'ground':
      return [{ index: 0, name: 'gnd', dx: 0, dy: -20 }];
    case 'terminal':
      return [{ index: 0, name: 't', dx: -20, dy: 0 }];
    case 'switch_spdt':
      // Common on left (-40, 0), pos1 top-right (40, -20), pos2 bottom-right (40, 20)
      return [
        { index: 0, name: 'c', dx: -40, dy: 0 },
        { index: 1, name: '1', dx: 40, dy: -20 },
        { index: 2, name: '2', dx: 40, dy: 20 },
      ];
    default:
      // Standard 2-terminal element: span 80px (-40 to +40)
      // For sources: pin 0 = tail (- / from), pin 1 = head (+ / to)
      // At rotation=0 (horizontal): arrow points left -> right (pin 0 -> pin 1)
      // At rotation=270 (pointing UP): pin 0 at bottom (0, +40), pin 1 at top (0, -40)
      return [
        { index: 0, name: 'a', dx: -40, dy: 0 },
        { index: 1, name: 'b', dx: 40, dy: 0 },
      ];
  }
}

export function rotateOffset(dx: number, dy: number, rotation: 0 | 90 | 180 | 270): { dx: number; dy: number } {
  switch (rotation) {
    case 0:
      return { dx, dy };
    case 90:
      return { dx: -dy, dy: dx };
    case 180:
      return { dx: -dx, dy: -dy };
    case 270:
      return { dx: dy, dy: -dx };
  }
}

export function getComponentWorldPins(comp: CircuitComponent): Array<{ index: number; name: string; x: number; y: number }> {
  return getComponentLocalPins(comp.kind).map((p) => {
    const r = rotateOffset(p.dx, p.dy, comp.rotation);
    return {
      index: p.index,
      name: p.name,
      x: Math.round(comp.x + r.dx),
      y: Math.round(comp.y + r.dy),
    };
  });
}

export function defaultSourceConfig(kind: SourceKind = 'dc'): SourceConfig {
  return {
    kind,
    dcExpr: '10',
    amplitudeExpr: '10',
    omegaExpr: '2',
    phaseExpr: '0',
    phasorExpr: '10',
    timeExpr: '10*u(t)',
  };
}
