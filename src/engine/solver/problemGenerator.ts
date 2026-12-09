import {
  defaultSourceConfig,
  type CircuitComponent,
  type CircuitData,
  type Wire,
} from '../../types/circuit';
import type { WorkspaceDocument } from '../../types/canvas';
import { cAbs, cSub, fmtNumPlain, type Complex } from '../complex';
import { evalSimpleExprToComplex, evalSimpleExprToReal } from '../math/evaluator';
import type { FinalAnswer, SolverMethod, SolverTarget } from './types';

export type ProblemTopic =
  | 'random'
  | 'dc_reduction'
  | 'dc_mpo'
  | 'ac_symbolic'
  | 'ac_mpo_source'
  | 'ac_mnw'
  | 'thevenin'
  | 'superposition'
  | 'laplace';

export type ProblemDifficulty = 'podstawowy' | 'kolokwium' | 'egzamin';

export interface TopicMeta {
  id: ProblemTopic;
  label: string;
  shortLabel: string;
  description: string;
  badge: string;
}

export const GENERATOR_TOPICS: TopicMeta[] = [
  {
    id: 'random',
    label: 'Losowy temat (mix)',
    shortLabel: 'Losowo',
    description: 'Mieszanka wszystkich działów Teorii Obwodów',
    badge: 'MIX',
  },
  {
    id: 'ac_mpo_source',
    label: 'AC 2 oczka + zamiana źródeł (MPO)',
    shortLabel: 'AC MPO',
    description: 'Klasyk z kolokwium: źródło prądowe równolegle z R i C → zamiana na E_z → MPO',
    badge: 'HIT KOLOKWIUM',
  },
  {
    id: 'dc_reduction',
    label: 'Redukcja sieci rezystorów (R_AB)',
    shortLabel: 'Redukcja DC',
    description: 'Połączenia szeregowe, równoległe, drabinki i mostki Δ→Y',
    badge: 'DC',
  },
  {
    id: 'dc_mpo',
    label: 'Obwód DC — oczka i prawa Kirchhoffa',
    shortLabel: 'Oczka DC',
    description: 'Układy 2- i 3-oczkowe ze źródłami napięcia i prądu',
    badge: 'DC',
  },
  {
    id: 'ac_symbolic',
    label: 'AC Metoda symboliczna (RLC)',
    shortLabel: 'RLC AC',
    description: 'Obwody sinusoidalne z ładnymi reaktancjami X_L i X_C',
    badge: 'AC',
  },
  {
    id: 'ac_mnw',
    label: 'Metoda napięć węzłowych (MNW)',
    shortLabel: 'MNW',
    description: 'Układy 2- i 3-węzłowe ze źródłami prądowymi i napięciowymi (DC/AC)',
    badge: 'MNW',
  },
  {
    id: 'thevenin',
    label: 'Thévenin, Norton i moc P_max',
    shortLabel: 'Thévenin',
    description: 'Dwójnik zastępczy E_g, Z_g oraz dopasowanie na maksymalną moc czynną',
    badge: 'DWÓJNIK',
  },
  {
    id: 'superposition',
    label: 'Metoda superpozycji (1 lub 2 ω)',
    shortLabel: 'Superpozycja',
    description: 'Dwa lub trzy źródła (w tym różne częstotliwości ω₁ ≠ ω₂)',
    badge: 'SUPERPOZYCJA',
  },
  {
    id: 'laplace',
    label: 'Stany nieustalone — Laplace (t ≥ 0)',
    shortLabel: 'Laplace',
    description: 'Komutacja klucza w t = 0, obwody RC / RL / RLC',
    badge: 'LAPLACE',
  },
];

export interface GeneratedProblem {
  seed: string;
  topic: Exclude<ProblemTopic, 'random'>;
  difficulty: ProblemDifficulty;
  title: string;
  statement: string;
  hint: string;
  doc: WorkspaceDocument;
  recommendedTarget: SolverTarget;
  recommendedMethod: SolverMethod;
}

/* ============================================================================
 * Seeded PRNG (deterministic & reproducible from short readable seed)
 * ========================================================================== */

