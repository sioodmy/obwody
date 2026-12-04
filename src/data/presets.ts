import { defaultSourceConfig, type CircuitComponent, type Wire } from '../types/circuit';
import { solutions } from './solutions';
import type { AnalysisTab, MathBlock, PlotBlock, WorkspaceDocument } from '../types/canvas';

export interface PresetEntry {
  id: string;
  analysisTab?: AnalysisTab;
  title: string;
  subtitle: string;
  doc: WorkspaceDocument;
}

function w(id: string, pts: Array<[number, number]>): Wire {
  return { id, points: pts.map(([x, y]) => ({ x, y })) };
}

function r(id: string, label: string, x: number, y: number, rotation: 0 | 90 | 180 | 270, valueExpr: string): CircuitComponent {
  return { id, kind: 'resistor', label, x, y, rotation, valueExpr };
}
function ind(id: string, label: string, x: number, y: number, rotation: 0 | 90 | 180 | 270, valueExpr: string, extra: Partial<CircuitComponent> = {}): CircuitComponent {
  return { id, kind: 'inductor', label, x, y, rotation, valueExpr, ...extra };
}
function cap(id: string, label: string, x: number, y: number, rotation: 0 | 90 | 180 | 270, valueExpr: string, extra: Partial<CircuitComponent> = {}): CircuitComponent {
  return { id, kind: 'capacitor', label, x, y, rotation, valueExpr, ...extra };
}
function gnd(id: string, x: number, y: number): CircuitComponent {
  return { id, kind: 'ground', label: 'GND', x, y: y + 20, rotation: 0, valueExpr: '' };
}
function term(id: string, label: string, x: number, y: number, role: 'A' | 'B' | 'node', side: 'left' | 'right' = 'left'): CircuitComponent {
  return {
    id,
    kind: 'terminal',
    label,
    x: side === 'left' ? x - 20 : x + 20,
    y,
    rotation: side === 'left' ? 180 : 0,
    valueExpr: '',
    terminalRole: role,
  };
}


export function openExample(preset: PresetEntry): WorkspaceDocument {
  const { doc } = preset;
  const solution = doc.noteBlocks.find(block => block.format === 'solution');
  if (!solution || typeof window === 'undefined') return doc;
  const zoom = Math.min(doc.viewport.zoom, (window.innerWidth - 32) / solution.width);
  if (zoom === doc.viewport.zoom) return doc;
  return { ...doc, viewport: { ...doc.viewport, zoom, x: 16 - solution.x * zoom } };
}

interface Example {
  id: keyof typeof solutions;
  analysisTab?: AnalysisTab;
  circuit: WorkspaceDocument['circuit'];
  calculations?: Array<string | Pick<MathBlock, 'expr' | 'slider'>>;
  plots?: Omit<PlotBlock, 'x' | 'y'>[];
}

function example({ id, analysisTab, circuit, calculations = [], plots = [] }: Example): PresetEntry {
  const { title, question, working } = solutions[id];
  // The solution occupies its own column. Stack editable calculations and graphs under the circuit.
  let y = Math.max(
    100,
    ...circuit.components.map(component => component.y + 100),
    ...circuit.wires.flatMap(wire => wire.points.map(point => point.y + 60)),
  );
  const mathBlocks = calculations.map((item, index) => {
    const block = { id: `m${index + 1}`, x: 80, y, ...(typeof item === 'string' ? { expr: item } : item) };
    y += block.slider || block.expr.includes('ilaplace') ? 110 : 84;
    return block;
  });
  const plotBlocks = plots.map(plot => {
    const positioned = { ...plot, x: 80, y };
    y += plot.height + 28;
    return positioned;
  });
  return {
    id, title, subtitle: question, analysisTab,
    doc: {
      id, title, circuit, mathBlocks, plotBlocks,
      viewport: { x: 448, y: 0, zoom: 0.88 },
      noteBlocks: [{
        id: 'solution', x: -480, y: 86, width: 530, fontSize: 'md', format: 'solution',
        text: [title, question, working.trim()].join('\n'),
      }],
    },
  };
}

