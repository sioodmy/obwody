import { defaultSourceConfig, type CircuitComponent, type Wire } from '../types/circuit';
import type { AnalysisTab, MathBlock, NoteBlock, PlotBlock, WorkspaceDocument } from '../types/canvas';

export type PresetCategory = 'dc' | 'ac' | 'methods' | 'twoport' | 'laplace';

export interface PresetEntry {
  id: string;
  analysisTab?: AnalysisTab;
  title: string;
  subtitle: string;
  category: PresetCategory;
  categories: PresetCategory[];
  badge: string;
  features: string[];
  featured?: boolean;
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

/**
 * Compute a clean initial viewport when opening an example so both desktop and mobile
 * immediately frame the task card, schematic, live math blocks, and plots.
 */
export function openExample(preset: PresetEntry): WorkspaceDocument {
  const { doc } = preset;
  if (typeof window === 'undefined' || preset.id === 'blank') return doc;

  const vw = window.innerWidth;
  if (vw < 760) {
    // Mobile: fit the primary left column cleanly
    const zoom = Math.min(0.82, Math.max(0.45, (vw - 24) / 560));
    return { ...doc, viewport: { x: 14 - 40 * zoom, y: 20, zoom } };
  }
  if (vw < 1260) {
    // Laptop / split pane: fit two-column worksheet comfortably
    const zoom = Math.min(doc.viewport.zoom, Math.max(0.58, (vw - 140) / 1180));
    return { ...doc, viewport: { ...doc.viewport, zoom, x: Math.max(18, 28 - 30 * zoom) } };
  }
  return doc;
}

type CalcStep =
  | { section: string }
  | {
      expr: string;
      comment?: string;
      slider?: MathBlock['slider'];
      complexFormat?: MathBlock['complexFormat'];
      /** Place on the same row as the previous compact slider block (2-column slider grid) */
      inlinePair?: boolean;
    };

interface ExampleSpec {
  id: string;
  title: string;
  question: string;
  category: PresetCategory;
  categories: PresetCategory[];
  badge: string;
  features: string[];
  featured?: boolean;
  analysisTab?: AnalysisTab;
  circuit: WorkspaceDocument['circuit'];
  steps: CalcStep[];
  plots?: Omit<PlotBlock, 'x' | 'y'>[];
  /** Arrange plots in 2-column grid underneath the schematic when true */
  plotGrid?: boolean;
}

function estimateStepHeight(step: Extract<CalcStep, { expr: string }>): number {
  const expr = step.expr;
  const lower = expr.toLowerCase();
  let h = 44;

  if (step.comment) {
    const lines = Math.max(1, Math.ceil(step.comment.length / 54));
    h += lines * 17 + 12;
  }
  if (step.slider?.enabled) {
    h += 34;
  }
  if (lower.includes('ilaplace')) {
    h += 88;
  } else if (lower.includes('cramer')) {
    h += 96;
  } else if (lower.includes('power(')) {
    h += 28;
  } else if (lower.includes('formula(') && (expr.includes('/') || expr.includes('//'))) {
    h += 28;
  } else if (lower.includes('abcd_') || expr.includes(';')) {
    const rows = Math.max(2, (expr.match(/;/g)?.length ?? 1) + 1);
    h += rows * 26 + 22;
  } else if (/\b(A_T|inv|adj)\b/.test(expr) && !lower.includes('det(') && !lower.includes('subs(')) {
    h += 54;
  } else if (
    expr.includes('j') ||
    expr.includes('∠') ||
    /\b(U|I|Z|V)\(/.test(expr) ||
    /\b(Z_we|Z_AB|Z_g|E_g|Z_s|Y_p|Y_g|I_N|Z_o|U_C|I_L|U_sum|U_1|U_2|U_R2|I_m|I_1|I_2|U_wy_obl|Z_L|Z_C)\b/.test(expr)
  ) {
    // Likely produces a secondary polar/fraction line
    h += 24;
  }

  return h + 14;
}

function example(spec: ExampleSpec): PresetEntry {
  const {
    id,
    title,
    question,
    category,
    categories,
    badge,
    features,
    featured,
    analysisTab,
    circuit,
    steps,
    plots = [],
    plotGrid = false,
  } = spec;

  const hasCircuit = circuit.components.length > 0;

  let minCircuitX = 80;
  let maxCircuitX = 520;
  let minCircuitY = 120;
  let maxCircuitY = 320;
  if (hasCircuit) {
    const xs = [
      ...circuit.components.map((c) => c.x),
      ...circuit.wires.flatMap((wr) => wr.points.map((p) => p.x)),
    ];
    const ys = [
      ...circuit.components.map((c) => c.y),
      ...circuit.wires.flatMap((wr) => wr.points.map((p) => p.y)),
    ];
    minCircuitX = Math.min(...xs) - 40;
    maxCircuitX = Math.max(...xs) + 50;
    minCircuitY = Math.min(...ys) - 30;
    maxCircuitY = Math.max(...ys) + 45;
  }

  const headerX = hasCircuit ? Math.max(40, minCircuitX) : 60;
  const headerY = hasCircuit ? Math.min(-24, minCircuitY - 120) : 28;
  const mathColX = hasCircuit ? Math.max(600, maxCircuitX + 86) : 60;

  const noteBlocks: NoteBlock[] = [
    {
      id: 'task',
      x: headerX,
      y: headerY,
      width: hasCircuit ? Math.max(460, maxCircuitX - headerX + 40) : 490,
      fontSize: 'md',
      format: 'solution',
      text: `${title}\n${question}`,
    },
  ];

  const mathBlocks: MathBlock[] = [];
  let curY = hasCircuit ? headerY + 4 : headerY + 104;
  let noteSeq = 1;
  let mathSeq = 1;
  let lastRowY = curY;
  let lastRowHeight = 0;

  for (const step of steps) {
    if ('section' in step) {
      if (mathBlocks.length > 0 || noteSeq > 1) curY += 10;
      noteBlocks.push({
        id: `sec_${noteSeq++}`,
        x: mathColX,
        y: curY,
        width: 480,
        fontSize: 'lg',
        text: step.section,
      });
      curY += 36;
      lastRowHeight = 0;
      continue;
    }

    const estH = estimateStepHeight(step);
    if (step.inlinePair && lastRowHeight > 0) {
      mathBlocks.push({
        id: `m${mathSeq++}`,
        x: mathColX + 260,
        y: lastRowY,
        expr: step.expr,
        ...(step.comment ? { comment: step.comment } : {}),
        ...(step.slider ? { slider: step.slider } : {}),
        ...(step.complexFormat ? { complexFormat: step.complexFormat } : {}),
      });
      if (estH > lastRowHeight) {
        curY = lastRowY + estH;
        lastRowHeight = estH;
      }
      continue;
    }

    lastRowY = curY;
    lastRowHeight = estH;
    mathBlocks.push({
      id: `m${mathSeq++}`,
      x: mathColX,
      y: curY,
      expr: step.expr,
      ...(step.comment ? { comment: step.comment } : {}),
      ...(step.slider ? { slider: step.slider } : {}),
      ...(step.complexFormat ? { complexFormat: step.complexFormat } : {}),
    });
    curY += estH;
  }

  // Position plots neatly underneath schematic (or in right column for pure-math examples)
  const plotBlocks: PlotBlock[] = [];
  if (hasCircuit) {
    let plotY = maxCircuitY + 34;
    if (plotGrid && plots.length >= 2) {
      for (let i = 0; i < plots.length; i += 2) {
        const leftPlot = plots[i];
        const rightPlot = plots[i + 1];
        plotBlocks.push({ ...leftPlot, x: headerX, y: plotY });
        let rowH = leftPlot.height;
        if (rightPlot) {
          plotBlocks.push({ ...rightPlot, x: headerX + leftPlot.width + 18, y: plotY });
          rowH = Math.max(rowH, rightPlot.height);
        }
        plotY += rowH + 20;
      }
    } else {
      for (const p of plots) {
        plotBlocks.push({ ...p, x: headerX, y: plotY });
        plotY += p.height + 22;
      }
    }
  } else {
    let plotY = headerY + 4;
    const plotX = 590;
    for (const p of plots) {
      plotBlocks.push({ ...p, x: plotX, y: plotY });
      plotY += p.height + 22;
    }
  }

  return {
    id,
    title,
    subtitle: question,
    category,
    categories,
    badge,
    features,
    featured,
    analysisTab,
    doc: {
      id,
      title,
      circuit,
      mathBlocks,
      plotBlocks,
      noteBlocks,
      viewport: {
        x: hasCircuit ? 28 : 36,
        y: hasCircuit ? 52 : 24,
        zoom: featured ? 0.78 : 0.84,
      },
    },
  };
}

export const PRESETS: PresetEntry[] = [
  /* ============================================================================
   * 1. FLAGSHIP DEFAULT SHOWCASE – RLC: Symbolika, Rezonans, Laplace, Wskazy & Bode
   * ========================================================================== */
  example({
    id: 'rlc-sinus',
    featured: true,
    category: 'ac',
    categories: ['ac', 'laplace'],
    badge: 'Flagship · AC + Laplace + Symbolika',
    features: ['Suwaki na żywo', 'Transmitancja H(s)', 'Bieguny i Laplace', 'Wykresy 4× (Czas, Wskazy, Bode, s)', 'Sondy schematu'],
    title: 'Obwód RLC – pełna analiza symboliczna, AC i Laplace',
    question:
      'Przesuwaj suwaki ω, R₁, L i C po prawej stronie: transmitancja symboliczna H(s), bieguny, odpowiedź skokowa, wykresy Bodego i wskazowe oraz animacja prądów na schemacie przeliczają się na żywo.',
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
        r('r1', 'R1', 200, 140, 0, 'R1'),
        ind('l1', 'L', 300, 140, 0, 'L'),
        r('r2', 'R2', 380, 220, 90, 'R2'),
        cap('c1', 'C', 480, 220, 90, 'C'),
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
    steps: [
      { section: '1. Parametry układu (suwaki na żywo)' },
      {
        expr: 'w := 2',
        comment: 'Pulsacja źródła $\\omega$ [rad/s] – zmień, aby zbadać rezonans',
        slider: { enabled: true, min: 0.2, max: 8, step: 0.1 },
      },
      {
        expr: 'R1 := 2 Ω',
        comment: 'Rezystancja szeregowa $R_1$',
        slider: { enabled: true, min: 0.5, max: 10, step: 0.5 },
        inlinePair: true,
      },
      {
        expr: 'L := 1 H',
        comment: 'Indukcyjność cewki $L$',
        slider: { enabled: true, min: 0.2, max: 4, step: 0.1 },
      },
      {
        expr: 'C := 0.25 F',
        comment: 'Pojemność kondensatora $C$',
        slider: { enabled: true, min: 0.05, max: 1, step: 0.05 },
        inlinePair: true,
      },
      {
        expr: 'R2 := 4 Ω',
        comment: 'Rezystancja obciążenia $R_2$ (równolegle z kondensatorem $C$)',
      },

      { section: '2. Wyprowadzenie symboliczne w dziedzinie Laplace’a (s)' },
      {
        expr: 'H_sym := formula((R2 // (1/(s*C))) / (R1 + s*L + (R2 // (1/(s*C)))))',
        comment: 'Ogólna transmitancja $H(s) = U_C(s)/E(s)$ wyznaczona symbolicznie z dzielnika impedancji',
      },
      {
        expr: 'H_s := subs(H_sym)',
        comment: 'Podstawienie bieżących wartości suwaków $(R_1, R_2, L, C)$ – aktualizuje się w czasie rzeczywistym',
      },
      {
        expr: 'poles(H_s)',
        comment: 'Bieguny transmitancji – $\\operatorname{Re}(s) < 0$ gwarantuje stabilność asymptotyczną układu',
      },
      {
        expr: 'h_skok := ilaplace(10 * H_s / s)',
        comment: 'Analityczna odpowiedź skokowa $\\mathcal{L}^{-1}\\{10\\,H(s)/s\\}$ z rozkładem na ułamki proste',
      },

      { section: '3. Metoda symboliczna AC i weryfikacja sondami schematu' },
      {
        expr: 'Z_we := R1 + j*w*L + (R2 // (1/(j*w*C)))',
        comment: 'Impedancja wejściowa dwójnika RLC dla pulsacji $\\omega$ ($Z_L = j\\omega L$, $Z_C = 1/(j\\omega C)$)',
      },
      {
        expr: 'U_C_wz := subs(H_s, s = j*w) * 10',
        comment: 'Wskaz napięcia $U_C = H(j\\omega)\\cdot E$ obliczony z transmitancji symbolicznej',
      },
      {
        expr: 'U_C := U(C)',
        comment: 'Sonda na żywo ze schematu $U(C)$ – pełna zgodność z wynikiem symbolicznym powyżej',
      },
      {
        expr: 'I_L := I(L)',
        comment: 'Prąd gałęzi głównej $I(L) = E / Z_{we}$ odczytany bezpośrednio z symulatora MNA',
      },
      {
        expr: 'power(U(R2), I(R2))',
        comment: 'Moc czynna, bierna, pozorna oraz współczynnik $\\cos\\varphi$ odbiornika $R_2$',
      },
      {
        expr: 'u_C := toTime(U(C), w)',
        comment: 'Powrót do dziedziny czasu $u_C(t) = \\sqrt{2}|U_C|\\sin(\\omega t + \\varphi)$',
      },
    ],
    plotGrid: true,
    plots: [
      {
        id: 'p1',
        width: 310,
        height: 205,
        title: 'Oscyloskop: u_C(t) oraz i_L(t)',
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
        width: 240,
        height: 205,
        title: 'Wykres wskazowy (AC)',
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
      {
        id: 'p3',
        width: 310,
        height: 200,
        title: 'Charakterystyka częstotliwościowa |H(jω)|',
        kind: 'bode',
        xMin: 0.2,
        xMax: 10,
        series: [{ id: 's7', expr: 'H_s', label: '|H(jω)|', color: '#0f766e' }],
      },
      {
        id: 'p4',
        width: 240,
        height: 200,
        title: 'Mapa biegunów H(s) na płaszczyźnie s',
        kind: 'polezero',
        xMin: -4,
        xMax: 1,
        series: [{ id: 's8', expr: 'H_s', label: 'H(s)', color: '#1d4ed8' }],
      },
    ],
  }),

  /* ============================================================================
   * BLANK SHEET
   * ========================================================================== */
  {
    id: 'blank',
    title: 'Pusty arkusz',
    subtitle: 'Czysty canvas – buduj obwody i pisz obliczenia od zera',
    category: 'dc',
    categories: ['dc'],
    badge: 'Nowy arkusz',
    features: [],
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

  /* ============================================================================
   * 2. DC – Redukcja sieci sześciu rezystorów (symbolicznie w R + suwak)
   * ========================================================================== */
  example({
    id: 'siec-rezystorow',
    analysisTab: 'twoport',
    category: 'dc',
    categories: ['dc', 'twoport'],
    badge: 'DC · Symbolika R_AB(R)',
    features: ['Algebra symboliczna', 'Operator //', 'Suwak R', 'Sonda Z_AB'],
    title: 'Redukcja sieci sześciu rezystorów',
    question: 'Wyznacz rezystancję między zaciskami A i B jako funkcję symboliczną R, a następnie oblicz jej wartość dla R = 15 Ω.',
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
    steps: [
      { section: '1. Redukcja symboliczna od prawej strony' },
      {
        expr: 'R_56 := formula((2*R) // (2*R))',
        comment: '$R_5$ i $R_6$ mają wspólne oba węzły – równoległe połączenie dwóch $2R$',
      },
      {
        expr: 'R_p := formula(R + R_56)',
        comment: 'Szeregowo z $R_4 = R$ daje prawą gałąź $R_p$',
      },
      {
        expr: 'R_m := formula(R // R_p)',
        comment: 'Połączenie równoległe gałęzi $R_3 = R$ z prawą gałęzią $R_p$',
      },
      {
        expr: 'R_AB_sym := formula(R + R_m + R)',
        comment: 'Na wejściu i powrocie cały prąd płynie szeregowo przez $R_1$ oraz $R_2$',
      },
      { section: '2. Podstawienie wartości i weryfikacja ze schematem' },
      {
        expr: 'R := 15 Ω',
        comment: 'Parametr $R$ – zmień suwakiem, a schemat i wynik przeliczą się jednocześnie',
        slider: { enabled: true, min: 3, max: 60, step: 3 },
      },
      {
        expr: 'R_we := subs(R_AB_sym)',
        comment: 'Podstawienie $R = 15\\,\\Omega$ do wzoru symbolicznego $\\frac{8}{3}R$',
      },
      {
        expr: 'Z_AB',
        comment: 'Sonda dwójnika $Z_{AB}$ zmierzona na żywo między zaciskami A i B schematu',
      },
    ],
  }),

  /* ============================================================================
   * 3. DC – Mostek przed i po zamknięciu klucza
   * ========================================================================== */
  example({
    id: 'mostek',
    analysisTab: 'twoport',
    category: 'dc',
    categories: ['dc', 'twoport'],
    badge: 'DC · Mostek i klucz',
    features: ['Interaktywny klucz SPST', 'Ułamki dokładne', 'Sonda Z_AB'],
    title: 'Mostek przed i po zamknięciu klucza',
    question: 'O ile zmniejszy się rezystancja wejściowa mostka po zamknięciu klucza w? Kliknij klucz w na schemacie, aby przełączyć stan na żywo.',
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
    steps: [
      { section: '1. Klucz otwarty – dwie gałęzie szeregowe równolegle' },
      {
        expr: 'R_l := 3 Ω + 3 Ω',
        comment: 'Lewa ścieżka ($R_1 + R_2$) przewodzi wspólny prąd',
      },
      {
        expr: 'R_p := 6 Ω + 2 Ω',
        comment: 'Prawa ścieżka ($R_4 + R_3$) przewodzi wspólny prąd',
        inlinePair: true,
      },
      {
        expr: 'R_otw := R_l // R_p',
        comment: 'Rezystancja wejściowa przy otwartym kluczu $w$: $R_l \\parallel R_p = 24/7\\,\\Omega$',
      },
      { section: '2. Klucz zamknięty – zwarcie środków gałęzi' },
      {
        expr: 'R_zw := (3 Ω // 6 Ω) + (3 Ω // 2 Ω)',
        comment: 'Oba środki tworzą jeden węzeł: górna para $R_1 \\parallel R_4$ szeregowo z dolną $R_2 \\parallel R_3$',
      },
      {
        expr: 'dR := R_otw - R_zw',
        comment: 'Różnica rezystancji $\\Delta R = R_{\\text{otw}} - R_{\\text{zw}} = 8/35\\,\\Omega$',
      },
      {
        expr: 'Z_AB',
        comment: 'Aktualna wartość ze schematu – kliknij klucz $w$ i zmień stan na „Zamknięty”, aby zobaczyć $16/5\\,\\Omega$!',
      },
    ],
  }),

  /* ============================================================================
   * 4. DC – Zamiana źródeł i metoda Millmana
   * ========================================================================== */
  example({
    id: 'zamiana-zrodel',
    category: 'dc',
    categories: ['dc'],
    badge: 'DC · Zamiana źródeł',
    features: ['Jednostki SI (mA, kΩ)', 'Twierdzenie Millmana', 'Sonda I(R3)'],
    title: 'Zamiana źródeł i metoda Millmana',
    question: 'Oblicz prąd płynący w dół przez R₃ = 6 kΩ, zamieniając lewą gałąź na równoważne źródło napięciowe.',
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
    steps: [
      { section: '1. Równoważnik Thévenina lewej gałęzi' },
      {
        expr: 'E_z := 12 mA * 2 kΩ - 6 V',
        comment: 'Zamiana źródła prądowego $J \\parallel R_1$ na $J\\cdot R_1 = 24\\,\\text{V}$ i odjęcie przeciwnego $E_1$',
      },
      {
        expr: 'R_l := 2 kΩ + 4 kΩ',
        comment: 'Rezystancja szeregowa lewej gałęzi $R_l = R_1 + R_2$',
      },
      { section: '2. Napięcie na odbiorniku (wzór Millmana)' },
      {
        expr: 'R_z := R_l // 6 kΩ // 3 kΩ',
        comment: 'Rezystancja równoległa wszystkich trzech gałęzi spotykających się w węźle nad $R_3$',
      },
      {
        expr: 'U_x := (E_z / R_l + 9 V / (3 kΩ)) * R_z',
        comment: 'Potencjał węzła $U_x$ z zasady Millmana (bilans prądów dopływających z lewej i prawej)',
      },
      {
        expr: 'I_obl := U_x / (6 kΩ)',
        comment: 'Prąd w odbiorniku $I_3 = U_x / R_3 = 1{,}5\\,\\text{mA}$',
      },
      {
        expr: 'I(R3)',
        comment: 'Pomiar prądu bezpośrednio ze schematu (jednostki SI przeliczane automatycznie)',
      },
    ],
  }),

  /* ============================================================================
   * 5. AC – Wskazy RMS i płaszczyzna Gaussa (interaktywne laboratorium)
   * ========================================================================== */
  example({
    id: 'wskazy',
    category: 'ac',
    categories: ['ac'],
    badge: 'AC · Wskazy i zespolone',
    features: ['Suwaki amplitud', 'rms_sin / rms_cos', 'toTime', 'Wykres wskazowy + czasowy'],
    title: 'Suma napięć przesuniętych o ćwierć okresu',
    question: 'Sygnały u_a(t) = U_a√2 sin(100t) i u_b(t) = U_b√2 cos(100t) dodają się szeregowo. Wyznacz wskaz wypadkowy i przebieg w czasie.',
    circuit: { components: [], wires: [], couplings: [], defaultOmegaExpr: '100', laplaceInitMode: 'steady_state' },
    steps: [
      { section: '1. Składowe skuteczne (suwaki)' },
      {
        expr: 'A_1 := 6',
        comment: 'Wartość skuteczna składnika sinusowego [V]',
        slider: { enabled: true, min: 1, max: 12, step: 0.5 },
      },
      {
        expr: 'A_2 := 8',
        comment: 'Wartość skuteczna składnika cosinusowego [V]',
        slider: { enabled: true, min: 1, max: 12, step: 0.5 },
        inlinePair: true,
      },
      { section: '2. Przejście na wskazy skuteczne RMS' },
      {
        expr: 'U_a := rms_sin(A_1*sqrt(2), 0)',
        comment: 'Sinus jako odniesienie o fazie $0^\\circ$ (dzielimy amplitudę przez $\\sqrt{2}$)',
      },
      {
        expr: 'U_b := rms_cos(A_2*sqrt(2), 0)',
        comment: 'Cosinus wyprzedza sinus o $+\\pi/2$, więc leży na osi urojonej $+j$',
      },
      {
        expr: 'U_sum := U_a + U_b',
        comment: 'Dodawanie wektorowe wskazów – automatycznie w postaci algebraicznej i wykładniczej',
      },
      {
        expr: 'phi_deg := argdeg(U_sum)',
        comment: 'Kąt fazowy wypadkowy $\\varphi = \\arctan(A_2 / A_1)$ w stopniach',
      },
      {
        expr: 'u_sum := toTime(U_sum, 100)',
        comment: 'Powrót do przebiegu czasowego $u_{\\text{sum}}(t) = \\sqrt{2}|U|\\sin(100t + \\varphi)$',
      },
    ],
    plots: [
      {
        id: 'p1',
        width: 340,
        height: 270,
        title: 'Wskazy na płaszczyźnie Gaussa',
        kind: 'phasor',
        xMin: -15,
        xMax: 15,
        series: [
          { id: 's1', expr: 'U_a', label: 'U_a', color: '#1d4ed8' },
          { id: 's2', expr: 'U_b', label: 'U_b', color: '#b45309' },
          { id: 's3', expr: 'U_sum', label: 'U_sum', color: '#0f766e' },
        ],
      },
      {
        id: 'p2',
        width: 340,
        height: 215,
        title: 'Przebieg wypadkowy u_sum(t)',
        kind: 'time',
        xMin: 0,
        xMax: 0.12,
        series: [{ id: 's4', expr: 'u_sum(t)', label: 'u_sum(t)', color: '#1d4ed8' }],
      },
    ],
  }),

  /* ============================================================================
   * 6. AC – Superpozycja trzech częstotliwości
   * ========================================================================== */
  example({
    id: 'harmoniczne',
    category: 'ac',
    categories: ['ac'],
    badge: 'AC · Wiele częstotliwości',
    features: ['Wzór symboliczny U(ω)', 'subs(U, w = 1, 2)', 'Symulacja wieloharmoniczna'],
    title: 'Superpozycja trzech częstotliwości (ω = 1, 2, 3)',
    question: 'Obwód zasilają trzy źródła o różnych pulsacjach. Wyprowadź symbolicznie odpowiedź dla dowolnej ω i złóż przebieg u(t) na rezystorze R.',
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
    steps: [
      { section: '1. Ogólny wzór węzłowy dla pojedynczej harmonicznej' },
      {
        expr: 'U_w := formula((j*w*C*E_1 + E_2/(j*w*L)) / (1/R + j*w*C + 1/(j*w*L)))',
        comment: 'Z KCL w węźle nad $R$: $(U - E_1)j\\omega C + (U - E_2)/(j\\omega L) + U/R = 0$',
      },
      { section: '2. Superpozycja dla ω = 1, 2 oraz 3 rad/s' },
      {
        expr: 'U_1 := subs(U_w, w = 1, R = 2/3, C = 1, L = 1, E_1 = 6, E_2 = 0)',
        comment: 'Harmoniczna $\\omega = 1$: działa tylko $e_1$ ($6\\,\\text{V}$ RMS), $e_2$ jest zwarciem',
      },
      {
        expr: 'E_2_rms := rms_sin(6, pi/4)',
        comment: 'Wskaz skuteczny prawego źródła dla $\\omega = 2$: $(6/\\sqrt{2})e^{j\\pi/4} = 3 + 3j\\,\\text{V}$',
      },
      {
        expr: 'U_2 := subs(U_w, w = 2, R = 2/3, C = 1, L = 1, E_1 = 0, E_2 = E_2_rms)',
        comment: 'Harmoniczna $\\omega = 2$: zwieramy $e_1$; dla $\\omega = 3$ oba źródła $e_1, e_2$ są zwarciami, więc $i_z$ jest zwarte ($U_3 = 0$)',
      },
      { section: '3. Złożenie przebiegu w dziedzinie czasu' },
      {
        expr: 'u_exact(t) := sqrt(2)*(4*cos(t) - cos(2*t))',
        comment: 'Suma odpowiedzi czasowych – porównaj na wykresie poniżej z symulacją wieloczęstotliwościową $u(R)$',
      },
    ],
    plots: [
      {
        id: 'p1',
        width: 440,
        height: 230,
        title: 'Napięcie u(t) na rezystorze R – symulacja vs wzór analityczny',
        kind: 'time',
        xMin: 0,
        xMax: 12.56,
        series: [
          { id: 's1', expr: 'u(R)', label: 'u(R) symulacja', color: '#1d4ed8' },
          { id: 's2', expr: 'u_exact(t)', label: 'u_exact(t)', color: '#0f766e' },
        ],
      },
    ],
  }),

  /* ============================================================================
   * 7. NEW AC – Cewki sprzężone magnetycznie (Transformator + Cramera)
   * ========================================================================== */
  example({
    id: 'sprzezenie-transformator',
    category: 'ac',
    categories: ['ac', 'methods'],
    badge: 'AC · Sprzężenie magnetyczne M',
    features: ['Sprzężenie indukcyjne M', 'Suwak sprzężenia M', 'Macierz Cramera', 'Wykres wskazowy'],
    title: 'Cewki sprzężone magnetycznie i macierz impedancji',
    question: 'Dwie cewki L₁ i L₂ są sprzężone indukcyjnością wzajemną M (kropki na górnych zaciskach). Zbadaj wpływ M na prądy obu obwodów.',
    circuit: {
      defaultOmegaExpr: 'w',
      laplaceInitMode: 'steady_state',
      couplings: [
        { id: 'm1', label: 'M', l1Id: 'l1', l2Id: 'l2', mExpr: 'M', dot1: 0, dot2: 0 },
      ],
      components: [
        {
          id: 'e1',
          kind: 'voltage_source',
          label: 'e',
          x: 100,
          y: 220,
          rotation: 270,
          valueExpr: '',
          source: { ...defaultSourceConfig('ac_sin'), amplitudeExpr: '10*sqrt(2)', omegaExpr: 'w', phaseExpr: '0' },
        },
        r('r1', 'R1', 180, 140, 0, 'R1'),
        ind('l1', 'L1', 260, 220, 90, 'L1'),
        ind('l2', 'L2', 360, 220, 90, 'L2'),
        r('r2', 'R2', 460, 220, 90, 'R2'),
        gnd('g1', 100, 300),
      ],
      wires: [
        w('w1', [[100, 180], [100, 140], [140, 140]]),
        w('w2', [[220, 140], [260, 140], [260, 180]]),
        w('w3', [[360, 180], [360, 140], [460, 140], [460, 180]]),
        w('w4', [[100, 260], [100, 300], [260, 300], [360, 300], [460, 300], [460, 260]]),
        w('w5', [[260, 260], [260, 300]]),
        w('w6', [[360, 260], [360, 300]]),
      ],
    },
    steps: [
      { section: '1. Parametry transformatora powietrznego' },
      {
        expr: 'M := 1 H',
        comment: 'Indukcyjność wzajemna $M$ ($M < \\sqrt{L_1 L_2} = 2\\,\\text{H}$) – przesuń suwak od $0$ do $1{,}9$!',
        slider: { enabled: true, min: 0, max: 1.9, step: 0.1 },
      },
      {
        expr: 'w := 2',
        comment: 'Pulsacja zasilania $\\omega$ [rad/s]',
        slider: { enabled: true, min: 0.5, max: 6, step: 0.25 },
        inlinePair: true,
      },
      {
        expr: 'R1 := 2 Ω',
        comment: 'Rezystancja pierwotna $R_1$',
      },
      {
        expr: 'R2 := 4 Ω',
        comment: 'Obciążenie wtórne $R_2$',
        inlinePair: true,
      },
      {
        expr: 'L1 := 2 H',
        comment: 'Indukcyjność uzwojenia pierwotnego',
      },
      {
        expr: 'L2 := 2 H',
        comment: 'Indukcyjność uzwojenia wtórnego',
        inlinePair: true,
      },
      { section: '2. Równania KVL i rozwiązanie macierzowe Cramera' },
      {
        expr: 'k_sprz := M / sqrt(L1 * L2)',
        comment: 'Współczynnik sprzężenia magnetycznego $k = M / \\sqrt{L_1 L_2} \\in [0, 1)$',
      },
      {
        expr: 'Z_M := [R1 + j*w*L1, j*w*M; j*w*M, R2 + j*w*L2]',
        comment: 'Macierz impedancji obu sprzężonych oczek (zgodne kropki $\\Rightarrow +j\\omega M$ poza przekątną)',
      },
      {
        expr: 'I_vec := cramer(Z_M, [10; 0])',
        comment: 'Rozwiązanie układu $\\mathbf{Z}_M \\mathbf{I} = [E, 0]^T$ metodą wyznaczników Cramera',
      },
      {
        expr: 'I(L1)',
        comment: 'Prąd pierwotny $I(L_1)$ ze schematu – pokrywa się z $I_{\\text{vec},1}$',
      },
      {
        expr: 'I(L2)',
        comment: 'Prąd wtórny $I(L_2)$ ze schematu – pokrywa się z $I_{\\text{vec},2}$',
      },
      {
        expr: 'power(U(R2), I(R2))',
        comment: 'Moc czynna przekazywana bezstykowo do obciążenia $R_2$ przez pole magnetyczne',
      },
    ],
    plotGrid: true,
    plots: [
      {
        id: 'p1',
        width: 300,
        height: 205,
        title: 'Prądy i₁(t) oraz i₂(t)',
        kind: 'time',
        xMin: 0,
        xMax: 6.28,
        series: [
          { id: 's1', expr: 'i(L1)', label: 'i_L1(t)', color: '#1d4ed8' },
          { id: 's2', expr: 'i(L2)', label: 'i_L2(t)', color: '#b91c1c' },
        ],
      },
      {
        id: 'p2',
        width: 230,
        height: 205,
        title: 'Wskazy prądów i napięć',
        kind: 'phasor',
        xMin: -10,
        xMax: 10,
        series: [
          { id: 's3', expr: 'I(L1)', label: 'I_1', color: '#1d4ed8' },
          { id: 's4', expr: 'I(L2)', label: 'I_2', color: '#b91c1c' },
          { id: 's5', expr: 'U(R2)', label: 'U_R2', color: '#0f766e' },
        ],
      },
    ],
  }),

  /* ============================================================================
   * 8. METHODS – Metoda prądów oczkowych (MPO) z macierzą Cramera
   * ========================================================================== */
  example({
    id: 'oczka',
    analysisTab: 'methods',
    category: 'methods',
    categories: ['dc', 'methods'],
    badge: 'DC · MPO i Cramer',
    features: ['Macierz rezystancji oczkowych', 'Metoda Cramera (W, W₁, W₂)', 'Bilans węzłowy', 'Panel MNW/MPO'],
    title: 'Metoda prądów oczkowych (MPO) – macierz i Cramer',
    question: 'Dwa źródła stałe zasilają wspólny rezystor R₂. Ułóż macierz rezystancji oczkowych, rozwiąż ją wzorami Cramera i sprawdź prąd I(R₂).',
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
    steps: [
      { section: '1. Macierz rezystancji oczkowych (oba oczka zgodne z zegarem)' },
      {
        expr: 'R_m := [2 + 1, -1; -1, 1 + 1]',
        comment: 'Na przekątnej sumy rezystancji własnych oczek ($R_{11}=3\\,\\Omega$, $R_{22}=2\\,\\Omega$), poza przekątną $-R_2$',
      },
      {
        expr: 'E_m := [19; -3]',
        comment: 'Wektor wymuszeń oczkowych: $E_1$ zgodnie z $I_a$, $E_3$ przeciwnie do $I_b$',
      },
      { section: '2. Rozwiązanie metodą wyznaczników Cramera' },
      {
        expr: 'I_ocz := cramer(R_m, E_m)',
        comment: 'Automatyczne wyznaczniki główny $W$ oraz kolumnowe $W_1, W_2$ dają $I_a = 7\\,\\text{A},\\; I_b = 2\\,\\text{A}$',
      },
      {
        expr: 'I_s := I_ocz[1] - I_ocz[2]',
        comment: 'Prąd we wspólnej gałęzi $R_2$ (w dół): różnica prądów oczkowych $I_a - I_b$',
      },
      {
        expr: 'I(R2)',
        comment: 'Pomiar prądu $I(R_2)$ ze schematu – otwórz też panel „MNW / MPO” po prawej, aby podświetlić oczka!',
      },
    ],
  }),

  /* ============================================================================
   * 8b. METHODS – Dwa oczka AC z zamianą źródła (Norton -> Thévenin + MPO)
   * ========================================================================== */
  example({
    id: 'dwa-oczka-ac-mpo',
    analysisTab: 'solver',
    category: 'methods',
    categories: ['ac', 'methods'],
    badge: 'AC · MPO + Zamiana źródła',
    features: ['Redukcja R₂ ∥ C', 'Zamiana źródła J → E_z', '2 oczka + Cramer', 'Rezonans X_L = X_C'],
    title: 'Dwa oczka AC: zamiana źródła prądowego i MPO',
    question: 'Wyznacz przebieg czasowy prądu i_L(t) płynącego w dół przez cewkę L = 0,2 H metodą prądów oczkowych. Dane: R₁ = 4 Ω, R₂ = 4 Ω, C = 12,5 mF, e(t) = 20√2 sin(20t) V, j(t) = 5√2 sin(20t + π/2) A.',
    circuit: {
      defaultOmegaExpr: '20',
      laplaceInitMode: 'steady_state',
      couplings: [],
      components: [
        {
          id: 'e1',
          kind: 'voltage_source',
          label: 'e',
          x: 120,
          y: 260,
          rotation: 270,
          valueExpr: '',
          source: { ...defaultSourceConfig('ac_sin'), amplitudeExpr: '20*sqrt(2)', omegaExpr: '20', phaseExpr: '0' },
        },
        r('r1', 'R1', 200, 160, 0, '4'),
        ind('l1', 'L', 300, 260, 90, '0.2'),
        r('r2', 'R2', 400, 260, 90, '4'),
        cap('c1', 'C', 480, 260, 90, '12.5m'),
        {
          id: 'j1',
          kind: 'current_source',
          label: 'j',
          x: 560,
          y: 260,
          rotation: 270,
          valueExpr: '',
          source: { ...defaultSourceConfig('ac_sin'), amplitudeExpr: '5*sqrt(2)', omegaExpr: '20', phaseExpr: 'pi/2' },
        },
        gnd('g1', 300, 340),
      ],
      wires: [
        w('w1', [[120, 220], [120, 160], [160, 160]]),
        w('w2', [[240, 160], [300, 160], [400, 160], [480, 160], [560, 160]]),
        w('w3', [[300, 160], [300, 220]]),
        w('w4', [[400, 160], [400, 220]]),
        w('w5', [[480, 160], [480, 220]]),
        w('w6', [[560, 160], [560, 220]]),
        w('w7', [[120, 300], [120, 340], [300, 340], [400, 340], [480, 340], [560, 340], [560, 300]]),
        w('w8', [[300, 300], [300, 340]]),
        w('w9', [[400, 300], [400, 340]]),
        w('w10', [[480, 300], [480, 340]]),
      ],
    },
    steps: [
      { section: '1. Wskazy RMS i impedancje (ω = 20 rad/s)' },
      { expr: 'E := rms_sin(20*sqrt(2), 0)', comment: 'Wskaz skuteczny źródła napięciowego $e(t)$' },
      { expr: 'J := rms_sin(5*sqrt(2), pi/2)', comment: 'Wskaz skuteczny źródła prądowego $j(t)$', inlinePair: true },
      { expr: 'Z_L := Z(L)', comment: 'Reaktancja cewki $Z_L = j\\omega L = j4\\,\\Omega$' },
      { expr: 'Z_C := Z(C)', comment: 'Reaktancja kondensatora $Z_C = 1/(j\\omega C) = -j4\\,\\Omega$', inlinePair: true },
      { section: '2. Redukcja prawej gałęzi i zamiana źródła (Norton → Thévenin)' },
      { expr: 'Z_p := 4 // Z_C', comment: 'Połączenie równoległe $R_2 \\parallel C$' },
      { expr: 'E_z := J * Z_p', comment: 'Równoważne źródło napięciowe $E_z = J \\cdot Z_p$' },
      { section: '3. Metoda prądów oczkowych (Cramer) i przebieg i_L(t)' },
      { expr: 'I_vec := cramer([4 + Z_L, -Z_L; -Z_L, Z_L + Z_p], [E; -E_z])', comment: 'Układ 2 równań oczkowych — kliknij „Rozwiąż” u góry, aby zobaczyć schematy przy każdym kroku!' },
      { expr: 'I_L := I(L)', comment: 'Prąd w dół przez cewkę $L$: $I_L = I_1 - I_2$' },
      { expr: 'i_L := toTime(I_L, 20)', comment: 'Przebieg czasowy $i_L(t) = 5\\sin(20t - \\frac{\\pi}{4})\\,\\text{A}$' },
    ],
    plots: [
      {
        id: 'p1',
        width: 420,
        height: 215,
        title: 'Przebieg czasowy prądu cewki i_L(t)',
        kind: 'time',
        xMin: 0,
        xMax: 0.63,
        series: [{ id: 's1', expr: 'i(L)', label: 'i_L(t)', color: '#1d4ed8' }],
      },
    ],
  }),

  /* ============================================================================
   * 9. METHODS – MPO w AC: 4 oczka i superoczko
   * ========================================================================== */
  example({
    id: 'oczka-ac-superoczko',
    analysisTab: 'methods',
    category: 'methods',
    categories: ['ac', 'methods'],
    badge: 'AC · MPO + Superoczko',
    features: ['4 oczka AC', 'Superoczko (linsolve)', 'Impedancje Z(L), Z(C)', 'Przebieg i_m(t)'],
    title: 'MPO w AC: 4 oczka, cewka, kondensator i superoczko',
    question: 'Oblicz prąd iₘ(t) płynący w dół przez cewkę L metodą prądów oczkowych przy ω = 10 rad/s, uwzględniając źródła prądowe i₁ oraz i₂.',
    circuit: {
      defaultOmegaExpr: '10',
      laplaceInitMode: 'steady_state',
      couplings: [],
      components: [
        { id: 'e1', kind: 'voltage_source', label: 'e', x: 120, y: 160, rotation: 270, valueExpr: '', source: { ...defaultSourceConfig('ac_sin'), amplitudeExpr: 'sqrt(2)', omegaExpr: '10', phaseExpr: '0' } },
        ind('l1', 'L', 280, 160, 90, '0.6'),
        { id: 'i1', kind: 'current_source', label: 'i1', x: 440, y: 160, rotation: 270, valueExpr: '', source: { ...defaultSourceConfig('ac_sin'), amplitudeExpr: '3*sqrt(2)', omegaExpr: '10', phaseExpr: 'pi/2' } },
        r('r1', 'R1', 200, 220, 0, '2'),
        r('r3', 'R3', 360, 220, 0, '1'),
        r('r2', 'R2', 120, 280, 90, '1'),
        { id: 'i2', kind: 'current_source', label: 'i2', x: 280, y: 280, rotation: 90, valueExpr: '', source: { ...defaultSourceConfig('ac_sin'), amplitudeExpr: '4*sqrt(2)', omegaExpr: '10', phaseExpr: '0' } },
        cap('c1', 'C', 440, 280, 90, '0.2'),
        gnd('g1', 280, 340),
      ],
      wires: [
        w('w1', [[120, 120], [120, 100], [280, 100], [440, 100], [440, 120]]),
        w('w2', [[280, 100], [280, 120]]),
        w('w3', [[120, 200], [120, 220], [120, 240]]),
        w('w4', [[120, 220], [160, 220]]),
        w('w5', [[240, 220], [280, 220], [320, 220]]),
        w('w6', [[280, 200], [280, 220], [280, 240]]),
        w('w7', [[400, 220], [440, 220]]),
        w('w8', [[440, 200], [440, 220], [440, 240]]),
        w('w9', [[120, 320], [120, 340], [280, 340], [440, 340], [440, 320]]),
        w('w10', [[280, 320], [280, 340]]),
      ],
    },
    steps: [
      { section: '1. Impedancje i więzy źródeł prądowych (ω = 10 rad/s)' },
      {
        expr: 'Z_L := Z(L)',
        comment: 'Impedancja cewki $Z_L = j\\omega L = j6\\,\\Omega$ odczytana ze schematu',
      },
      {
        expr: 'Z_C := Z(C)',
        comment: 'Impedancja kondensatora $Z_C = 1/(j\\omega C) = -j0{,}5\\,\\Omega$',
        inlinePair: true,
      },
      {
        expr: 'I_2 := -rms_sin(3*sqrt(2), pi/2)',
        comment: 'Źródło $i_1$ na prawej krawędzi narzuca prąd II oczka: $I_{II} = -I_1 = -3j\\,\\text{A}$',
      },
      { section: '2. Układ równań dla oczka I i superoczka III+IV' },
      {
        expr: 'linsolve([(2 + Z_L)*I_1 - Z_L*I_2 - 2*(I_4 + 4) = 1, (I_4 + 4) + 2*(I_4 + 4 - I_1) + (I_4 - I_2) + Z_C*I_4 = 0], [I_1, I_4])',
        comment: 'Z więzu źródła $i_2$: $I_{III} = I_{IV} + 4\\,\\text{A}$; rozwiązujemy zespolony układ dla $I_I$ i $I_{IV}$',
      },
      { section: '3. Prąd cewki i powrót do dziedziny czasu' },
      {
        expr: 'I_m_obl := I_1 - I_2',
        comment: 'Prąd w dół przez cewkę $L$: różnica prądów oczek I i II',
      },
      {
        expr: 'I_m := I(L)',
        comment: 'Bezpośredni odczyt $I(L)$ z symulatora MNA – idealna zgodność',
      },
      {
        expr: 'i_m := toTime(I_m, 10)',
        comment: 'Przebieg czasowy $i_m(t) = \\sqrt{2}|I_m|\\sin(10t + \\varphi)$',
      },
    ],
    plots: [
      {
        id: 'p1',
        width: 400,
        height: 215,
        title: 'Przebieg czasowy prądu i_m(t) w cewce L',
        kind: 'time',
        xMin: 0,
        xMax: 1.26,
        series: [{ id: 's1', expr: 'i(L)', label: 'i_m(t)', color: '#1d4ed8' }],
      },
    ],
  }),

  /* ============================================================================
   * 10. METHODS – Metoda napięć węzłowych (MNW) w AC
   * ========================================================================== */
  example({
    id: 'wezly-ac',
    analysisTab: 'methods',
    category: 'methods',
    categories: ['ac', 'methods'],
    badge: 'AC · MNW i macierz Y',
    features: ['Macierz admitancji Y', 'Metoda Cramera w ℂ', 'toTime', 'Wykres czasowy'],
    title: 'Metoda napięć węzłowych (MNW) w obwodzie AC',
    question: 'Wyznacz napięcie na rezystorze R₂ metodą napięć węzłowych przy ω = 1 rad/s. Zbuduj zespoloną macierz admitancji Y i rozwiąż ją metodą Cramera.',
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
    steps: [
      { section: '1. Admitancje gałęziowe dla ω = 1 rad/s' },
      {
        expr: 'Y_C := j*1*1',
        comment: 'Admitancja kondensatora $Y_C = j\\omega C = j\\,\\text{S}$',
      },
      {
        expr: 'Y_L := 1/(j*1*2)',
        comment: 'Admitancja cewki $Y_L = 1/(j\\omega L) = -0{,}5j\\,\\text{S}$',
        inlinePair: true,
      },
      { section: '2. Zespolona macierz admitancji węzłowych Y' },
      {
        expr: 'Y_mnw := [1 + Y_C + Y_L, -Y_L; -Y_L, 1 + Y_L]',
        comment: 'Węzły nieznane: $U$ (nad $R_2$) oraz $V$ (nad $i_z$); lewy węzeł ma znany potencjał $E = 4\\,\\text{V}$',
      },
      {
        expr: 'J_w := [Y_C*4; 4 + 2]',
        comment: 'Wektor prądów źródłowych dopływających do obu węzłów ($E\\cdot Y_C$ oraz $E/R_1 + J$)',
      },
      {
        expr: 'V_sol := cramer(Y_mnw, J_w)',
        comment: 'Wyznacznik główny $W = 3/2$, $W_1 = 2 + j \\Rightarrow U = (4 + 2j)/3\\,\\text{V}$',
      },
      { section: '3. Weryfikacja ze schematem i przebieg czasowy' },
      {
        expr: 'U_R2 := U(R2)',
        comment: 'Pomiar $U(R_2)$ ze schematu – zgadza się z $V_{\\text{sol},1}$',
      },
      {
        expr: 'u_R2 := toTime(U_R2, 1)',
        comment: 'Przebieg czasowy $u_{R_2}(t) = \\frac{\\sqrt{40}}{3}\\sin(t + \\arctan(1/2))\\,\\text{V}$',
      },
    ],
    plots: [
      {
        id: 'p1',
        width: 400,
        height: 215,
        title: 'Przebieg napięcia u(t) na rezystorze R2',
        kind: 'time',
        xMin: 0,
        xMax: 12.56,
        series: [{ id: 's1', expr: 'u(R2)', label: 'u(R2)', color: '#1d4ed8' }],
      },
    ],
  }),

  /* ============================================================================
   * 11. TWO-PORT – Twierdzenie Thévenina i dopasowanie mocy ze źródłem sterowanym
   * ========================================================================== */
  example({
    id: 'dopasowanie',
    analysisTab: 'twoport',
    category: 'twoport',
    categories: ['ac', 'twoport'],
    badge: 'AC · Thévenin + CCCS',
    features: ['Źródło sterowane CCCS', 'Równoważnik Thévenina', 'Dopasowanie Z₀ = Z_g*', 'Sondy E_g, Z_g, P_max'],
    title: 'Dopasowanie mocy ze źródłem sterowanym (CCCS)',
    question: 'Wyznacz równoważnik Thévenina (E_g, Z_g) między zaciskami A–B przy ω = 2 rad/s oraz impedancję obciążenia Z₀ zapewniającą moc maksymalną P_max.',
    circuit: {
      defaultOmegaExpr: '2',
      laplaceInitMode: 'steady_state',
      couplings: [],
      components: [
        { id: 'e1', kind: 'voltage_source', label: 'e', x: 120, y: 240, rotation: 270, valueExpr: '', source: { ...defaultSourceConfig('ac_sin'), amplitudeExpr: '8', omegaExpr: '2', phaseExpr: 'pi/4' } },
        r('r1', 'R1', 200, 160, 0, '1'),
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
    steps: [
      { section: '1. Impedancja gałęzi wejściowej i źródło sterowane' },
      {
        expr: 'Z_s := 1 + 1/(j*2*0.5)',
        comment: 'Szeregowa impedancja $R_1$ i $C$ dla $\\omega = 2\\,\\text{rad/s}$',
      },
      {
        expr: 'Y_p := 1/4 + 1/(j*2*2)',
        comment: 'Łączna admitancja równoległych gałęzi $R_2$ i $L$',
        inlinePair: true,
      },
      {
        expr: 'E_rms := rms_sin(8, pi/4)',
        comment: 'Wskaz skuteczny źródła wymuszającego $E = (8/\\sqrt{2})e^{j\\pi/4} = 4 + 4j\\,\\text{V}$',
      },
      { section: '2. Parametry Nortona i Thévenina' },
      {
        expr: 'I_N := (3/2) * E_rms / Z_s',
        comment: 'Źródło sterowane $\\beta i$ doprowadza dodatkowe $I/2$, stąd prąd zwarcia $I_N = \\frac{3}{2}E/Z_s$',
      },
      {
        expr: 'Y_g := 3/(2*Z_s) + Y_p',
        comment: 'Admitancja wyjściowa dwójnika $Y_g$ z uwzględnieniem sprzężenia sterowanego',
      },
      {
        expr: 'Z_g_obl := 1 / Y_g',
        comment: 'Impedancja Thévenina $Z_g = 1/Y_g$',
      },
      {
        expr: 'E_g_obl := I_N * Z_g_obl',
        comment: 'Napięcie jałowe $E_g = I_N\\cdot Z_g$',
      },
      { section: '3. Dopasowanie sprzężone i weryfikacja na żywo' },
      {
        expr: 'Z_o := conj(Z_g_obl)',
        comment: 'Warunek dopasowania mocy czynnej: $Z_o = Z_g^*$ (znoszenie reaktancji, równość rezystancji)',
      },
      {
        expr: 'P_max_obl := abs(E_g_obl)^2 / (4 * re(Z_g_obl))',
        comment: 'Maksymalna moc czynna wydzielona na dopasowanym odbiorniku $P_{\\max} = |E_g|^2/(4\\operatorname{Re}Z_g)$',
      },
      {
        expr: 'E_g',
        comment: 'Sonda dwójnika $E_g$ obliczona automatycznie przez analizator Thévenina',
      },
      {
        expr: 'Z_g',
        comment: 'Sonda $Z_g$ ze schematu (sprawdź też zakładkę „Dwójnik” po prawej)',
        inlinePair: true,
      },
      {
        expr: 'P_max',
        comment: 'Sonda mocy maksymalnej $P_{\\max} = 9\\,\\text{W}$ ze schematu',
      },
    ],
  }),

  /* ============================================================================
   * 12. NEW TWO-PORT – Czwórnik typu T i macierze łańcuchowe ABCD
   * ========================================================================== */
  example({
    id: 'czwornik-abcd',
    category: 'twoport',
    categories: ['twoport', 'ac'],
    badge: 'Czwórnik · Macierze ABCD',
    features: ['Macierze łańcuchowe ABCD', 'Symboliczny dowód det(A) = 1', 'Transmitancja K_u(s)', 'Wykres Bodego'],
    title: 'Czwórnik kaskadowy T – macierze łańcuchowe ABCD',
    question: 'Wyznacz symboliczną macierz łańcuchową A czwórnika T jako iloczyn macierzy elementarnych, sprawdź warunek wzajemności det(A) = 1 i porównaj z wyjściem schematu.',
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
          rotation: 270,
          valueExpr: '',
          source: { ...defaultSourceConfig('ac_sin'), amplitudeExpr: '10*sqrt(2)', omegaExpr: 'w', phaseExpr: '0' },
        },
        r('r1', 'R1', 180, 140, 0, 'R1'),
        cap('c1', 'C', 260, 220, 90, 'C'),
        ind('l1', 'L', 340, 140, 0, 'L'),
        r('ro', 'Ro', 440, 220, 90, 'Ro'),
        gnd('g1', 100, 300),
      ],
      wires: [
        w('w1', [[100, 180], [100, 140], [140, 140]]),
        w('w2', [[220, 140], [260, 140], [300, 140]]),
        w('w3', [[260, 140], [260, 180]]),
        w('w4', [[380, 140], [440, 140], [440, 180]]),
        w('w5', [[100, 260], [100, 300], [260, 300], [440, 300], [440, 260]]),
        w('w6', [[260, 260], [260, 300]]),
      ],
    },
    steps: [
      { section: '1. Parametry czwórnika typu T (suwaki)' },
      {
        expr: 'w := 2',
        comment: 'Pulsacja wymuszenia $\\omega$ [rad/s]',
        slider: { enabled: true, min: 0.2, max: 8, step: 0.1 },
      },
      {
        expr: 'Ro := 4 Ω',
        comment: 'Rezystancja obciążenia wyjściowego $R_o$',
        slider: { enabled: true, min: 1, max: 20, step: 0.5 },
        inlinePair: true,
      },
      {
        expr: 'R1 := 2 Ω',
        comment: 'Element szeregowy wejściowy $R_1$',
      },
      {
        expr: 'L := 1 H',
        comment: 'Element szeregowy wyjściowy $L$',
        inlinePair: true,
      },
      {
        expr: 'C := 0.25 F',
        comment: 'Gałąź poprzeczna $C$',
      },
      { section: '2. Symboliczny iloczyn kaskadowy macierzy ABCD' },
      {
        expr: 'A_1 := abcd_series(formula(R1))',
        comment: 'Macierz łańcuchowa gałęzi szeregowej $R_1$',
      },
      {
        expr: 'A_2 := abcd_shunt(formula(s*C))',
        comment: 'Macierz łańcuchowa gałęzi poprzecznej o admitancji $Y_C = sC$',
      },
      {
        expr: 'A_3 := abcd_series(formula(s*L))',
        comment: 'Macierz łańcuchowa gałęzi szeregowej o impedancji $Z_L = sL$',
      },
      {
        expr: 'A_T := A_1 * A_2 * A_3',
        comment: 'Kaskadowe połączenie czwórników odpowiada mnożeniu macierzy $\\mathbf{A}_T = \\mathbf{A}_1\\mathbf{A}_2\\mathbf{A}_3$',
      },
      {
        expr: 'det(A_T)',
        comment: 'Symboliczny dowód twierdzenia o wzajemności czwórnika pasywnego: $AD - BC \\equiv 1$',
      },
      { section: '3. Transmitancja obciążonego czwórnika i weryfikacja' },
      {
        expr: 'K_u_s := subs(1 / (A_T[1, 1] + A_T[1, 2] / Ro))',
        comment: 'Transmitancja napięciowa $K_u(s) = \\frac{1}{A_{11} + A_{12}/R_o}$ po podstawieniu wartości z suwaków',
      },
      {
        expr: 'U_wy_obl := subs(K_u_s, s = j*w) * 10',
        comment: 'Napięcie wyjściowe $U_2 = K_u(j\\omega)\\cdot E$ obliczone z macierzy ABCD',
      },
      {
        expr: 'U(Ro)',
        comment: 'Pomiar $U(R_o)$ na żywo ze schematu – dokładna zgodność z teorią czwórników',
      },
    ],
    plotGrid: true,
    plots: [
      {
        id: 'p1',
        width: 300,
        height: 205,
        title: 'Charakterystyka |K_u(jω)| czwórnika T',
        kind: 'bode',
        xMin: 0.2,
        xMax: 10,
        series: [{ id: 's1', expr: 'K_u_s', label: '|K_u(jω)|', color: '#0f766e' }],
      },
      {
        id: 'p2',
        width: 240,
        height: 205,
        title: 'Wejście e(t) vs wyjście u_Ro(t)',
        kind: 'time',
        xMin: 0,
        xMax: 6.28,
        series: [
          { id: 's2', expr: 'u(e)', label: 'e(t)', color: '#9c978d' },
          { id: 's3', expr: 'u(Ro)', label: 'u_Ro(t)', color: '#1d4ed8' },
        ],
      },
    ],
  }),

  /* ============================================================================
   * 13. LAPLACE – Stan nieustalony RLC (U_L(s), IVT/FVT, ilaplace, zera i bieguny)
   * ========================================================================== */
  example({
    id: 'skok-rlc',
    analysisTab: 'laplace',
    category: 'laplace',
    categories: ['laplace'],
    badge: 'Laplace · Stan nieustalony RLC',
    features: ['Operatorowe U_L(s)', 'Twierdzenia IVT i FVT', 'Rozkład ustalona/przejściowa', 'Mapa zer i biegunów'],
    title: 'Napięcie cewki po włączeniu zasilania (Laplace)',
    question: 'W chwili t = 0 zamykamy klucz K w obwodzie RLC o zerowej energii początkowej. Wyprowadź U_L(s), sprawdź wartości brzegowe IVT/FVT i wyznacz u_L(t).',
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
    steps: [
      { section: '1. Model operatorowy w dziedzinie s (warunki zerowe)' },
      {
        expr: 'sym(s)',
        comment: 'Deklaracja zmiennej operatorowej $s$ do symbolicznych przekształceń Laplace’a',
      },
      {
        expr: 'Y_p := 1/s + 1/(1 + 1/s)',
        comment: 'Admitancja operatorowa równoległej pary: cewka $1/(sL)$ oraz gałąź $R_2 + 1/(sC)$',
      },
      {
        expr: 'U_L_s := (6/s) / (1 + 1*Y_p)',
        comment: 'Z bilansu prądów $(E(s) - U_L)/R_1 = Y_p U_L$ dla skoku $E(s) = 6/s$',
      },
      { section: '2. Twierdzenia graniczne i mapa biegunów' },
      {
        expr: 'u_0_plus := ivt(U_L_s)',
        comment: 'Twierdzenie o wartości początkowej: w $t = 0^+$ cewka jest rozwarta, $C$ zwarte $\\Rightarrow$ dzielnik $R_1, R_2$ daje $3\\,\\text{V}$',
      },
      {
        expr: 'u_inf := fvt(U_L_s)',
        comment: 'Twierdzenie o wartości końcowej: po zaniku stanu przejściowego idealna cewka zwiera napięcie do $0\\,\\text{V}$',
      },
      {
        expr: 'poles(U_L_s)',
        comment: 'Para biegunów zespolonych sprzężonych $\\Rightarrow$ oscylacje gasnące $e^{-t/2}$',
      },
      { section: '3. Odwrotna transformata Laplace’a' },
      {
        expr: 'u_L := ilaplace(U_L_s)',
        comment: 'Automatyczny rozkład na ułamki proste i przebieg czasowy dla $t \\ge 0$',
      },
    ],
    plotGrid: true,
    plots: [
      {
        id: 'p1',
        width: 310,
        height: 220,
        title: 'Odpowiedź przejściowa u_L(t) dla t ≥ 0',
        kind: 'time',
        xMin: 0,
        xMax: 12,
        showDecomposition: true,
        series: [{ id: 's1', expr: 'laplace_U(L)', label: 'u_L(t)', color: '#1d4ed8' }],
      },
      {
        id: 'p2',
        width: 240,
        height: 220,
        title: 'Zera (○) i bieguny (×) U_L(s)',
        kind: 'polezero',
        xMin: -2,
        xMax: 1,
        series: [{ id: 's2', expr: 'laplace_U(L)', label: 'U_L(s)', color: '#1d4ed8' }],
      },
    ],
  }),

  /* ============================================================================
   * 14. LAPLACE – Komutacja przełącznika 1→2 z niezerowymi warunkami początkowymi
   * ========================================================================== */
  example({
    id: 'komutacja',
    analysisTab: 'laplace',
    category: 'laplace',
    categories: ['laplace'],
    badge: 'Laplace · Przełącznik 1→2',
    features: ['Przełącznik SPDT', 'Warunki początkowe t=0⁻', 'Symboliczne linsolve(s)', 'Odwrotna transformata'],
    title: 'Przełączenie z napięcia stałego na wykładnicze',
    question: 'Po długim zasilaniu napięciem 9 V przełącznik K przełącza obwód w t = 0 na źródło 4e⁻ᵗ V. Wyznacz u_C(t) z niezerowych warunków początkowych.',
    circuit: {
      defaultOmegaExpr: '1',
      laplaceInitMode: 'steady_state',
      couplings: [],
      components: [
        r('r1', 'R1', 120, 260, 90, '1'),
        r('r2', 'R2', 240, 160, 90, '2'),
        ind('l1', 'L', 240, 240, 90, '1'),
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
    steps: [
      { section: '1. Stan ustalony przed komutacją (t = 0⁻)' },
      {
        expr: 'i_0 := 9 / (2 + 1)',
        comment: 'Dla prądu stałego cewka jest zwarciem, kondensator przerwą: $i_L(0^-) = E/(R_2 + R_1) = 3\\,\\text{A}$',
      },
      {
        expr: 'u_0 := 1 * i_0',
        comment: 'Napięcie początkowe kondensatora $u_C(0^-) = R_1 i_L(0^-) = 3\\,\\text{V}$',
        inlinePair: true,
      },
      { section: '2. Układ równań operatorowych dla t ≥ 0' },
      {
        expr: 'sym(s)',
        comment: 'Źródła warunków początkowych w dziedzinie $s$: $L i_0$ przy cewce oraz $C u_0$ przy kondensatorze',
      },
      {
        expr: 'E_s := 4 / (s + 1)',
        comment: 'Transformata nowego źródła wykładniczego $\\mathcal{L}\\{4e^{-t}\\mathbf{1}(t)\\}$',
      },
      {
        expr: 'linsolve([I_s = U_s + s*U_s - u_0, (2 + s)*I_s + U_s = E_s + i_0], [U_s, I_s])',
        comment: 'Symboliczne rozwiązanie układu KCL i KVL w dziedzinie $s$ daje dokładne $U_C(s)$ i $I_L(s)$',
      },
      { section: '3. Weryfikacja ciągłości i powrót do czasu' },
      {
        expr: 'u_0_check := ivt(U_s)',
        comment: 'Sprawdzenie ciągłości napięcia kondensatora: $u_C(0^+) = u_C(0^-) = 3\\,\\text{V}$',
      },
      {
        expr: 'u_C := ilaplace(U_s)',
        comment: 'Dokładna odpowiedź czasowa $u_C(t)$ – porównaj z symulatorem Laplace’a poniżej',
      },
    ],
    plots: [
      {
        id: 'p1',
        width: 420,
        height: 235,
        title: 'Napięcie u_C(t) oraz prąd i_L(t) dla t ≥ 0',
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

  /* ============================================================================
   * 15. LAPLACE – Impuls Diraca δ(t) po odłączeniu dwóch cewek
   * ========================================================================== */
  example({
    id: 'impuls-cewek',
    analysisTab: 'laplace',
    category: 'laplace',
    categories: ['laplace'],
    badge: 'Laplace · Impuls Diraca δ(t)',
    features: ['Impuls Diraca δ(t)', 'Skok prądu cewek', 'Operatorowe U_A(s)', 'Odwrotna transformata'],
    title: 'Impuls napięcia δ(t) po odłączeniu dwóch cewek',
    question: 'Otwarcie klucza K przerywa sumę prądów dwóch równoległych gałęzi RL. Wyznacz pole impulsu Diraca w punkcie A oraz przebiegi prądów po komutacji.',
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
    steps: [
      { section: '1. Prądy ustalone przed otwarciem klucza (t = 0⁻)' },
      {
        expr: 'i_10 := 12 / 3',
        comment: 'Prąd w górnej gałęzi $i_1(0^-) = E / R_1 = 4\\,\\text{A}$',
      },
      {
        expr: 'i_20 := 12 / 4',
        comment: 'Prąd w dolnej gałęzi $i_2(0^-) = E / R_2 = 3\\,\\text{A}$',
        inlinePair: true,
      },
      { section: '2. Zasada zachowania strumienia i pole impulsu K' },
      {
        expr: 'K := -(i_10 + i_20) / (1/1 + 1/2)',
        comment: 'Po otwarciu $i_1(0^+) + i_2(0^+) = 0$ wymusza skok prądów i impuls napięcia $K = -\\frac{14}{3}\\,\\text{V\\cdot s}$',
      },
      {
        expr: 'i_1_plus := i_10 + K / 1',
        comment: 'Prąd w $t = 0^+$ po komutacji: $i_1(0^+) = -\\frac{2}{3}\\,\\text{A}$ (w zamkniętej pętli $i_2 = -i_1$)',
      },
      { section: '3. Transformata operatorowa i impuls Diraca δ(t)' },
      {
        expr: 'sym(s)',
        comment: 'Bilans KCL w węźle A po otwarciu klucza daje niewłaściwą funkcję wymierną $U_A(s)$',
      },
      {
        expr: 'U_A_s := -(1*i_10/(s + 3) + 2*i_20/(2*s + 4)) / (1/(s + 3) + 1/(2*s + 4))',
        comment: 'Stopień licznika = stopień mianownika $\\Rightarrow$ po wydzieleniu całości pojawia się stała $-\\frac{14}{3}$',
      },
      {
        expr: 'u_A := ilaplace(U_A_s)',
        comment: 'Silnik automatycznie wyodrębnia składową impulsową $-\\frac{14}{3}\\delta(t)$ oraz zanik wykładniczy!',
      },
    ],
    plots: [
      {
        id: 'p1',
        width: 440,
        height: 215,
        title: 'Prądy gałęziowe i₁(t) oraz i₂(t) po rozłączeniu (t ≥ 0⁺)',
        kind: 'time',
        xMin: 0,
        xMax: 3,
        series: [
          { id: 's1', expr: 'laplace_I(L1)', label: 'i_L1(t)', color: '#1d4ed8' },
          { id: 's2', expr: 'laplace_I(L2)', label: 'i_L2(t)', color: '#b91c1c' },
        ],
      },
    ],
  }),

  /* ============================================================================
   * 16. LAPLACE – Impuls prostokątny RC (suwaki E, T, U0)
   * ========================================================================== */
  example({
    id: 'impuls-rc',
    analysisTab: 'laplace',
    category: 'laplace',
    categories: ['laplace'],
    badge: 'Laplace · Impuls prostokątny RC',
    features: ['Suwaki E, T, U₀', 'Warunek początkowy U₀', 'Opóźnienie e^(-Ts)', 'Wykres z wymuszeniem'],
    title: 'Ładowanie kondensatora krótkim impulsem prostokątnym',
    question: 'Kondensator ma napięcie początkowe U₀ = 2 V. Zbadaj odpowiedź układu RC na impuls o amplitudzie E i czasie trwania T, przesuwając suwaki.',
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
    steps: [
      { section: '1. Parametry impulsu i warunek początkowy' },
      {
        expr: 'E := 12',
        comment: 'Amplituda impulsu prostokątnego $E$ [V]',
        slider: { enabled: true, min: 1, max: 24, step: 1 },
      },
      {
        expr: 'T := 4',
        comment: 'Czas trwania impulsu $T$ [s]',
        slider: { enabled: true, min: 0.4, max: 6, step: 0.2 },
        inlinePair: true,
      },
      {
        expr: 'U0 := 2',
        comment: 'Napięcie początkowe kondensatora $u_C(0^-)$ [V]',
        slider: { enabled: true, min: -10, max: 15, step: 0.5 },
      },
      {
        expr: 'R := 2',
        comment: 'Rezystancja $R$ [Ω]',
      },
      {
        expr: 'C := 1',
        comment: 'Pojemność $C$ [F]',
        inlinePair: true,
      },
      { section: '2. Stała czasowa i rozwiązanie operatorowe' },
      {
        expr: 'tau := R * C',
        comment: 'Stała czasowa obwodu $\\tau = RC = 2\\,\\text{s}$',
      },
      {
        expr: 'u_C_an := ilaplace((E*(1 - exp(-T*s))/s + tau*U0) / (tau*s + 1))',
        comment: 'Odwrotna transformata z członem opóźnionym $e^{-Ts}$ – przelicza się na żywo z suwakami!',
      },
      {
        expr: 'u_peak := u_C_an(T)',
        comment: 'Maksymalne napięcie kondensatora na końcu impulsu $u_C(T^-)$',
      },
    ],
    plots: [
      {
        id: 'p1',
        width: 440,
        height: 245,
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

  /* ============================================================================
   * 17. LAPLACE – Twierdzenie o opóźnieniu i ekstremum (pochodna symboliczna + solve)
   * ========================================================================== */
  example({
    id: 'opoznienie',
    category: 'laplace',
    categories: ['laplace'],
    badge: 'Laplace · Opóźnienie i diff()',
    features: ['ilaplace + e^(-2s)', 'Pochodna diff(h, t)', 'Solver solve()', 'Wykres przesunięcia'],
    title: 'Odwrotna transformata Laplace’a z opóźnieniem i ekstremum',
    question: 'Odtwórz sygnał o transformacie F(s) = 6e⁻²ˢ / [(s + 1)(s + 4)] i wyznacz dokładną chwilę osiągnięcia jego maksimum.',
    circuit: { components: [], wires: [], couplings: [], defaultOmegaExpr: '1', laplaceInitMode: 'zero' },
    steps: [
      { section: '1. Rozkład bazowej funkcji i twierdzenie o opóźnieniu' },
      {
        expr: 'h := ilaplace(6 / ((s + 1)*(s + 4)))',
        comment: 'Odkładamy czynnik $e^{-2s}$ – ułamki proste dają dwa zanikające wykładniki',
      },
      {
        expr: 'f := ilaplace(6*exp(-2*s) / ((s + 1)*(s + 4)))',
        comment: 'Mnożenie przez $e^{-2s}$ przesuwa przebieg o $2\\,\\text{s}$ w prawo ($f(t) = h(t-2)\\mathbf{1}(t-2)$)',
      },
      { section: '2. Wyznaczenie maksimum za pomocą pochodnej symbolicznej' },
      {
        expr: 'h_f(t) := 2*(exp(-t) - exp(-4*t))',
        comment: 'Zapis funkcyjny $h(\\tau)$ dla $\\tau = t - 2 > 0$',
      },
      {
        expr: 'dh := diff(h_f, t)',
        comment: 'Symboliczna pochodna $h\'(\\tau) = \\frac{\\mathrm{d}h}{\\mathrm{d}\\tau}$',
      },
      {
        expr: 'solve(dh(tau) = 0, tau)',
        comment: 'Miejsce zerowe pochodnej: $e^{3\\tau} = 4 \\Rightarrow \\tau = \\frac{\\ln 4}{3} \\approx 0{,}462\\,\\text{s}$',
      },
      {
        expr: 't_max := 2 + tau',
        comment: 'Rzeczywista chwila maksimum opóźnionego sygnału $f(t)$',
      },
      {
        expr: 'f_max := f(t_max)',
        comment: 'Wartość szczytowa sygnału $f(t_{\\max})$',
      },
    ],
    plots: [
      {
        id: 'p1',
        width: 440,
        height: 250,
        title: 'Odpowiedź przed (h) i po opóźnieniu o 2 s (f)',
        kind: 'time',
        xMin: 0,
        xMax: 8,
        series: [
          { id: 's1', expr: 'h(t)', label: 'h(t)', color: '#0f766e' },
          { id: 's2', expr: 'f(t)', label: 'f(t)', color: '#1d4ed8' },
        ],
      },
    ],
  }),
];