function hashSeed(seedStr: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

type Rng = () => number;

function makeRng(seedStr: string): Rng {
  let state = hashSeed(seedStr) || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(rng: Rng, items: readonly T[]): T {
  return items[Math.floor(rng() * items.length)];
}

export function createRandomSeed(topic: ProblemTopic = 'random'): string {
  const prefMap: Record<ProblemTopic, string> = {
    random: 'MIX',
    dc_reduction: 'RED',
    dc_mpo: 'DC',
    ac_symbolic: 'RLC',
    ac_mpo_source: 'MPO',
    ac_mnw: 'MNW',
    thevenin: 'THV',
    superposition: 'SUP',
    laplace: 'LAP',
  };
  const num = 1000 + Math.floor(Math.random() * 9000);
  return `${prefMap[topic]}-${num}`;
}

/* ============================================================================
 * Clean Schematic Builders (strictly 20px grid-aligned, zero pin mismatches!)
 * ========================================================================== */

function wire(id: string, pts: Array<[number, number]>): Wire {
  return { id, points: pts.map(([x, y]) => ({ x, y })) };
}

function compR(id: string, label: string, x: number, y: number, rot: 0 | 90 | 180 | 270, val: number | string): CircuitComponent {
  return { id, kind: 'resistor', label, x, y, rotation: rot, valueExpr: String(val) };
}

function compL(id: string, label: string, x: number, y: number, rot: 0 | 90 | 180 | 270, val: string): CircuitComponent {
  return { id, kind: 'inductor', label, x, y, rotation: rot, valueExpr: val };
}

function compC(id: string, label: string, x: number, y: number, rot: 0 | 90 | 180 | 270, val: string): CircuitComponent {
  return { id, kind: 'capacitor', label, x, y, rotation: rot, valueExpr: val };
}

function compGnd(id: string, x: number, y: number): CircuitComponent {
  return { id, kind: 'ground', label: 'GND', x, y: y + 20, rotation: 0, valueExpr: '' };
}

function compTerm(id: string, label: string, x: number, y: number, role: 'A' | 'B', side: 'left' | 'right'): CircuitComponent {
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

function formatLValue(L: number): { expr: string; display: string } {
  if (L >= 0.05) {
    const s = Number(L.toPrecision(4)).toString();
    return { expr: s, display: `${s.replace('.', ',')} H` };
  }
  const mh = Number((L * 1000).toPrecision(4)).toString();
  return { expr: `${mh}m`, display: `${mh.replace('.', ',')} mH` };
}

function formatCValue(C: number): { expr: string; display: string } {
  if (C >= 1e-3) {
    const mf = Number((C * 1000).toPrecision(4)).toString();
    return { expr: `${mf}m`, display: `${mf.replace('.', ',')} mF` };
  }
  const uf = Number((C * 1e6).toPrecision(4)).toString();
  return { expr: `${uf}u`, display: `${uf.replace('.', ',')} µF` };
}

function phaseChoice(rng: Rng, allowZero = true): { expr: string; tex: string; label: string } {
  const opts = [
    ...(allowZero ? [{ expr: '0', tex: '', label: '0' }] : []),
    { expr: 'pi/2', tex: ' + \\frac{\\pi}{2}', label: '+π/2' },
    { expr: '-pi/2', tex: ' - \\frac{\\pi}{2}', label: '−π/2' },
    { expr: 'pi/4', tex: ' + \\frac{\\pi}{4}', label: '+π/4' },
    { expr: '-pi/4', tex: ' - \\frac{\\pi}{4}', label: '−π/4' },
  ];
  return pick(rng, opts);
}

function makeDoc(
  id: string,
  title: string,
  statement: string,
  circuit: CircuitData
): WorkspaceDocument {
  return {
    id,
    title,
    circuit,
    mathBlocks: [],
    plotBlocks: [],
    noteBlocks: [
      {
        id: 'gen_task',
        x: 60,
        y: 12,
        width: 520,
        fontSize: 'md',
        format: 'solution',
        text: `${title}\n${statement}`,
      },
    ],
    viewport: { x: 40, y: 30, zoom: 0.95 },
  };
}

/* ============================================================================
 * 8 Parametric Circuit Generators
 * ========================================================================== */

function genAcMpoSourceTransform(rng: Rng, diff: ProblemDifficulty, seed: string): GeneratedProblem {
  // Classic 2-mesh AC circuit with source transformation (exact family of image.png!)
  const omega = pick(rng, [10, 20, 50, 100, 200]);
  const r1 = pick(rng, [2, 4, 5, 8, 10]);
  const r2 = pick(rng, [2, 4, 5, 8, 10]);
  const xl = pick(rng, [2, 4, 5, 8, 10]);
  // On kolokwium/podstawowy, 50% chance of nice resonance X_C = X_L or X_C = R_2!
  const xc = diff === 'egzamin'
    ? pick(rng, [2, 4, 5, 8, 10])
    : rng() < 0.5 ? r2 : xl;

  const L = formatLValue(xl / omega);
  const C = formatCValue(1 / (omega * xc));

  const eRms = pick(rng, [10, 12, 15, 20, 24, 30]);
  const jRms = pick(rng, [2, 3, 4, 5, 6]);
  const ePhase = diff === 'podstawowy' ? { expr: '0', tex: '', label: '0' } : phaseChoice(rng, true);
  const jPhase = pick(rng, [
    { expr: 'pi/2', tex: ' + \\frac{\\pi}{2}', label: '+π/2' },
    { expr: '-pi/2', tex: ' - \\frac{\\pi}{2}', label: '−π/2' },
    { expr: '0', tex: '', label: '0' },
  ]);

  const includeCap = diff !== 'podstawowy' || rng() < 0.7;
  const swapMiddleToCap = diff === 'egzamin' && rng() < 0.35;

  // Layout:
  // Left vertical E(120,260,rot=270), top-left horizontal R1(200,160,rot=0)
  // Middle vertical L (or C) at (300,260,rot=90 -> pin0 top(300,220), pin1 bottom(300,300) -> dir=+1 is DOWN!)
  // Right parallel branches between top rail y=160 and bottom rail y=340:
  //   R2 at (400,260,rot=90), C at (480,260,rot=90), J at (560,260,rot=270 -> arrow UP!)
  const middleId = swapMiddleToCap ? 'c_mid' : 'l_mid';
  const middleLabel = swapMiddleToCap ? 'C1' : 'L';
  const middleComp = swapMiddleToCap
    ? compC(middleId, middleLabel, 300, 260, 90, C.expr)
    : compL(middleId, middleLabel, 300, 260, 90, L.expr);

  const components: CircuitComponent[] = [
    {
      id: 'e1',
      kind: 'voltage_source',
      label: 'e',
      x: 120,
      y: 260,
      rotation: 270,
      valueExpr: '',
      source: {
        ...defaultSourceConfig('ac_sin'),
        amplitudeExpr: `${eRms}*sqrt(2)`,
        omegaExpr: String(omega),
        phaseExpr: ePhase.expr,
      },
    },
    compR('r1', 'R1', 200, 160, 0, r1),
    middleComp,
    compR('r2', 'R2', 400, 260, 90, r2),
    ...(includeCap
      ? [swapMiddleToCap ? compL('l_right', 'L2', 480, 260, 90, L.expr) : compC('c1', 'C', 480, 260, 90, C.expr)]
      : []),
    {
      id: 'j1',
      kind: 'current_source',
      label: 'j',
      x: includeCap ? 560 : 480,
      y: 260,
      rotation: 270,
      valueExpr: '',
      source: {
        ...defaultSourceConfig('ac_sin'),
        amplitudeExpr: `${jRms}*sqrt(2)`,
        omegaExpr: String(omega),
        phaseExpr: jPhase.expr,
      },
    },
    compGnd('gnd', 300, 340),
  ];

  const rightX = includeCap ? 560 : 480;
  const wires: Wire[] = [
    wire('w_e_top', [[120, 220], [120, 160], [160, 160]]),
    wire('w_top_bus', [[240, 160], [300, 160], [400, 160], [rightX, 160]]),
    wire('w_mid_top', [[300, 160], [300, 220]]),
    wire('w_r2_top', [[400, 160], [400, 220]]),
    ...(includeCap ? [wire('w_c_top', [[480, 160], [480, 220]])] : []),
    wire('w_j_top', [[rightX, 160], [rightX, 220]]),
    wire('w_bot_bus', [[120, 300], [120, 340], [300, 340], [400, 340], [rightX, 340]]),
    wire('w_mid_bot', [[300, 300], [300, 340]]),
    wire('w_r2_bot', [[400, 300], [400, 340]]),
    ...(includeCap ? [wire('w_c_bot', [[480, 300], [480, 340]])] : []),
    wire('w_j_bot', [[rightX, 300], [rightX, 340]]),
  ];

  const askDown = rng() < 0.8;
  const dir: 1 | -1 = askDown ? 1 : -1;
  const eTimeStr = `${eRms}√2·sin(${omega}t${ePhase.expr === '0' ? '' : ePhase.label}) V`;
  const jTimeStr = `${jRms}√2·sin(${omega}t${jPhase.expr === '0' ? '' : jPhase.label}) A`;

  const statement =
    `Obwód AC (ω = ${omega} rad/s): gałąź lewa e(t) = ${eTimeStr} szeregowo z R1 = ${r1} Ω; ` +
    `gałąź środkowa ${middleLabel} = ${swapMiddleToCap ? C.display : L.display}; ` +
    `gałąź prawa j(t) = ${jTimeStr} ∥ R2 = ${r2} Ω${includeCap ? ` ∥ ${swapMiddleToCap ? `L2 = ${L.display}` : `C = ${C.display}`}` : ''}. ` +
    `Wyznacz przebieg czasowy prądu i_${middleLabel}(t) (zwrot ${askDown ? 'w dół ↓' : 'w górę ↑'}) metodą prądów oczkowych.`;

  return {
    seed,
    topic: 'ac_mpo_source',
    difficulty: diff,
    title: `Zadanie AC (MPO + zamiana źródła) · ${seed}`,
    statement,
    hint: `Policz impedancje przy ω = ${omega} rad/s, połącz równolegle elementy w prawej gałęzi, zamień źródło prądowe j na napięciowe E_z = J·Z_p i ułóż równania dla 2 oczek.`,
    doc: makeDoc(`gen_${seed}`, `Zadanie AC (MPO) · ${seed}`, statement, {
      components,
      wires,
      couplings: [],
      defaultOmegaExpr: String(omega),
      laplaceInitMode: 'steady_state',
    }),
    recommendedTarget: { kind: 'branch_current', componentId: middleId, direction: dir },
    recommendedMethod: 'mpo',
  };
}

function genDcReduction(rng: Rng, diff: ProblemDifficulty, seed: string): GeneratedProblem {
  const vals = [2, 3, 4, 6, 8, 10, 12, 15, 20];
  const r1 = pick(rng, vals);
  const r2 = pick(rng, vals);
  const r3 = pick(rng, vals);
  const r4 = pick(rng, vals);
  const r5 = pick(rng, vals);

  if (diff === 'egzamin') {
    // Non-trivial Wheatstone bridge (needs Δ → Y!)
    const components: CircuitComponent[] = [
      compTerm('ta', 'A', 120, 240, 'A', 'left'),
      compR('r1', 'R1', 200, 180, 0, r1),
      compR('r2', 'R2', 200, 300, 0, r2),
      compR('r5', 'R5', 280, 240, 90, r5),
      compR('r3', 'R3', 360, 180, 0, r3),
      compR('r4', 'R4', 360, 300, 0, r4),
      compTerm('tb', 'B', 440, 240, 'B', 'right'),
      compGnd('gnd', 440, 240),
    ];
    const wires: Wire[] = [
      wire('w1', [[120, 240], [140, 240], [140, 180], [160, 180]]),
      wire('w2', [[140, 240], [140, 300], [160, 300]]),
      wire('w3', [[240, 180], [280, 180], [320, 180]]),
      wire('w4', [[280, 180], [280, 200]]),
      wire('w5', [[240, 300], [280, 300], [320, 300]]),
      wire('w6', [[280, 280], [280, 300]]),
      wire('w7', [[400, 180], [420, 180], [420, 240], [440, 240]]),
      wire('w8', [[400, 300], [420, 300], [420, 240]]),
    ];
    const statement = `Dany jest mostek rezystorowy: R1 = ${r1} Ω, R2 = ${r2} Ω, R3 = ${r3} Ω, R4 = ${r4} Ω oraz przekątna R5 = ${r5} Ω. Wyznacz rezystancję zastępczą R_AB między zaciskami A i B (zastosuj transfigurację Δ → Y).`;
    return {
      seed,
      topic: 'dc_reduction',
      difficulty: diff,
      title: `Mostek rezystorowy (Δ → Y) · ${seed}`,
      statement,
      hint: 'Mostek nie redukuje się szeregowo-równolegle — zamień lewy trójkąt (R1, R2, R5) na gwiazdę!',
      doc: makeDoc(`gen_${seed}`, `Redukcja mostka · ${seed}`, statement, {
        components,
        wires,
        couplings: [],
        defaultOmegaExpr: '0',
        laplaceInitMode: 'steady_state',
      }),
      recommendedTarget: { kind: 'equivalent_z' },
      recommendedMethod: 'reduction',
    };
  }

  // Ladder / series-parallel resistor network (4 or 5 resistors)
  const is5 = diff === 'kolokwium';
  const components: CircuitComponent[] = [
    compTerm('ta', 'A', 120, 180, 'A', 'left'),
    compTerm('tb', 'B', 120, 320, 'B', 'left'),
    compGnd('gnd', 120, 320),
    compR('r1', 'R1', 200, 180, 0, r1),
    compR('r2', 'R2', 280, 250, 90, r2),
    compR('r3', 'R3', 360, 180, 0, r3),
    compR('r4', 'R4', 440, 250, 90, r4),
    ...(is5 ? [compR('r5', 'R5', 520, 250, 90, r5)] : []),
  ];
  const rightX = is5 ? 520 : 440;
  const wires: Wire[] = [
    wire('w1', [[120, 180], [160, 180]]),
    wire('w2', [[240, 180], [280, 180], [320, 180]]),
    wire('w3', [[280, 180], [280, 210]]),
    wire('w4', [[400, 180], [440, 180], [rightX, 180]]),
    wire('w5', [[440, 180], [440, 210]]),
    ...(is5 ? [wire('w5b', [[520, 180], [520, 210]])] : []),
    wire('w6', [[120, 320], [280, 320], [440, 320], [rightX, 320]]),
    wire('w7', [[280, 290], [280, 320]]),
    wire('w8', [[440, 290], [440, 320]]),
    ...(is5 ? [wire('w8b', [[520, 290], [520, 320]])] : []),
  ];
  const statement = `Wyznacz rezystancję zastępczą R_AB widzianą z zacisków A–B drabinki rezystorów: R1 = ${r1} Ω, R2 = ${r2} Ω, R3 = ${r3} Ω, R4 = ${r4} Ω${is5 ? `, R5 = ${r5} Ω` : ''}.`;
  return {
    seed,
    topic: 'dc_reduction',
    difficulty: diff,
    title: `Redukcja drabinki rezystorów · ${seed}`,
    statement,
    hint: 'Zacznij zwijać obwód od prawej strony (od najdalszej gałęzi) w stronę zacisków A–B.',
    doc: makeDoc(`gen_${seed}`, `Redukcja R_AB · ${seed}`, statement, {
      components,
      wires,
      couplings: [],
      defaultOmegaExpr: '0',
      laplaceInitMode: 'steady_state',
    }),
    recommendedTarget: { kind: 'equivalent_z' },
    recommendedMethod: 'reduction',
  };
}

function genDcMpo(rng: Rng, diff: ProblemDifficulty, seed: string): GeneratedProblem {
  const r1 = pick(rng, [2, 3, 4, 5, 6]);
  const r2 = pick(rng, [2, 4, 6, 8, 10]);
  const r3 = pick(rng, [2, 3, 4, 5, 6]);
  const e1 = pick(rng, [6, 10, 12, 15, 18, 20, 24]);
  const e2 = pick(rng, [4, 6, 8, 10, 12, 16]);
  const withCurrentSource = diff === 'egzamin' || (diff === 'kolokwium' && rng() < 0.5);
  const jVal = pick(rng, [1, 2, 3, 4]);

  const components: CircuitComponent[] = [
    {
      id: 'e1',
      kind: 'voltage_source',
      label: 'E1',
      x: 120,
      y: 260,
      rotation: 270,
      valueExpr: '',
      source: { ...defaultSourceConfig('dc'), dcExpr: String(e1) },
    },
    compR('r1', 'R1', 200, 160, 0, r1),
    compR('r2', 'R2', 300, 260, 90, r2),
    compR('r3', 'R3', 400, 160, 0, r3),
    withCurrentSource
      ? {
          id: 'j1',
          kind: 'current_source',
          label: 'J1',
          x: 500,
          y: 260,
          rotation: 270,
          valueExpr: '',
          source: { ...defaultSourceConfig('dc'), dcExpr: String(jVal) },
        }
      : {
          id: 'e2',
          kind: 'voltage_source',
          label: 'E2',
          x: 500,
          y: 260,
          rotation: 270,
          valueExpr: '',
          source: { ...defaultSourceConfig('dc'), dcExpr: String(e2) },
        },
    compGnd('gnd', 300, 340),
  ];

  const wires: Wire[] = [
    wire('w1', [[120, 220], [120, 160], [160, 160]]),
    wire('w2', [[240, 160], [300, 160], [360, 160]]),
    wire('w3', [[300, 160], [300, 220]]),
    wire('w4', [[440, 160], [500, 160], [500, 220]]),
    wire('w5', [[120, 300], [120, 340], [300, 340], [500, 340], [500, 300]]),
    wire('w6', [[300, 300], [300, 340]]),
  ];

  const askVoltage = rng() < 0.35;
  const statement =
    `Obwód DC dwuoczkowy: E1 = ${e1} V, R1 = ${r1} Ω, R2 = ${r2} Ω (gałąź środkowa), R3 = ${r3} Ω oraz ` +
    (withCurrentSource ? `źródło prądowe J1 = ${jVal} A (w górę). ` : `źródło napięciowe E2 = ${e2} V (w górę). `) +
    `Wyznacz ${askVoltage ? 'napięcie U_R2 na rezystorze R2' : 'prąd I_R2 płynący w dół przez rezystor R2'} metodą prądów oczkowych.`;

  return {
    seed,
    topic: 'dc_mpo',
    difficulty: diff,
    title: `Dwa oczka DC (MPO) · ${seed}`,
    statement,
    hint: withCurrentSource
      ? 'Prawe oczko zawiera źródło prądowe J1 — jego prąd oczkowy jest od razu znany!'
      : 'Ułóż 2 równania oczkowe dla I1 i I2 (zgodnie z ruchem wskazówek zegara), a potem policz I_R2 = I1 − I2.',
    doc: makeDoc(`gen_${seed}`, `Oczka DC · ${seed}`, statement, {
      components,
      wires,
      couplings: [],
      defaultOmegaExpr: '0',
      laplaceInitMode: 'steady_state',
    }),
    recommendedTarget: askVoltage
      ? { kind: 'branch_voltage', componentId: 'r2', polarity: 1 }
      : { kind: 'branch_current', componentId: 'r2', direction: 1 },
    recommendedMethod: 'mpo',
  };
}

function genAcSymbolic(rng: Rng, diff: ProblemDifficulty, seed: string): GeneratedProblem {
  const omega = pick(rng, [10, 20, 50, 100, 500, 1000]);
  const r1 = pick(rng, [2, 4, 5, 6, 8, 10]);
  const r2 = pick(rng, [4, 5, 8, 10]);
  const xl = pick(rng, [2, 4, 5, 8, 10]);
  const xc = pick(rng, [2, 4, 5, 8, 10]);
  const eRms = pick(rng, [10, 12, 20, 24, 30]);
  const L = formatLValue(xl / omega);
  const C = formatCValue(1 / (omega * xc));
  const ph = diff === 'podstawowy' ? { expr: '0', tex: '', label: '0' } : phaseChoice(rng, true);

  // Series-parallel RLC: E + R1 in series with (L || C) or (R2+L || C)
  const withR2 = diff !== 'podstawowy';
  const components: CircuitComponent[] = [
    {
      id: 'e1',
      kind: 'voltage_source',
      label: 'e',
      x: 120,
      y: 260,
      rotation: 270,
      valueExpr: '',
      source: {
        ...defaultSourceConfig('ac_sin'),
        amplitudeExpr: `${eRms}*sqrt(2)`,
        omegaExpr: String(omega),
        phaseExpr: ph.expr,
      },
    },
    compR('r1', 'R1', 200, 160, 0, r1),
    compL('l1', 'L', 300, 260, 90, L.expr),
    ...(withR2 ? [compR('r2', 'R2', 400, 260, 90, r2)] : []),
    compC('c1', 'C', withR2 ? 480 : 400, 260, 90, C.expr),
    compGnd('gnd', 300, 340),
  ];

  const rightX = withR2 ? 480 : 400;
  const wires: Wire[] = [
    wire('w1', [[120, 220], [120, 160], [160, 160]]),
    wire('w2', [[240, 160], [300, 160], [rightX, 160]]),
    wire('w3', [[300, 160], [300, 220]]),
    ...(withR2 ? [wire('w4', [[400, 160], [400, 220]])] : []),
    wire('w5', [[rightX, 160], [rightX, 220]]),
    wire('w6', [[120, 300], [120, 340], [300, 340], [rightX, 340]]),
    wire('w7', [[300, 300], [300, 340]]),
    ...(withR2 ? [wire('w8', [[400, 300], [400, 340]])] : []),
    wire('w9', [[rightX, 300], [rightX, 340]]),
  ];

  const targetChoices: Array<{ target: SolverTarget; desc: string }> = [
    { target: { kind: 'branch_voltage', componentId: 'c1', polarity: 1 }, desc: 'napięcie u_C(t) na kondensatorze C' },
    { target: { kind: 'branch_current', componentId: 'l1', direction: 1 }, desc: 'prąd i_L(t) płynący w dół przez cewkę L' },
    { target: { kind: 'branch_current', componentId: 'r1', direction: 1 }, desc: 'prąd główny i_R1(t) wypływający ze źródła' },
  ];
  const chosen = pick(rng, targetChoices);
  const statement =
    `Obwód AC (ω = ${omega} rad/s) zasilany źródłem e(t) = ${eRms}√2·sin(${omega}t${ph.expr === '0' ? '' : ph.label}) V. ` +
    `Dane: R1 = ${r1} Ω, L = ${L.display}, C = ${C.display}${withR2 ? `, R2 = ${r2} Ω` : ''}. ` +
    `Wyznacz ${chosen.desc} metodą symboliczną.`;

  return {
    seed,
    topic: 'ac_symbolic',
    difficulty: diff,
    title: `Obwód AC (metoda symboliczna) · ${seed}`,
    statement,
    hint: `Oblicz Z_L = jωL = j${xl} Ω oraz Z_C = −j/(ωC) = −j${xc} Ω, a potem zredukuj równoległą część układu.`,
    doc: makeDoc(`gen_${seed}`, `RLC AC · ${seed}`, statement, {
      components,
      wires,
      couplings: [],
      defaultOmegaExpr: String(omega),
      laplaceInitMode: 'steady_state',
    }),
    recommendedTarget: chosen.target,
    recommendedMethod: 'reduction',
  };
}

function genAcMnw(rng: Rng, diff: ProblemDifficulty, seed: string): GeneratedProblem {
  const isAC = diff !== 'podstawowy' || rng() < 0.5;
  const omega = isAC ? pick(rng, [10, 20, 50, 100]) : 0;
  const r1 = pick(rng, [2, 4, 5, 10]);
  const r2 = pick(rng, [2, 4, 5, 10]);
  const xl = pick(rng, [2, 4, 5, 10]);
  const eVal = pick(rng, [10, 12, 16, 20]);
  const jVal = pick(rng, [2, 3, 4, 5]);
  const L = formatLValue(xl / (omega || 1));

  // 2-node circuit: J1 (left up) || R1 (down) -- R2 (top bridge) -- L/R3 (down) || E1 (right up)
  const r3 = pick(rng, [2, 4, 5, 8]);
  const components: CircuitComponent[] = [
    {
      id: 'j1',
      kind: 'current_source',
      label: isAC ? 'j' : 'J',
      x: 120,
      y: 260,
      rotation: 270,
      valueExpr: '',
      source: isAC
        ? { ...defaultSourceConfig('ac_sin'), amplitudeExpr: `${jVal}*sqrt(2)`, omegaExpr: String(omega), phaseExpr: '0' }
        : { ...defaultSourceConfig('dc'), dcExpr: String(jVal) },
    },
    compR('r1', 'R1', 220, 260, 90, r1),
    isAC ? compL('l1', 'L', 320, 160, 0, L.expr) : compR('r2', 'R2', 320, 160, 0, r2),
    compR('r3', 'R3', 420, 260, 90, r3),
    {
      id: 'e1',
      kind: 'voltage_source',
      label: isAC ? 'e' : 'E',
      x: 520,
      y: 260,
      rotation: 270,
      valueExpr: '',
      source: isAC
        ? { ...defaultSourceConfig('ac_sin'), amplitudeExpr: `${eVal}*sqrt(2)`, omegaExpr: String(omega), phaseExpr: 'pi/2' }
        : { ...defaultSourceConfig('dc'), dcExpr: String(eVal) },
    },
    compGnd('gnd', 320, 340),
  ];

  const wires: Wire[] = [
    wire('w1', [[120, 220], [120, 160], [220, 160], [280, 160]]),
    wire('w2', [[220, 160], [220, 220]]),
    wire('w3', [[360, 160], [420, 160], [520, 160], [520, 220]]),
    wire('w4', [[420, 160], [420, 220]]),
    wire('w5', [[120, 300], [120, 340], [220, 340], [320, 340], [420, 340], [520, 340], [520, 300]]),
    wire('w6', [[220, 300], [220, 340]]),
    wire('w7', [[420, 300], [420, 340]]),
  ];

  const statement = isAC
    ? `Obwód AC (ω = ${omega} rad/s): j(t) = ${jVal}√2·sin(${omega}t) A, e(t) = ${eVal}√2·sin(${omega}t + π/2) V, R1 = ${r1} Ω, L = ${L.display}, R3 = ${r3} Ω. Wyznacz prąd i_R1(t) metodą napięć węzłowych (MNW).`
    : `Obwód DC: J = ${jVal} A, E = ${eVal} V, R1 = ${r1} Ω, R2 = ${r2} Ω, R3 = ${r3} Ω. Wyznacz napięcie U_R1 (potencjał lewego węzła) metodą napięć węzłowych (MNW).`;

  return {
    seed,
    topic: 'ac_mnw',
    difficulty: diff,
    title: `Analiza węzłowa MNW (${isAC ? 'AC' : 'DC'}) · ${seed}`,
    statement,
    hint: 'Prawy węzeł ma od razu znany potencjał równy E (bo idealne źródło E jest podłączone bezpośrednio do masy), więc zostaje tylko JEDNO równanie węzłowe!',
    doc: makeDoc(`gen_${seed}`, `MNW (${isAC ? 'AC' : 'DC'}) · ${seed}`, statement, {
      components,
      wires,
      couplings: [],
      defaultOmegaExpr: String(omega),
      laplaceInitMode: 'steady_state',
    }),
    recommendedTarget: isAC
      ? { kind: 'branch_current', componentId: 'r1', direction: 1 }
      : { kind: 'branch_voltage', componentId: 'r1', polarity: 1 },
    recommendedMethod: 'mnw',
  };
}

function genThevenin(rng: Rng, diff: ProblemDifficulty, seed: string): GeneratedProblem {
  const isAC = diff !== 'podstawowy';
  const omega = isAC ? pick(rng, [10, 20, 50, 100]) : 0;
  const r1 = pick(rng, [2, 4, 6, 8, 10]);
  const r2 = pick(rng, [4, 6, 8, 10, 12]);
  const xl = pick(rng, [2, 4, 6, 8]);
  const eVal = pick(rng, [10, 12, 16, 20, 24]);
  const L = formatLValue(xl / (omega || 1));

  // Active two-port with terminals A and B!
  const components: CircuitComponent[] = [
    {
      id: 'e1',
      kind: 'voltage_source',
      label: isAC ? 'e' : 'E',
      x: 120,
      y: 240,
      rotation: 270,
      valueExpr: '',
      source: isAC
        ? { ...defaultSourceConfig('ac_sin'), amplitudeExpr: `${eVal}*sqrt(2)`, omegaExpr: String(omega), phaseExpr: '0' }
        : { ...defaultSourceConfig('dc'), dcExpr: String(eVal) },
    },
    compR('r1', 'R1', 200, 160, 0, r1),
    compR('r2', 'R2', 280, 240, 90, r2),
    isAC ? compL('l1', 'L', 360, 160, 0, L.expr) : compR('r3', 'R3', 360, 160, 0, pick(rng, [2, 4, 6])),
    compTerm('ta', 'A', 440, 160, 'A', 'right'),
    compTerm('tb', 'B', 440, 320, 'B', 'right'),
    compGnd('gnd', 280, 320),
  ];

  const wires: Wire[] = [
    wire('w1', [[120, 200], [120, 160], [160, 160]]),
    wire('w2', [[240, 160], [280, 160], [320, 160]]),
    wire('w3', [[280, 160], [280, 200]]),
    wire('w4', [[400, 160], [440, 160]]),
    wire('w5', [[120, 280], [120, 320], [280, 320], [440, 320]]),
    wire('w6', [[280, 280], [280, 320]]),
  ];

  const statement = isAC
    ? `Dany jest aktywny dwójnik AC (ω = ${omega} rad/s): e(t) = ${eVal}√2·sin(${omega}t) V, R1 = ${r1} Ω, R2 = ${r2} Ω, L = ${L.display}. Wyznacz parametry zastępcze Thévenina (E_g, Z_g), Nortona (I_N) oraz maksymalną moc czynną P_max.`
    : `Dany jest aktywny dwójnik DC: E = ${eVal} V, R1 = ${r1} Ω, R2 = ${r2} Ω, R3 = ${components[3].valueExpr} Ω. Wyznacz parametry Thévenina (E_g, R_g), Nortona (I_N) oraz maksymalną moc P_max.`;

  return {
    seed,
    topic: 'thevenin',
    difficulty: diff,
    title: `Dwójnik Thévenina i P_max (${isAC ? 'AC' : 'DC'}) · ${seed}`,
    statement,
    hint: 'Przy rozwartych zaciskach A–B przez prawą gałąź nie płynie prąd, więc E_g to po prostu napięcie na R2 z dzielnika!',
    doc: makeDoc(`gen_${seed}`, `Thévenin A–B · ${seed}`, statement, {
      components,
      wires,
      couplings: [],
      defaultOmegaExpr: String(omega),
      laplaceInitMode: 'steady_state',
    }),
    recommendedTarget: { kind: 'thevenin' },
    recommendedMethod: 'thevenin',
  };
}

function genSuperposition(rng: Rng, diff: ProblemDifficulty, seed: string): GeneratedProblem {
  const multiFreq = diff === 'egzamin' || (diff === 'kolokwium' && rng() < 0.65);
  const w1 = multiFreq ? pick(rng, [1, 2, 10]) : 0;
  const w2 = multiFreq ? w1 * 2 : 0;
  const r1 = pick(rng, [2, 4, 6]);
  const r2 = pick(rng, [2, 4, 6]);
  const e1 = pick(rng, [6, 10, 12, 18]);
  const j1 = pick(rng, [2, 3, 4, 5]);
  const L = multiFreq ? formatLValue(r1 / w1) : null;

  const components: CircuitComponent[] = [
    {
      id: 'e1',
      kind: 'voltage_source',
      label: multiFreq ? 'e1' : 'E1',
      x: 120,
      y: 260,
      rotation: 270,
      valueExpr: '',
      source: multiFreq
        ? { ...defaultSourceConfig('ac_sin'), amplitudeExpr: `${e1}*sqrt(2)`, omegaExpr: String(w1), phaseExpr: '0' }
        : { ...defaultSourceConfig('dc'), dcExpr: String(e1) },
    },
    compR('r1', 'R1', 200, 160, 0, r1),
    compR('r2', 'R2', 300, 260, 90, r2),
    ...(multiFreq && L ? [compL('l1', 'L', 400, 160, 0, L.expr)] : [compR('r3', 'R3', 400, 160, 0, r1)]),
    {
      id: 'j1',
      kind: 'current_source',
      label: multiFreq ? 'j2' : 'J2',
      x: 500,
      y: 260,
      rotation: 270,
      valueExpr: '',
      source: multiFreq
        ? { ...defaultSourceConfig('ac_sin'), amplitudeExpr: `${j1}*sqrt(2)`, omegaExpr: String(w2), phaseExpr: '0' }
        : { ...defaultSourceConfig('dc'), dcExpr: String(j1) },
    },
    compGnd('gnd', 300, 340),
  ];

  const wires: Wire[] = [
    wire('w1', [[120, 220], [120, 160], [160, 160]]),
    wire('w2', [[240, 160], [300, 160], [360, 160]]),
    wire('w3', [[300, 160], [300, 220]]),
    wire('w4', [[440, 160], [500, 160], [500, 220]]),
    wire('w5', [[120, 300], [120, 340], [300, 340], [500, 340], [500, 300]]),
    wire('w6', [[300, 300], [300, 340]]),
  ];

  const statement = multiFreq
    ? `Obwód wieloczęstotliwościowy: e1(t) = ${e1}√2·sin(${w1}t) V (ω1 = ${w1}), j2(t) = ${j1}√2·sin(${w2}t) A (ω2 = ${w2}), R1 = ${r1} Ω, R2 = ${r2} Ω, L = ${L!.display}. Wyznacz przebieg napięcia u_R2(t) metodą superpozycji.`
    : `Obwód DC z dwoma źródłami: E1 = ${e1} V, J2 = ${j1} A, R1 = ${r1} Ω, R2 = ${r2} Ω, R3 = ${r1} Ω. Wyznacz prąd I_R2 (w dół) metodą superpozycji.`;

  return {
    seed,
    topic: 'superposition',
    difficulty: diff,
    title: multiFreq ? `Superpozycja 2 częstotliwości · ${seed}` : `Superpozycja DC · ${seed}`,
    statement,
    hint: 'Rozwiąż układ osobno dla e1 (rozwierając źródło prądowe), a potem dla j2 (zwierając źródło napięciowe), i dodaj oba wyniki!',
    doc: makeDoc(`gen_${seed}`, `Superpozycja · ${seed}`, statement, {
      components,
      wires,
      couplings: [],
      defaultOmegaExpr: String(w1),
      laplaceInitMode: 'steady_state',
    }),
    recommendedTarget: multiFreq
      ? { kind: 'branch_voltage', componentId: 'r2', polarity: 1 }
      : { kind: 'branch_current', componentId: 'r2', direction: 1 },
    recommendedMethod: 'superposition',
  };
}

function genLaplace(rng: Rng, diff: ProblemDifficulty, seed: string): GeneratedProblem {
  const eVal = pick(rng, [6, 10, 12, 15, 20, 24]);
  const r1 = pick(rng, [2, 4, 5, 10]);
  const r2 = pick(rng, [2, 4, 5, 10]);
  const isRL = rng() < 0.45;
  const closeAtT0 = diff === 'podstawowy' || rng() < 0.5;

  if (isRL) {
    const lVal = pick(rng, [0.5, 1, 2]);
    const components: CircuitComponent[] = [
      {
        id: 'e1',
        kind: 'voltage_source',
        label: 'E',
        x: 120,
        y: 260,
        rotation: 270,
        valueExpr: '',
        source: { ...defaultSourceConfig('dc'), dcExpr: String(eVal) },
      },
      {
        id: 'sw1',
        kind: 'switch_spst',
        label: 'K',
        x: 200,
        y: 160,
        rotation: 0,
        valueExpr: '',
        switchMode: closeAtT0 ? 'close_at_t0' : 'open_at_t0',
      },
      compR('r1', 'R1', 300, 160, 0, r1),
      compR('r2', 'R2', 380, 260, 90, r2),
      compL('l1', 'L', 460, 260, 90, String(lVal)),
      compGnd('gnd', 380, 340),
    ];
    const wires: Wire[] = [
      wire('w1', [[120, 220], [120, 160], [160, 160]]),
      wire('w2', [[240, 160], [260, 160]]),
      wire('w3', [[340, 160], [380, 160], [460, 160], [460, 220]]),
      wire('w4', [[380, 160], [380, 220]]),
      wire('w5', [[120, 300], [120, 340], [380, 340], [460, 340], [460, 300]]),
      wire('w6', [[380, 300], [380, 340]]),
    ];
    const statement =
      `Obwód RL ze stanem nieustalonym: E = ${eVal} V, R1 = ${r1} Ω, R2 = ${r2} Ω, L = ${lVal} H. ` +
      `Klucz K ${closeAtT0 ? 'zamyka się' : 'otwiera się'} w chwili t = 0 (wcześniej obwód był w stanie ustalonym). ` +
      `Wyznacz przebieg prądu cewki i_L(t) dla t ≥ 0 metodą operatorową Laplace’a.`;
    return {
      seed,
      topic: 'laplace',
      difficulty: diff,
      title: `Stan nieustalony RL (Laplace) · ${seed}`,
      statement,
      hint: closeAtT0
        ? 'Przed zamknięciem klucza i_L(0⁻) = 0 A. Przejdź do schematu operatorowego z sL i E/s.'
        : 'Przed otwarciem klucza cewka była zwarta (DC), więc i_L(0⁻) = E / R1. Po otwarciu cewka rozładowuje się przez R2!',
      doc: makeDoc(`gen_${seed}`, `Laplace RL · ${seed}`, statement, {
        components,
        wires,
        couplings: [],
        defaultOmegaExpr: '0',
        laplaceInitMode: 'steady_state',
      }),
      recommendedTarget: { kind: 'branch_current', componentId: 'l1', direction: 1 },
      recommendedMethod: 'laplace',
    };
  }

  // RC switching circuit
  const cVal = pick(rng, [0.1, 0.2, 0.25, 0.5]);
  const components: CircuitComponent[] = [
    {
      id: 'e1',
      kind: 'voltage_source',
      label: 'E',
      x: 120,
      y: 260,
      rotation: 270,
      valueExpr: '',
      source: { ...defaultSourceConfig('dc'), dcExpr: String(eVal) },
    },
    {
      id: 'sw1',
      kind: 'switch_spst',
      label: 'K',
      x: 200,
      y: 160,
      rotation: 0,
      valueExpr: '',
      switchMode: closeAtT0 ? 'close_at_t0' : 'open_at_t0',
    },
    compR('r1', 'R1', 300, 160, 0, r1),
    compR('r2', 'R2', 380, 260, 90, r2),
    compC('c1', 'C', 460, 260, 90, String(cVal)),
    compGnd('gnd', 380, 340),
  ];
  const wires: Wire[] = [
    wire('w1', [[120, 220], [120, 160], [160, 160]]),
    wire('w2', [[240, 160], [260, 160]]),
    wire('w3', [[340, 160], [380, 160], [460, 160], [460, 220]]),
    wire('w4', [[380, 160], [380, 220]]),
    wire('w5', [[120, 300], [120, 340], [380, 340], [460, 340], [460, 300]]),
    wire('w6', [[380, 300], [380, 340]]),
  ];
  const statement =
    `Obwód RC ze stanem nieustalonym: E = ${eVal} V, R1 = ${r1} Ω, R2 = ${r2} Ω, C = ${cVal} F. ` +
    `Klucz K ${closeAtT0 ? 'zamyka się' : 'otwiera się'} w chwili t = 0 (wcześniej stan ustalony). ` +
    `Wyznacz przebieg napięcia u_C(t) dla t ≥ 0 metodą operatorową Laplace’a.`;

  return {
    seed,
    topic: 'laplace',
    difficulty: diff,
    title: `Stan nieustalony RC (Laplace) · ${seed}`,
    statement,
    hint: closeAtT0
      ? 'Przed zamknięciem klucza u_C(0⁻) = 0 V. W dziedzinie s zastąp kondensator przez 1/(sC).'
      : 'Przed otwarciem klucza wyznacz u_C(0⁻) z dzielnika napięcia R2/(R1+R2)·E; po otwarciu kondensator rozładowuje się przez R2!',
    doc: makeDoc(`gen_${seed}`, `Laplace RC · ${seed}`, statement, {
      components,
      wires,
      couplings: [],
      defaultOmegaExpr: '0',
      laplaceInitMode: 'steady_state',
    }),
    recommendedTarget: { kind: 'branch_voltage', componentId: 'c1', polarity: 1 },
    recommendedMethod: 'laplace',
  };
}

const CONCRETE_TOPICS: Array<Exclude<ProblemTopic, 'random'>> = [
  'ac_mpo_source',
  'dc_reduction',
  'dc_mpo',
  'ac_symbolic',
  'ac_mnw',
  'thevenin',
  'superposition',
  'laplace',
];

export function generateRandomProblem(
  topic: ProblemTopic = 'random',
  difficulty: ProblemDifficulty = 'kolokwium',
  seedOverride?: string
): GeneratedProblem {
  const seed = seedOverride?.trim() || createRandomSeed(topic);
  const rng = makeRng(`${seed}:${difficulty}`);
  const resolvedTopic: Exclude<ProblemTopic, 'random'> =
    topic === 'random' ? pick(rng, CONCRETE_TOPICS) : topic;

  switch (resolvedTopic) {
    case 'ac_mpo_source':
      return genAcMpoSourceTransform(rng, difficulty, seed);
    case 'dc_reduction':
      return genDcReduction(rng, difficulty, seed);
    case 'dc_mpo':
      return genDcMpo(rng, difficulty, seed);
    case 'ac_symbolic':
      return genAcSymbolic(rng, difficulty, seed);
    case 'ac_mnw':
      return genAcMnw(rng, difficulty, seed);
    case 'thevenin':
      return genThevenin(rng, difficulty, seed);
    case 'superposition':
      return genSuperposition(rng, difficulty, seed);
    case 'laplace':
      return genLaplace(rng, difficulty, seed);
  }
}

/* ============================================================================
 * Interactive Student Answer Verification (supports real, complex, or f(t)!)
 * ========================================================================== */

export function checkStudentAnswer(
  rawInput: string,
  expected: FinalAnswer | undefined
): { ok: boolean; matched: boolean; feedback: string } {
  const cleaned = rawInput.trim().replace(/,/g, '.').replace(/−/g, '-');
  if (!cleaned) {
    return { ok: false, matched: false, feedback: 'Wpisz wynik (np. 2.5 - 2.5j, 5*sin(20*t - pi/4), albo liczbę).' };
  }
  if (!expected) {
    return { ok: false, matched: false, feedback: 'Brak obliczonego wyniku odniesienia.' };
  }

  // 1) If input contains variable `t` and expected has evalTime -> sample 6 points!
  if (/\bt\b/.test(cleaned) && expected.evalTime) {
    const sampleTs = [0.05, 0.17, 0.41, 0.83, 1.37, 2.11];
    let maxErr = 0;
    let maxRef = 0;
    for (const tVal of sampleTs) {
      const userY = evalSimpleExprToReal(cleaned, { t: tVal });
      if (userY === null || !Number.isFinite(userY)) {
        return { ok: false, matched: false, feedback: 'Nie udało się odczytać wyrażenia czasowego — spróbuj np. 5*sin(20*t - pi/4).' };
      }
      const refY = expected.evalTime(tVal);
      maxErr = Math.max(maxErr, Math.abs(userY - refY));
      maxRef = Math.max(maxRef, Math.abs(refY));
    }
    const tol = Math.max(0.03, 0.025 * maxRef);
    if (maxErr <= tol) {
      return { ok: true, matched: true, feedback: 'Świetnie! Twój przebieg czasowy zgadza się idealnie z rozwiązaniem!' };
    }
    return { ok: true, matched: false, feedback: 'Jeszcze nie to — sprawdź amplitudę (pamiętaj o √2!), pulsację lub znak fazy, albo odsłoń podpowiedź.' };
  }

  // 2) Try parsing as complex number (supports a+bj, j*b, r∠deg, etc.)
  const userC: Complex | null = evalSimpleExprToComplex(cleaned, {});
  if (userC && expected.complexValue) {
    const diff = cAbs(cSub(userC, expected.complexValue));
    const refMag = cAbs(expected.complexValue);
    const tol = Math.max(0.02, 0.02 * refMag);
    if (diff <= tol) {
      return { ok: true, matched: true, feedback: 'Brawo! Wynik zespolony / liczbowy jest poprawny!' };
    }
    // Check if student entered magnitude or peak amplitude instead of complex phasor
    if (Math.abs(userC.im) < 1e-8 && expected.realValue !== undefined) {
      const realDiff = Math.abs(userC.re - expected.realValue);
      if (realDiff <= Math.max(0.02, 0.02 * Math.abs(expected.realValue))) {
        return { ok: true, matched: true, feedback: `Poprawny moduł / wartość (${fmtNumPlain(expected.realValue, 4)} ${expected.unit ?? ''})!` };
      }
    }
    return { ok: true, matched: false, feedback: 'Nie zgadza się — sprawdź znaki, część urojoną lub odsłoń kolejny krok podpowiedzi.' };
  }

  // 3) Fallback real comparison
  const userR = evalSimpleExprToReal(cleaned, {});
  if (userR !== null && expected.realValue !== undefined) {
    const tol = Math.max(0.02, 0.02 * Math.abs(expected.realValue));
    if (Math.abs(userR - expected.realValue) <= tol) {
      return { ok: true, matched: true, feedback: 'Brawo! Wynik jest poprawny!' };
    }
    return { ok: true, matched: false, feedback: 'Wynik różni się od poprawnego — zerknij na podpowiedź albo pokaż kolejny krok.' };
  }

  return { ok: false, matched: false, feedback: 'Nie rozpoznano formatu liczby — wpisz np. 4.5, 2.5 - 2.5j albo 5*sin(20*t - pi/4).' };
}