export const PRESETS: PresetEntry[] = [
  example({
    id: 'rlc-sinus',
    circuit: {
      defaultOmegaExpr: 'w',
      laplaceInitMode: 'steady_state',
      couplings: [],
      components: [
        {
          id: 'e1',
          kind: 'voltage_source',
          label: 'e',
          x: 100,
          y: 220,
          rotation: 270, // pin0=(100,260) bottom, pin1=(100,180) top
          valueExpr: '',
          source: { ...defaultSourceConfig('ac_sin'), amplitudeExpr: '10*sqrt(2)', omegaExpr: 'w', phaseExpr: '0' },
        },
        r('r1', 'R1', 200, 140, 0, 'R1'), // (160,140) -- (240,140)
        ind('l1', 'L', 300, 140, 0, 'L'), // (260,140) -- (340,140)
        r('r2', 'R2', 380, 220, 90, '4'), // (380,180) -- (380,260)
        cap('c1', 'C', 480, 220, 90, 'C'), // (480,180) -- (480,260)
        term('tA', 'A', 380, 140, 'A', 'right'),
        gnd('g1', 100, 300),
      ],
      wires: [
        w('w1', [[100, 180], [100, 140], [160, 140]]),
        w('w2', [[240, 140], [260, 140]]),
        w('w3', [[340, 140], [380, 140], [480, 140], [480, 180]]),
        w('w4', [[380, 140], [380, 180]]),
        w('w5', [[100, 260], [100, 300], [380, 300], [480, 300], [480, 260]]),
        w('w6', [[380, 260], [380, 300]]),
      ],
    },
    calculations: [
      { expr: 'w := 2', slider: { enabled: true, min: 0.2, max: 10, step: 0.1 } },
      { expr: 'R1 := 2 Ω', slider: { enabled: true, min: 0.5, max: 20, step: 0.5 } },
      { expr: 'L := 1 H' },
      { expr: 'C := 0.25 F' },
      { expr: 'Z_we := R1 + j*w*L + (4 // (1/(j*w*C)))' },
      { expr: 'U_C := U(C)' },
      { expr: 'I_L := I(L)' },
      { expr: 'power(U(R2), I(R2))' },
    ],
    plots: [
      {
        id: 'p1',
        width: 420,
        height: 220,
        title: 'Przebiegi czasowe u(t), i(t)',
        kind: 'time',
        xMin: 0,
        xMax: 6.28,
        series: [
          { id: 's1', expr: 'u(C)', label: 'u_C(t)', color: '#1d4ed8' },
          { id: 's2', expr: 'i(L)', label: 'i_L(t)', color: '#b91c1c' },
        ],
      },
      {
        id: 'p2',
        width: 280,
        height: 230,
        title: 'Wykres wskazowy',
        kind: 'phasor',
        xMin: -10,
        xMax: 10,
        series: [
          { id: 's3', expr: 'U(R1)', label: 'U_R1', color: '#1d4ed8' },
          { id: 's4', expr: 'U(L)', label: 'U_L', color: '#0f766e' },
          { id: 's5', expr: 'U(C)', label: 'U_C', color: '#b45309' },
          { id: 's6', expr: 'I(L)', label: 'I_L', color: '#b91c1c' },
        ],
      },
    ],
  }),
  {
    id: 'blank',
    title: 'Pusty arkusz',
    subtitle: 'Czysty canvas — buduj obwody i pisz obliczenia od zera',
    doc: {
      id: 'blank',
      title: 'Nowy arkusz',
      viewport: { x: 0, y: 0, zoom: 1 },
      circuit: {
        components: [],
        wires: [],
        couplings: [],
        defaultOmegaExpr: '1',
        laplaceInitMode: 'steady_state',
      },
      mathBlocks: [],
      plotBlocks: [],
      noteBlocks: [],
    },
  },
  example({
    id: 'siec-rezystorow',
    analysisTab: 'twoport',
    circuit: {
      defaultOmegaExpr: '0',
      laplaceInitMode: 'steady_state',
      couplings: [],
      components: [
        term('tA', 'A', 120, 140, 'A', 'left'),
        term('tB', 'B', 120, 300, 'B', 'left'),
        r('r1', 'R1', 180, 140, 0, 'R'),
        r('r2', 'R2', 180, 300, 0, 'R'),
        r('r3', 'R3', 260, 220, 90, 'R'),
        r('r4', 'R4', 320, 140, 0, 'R'),
        r('r5', 'R5', 380, 220, 90, '2*R'),
        r('r6', 'R6', 460, 220, 90, '2*R'),
      ],
      wires: [
        w('w1', [[120, 140], [140, 140]]),
        w('w2', [[120, 300], [140, 300]]),
        w('w3', [[220, 140], [260, 140], [280, 140]]),
        w('w4', [[260, 140], [260, 180]]),
        w('w5', [[220, 300], [260, 300], [380, 300], [460, 300]]),
        w('w6', [[260, 260], [260, 300]]),
        w('w7', [[360, 140], [380, 140], [460, 140], [460, 180]]),
        w('w8', [[380, 140], [380, 180]]),
        w('w9', [[380, 260], [380, 300]]),
        w('w10', [[460, 260], [460, 300]]),
      ],
    },
    calculations: [
      'R := 15 Ω',
      'R_56 := (2*R) // (2*R)',
      'R_we := 2*R + (R // (R + R_56))',
      'Z_AB',
    ],
  }),
  example({
    id: 'mostek',
    analysisTab: 'twoport',
    circuit: {
      defaultOmegaExpr: '0',
      laplaceInitMode: 'steady_state',
      couplings: [],
      components: [
        term('tA', 'A', 260, 120, 'A', 'right'),
        term('tB', 'B', 260, 280, 'B', 'right'),
        r('r1', 'R1', 140, 200, 90, '3'),
        r('r4', 'R4', 380, 200, 90, '6'),
        r('r2', 'R2', 200, 280, 0, '3'),
        r('r3', 'R3', 320, 280, 0, '2'),
        { id: 'sw', kind: 'switch_spst', label: 'w', x: 260, y: 360, rotation: 0, valueExpr: '', switchMode: 'open' },
      ],
      wires: [
        w('w1', [[140, 160], [140, 120], [260, 120], [380, 120], [380, 160]]),
        w('w2', [[140, 240], [140, 280], [160, 280]]),
        w('w3', [[240, 280], [260, 280], [280, 280]]),
        w('w4', [[360, 280], [380, 280], [380, 240]]),
        w('w5', [[140, 280], [140, 360], [220, 360]]),
        w('w6', [[300, 360], [380, 360], [380, 280]]),
      ],
    },
    calculations: [
      'R_otw := (3 Ω + 3 Ω) // (6 Ω + 2 Ω)',
      'R_zw := (3 Ω // 6 Ω) + (3 Ω // 2 Ω)',
      'Z_AB',
    ],
  }),
  example({
    id: 'zamiana-zrodel',
    circuit: {
      defaultOmegaExpr: '0',
      laplaceInitMode: 'steady_state',
      couplings: [],
      components: [
        { id: 'j1', kind: 'current_source', label: 'J', x: 120, y: 220, rotation: 270, valueExpr: '', source: { ...defaultSourceConfig('dc'), dcExpr: '12m' } },
        r('r1', 'R1', 220, 220, 90, '2k'),
        { id: 'e1', kind: 'voltage_source', label: 'E1', x: 300, y: 140, rotation: 180, valueExpr: '', source: { ...defaultSourceConfig('dc'), dcExpr: '6' } },
        r('r2', 'R2', 400, 140, 0, '4k'),
        r('r3', 'R3', 480, 220, 90, '6k'),
        r('r4', 'R4', 560, 140, 0, '3k'),
        { id: 'e2', kind: 'voltage_source', label: 'E2', x: 640, y: 220, rotation: 270, valueExpr: '', source: { ...defaultSourceConfig('dc'), dcExpr: '9' } },
        gnd('g1', 480, 300),
      ],
      wires: [
        w('w1', [[120, 180], [120, 140], [220, 140], [260, 140]]),
        w('w2', [[220, 140], [220, 180]]),
        w('w3', [[340, 140], [360, 140]]),
        w('w4', [[440, 140], [480, 140], [520, 140]]),
        w('w5', [[480, 140], [480, 180]]),
        w('w6', [[600, 140], [640, 140], [640, 180]]),
        w('w7', [[120, 260], [120, 300], [220, 300], [480, 300], [640, 300], [640, 260]]),
        w('w8', [[220, 260], [220, 300]]),
        w('w9', [[480, 260], [480, 300]]),
      ],
    },
    calculations: [
      'E_z := 12 mA * 2 kΩ - 6 V',
      'U_x := (E_z / (6 kΩ) + 9 V / (3 kΩ)) * (6 kΩ // 6 kΩ // 3 kΩ)',
      'I_obl := U_x / (6 kΩ)',
      'I(R3)',
    ],
  }),
  example({
    id: 'wskazy',
    circuit: { components: [], wires: [], couplings: [], defaultOmegaExpr: '100', laplaceInitMode: 'steady_state' },
    calculations: [
      'U_a := rms_sin(6*sqrt(2), 0)',
      'U_b := rms_cos(8*sqrt(2), 0)',
      'U_sum := U_a + U_b',
      'u_sum := toTime(U_sum, 100)',
    ],
    plots: [
      {
        id: 'p1',
        width: 310,
        height: 280,
        title: 'Wskazy na płaszczyźnie Gaussa',
        kind: 'phasor',
        xMin: -15,
        xMax: 15,
        series: [
          { id: 's1', expr: 'U_a', label: 'U_a', color: '#1d4ed8' },
          { id: 's2', expr: 'U_sum', label: 'U_sum', color: '#0f766e' },
        ],
      },
      {
        id: 'p2',
        width: 340,
        height: 210,
        title: 'Przebieg u_sum(t) = 10√2 sin(100t + φ)',
        kind: 'time',
        xMin: 0,
        xMax: 0.12,
        series: [{ id: 's4', expr: 'u_sum(t)', label: 'u_sum(t)', color: '#1d4ed8' }],
      },
    ],
  }),
  example({
    id: 'harmoniczne',
    circuit: {
      defaultOmegaExpr: '1',
      laplaceInitMode: 'steady_state',
      couplings: [],
      components: [
        { id: 'e1', kind: 'voltage_source', label: 'e1', x: 140, y: 260, rotation: 270, valueExpr: '', source: { ...defaultSourceConfig('ac_sin'), amplitudeExpr: '6*sqrt(2)', omegaExpr: '1', phaseExpr: '0' } },
        cap('c1', 'C', 220, 200, 0, '1'),
        r('r1', 'R', 300, 260, 90, '2/3'),
        ind('l1', 'L', 380, 200, 0, '1'),
        { id: 'e2', kind: 'voltage_source', label: 'e2', x: 460, y: 260, rotation: 270, valueExpr: '', source: { ...defaultSourceConfig('ac_sin'), amplitudeExpr: '6', omegaExpr: '2', phaseExpr: 'pi/4' } },
        { id: 'iz', kind: 'current_source', label: 'iz', x: 300, y: 120, rotation: 0, valueExpr: '', source: { ...defaultSourceConfig('ac_sin'), amplitudeExpr: '5*sqrt(2)', omegaExpr: '3', phaseExpr: '0' } },
        gnd('g1', 300, 340),
      ],
      wires: [
        w('w1', [[140, 220], [140, 200], [180, 200]]),
        w('w2', [[140, 200], [140, 120], [260, 120]]),
        w('w3', [[260, 200], [300, 200], [340, 200]]),
        w('w4', [[300, 200], [300, 220]]),
        w('w5', [[420, 200], [460, 200], [460, 220]]),
        w('w6', [[340, 120], [460, 120], [460, 200]]),
        w('w7', [[140, 300], [140, 340], [300, 340], [460, 340], [460, 300]]),
        w('w8', [[300, 300], [300, 340]]),
      ],
    },
    calculations: [
      'u_exact(t) := sqrt(2)*(4*cos(t) - cos(2*t))',
    ],
    plots: [
      {
        id: 'p1',
        width: 400,
        height: 230,
        title: 'Napięcie u(t) na rezystorze R (wieloczęstotliwościowe)',
        kind: 'time',
        xMin: 0,
        xMax: 12.56,
        series: [
          { id: 's1', expr: 'u(R)', label: 'u(R) symulacja', color: '#1d4ed8' },
          { id: 's2', expr: 'u_exact(t)', label: 'wzór odp.', color: '#0f766e' },
        ],
      },
    ],
  }),
  example({
    id: 'dopasowanie',
    analysisTab: 'twoport',
    circuit: {
      defaultOmegaExpr: '2',
      laplaceInitMode: 'steady_state',
      couplings: [],
      components: [
        { id: 'e1', kind: 'voltage_source', label: 'e', x: 120, y: 240, rotation: 270, valueExpr: '', source: { ...defaultSourceConfig('ac_sin'), amplitudeExpr: '8', omegaExpr: '2', phaseExpr: 'pi/4' } },
        r('r1', 'R1', 200, 160, 0, '1'),
        // C oriented pin0=right (340,160), pin1=left (260,160) so the controlling current points left.
        cap('c1', 'C', 300, 160, 180, '1/2'),
        r('r2', 'R2', 380, 240, 90, '4'),
        ind('l1', 'L', 460, 240, 90, '2'),
        { id: 'jd', kind: 'cccs', label: 'β·i', x: 540, y: 240, rotation: 90, valueExpr: '1/2', controlRef: 'C', controlPolarity: 1 },
        term('tA', 'A', 620, 160, 'A', 'right'),
        term('tB', 'B', 620, 320, 'B', 'right'),
        gnd('g1', 120, 320),
      ],
      wires: [
        w('w1', [[120, 200], [120, 160], [160, 160]]),
        w('w2', [[240, 160], [260, 160]]),
        w('w3', [[340, 160], [380, 160], [460, 160], [540, 160], [620, 160]]),
        w('w4', [[380, 160], [380, 200]]),
        w('w5', [[460, 160], [460, 200]]),
        w('w6', [[540, 160], [540, 200]]),
        w('w7', [[120, 280], [120, 320], [380, 320], [460, 320], [540, 320], [620, 320]]),
        w('w8', [[380, 280], [380, 320]]),
        w('w9', [[460, 280], [460, 320]]),
        w('w10', [[540, 280], [540, 320]]),
      ],
    },
    calculations: [
      'E_g',
      'Z_g',
      'P_max',
    ],
  }),
  example({
    id: 'oczka',
    analysisTab: 'methods',
    circuit: {
      defaultOmegaExpr: '0',
      laplaceInitMode: 'steady_state',
      couplings: [],
      components: [
        { id: 'e1', kind: 'voltage_source', label: 'E1', x: 120, y: 220, rotation: 270, valueExpr: '', source: { ...defaultSourceConfig('dc'), dcExpr: '19' } },
        r('r1', 'R1', 220, 140, 0, '2'),
        r('r2', 'R2', 320, 220, 90, '1'),
        r('r3', 'R3', 420, 140, 0, '1'),
        { id: 'e3', kind: 'voltage_source', label: 'E3', x: 520, y: 220, rotation: 270, valueExpr: '', source: { ...defaultSourceConfig('dc'), dcExpr: '3' } },
        gnd('g1', 320, 300),
      ],
      wires: [
        w('w1', [[120, 180], [120, 140], [180, 140]]),
        w('w2', [[260, 140], [320, 140], [380, 140]]),
        w('w3', [[320, 140], [320, 180]]),
        w('w4', [[460, 140], [520, 140], [520, 180]]),
        w('w5', [[120, 260], [120, 300], [320, 300], [520, 300], [520, 260]]),
        w('w6', [[320, 260], [320, 300]]),
      ],
    },
    calculations: [
      'I_a := (2*19 - 3)/5',
      'I_b := 3*I_a - 19',
      'I_s := I_a - I_b',
      'I(R2)',
    ],
  }),
  example({
    id: 'wezly-ac',
    analysisTab: 'methods',
    circuit: {
      defaultOmegaExpr: '1',
      laplaceInitMode: 'steady_state',
      couplings: [],
      components: [
        { id: 'e1', kind: 'voltage_source', label: 'e', x: 120, y: 260, rotation: 270, valueExpr: '', source: { ...defaultSourceConfig('ac_sin'), amplitudeExpr: '4*sqrt(2)', omegaExpr: '1', phaseExpr: '0' } },
        cap('c1', 'C', 200, 200, 0, '1'),
        r('r2', 'R2', 280, 260, 90, '1'),
        r('r1', 'R1', 300, 120, 0, '1'),
        ind('l1', 'L', 360, 200, 0, '2'),
        { id: 'iz', kind: 'current_source', label: 'iz', x: 460, y: 260, rotation: 270, valueExpr: '', source: { ...defaultSourceConfig('ac_sin'), amplitudeExpr: '2*sqrt(2)', omegaExpr: '1', phaseExpr: '0' } },
        gnd('g1', 280, 340),
      ],
      wires: [
        w('w1', [[120, 220], [120, 200], [160, 200]]),
        w('w2', [[120, 200], [120, 120], [260, 120]]),
        w('w3', [[240, 200], [280, 200], [320, 200]]),
        w('w4', [[280, 200], [280, 220]]),
        w('w5', [[340, 120], [460, 120], [460, 200], [460, 220]]),
        w('w6', [[400, 200], [460, 200]]),
        w('w7', [[120, 300], [120, 340], [280, 340], [460, 340], [460, 300]]),
        w('w8', [[280, 300], [280, 340]]),
      ],
    },
    calculations: [
      'U_R2 := U(R2)',
      'u_R2 := toTime(U_R2, 1)',
    ],
    plots: [
      {
        id: 'p1',
        width: 380,
        height: 210,
        title: 'Przebieg napięcia u(t) na R2',
        kind: 'time',
        xMin: 0,
        xMax: 12.56,
        series: [{ id: 's1', expr: 'u(R2)', label: 'u(t)', color: '#1d4ed8' }],
      },
    ],
  }),
  example({
    id: 'opoznienie',
    circuit: { components: [], wires: [], couplings: [], defaultOmegaExpr: '1', laplaceInitMode: 'zero' },
    calculations: [
      'h := ilaplace(6/((s+1)*(s+4)))',
      'f := ilaplace(6*exp(-2*s)/((s+1)*(s+4)))',
    ],
    plots: [
      { id: 'p1', width: 440, height: 220, title: 'Odpowiedź przed i po opóźnieniu',
        kind: 'time', xMin: 0, xMax: 8, series: [
          { id: 's1', expr: 'h(t)', label: 'h(t)', color: '#0f766e' },
          { id: 's2', expr: 'f(t)', label: 'f(t)', color: '#1d4ed8' },
        ] },
    ],
  }),
  example({
    id: 'skok-rlc',
    analysisTab: 'laplace',
    circuit: {
      defaultOmegaExpr: '1',
      laplaceInitMode: 'zero',
      couplings: [],
      components: [
        { id: 'e1', kind: 'voltage_source', label: 'E', x: 120, y: 240, rotation: 270, valueExpr: '', source: { ...defaultSourceConfig('dc'), dcExpr: '6' } },
        r('r1', 'R1', 200, 160, 0, '1'),
        { id: 'k1', kind: 'switch_spst', label: 'K', x: 300, y: 160, rotation: 0, valueExpr: '', switchMode: 'close_at_t0' },
        r('r2', 'R2', 380, 200, 90, '1'),
        cap('c1', 'C', 380, 280, 90, '1'),
        ind('l1', 'L', 480, 240, 90, '1'),
        gnd('g1', 120, 320),
      ],
      wires: [
        w('w1', [[120, 200], [120, 160], [160, 160]]),
        w('w2', [[240, 160], [260, 160]]),
        w('w3', [[340, 160], [380, 160], [480, 160], [480, 200]]),
        w('w4', [[120, 280], [120, 320], [380, 320], [480, 320], [480, 280]]),
      ],
    },
    plots: [
      {
        id: 'p1',
        width: 390,
        height: 220,
        title: 'Odpowiedź przejściowa u_L(t) dla t ≥ 0',
        kind: 'time',
        xMin: 0,
        xMax: 12,
        showDecomposition: true,
        series: [{ id: 's1', expr: 'laplace_U(L)', label: 'u(t)', color: '#1d4ed8' }],
      },
      {
        id: 'p2',
        width: 280,
        height: 220,
        title: 'Zera (○) i bieguny (×) U_L(s)',
        kind: 'polezero',
        xMin: -2,
        xMax: 1,
        series: [{ id: 's2', expr: 'laplace_U(L)', label: 'U_L(s)', color: '#1d4ed8' }],
      },
    ],
  }),
  example({
    id: 'komutacja',
    analysisTab: 'laplace',
    circuit: {
      defaultOmegaExpr: '1',
      laplaceInitMode: 'steady_state',
      couplings: [],
      components: [
        r('r1', 'R1', 120, 260, 90, '1'),
        r('r2', 'R2', 240, 160, 90, '2'),
        ind('l1', 'L', 240, 240, 90, '1'),
        // SPDT rotated 90 deg: pin0 (common) at (240, 280), pin1 (pos1) at (260, 360), pin2 (pos2) at (220, 360)
        { id: 'k1', kind: 'switch_spdt', label: 'K', x: 240, y: 320, rotation: 90, valueExpr: '', spdtMode: '1_to_2_at_t0' },
        { id: 'e_exp', kind: 'voltage_source', label: 'e', x: 200, y: 420, rotation: 270, valueExpr: '', source: { ...defaultSourceConfig('time_expr'), timeExpr: '4*exp(-t)*1(t)' } },
        { id: 'e_dc', kind: 'voltage_source', label: 'E', x: 300, y: 420, rotation: 270, valueExpr: '', source: { ...defaultSourceConfig('dc'), dcExpr: '9' } },
        cap('c1', 'C', 420, 260, 90, '1'),
        gnd('g1', 120, 480),
      ],
      wires: [
        w('w1', [[120, 220], [120, 100], [240, 100], [420, 100], [420, 220]]),
        w('w2', [[240, 100], [240, 120]]),
        w('w3', [[260, 360], [300, 360], [300, 380]]),
        w('w4', [[220, 360], [200, 360], [200, 380]]),
        w('w5', [[120, 300], [120, 480], [200, 480], [300, 480], [420, 480], [420, 300]]),
        w('w6', [[200, 460], [200, 480]]),
        w('w7', [[300, 460], [300, 480]]),
      ],
    },
    plots: [
      {
        id: 'p1',
        width: 400,
        height: 240,
        title: 'Napięcie u_C(t) dla t ≥ 0',
        kind: 'time',
        xMin: 0,
        xMax: 10,
        series: [
          { id: 's1', expr: 'laplace_U(C)', label: 'u_C(t)', color: '#1d4ed8' },
          { id: 's2', expr: 'laplace_I(L)', label: 'i_L(t)', color: '#b91c1c' },
        ],
      },
    ],
  }),
  example({
    id: 'impuls-cewek',
    analysisTab: 'laplace',
    circuit: {
      defaultOmegaExpr: '0',
      laplaceInitMode: 'steady_state',
      couplings: [],
      components: [
        { id: 'e1', kind: 'voltage_source', label: 'e', x: 120, y: 240, rotation: 270, valueExpr: '', source: { ...defaultSourceConfig('dc'), dcExpr: '12' } },
        { id: 'k1', kind: 'switch_spst', label: 'K', x: 200, y: 160, rotation: 0, valueExpr: '', switchMode: 'open_at_t0' },
        ind('l1', 'L1', 320, 160, 0, '1'),
        r('r1', 'R1', 420, 160, 0, '3'),
        ind('l2', 'L2', 320, 240, 0, '2'),
        r('r2', 'R2', 420, 240, 0, '4'),
        term('tA', 'A', 260, 100, 'A', 'right'),
        gnd('g1', 120, 320),
      ],
      wires: [
        w('w1', [[120, 200], [120, 160], [160, 160]]),
        w('w2', [[240, 160], [260, 160], [280, 160]]),
        w('wa', [[260, 100], [260, 160]]),
        w('w3', [[260, 160], [260, 240], [280, 240]]),
        w('w4', [[360, 160], [380, 160]]),
        w('w5', [[360, 240], [380, 240]]),
        w('w6', [[460, 160], [500, 160], [500, 240], [500, 320], [120, 320], [120, 280]]),
        w('w7', [[460, 240], [500, 240]]),
      ],
    },
  }),
  example({
    id: 'impuls-rc',
    analysisTab: 'laplace',
    circuit: {
      defaultOmegaExpr: '1',
      laplaceInitMode: 'zero',
      couplings: [],
      components: [
        { id: 'e1', kind: 'voltage_source', label: 'e', x: 140, y: 220, rotation: 270, valueExpr: '', source: { ...defaultSourceConfig('time_expr'), timeExpr: 'E*(1(t) - 1(t - T))' } },
        r('r1', 'R', 240, 140, 0, 'R'),
        cap('c1', 'C', 340, 220, 90, 'C', { useExplicitInitial: true, initialExpr: 'U0' }),
        gnd('g1', 140, 300),
      ],
      wires: [
        w('w1', [[140, 180], [140, 140], [200, 140]]),
        w('w2', [[280, 140], [340, 140], [340, 180]]),
        w('w3', [[140, 260], [140, 300], [340, 300], [340, 260]]),
      ],
    },
    calculations: [
      { expr: 'E := 12', slider: { enabled: true, min: 1, max: 24, step: 1 } },
      { expr: 'T := 4', slider: { enabled: true, min: 0.2, max: 6, step: 0.2 } },
      { expr: 'U0 := 2', slider: { enabled: true, min: -10, max: 15, step: 0.5 } },
      'R := 2',
      'C := 1',
    ],
    plots: [
      {
        id: 'p1',
        width: 420,
        height: 250,
        title: 'Odpowiedź układu RC na impuls prostokątny',
        kind: 'time',
        xMin: 0,
        xMax: 8,
        series: [
          { id: 's1', expr: 'laplace_U(C)', label: 'u_C(t)', color: '#1d4ed8' },
          { id: 's2', expr: 'E*(1(t) - 1(t - T))', label: 'e(t)', color: '#9c978d' },
        ],
      },
    ],
  }),
];
