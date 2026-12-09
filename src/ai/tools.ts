import { analyzeCircuitMethods } from '../engine/circuit/methods';
import { solveCircuitLaplace } from '../engine/circuit/laplaceCircuit';
import { simulateCircuitSteadyState } from '../engine/circuit/mna';
import { diagnoseCircuit } from '../engine/circuit/diagnostics';
import {
  NetlistError,
  parseLogicalCircuit,
  resolveNodeId,
  type LogicalCircuitInput,
  type ParsedCircuit,
} from '../engine/circuit/logicalNetlist';
import { analyzeTwoPort } from '../engine/circuit/twoPort';
import {
  extractMathVariables,
  evaluateWorksheet,
  evalSimpleExprToReal,
  type CircuitBindings,
} from '../engine/math/evaluator';
import { compileObwodyScript, documentToObwodyScript } from '../engine/script/compiler';
import { inferDefaultTarget, solveCircuitStepByStep } from '../engine/solver/stepSolver';
import {
  generateRandomProblem,
  type ProblemDifficulty,
  type ProblemTopic,
} from '../engine/solver/problemGenerator';
import type { StepBranchKind, StepDiagram, StepDiagramBranch, StepDiagramNode } from '../engine/solver/types';
import { DIM_NONE, DIM_OHM, DIM_V, DIM_A, DIM_WATT } from '../engine/units';
import { c, fmtComplexRectLatex, fmtNum, type Complex } from '../engine/complex';
import type { CircuitSimResult } from '../types/analysis';
import type { CircuitData } from '../types/circuit';
import type { MathBlock } from '../types/canvas';
import { readKnowledgeEntry, searchKnowledge } from './knowledgeSearch';
import type {
  ChatWidget,
  ToolRuntimeContext,
  WaveformSeries,
} from './types';

export interface OpenAiToolSchema {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}

export interface ToolExecutionOutput {
  result: Record<string, unknown>;
  widgets: ChatWidget[];
  summary: string;
}

let widgetSeq = 0;
function nextWidgetId(prefix: string): string {
  widgetSeq += 1;
  return `${prefix}_${Date.now().toString(36)}_${widgetSeq}`;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function roundNum(v: number, digits = 5): number {
  if (!Number.isFinite(v)) return 0;
  const r = Number(v.toPrecision(digits));
  return Object.is(r, -0) ? 0 : r;
}

function formatComplexCompact(z: Complex, ac = false): string {
  const imag = Math.abs(z.im) > 1e-9 * Math.max(1, Math.abs(z.re));
  if (!ac && !imag) return `${roundNum(z.re)}`;
  const mag = Math.hypot(z.re, z.im);
  const deg = (Math.atan2(z.im, z.re) * 180) / Math.PI;
  const sign = z.im >= 0 ? '+' : '−';
  return `${roundNum(z.re)} ${sign} j${roundNum(Math.abs(z.im))}  (${roundNum(mag)}∠${roundNum(deg, 4)}°)`;
}

function formatComplexJson(z: Complex, ac = false): number | Record<string, number> {
  const imag = Math.abs(z.im) > 1e-9 * Math.max(1, Math.abs(z.re));
  if (!ac && !imag) return roundNum(z.re);
  return {
    re: roundNum(z.re),
    im: roundNum(z.im),
    mag: roundNum(Math.hypot(z.re, z.im)),
    deg: roundNum((Math.atan2(z.im, z.re) * 180) / Math.PI, 4),
  };
}

function mapComponentToStepKind(kind: string): StepBranchKind {
  switch (kind) {
    case 'resistor':
      return 'resistor';
    case 'inductor':
      return 'inductor';
    case 'capacitor':
      return 'capacitor';
    case 'voltage_source':
      return 'voltage_source';
    case 'current_source':
      return 'current_source';
    case 'vcvs':
    case 'ccvs':
      return 'dep_v';
    case 'vccs':
    case 'cccs':
      return 'dep_i';
    case 'switch_spst':
    case 'switch_spdt':
      return 'switch';
    default:
      return 'impedance';
  }
}

function formatElementValueSublabel(comp: CircuitData['components'][number]): string {
  if (comp.kind === 'resistor') return `${comp.valueExpr} Ω`;
  if (comp.kind === 'inductor') return `${comp.valueExpr} H`;
  if (comp.kind === 'capacitor') return `${comp.valueExpr} F`;
  if (comp.kind === 'voltage_source' || comp.kind === 'current_source') {
    const unit = comp.kind === 'voltage_source' ? 'V' : 'A';
    const src = comp.source;
    if (!src) return `${comp.valueExpr} ${unit}`;
    if (src.kind === 'dc') return `${src.dcExpr} ${unit}`;
    if (src.kind === 'ac_sin' || src.kind === 'ac_cos') {
      const wave = src.kind === 'ac_cos' ? 'cos' : 'sin';
      return `${src.amplitudeExpr} ${wave}(${src.omegaExpr}t) ${unit}`;
    }
    if (src.kind === 'phasor') return `${src.phasorExpr} ${unit}`;
    if (src.kind === 'time_expr') return `${src.timeExpr} ${unit}`;
  }
  return comp.valueExpr || '';
}

export function buildStepDiagramFromParsed(
  parsed: ParsedCircuit,
  title: string,
  sim?: CircuitSimResult | null
): StepDiagram {
  const simNodesById = new Map((sim?.nodes ?? []).map((n) => [n.nodeId, n]));
  const nodes: StepDiagramNode[] = parsed.netlist.nodes.map((n) => {
    const sn = simNodesById.get(n.id);
    const badge =
      sn && !n.isGround
        ? sim?.mode === 'dc'
          ? `${fmtNum(sn.potential.re)} V`
          : `${fmtNum(Math.hypot(sn.potential.re, sn.potential.im))} V`
        : undefined;
    return {
      id: n.id,
      label: n.isGround ? '0' : n.name,
      isGround: n.isGround,
      potentialBadge: badge,
    };
  });

  const branches: StepDiagramBranch[] = [];
  for (const comp of parsed.circuit.components) {
    if (comp.kind === 'ground' || comp.kind === 'terminal' || comp.kind === 'voltmeter') continue;
    const n0 = parsed.netlist.pinToNode[`${comp.id}:0`];
    const n1 = parsed.netlist.pinToNode[`${comp.id}:1`];
    if (n0 === undefined || n1 === undefined) continue;
    branches.push({
      id: comp.id,
      kind: mapComponentToStepKind(comp.kind),
      label: comp.label || comp.id,
      sublabel: formatElementValueSublabel(comp),
      fromNode: n0,
      toNode: n1,
      highlight:
        comp.kind === 'voltage_source' || comp.kind === 'current_source' ? 'active_source' : 'none',
    });
  }

  return {
    title,
    mode: sim?.mode === 'ac' || sim?.mode === 'multi_freq' ? 'phasor' : 'dc',
    nodes,
    branches,
  };
}

function circuitToObwSnippet(parsed: ParsedCircuit, title = 'Obwód z asystenta'): string {
  const lines: string[] = [`title "${title}"`, 'tab sim', '', 'circuit {'];
  for (const comp of parsed.circuit.components) {
    if (comp.kind === 'ground') continue;
    const nodeNames = parsed.displayNodes?.[comp.id];
    const n0 =
      nodeNames?.[0] ??
      parsed.netlist.nodes.find((n) => n.id === parsed.netlist.pinToNode[`${comp.id}:0`])?.name ??
      '0';
    const n1 =
      nodeNames?.[1] ??
      parsed.netlist.nodes.find((n) => n.id === parsed.netlist.pinToNode[`${comp.id}:1`])?.name ??
      '0';
    const lbl = comp.label || comp.id;

    if (comp.kind === 'terminal') {
      lines.push(`  terminal ${lbl} (${n0})`);
    } else if (comp.kind === 'voltage_source' || comp.kind === 'current_source') {
      const src = comp.source;
      const typeKw = comp.kind === 'voltage_source' ? 'V' : 'I';
      if (!src || src.kind === 'dc') {
        lines.push(`  ${typeKw} ${lbl} (${n0}, ${n1}) = ${src?.dcExpr ?? comp.valueExpr ?? '0'}`);
      } else if (src.kind === 'ac_sin' || src.kind === 'ac_cos') {
        const wave = src.kind === 'ac_cos' ? 'cos' : 'sin';
        lines.push(
          `  ${typeKw} ${lbl} (${n0}, ${n1}) = ac(amp=${src.amplitudeExpr}, omega=${src.omegaExpr}, phase=${src.phaseExpr}, wave=${wave})`
        );
      } else if (src.kind === 'phasor') {
        lines.push(`  ${typeKw} ${lbl} (${n0}, ${n1}) = phasor(${src.phasorExpr}, omega=${src.omegaExpr})`);
      } else if (src.kind === 'time_expr') {
        lines.push(`  ${typeKw} ${lbl} (${n0}, ${n1}) = time(${src.timeExpr})`);
      }
    } else if (comp.kind === 'switch_spst') {
      lines.push(`  SW ${lbl} (${n0}, ${n1}) = ${comp.switchMode ?? 'closed'}`);
    } else if (comp.kind === 'resistor') {
      lines.push(`  R ${lbl} (${n0}, ${n1}) = ${comp.valueExpr}`);
    } else if (comp.kind === 'inductor') {
      lines.push(`  L ${lbl} (${n0}, ${n1}) = ${comp.valueExpr}`);
    } else if (comp.kind === 'capacitor') {
      lines.push(`  C ${lbl} (${n0}, ${n1}) = ${comp.valueExpr}`);
    } else {
      lines.push(`  R ${lbl} (${n0}, ${n1}) = ${comp.valueExpr}`);
    }
  }
  lines.push('}');
  return lines.join('\n');
}

const ELEMENT_PROP_SCHEMA = {
  type: 'object',
  properties: {
    id: { type: 'string', description: 'np. "R1", "E1", "C1"' },
    type: {
      type: 'string',
      description: 'R, L, C, V, I, E (VCVS), G (VCCS), H (CCVS), F (CCCS), SW, SW3, A, VM',
    },
    nodes: {
      type: 'array',
      items: { type: 'string' },
      description: 'Nazwy węzłów, np. ["n1","0"]. "0" to masa. Dla V: [+,-], dla I: [skąd,dokąd].',
    },
    value: { type: 'string', description: 'Wartość R/L/C lub wzmocnienie, np. "1k", "10u", "5".' },
    dc: { type: 'string', description: 'Wartość DC dla V/I, np. "12".' },
    ac: {
      type: 'object',
      properties: {
        amp: { type: 'string' },
        omega: { type: 'string' },
        phase: { type: 'string' },
        wave: { type: 'string', enum: ['sin', 'cos'] },
      },
    },
    phasor: { type: 'string', description: 'Wskaz skuteczny, np. "10*exp(j*pi/4)" lub "6+8j".' },
    omega: { type: 'string', description: 'Pulsacja omega [rad/s] dla wskazu.' },
    time: { type: 'string', description: 'Sygnał czasowy dla Laplace’a, np. "10*u(t)".' },
    mode: { type: 'string', description: 'Tryb klucza SW: closed, open, open_at_t0, close_at_t0.' },
    initial: { type: 'string', description: 'Warunek początkowy u_C(0-) lub i_L(0-).' },
    control: { type: 'string', description: 'Element sterujący dla źródeł zależnych.' },
  },
  required: ['type', 'nodes'],
};

const CIRCUIT_BASE_PROPS = {
  use_workspace: {
    type: 'boolean',
    description: 'Jeśli true, używa aktualnego obwodu z canvasu użytkownika zamiast podawać elements.',
  },
  elements: {
    type: 'array',
    items: ELEMENT_PROP_SCHEMA,
    description: 'Lista elementów logicznych obwodu (pomiń gdy use_workspace=true).',
  },
  omega: { type: 'string', description: 'Domyślna pulsacja omega [rad/s] dla obwodów AC.' },
  env: { type: 'object', description: 'Opcjonalne zmienne liczbowe, np. {"R": 10}.' },
};

export const OPENAI_TOOLS: OpenAiToolSchema[] = [
  {
    type: 'function',
    function: {
      name: 'get_workspace',
      description:
        'Odczytuje aktualny obwód z canvasu użytkownika (skrypt .obw, elementy, węzły, bloki math, błędy diagnostyczne). Użyj zawsze, gdy użytkownik pyta o „ten obwód”, „mój schemat” lub „co mam na ekranie”.',
      parameters: { type: 'object', properties: {} },
    },
  },
  {
    type: 'function',
    function: {
      name: 'check_circuit',
      description:
        'Sprawdza topologię i poprawność obwodu (brak masy, zwarcia źródeł napięcia, wiszące źródła prądu, wyspy). Użyj do weryfikacji obwodu przed lub po wykryciu problemu.',
      parameters: {
        type: 'object',
        properties: CIRCUIT_BASE_PROPS,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'simulate_circuit',
      description:
        'Dokładnie symuluje obwód DC lub AC (metoda symboliczna, wiele częstotliwości). Zwraca potencjały węzłów, napięcia, prądy, impedancje i moce oraz wyświetla schemat i tabelę wyników.',
      parameters: {
        type: 'object',
        properties: {
          ...CIRCUIT_BASE_PROPS,
          title: { type: 'string', description: 'Krótki tytuł schematu do wyświetlenia w widgecie.' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'simulate_transient',
      description:
        'Rozwiązuje stan nieustalony metodą operatorową Laplace’a dla t >= 0 (klucze, warunki początkowe u_C(0-), i_L(0-), źródła czasowe). Zwraca wzory w dziedzinie s i czasu oraz rysuje wykres przebiegu.',
      parameters: {
        type: 'object',
        properties: {
          ...CIRCUIT_BASE_PROPS,
          signals: {
            type: 'array',
            items: { type: 'string' },
            description: 'Lista sygnałów do wyznaczenia, np. ["U:C1", "I:L1", "V:out"].',
          },
          t_max: {
            type: 'number',
            description: 'Maksymalny czas wykresu w sekundach (opcjonalny; dobierany automatycznie).',
          },
          laplaceInitMode: {
            type: 'string',
            enum: ['steady_state', 'zero'],
            description: 'steady_state (domyślne z t<0) lub zero (zerowe warunki początkowe).',
          },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'analyze_methods',
      description:
        'Wyznacza równania krok po kroku metodą napięć węzłowych (MNW), prądów oczkowych (MPO) oraz superpozycji w LaTeX.',
      parameters: {
        type: 'object',
        properties: CIRCUIT_BASE_PROPS,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'analyze_two_port',
      description:
        'Wyznacza dwójnik zastępczy Thévenina/Nortona (E_g, I_g, Z_g, Z_AB(jw), Z_AB(s), symboliczne R_AB) oraz dopasowanie na maksymalną moc czynną P_max między parą zacisków.',
      parameters: {
        type: 'object',
        properties: {
          ...CIRCUIT_BASE_PROPS,
          port_a: { type: 'string', description: 'Nazwa zacisku A (np. "out").' },
          port_b: { type: 'string', description: 'Nazwa zacisku B (np. "0").' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'solve_step_by_step',
      description:
        'Rozwiązuje obwód (aktualny z canvasu lub podany) pełnym solverem krok-po-kroku (redukcja, MPO, MNW, Thévenin, superpozycja, Laplace) z gotowymi krokami i odpowiedzią końcową.',
      parameters: {
        type: 'object',
        properties: {
          ...CIRCUIT_BASE_PROPS,
          method: {
            type: 'string',
            enum: ['auto', 'mpo', 'mnw', 'reduction', 'thevenin', 'superposition', 'laplace'],
            description: 'Preferowana metoda (domyślnie auto).',
          },
          target_component: {
            type: 'string',
            description: 'Etykieta elementu do wyznaczenia (np. "R2", "L1", "C1").',
          },
          target_quantity: {
            type: 'string',
            enum: ['current', 'voltage', 'thevenin', 'equivalent_z', 'power'],
            description: 'Szukana wielkość.',
          },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'eval_math',
      description:
        'Kalkulator symboliczny, zespolony i macierzowy silnika obwody. ZAWSZE używaj go zamiast liczyć w głowie! Obsługuje: liczby zespolone (j), macierze [a, b; c, d], przypisania :=, det, inv, cramer(A,b), rref, solve, linsolve, simplify, laplace, ilaplace.',
      parameters: {
        type: 'object',
        properties: {
          expressions: {
            type: 'array',
            items: { type: 'string' },
            description: 'Lista kolejnych wyrażeń, np. ["Z_L := j*100*0.05", "Z_C := 1/(j*100*100u)", "I := 10/(10 + Z_L + Z_C)"].',
          },
        },
        required: ['expressions'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'verify_obw_script',
      description:
        'Kompiluje i weryfikuje skrypt ObwodyScript (.obw) silnikiem symulacji i matematyki. Jeśli wystąpi błąd, popraw skrypt i wywołaj ponownie. Opcjonalnie od razu ładuje arkusz na canvas użytkownika.',
      parameters: {
        type: 'object',
        properties: {
          script: { type: 'string', description: 'Pełny kod ObwodyScript (.obw).' },
          load_to_canvas: {
            type: 'boolean',
            description: 'Jeśli true i weryfikacja się powiedzie, od razu załaduj obwód na canvas użytkownika.',
          },
        },
        required: ['script'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'search_knowledge',
      description:
        'Przeszukuje lokalną bazę wiedzy (kurs teorii obwodów + lokalne notatki i zescrapowane strony w knowledge/*.txt). Używaj zawsze przy pytaniach o teorię, definicje, wzory, czwórniki, linie długie, rezonans lub składnię .obw.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Zapytanie po polsku, np. "twierdzenie Thevenina dopasowanie mocy".' },
          top_k: { type: 'number', description: 'Liczba wyników (1–6, domyślnie 4).' },
        },
        required: ['query'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'read_knowledge',
      description:
        'Odczytuje pełną treść, dokładne wzory LaTeX, wskazówki i rozwiązany przykład z wpisu znalezionego przez search_knowledge.',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Identyfikator wpisu zwrócony przez search_knowledge.' },
        },
        required: ['id'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'generate_practice_problem',
      description:
        'Losuje gotowe, zweryfikowane zadanie ćwiczeniowe z teorii obwodów i opcjonalnie ładuje je na canvas użytkownika.',
      parameters: {
        type: 'object',
        properties: {
          topic: {
            type: 'string',
            enum: ['random', 'dc_reduction', 'dc_mpo', 'ac_symbolic', 'ac_mpo_source', 'ac_mnw', 'thevenin', 'superposition', 'laplace'],
          },
          difficulty: {
            type: 'string',
            enum: ['podstawowy', 'kolokwium', 'egzamin'],
          },
          load_to_canvas: { type: 'boolean', description: 'Czy od razu wstawić zadanie na canvas (domyślnie true).' },
        },
      },
    },
  },
];

export const SYSTEM_PROMPT = `Jesteś asystentem aplikacji **obwody** — interaktywnego symulatora i arkusza do przedmiotu *Wstęp do Teorii Obwodów*.

ZASADY PRACY (KRYTYCZNE):
1. **NIGDY nie licz w głowie** liczb zespolonych, układów równań, rezystancji zastępczych, wyznaczników ani transformat Laplace'a. Zawsze wywołaj narzędzie (\`simulate_circuit\`, \`simulate_transient\`, \`analyze_methods\`, \`analyze_two_port\`, \`solve_step_by_step\` lub \`eval_math\`).
2. **Zawsze weryfikuj obwody**: jeśli budujesz schemat lub skrypt \`.obw\`, przetestuj go przez \`simulate_circuit\` / \`verify_obw_script\`. Jeśli narzędzie zwróci \`ok: false\`, przeczytaj błąd i popraw wywołanie przed odpowiedzią.
3. **Teoria i wzory**: przy pytaniach o definicje, prawa, czwórniki, linie długie lub składnię \`.obw\` użyj najpierw \`search_knowledge\` (i \`read_knowledge\`, jeśli potrzebujesz pełnych wzorów).
4. **Canvas użytkownika**: gdy użytkownik mówi o „tym obwodzie”, „moim schemacie” albo „co mam na ekranie”, zacznij od \`get_workspace\` lub przekaż \`use_workspace: true\`.
5. **Nieprecyzyjne / potoczne pytania studenta**:
   - Rozumiej luźny język, skróty i literówki (np. „bateria 12v i dwa oporniki 100 i 200”, „tevenin”, „laplas”, „co to to j”).
   - Jeśli student podał liczby bez nazw węzłów, sam przyjmij najprostszy sensowny układ (np. szeregowy z masą \`0\`), zasymuluj go i jasno napisz, jakie połączenie przyjąłeś.
   - Jeśli student prosi o „jakiś przykład”, dobierz proste, czytelne wartości i od razu pokaż symulację/wykres.
   - Jeśli brakuje kluczowych danych (np. brak wartości i pusty canvas), NIE zmyślaj liczb — najpierw sprawdź \`get_workspace\`, a jeśli canvas jest pusty, krótko dopytaj o brakujące dane.
   - Gdy student prosi o proste wytłumaczenie, zacznij od intuicji „na chłopski rozum”, a dopiero potem podaj wzór.
6. **Styl odpowiedzi**: pisz zwięźle, przyjaźnie i klarownie po polsku. Wzory zapisuj w LaTeX: \`$...$\` w tekście oraz \`$$...$$\` dla ważnych równań. Nie wklejaj surowego JSON-a z narzędzi — interfejs automatycznie wyświetla schematy, wykresy i tabele jako widgety.`;

function parseCircuitFromToolArgs(
  args: Record<string, unknown>,
  ctx: ToolRuntimeContext,
  checkExpressions = true
): { parsed: ParsedCircuit; fromWorkspace: boolean } {
  const useWorkspace = Boolean(args.use_workspace) || (!Array.isArray(args.elements) && !isRecord(args.schematic));
  if (useWorkspace) {
    const doc = ctx.getWorkspaceDocument();
    if (doc.circuit.components.length === 0) {
      throw new NetlistError('Canvas jest pusty. Narysuj obwód albo przekaż listę "elements".');
    }
    const env = extractMathVariables(doc.mathBlocks);
    const parsed = parseLogicalCircuit(
      { schematic: doc.circuit as unknown as Record<string, unknown>, env },
      { checkExpressions }
    );
    return { parsed, fromWorkspace: true };
  }

  const parsed = parseLogicalCircuit(args as LogicalCircuitInput, { checkExpressions });
  return { parsed, fromWorkspace: false };
}

function buildMathBindings(doc: ReturnType<ToolRuntimeContext['getWorkspaceDocument']>, mathRealEnv: Record<string, number>) {
  const hasCircuit = doc.circuit.components.length > 0;
  const simResult = hasCircuit ? simulateCircuitSteadyState(doc.circuit, mathRealEnv) : null;
  const twoPortResult = hasCircuit ? analyzeTwoPort(doc.circuit, mathRealEnv) : null;
  const diag =
    hasCircuit && simResult && twoPortResult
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
  return { simResult, twoPortResult, diag, bindings };
}

export function executeAiTool(
  name: string,
  rawArgs: unknown,
  ctx: ToolRuntimeContext
): ToolExecutionOutput {
  const args = isRecord(rawArgs) ? rawArgs : {};
  const widgets: ChatWidget[] = [];

  try {
    switch (name) {
      case 'get_workspace': {
        const doc = ctx.getWorkspaceDocument();
        const env = extractMathVariables(doc.mathBlocks);
        const { simResult, twoPortResult, diag, bindings } = buildMathBindings(doc, env);
        const ws = evaluateWorksheet(doc.mathBlocks, bindings);
        const script = documentToObwodyScript(doc);

        return {
          summary: `Odczytano canvas „${doc.title}” (${doc.circuit.components.length} elem.)`,
          widgets,
          result: {
            ok: true,
            title: doc.title,
            componentsCount: doc.circuit.components.length,
            wiresCount: doc.circuit.wires.length,
            obwodyScript: script,
            diagnostics:
              diag?.items.map((it) => ({
                severity: it.severity,
                title: it.title,
                detail: it.detail,
              })) ?? [],
            simulationSummary: simResult
              ? {
                  ok: simResult.ok,
                  mode: simResult.mode,
                  omega: simResult.omega,
                  error: simResult.error,
                }
              : null,
            mathBlocks: doc.mathBlocks.map((b) => ({
              expr: b.expr,
              resultLatex: ws.results[b.id]?.resultLatex ?? '',
              ...(ws.results[b.id]?.error ? { error: ws.results[b.id]?.error } : {}),
            })),
            hasTwoPort: Boolean(twoPortResult?.ok),
          },
        };
      }

      case 'check_circuit': {
        const { parsed } = parseCircuitFromToolArgs(args, ctx, true);
        const sim = simulateCircuitSteadyState(parsed.circuit, parsed.env, parsed.netlist);
        const twoPort = analyzeTwoPort(parsed.circuit, parsed.env, undefined, undefined, parsed.netlist);
        const diag = diagnoseCircuit(parsed.circuit, sim, twoPort, parsed.env);
        const errors = diag.items.filter((i) => i.severity === 'error');
        return {
          summary: errors.length === 0 ? 'Topologia obwodu poprawna ✓' : `Wykryto ${errors.length} błędy topologii`,
          widgets,
          result: {
            ok: errors.length === 0 && sim.ok,
            groundNode: parsed.groundName,
            nodes: Object.keys(parsed.nodeIds),
            elementsCount: parsed.circuit.components.length,
            parseWarnings: parsed.warnings,
            simulationOk: sim.ok,
            simulationError: sim.error,
            issues: diag.items.map((i) => ({
              severity: i.severity,
              code: i.id,
              title: i.title,
              detail: i.detail,
            })),
          },
        };
      }

      case 'simulate_circuit': {
        const { parsed, fromWorkspace } = parseCircuitFromToolArgs(args, ctx, true);
        const sim = simulateCircuitSteadyState(parsed.circuit, parsed.env, parsed.netlist);
        if (!sim.ok) {
          return {
            summary: `Błąd symulacji: ${sim.error ?? 'nieznany'}`,
            widgets,
            result: {
              ok: false,
              error: sim.error ?? 'Simulation failed.',
              warnings: parsed.warnings,
              hint: 'Sprawdź węzeł masy "0", nazwy węzłów i wartości elementów.',
            },
          };
        }

        const ac = sim.mode !== 'dc';
        const title = typeof args.title === 'string' && args.title.trim() ? args.title.trim() : 'Symulacja obwodu';
        const obwScript = !fromWorkspace ? circuitToObwSnippet(parsed, title) : undefined;

        if (!fromWorkspace && parsed.circuit.components.length <= 16) {
          widgets.push({
            kind: 'circuit_diagram',
            id: nextWidgetId('diag'),
            title,
            diagram: buildStepDiagramFromParsed(parsed, title, sim),
            obwScript,
          });
        }

        widgets.push({
          kind: 'simulation_table',
          id: nextWidgetId('sim'),
          title: `Wyniki symulacji (${sim.mode === 'dc' ? 'DC' : `AC, ω = ${roundNum(sim.omega)} rad/s`})`,
          mode: sim.mode,
          omega: ac ? roundNum(sim.omega) : undefined,
          nodes: sim.nodes.map((n) => ({
            name: n.isGround ? `${n.name} (GND)` : n.name,
            potential: `${formatComplexCompact(n.potential, ac)} V`,
          })),
          branches: Object.values(sim.branches).map((br) => ({
            label: br.label || br.componentId,
            voltage: `${formatComplexCompact(br.voltage, ac)} V`,
            current: `${formatComplexCompact(br.current, ac)} A`,
            ...(br.impedance ? { impedance: `${formatComplexCompact(br.impedance, true)} Ω` } : {}),
            power: `${roundNum(br.activePower)} W${ac && Math.abs(br.reactivePower) > 1e-6 ? ` / ${roundNum(br.reactivePower)} var` : ''}`,
          })),
        });

        const nodesOut: Record<string, unknown> = {};
        for (const n of sim.nodes) {
          nodesOut[n.name] = { V: formatComplexJson(n.potential, ac), isGround: n.isGround };
        }
        const branchesOut: Record<string, unknown> = {};
        for (const br of Object.values(sim.branches)) {
          branchesOut[br.label || br.componentId] = {
            U_V: formatComplexJson(br.voltage, ac),
            I_A: formatComplexJson(br.current, ac),
            ...(br.impedance ? { Z_Ohm: formatComplexJson(br.impedance, true) } : {}),
            P_W: roundNum(br.activePower),
            ...(ac ? { Q_var: roundNum(br.reactivePower), u_t: br.voltageTimeLatex, i_t: br.currentTimeLatex } : {}),
          };
        }

        return {
          summary: `Zasymulowano ${sim.mode.toUpperCase()} (${Object.keys(branchesOut).length} gałęzi)`,
          widgets,
          result: {
            ok: true,
            mode: sim.mode,
            omega: roundNum(sim.omega),
            nodes: nodesOut,
            branches: branchesOut,
            totalPower_W: roundNum(sim.totalActivePower),
            warnings: [...parsed.warnings, ...sim.warnings],
          },
        };
      }

      case 'simulate_transient': {
        const { parsed, fromWorkspace } = parseCircuitFromToolArgs(args, ctx, true);
        const lap = solveCircuitLaplace(parsed.circuit, parsed.env, parsed.netlist);
        if (!lap.ok) {
          return {
            summary: `Błąd analizy Laplace’a: ${lap.error ?? 'nieznany'}`,
            widgets,
            result: {
              ok: false,
              error: lap.error ?? 'Transient Laplace analysis failed.',
              warnings: parsed.warnings,
              hint: 'Użyj źródła czasowego (time: "10*u(t)") lub klucza (mode: "open_at_t0" / "close_at_t0") oraz elementu L lub C.',
            },
          };
        }

        const requested = Array.isArray(args.signals)
          ? args.signals.filter((s): s is string => typeof s === 'string')
          : [];
        const allKeys = Object.keys(lap.signals);
        const pickedKeys =
          requested.length > 0
            ? requested.filter((k) => k in lap.signals)
            : allKeys
                .filter((k) => k.startsWith('U:C') || k.startsWith('I:L') || k.startsWith('U:') || k.startsWith('I:'))
                .slice(0, 3);
        const finalKeys = pickedKeys.length > 0 ? pickedKeys : allKeys.slice(0, 3);

        // Estimate good tMax from poles if not explicitly provided
        let tMax = typeof args.t_max === 'number' && args.t_max > 0 ? args.t_max : 0;
        if (tMax <= 0) {
          const decays: number[] = [];
          for (const k of finalKeys) {
            for (const p of lap.signals[k]?.poles ?? []) {
              if (p.re < -1e-6) decays.push(-1 / p.re);
            }
          }
          const tauMax = decays.length > 0 ? Math.max(...decays) : 0.01;
          tMax = Math.max(1e-5, Math.min(100, 5 * tauMax));
        }

        const palette = ['#2563eb', '#0f766e', '#d97706', '#dc2626'];
        const series: WaveformSeries[] = [];
        const signalsOut: Record<string, unknown> = {};
        const equations: string[] = [];

        finalKeys.forEach((k, idx) => {
          const sig = lap.signals[k];
          if (!sig) return;
          const samples = 80;
          const points: Array<{ t: number; y: number }> = [];
          for (let i = 0; i <= samples; i++) {
            const t = (tMax * i) / samples;
            const y = sig.evalTime(t);
            if (Number.isFinite(y)) points.push({ t, y });
          }
          const unit = sig.targetKind === 'current' ? 'A' : 'V';
          series.push({
            label: sig.targetLabel,
            unit,
            color: palette[idx % palette.length],
            formulaLatex: sig.timeDomainLatex,
            points,
          });
          equations.push(`${sig.sDomainLatex}`, `${sig.timeDomainLatex}`);
          signalsOut[k] = {
            label: sig.targetLabel,
            sDomainLatex: sig.sDomainLatex,
            timeDomainLatex: sig.timeDomainLatex,
            steadyStateLatex: sig.steadyStateLatex,
            transientLatex: sig.transientLatex,
            valueAt0Plus: roundNum(sig.evalTime(1e-9)),
            valueAtTMax: roundNum(sig.evalTime(tMax)),
          };
        });

        if (!fromWorkspace && parsed.circuit.components.length <= 16) {
          widgets.push({
            kind: 'circuit_diagram',
            id: nextWidgetId('diag'),
            title: 'Schemat stanu nieustalonego (t ≥ 0)',
            diagram: buildStepDiagramFromParsed(parsed, 'Schemat stanu nieustalonego'),
            obwScript: circuitToObwSnippet(parsed, 'Stan nieustalony'),
          });
        }

        if (series.length > 0) {
          widgets.push({
            kind: 'waveform_chart',
            id: nextWidgetId('wave'),
            title: 'Przebiegi w stanie nieustalonym (Laplace t ≥ 0)',
            xLabel: 't [s]',
            series,
          });
        }

        if (equations.length > 0) {
          widgets.push({
            kind: 'formula_card',
            id: nextWidgetId('form'),
            title: 'Rozwiązanie operatorowe Laplace’a',
            badge: 'LAPLACE',
            equations: equations.slice(0, 6),
          });
        }

        return {
          summary: `Wyznaczono przebiegi Laplace’a (${finalKeys.join(', ')})`,
          widgets,
          result: {
            ok: true,
            initialConditions: lap.initialConditions.map((ic) => ({
              label: ic.label,
              value: roundNum(ic.value),
              symbolLatex: ic.symbolLatex,
              source: ic.source,
            })),
            tMax: roundNum(tMax),
            availableSignals: lap.availableKeys.map((k) => k.key),
            signals: signalsOut,
          },
        };
      }

      case 'analyze_methods': {
        const { parsed } = parseCircuitFromToolArgs(args, ctx, true);
        const res = analyzeCircuitMethods(parsed.circuit, parsed.env, parsed.netlist);
        if (!res.ok) {
          return {
            summary: `Błąd metod analizy: ${res.error ?? 'nieznany'}`,
            widgets,
            result: { ok: false, error: res.error ?? 'Analysis failed.' },
          };
        }

        const eqs = [
          ...res.mnw.equationsLatex.slice(0, 4),
          ...res.mnw.solutionsLatex.slice(0, 4),
        ];
        if (eqs.length > 0) {
          widgets.push({
            kind: 'formula_card',
            id: nextWidgetId('meth'),
            title: `Metody analizy (${res.isAC ? 'AC symboliczne' : 'DC'})`,
            badge: 'MNW / MPO',
            equations: eqs,
          });
        }

        return {
          summary: `Wyznaczono równania MNW (${res.mnw.unknowns.length} węzłów) i MPO (${res.mpo.meshes.length} oczek)`,
          widgets,
          result: {
            ok: true,
            isAC: res.isAC,
            omega: roundNum(res.omega),
            mnw: {
              refNode: res.mnw.refNode,
              unknowns: res.mnw.unknowns,
              equationsLatex: res.mnw.equationsLatex,
              solutionsLatex: res.mnw.solutionsLatex,
            },
            mpo: {
              meshes: res.mpo.meshes.map((m) => ({
                name: m.name,
                currentLatex: m.currentLatex,
              })),
              equationsLatex: res.mpo.equationsLatex,
              branchMappingLatex: res.mpo.branchMappingLatex,
            },
            superpositionSourcesCount: res.superposition.sources.length,
          },
        };
      }

      case 'analyze_two_port': {
        const { parsed } = parseCircuitFromToolArgs(args, ctx, false);
        const portA = typeof args.port_a === 'string' ? args.port_a : undefined;
        const portB = typeof args.port_b === 'string' ? args.port_b : undefined;
        let nodeA: number | undefined;
        let nodeB: number | undefined;
        if (portA && portB) {
          nodeA = resolveNodeId(parsed, portA);
          nodeB = resolveNodeId(parsed, portB);
          if (nodeA === undefined || nodeB === undefined) {
            return {
              summary: 'Nieznany węzeł zacisków A/B',
              widgets,
              result: {
                ok: false,
                error: `Węzeł zacisku nie istnieje. Dostępne węzły: ${Object.keys(parsed.nodeIds).join(', ')}.`,
              },
            };
          }
        }
        const tp = analyzeTwoPort(parsed.circuit, parsed.env, nodeA, nodeB, parsed.netlist);
        if (!tp.ok) {
          return {
            summary: `Błąd dwójnika: ${tp.error ?? 'nieznany'}`,
            widgets,
            result: {
              ok: false,
              error: tp.error ?? 'Two-port analysis failed.',
              hint: 'Podaj port_a i port_b (np. "out" i "0") albo umieść zaciski A i B na schemacie.',
            },
          };
        }

        const ac = tp.omega > 0;
        const eqs = [
          `\\underline{E}_g = ${fmtComplexRectLatex(tp.eg)}\\,\\text{V}`,
          `\\underline{I}_g = ${fmtComplexRectLatex(tp.ig)}\\,\\text{A}`,
          `\\underline{Z}_g = ${fmtComplexRectLatex(tp.zg)}\\,\\Omega`,
        ];
        if (tp.symbolicRLatex) eqs.push(`R_{AB} = ${tp.symbolicRLatex}`);
        if (tp.symbolicZsLatex) eqs.push(`Z_{AB}(s) = ${tp.symbolicZsLatex}`);
        if (tp.matching) {
          eqs.push(`Z_{0} = ${fmtComplexRectLatex(tp.matching.z0)}\\,\\Omega,\\quad P_{\\max} = ${roundNum(tp.matching.pMax)}\\,\\text{W}`);
        }

        widgets.push({
          kind: 'formula_card',
          id: nextWidgetId('tp'),
          title: `Dwójnik zastępczy (${tp.terminalA}–${tp.terminalB})`,
          badge: 'THÉVENIN / NORTON',
          equations: eqs,
        });

        return {
          summary: `Wyznaczono dwójnik Thévenina/Nortona (${tp.terminalA}–${tp.terminalB})`,
          widgets,
          result: {
            ok: true,
            terminals: { a: tp.terminalA, b: tp.terminalB },
            omega: roundNum(tp.omega),
            Eg_V: formatComplexJson(tp.eg, ac),
            Ig_A: formatComplexJson(tp.ig, ac),
            Zg_Ohm: formatComplexJson(tp.zg, ac),
            ...(tp.symbolicRLatex ? { symbolicRLatex: tp.symbolicRLatex } : {}),
            ...(tp.symbolicZjwLatex ? { symbolicZjwLatex: tp.symbolicZjwLatex } : {}),
            ...(tp.symbolicZsLatex ? { symbolicZsLatex: tp.symbolicZsLatex } : {}),
            ...(tp.matching
              ? {
                  matching: {
                    Z0_Ohm: formatComplexJson(tp.matching.z0, true),
                    P_max_W: roundNum(tp.matching.pMax),
                    seriesLatex: tp.matching.series.latex,
                  },
                }
              : {}),
          },
        };
      }

      case 'solve_step_by_step': {
        const { parsed } = parseCircuitFromToolArgs(args, ctx, true);
        const methodArg = typeof args.method === 'string' ? args.method : 'auto';
        const targetCompLabel = typeof args.target_component === 'string' ? args.target_component : undefined;
        const targetQty = typeof args.target_quantity === 'string' ? args.target_quantity : undefined;

        let target = inferDefaultTarget(parsed.circuit, parsed.netlist);
        if (targetQty === 'thevenin') {
          target = { kind: 'thevenin' };
        } else if (targetQty === 'equivalent_z') {
          target = { kind: 'equivalent_z' };
        } else if (targetCompLabel) {
          const comp = parsed.circuit.components.find(
            (x) => x.label.toLowerCase() === targetCompLabel.toLowerCase() || x.id.toLowerCase() === targetCompLabel.toLowerCase()
          );
          if (comp) {
            target =
              targetQty === 'voltage'
                ? { kind: 'branch_voltage', componentId: comp.id, polarity: 1 }
                : targetQty === 'power'
                  ? { kind: 'power', componentId: comp.id }
                  : { kind: 'branch_current', componentId: comp.id, direction: 1 };
          }
        }

        const solved = solveCircuitStepByStep(parsed.circuit, {
          env: parsed.env,
          target,
          method: methodArg as 'auto' | 'mpo' | 'mnw' | 'reduction' | 'thevenin' | 'superposition' | 'laplace',
        });
        if (!solved.ok) {
          return {
            summary: `Solver krokowy: ${solved.error ?? 'brak rozwiązania'}`,
            widgets,
            result: { ok: false, error: solved.error ?? 'Could not solve step by step.' },
          };
        }

        const stepWithDiagram = solved.steps.find((s) => s.diagram);
        if (stepWithDiagram?.diagram) {
          widgets.push({
            kind: 'circuit_diagram',
            id: nextWidgetId('stepdiag'),
            title: stepWithDiagram.diagram.title,
            diagram: stepWithDiagram.diagram,
          });
        }

        if (solved.finalAnswer) {
          widgets.push({
            kind: 'formula_card',
            id: nextWidgetId('ans'),
            title: `Wynik końcowy (${solved.methodLabel})`,
            badge: 'ZWERYFIKOWANO',
            equations: [solved.finalAnswer.primaryLatex, ...solved.finalAnswer.secondaryLatex.slice(0, 3)],
          });
        }

        return {
          summary: `Rozwiązano w ${solved.steps.length} krokach (${solved.methodLabel})`,
          widgets,
          result: {
            ok: true,
            method: solved.methodUsed,
            methodLabel: solved.methodLabel,
            targetLabel: solved.targetSummary,
            steps: solved.steps.map((s) => ({
              step: s.index,
              badge: s.badge,
              title: s.title,
              commentary: s.commentary,
              equations: s.equations,
            })),
            finalAnswer: solved.finalAnswer
              ? {
                  primaryLatex: solved.finalAnswer.primaryLatex,
                  secondaryLatex: solved.finalAnswer.secondaryLatex,
                }
              : null,
          },
        };
      }

      case 'eval_math': {
        const exprs = Array.isArray(args.expressions)
          ? args.expressions.filter((e): e is string => typeof e === 'string' && e.trim().length > 0)
          : [];
        if (exprs.length === 0) {
          return {
            summary: 'Brak wyrażeń do obliczenia',
            widgets,
            result: { ok: false, error: 'Podaj tablicę niepustych wyrażeń "expressions".' },
          };
        }
        const doc = ctx.getWorkspaceDocument();
        const env = extractMathVariables(doc.mathBlocks);
        const { bindings } = buildMathBindings(doc, env);

        const blocks: MathBlock[] = exprs.map((expr, idx) => ({
          id: `ai_m_${idx}`,
          x: 0,
          y: idx * 40,
          expr,
        }));
        const ws = evaluateWorksheet(blocks, bindings);
        const results = blocks.map((b) => {
          const r = ws.results[b.id];
          return {
            expr: b.expr,
            resultLatex: r?.resultLatex ?? '',
            ...(r?.secondaryLatex ? { secondaryLatex: r.secondaryLatex } : {}),
            ...(r?.error ? { error: r.error } : {}),
          };
        });
        const hasErr = results.some((r) => Boolean(r.error));

        const validEqs = results
          .filter((r) => !r.error && r.resultLatex)
          .map((r) => `${r.expr} \\implies ${r.resultLatex}`)
          .slice(0, 6);
        if (validEqs.length > 0) {
          widgets.push({
            kind: 'formula_card',
            id: nextWidgetId('math'),
            title: 'Obliczenia silnika symbolicznego',
            badge: 'MATH',
            equations: validEqs,
          });
        }

        return {
          summary: hasErr ? 'Obliczenia z ostrzeżeniem/błędem' : `Obliczono ${results.length} wyrażeń ✓`,
          widgets,
          result: { ok: !hasErr, results },
        };
      }

      case 'verify_obw_script': {
        const script = typeof args.script === 'string' ? args.script : '';
        if (!script.trim()) {
          return {
            summary: 'Pusty skrypt .obw',
            widgets,
            result: { ok: false, error: 'Podaj niepusty kod ObwodyScript w polu "script".' },
          };
        }
        const compiled = compileObwodyScript(script);
        if (!compiled.ok || !compiled.doc) {
          return {
            summary: `Błędy kompilacji .obw (${compiled.errors.length})`,
            widgets,
            result: {
              ok: false,
              compileErrors: compiled.errors,
              warnings: compiled.warnings,
              hint: 'Popraw składnię .obw (np. element (n1, n2) = wartosc, masa to 0) i wywołaj verify_obw_script ponownie.',
            },
          };
        }

        const doc = compiled.doc;
        const env = extractMathVariables(doc.mathBlocks);
        const { simResult, diag, bindings } = buildMathBindings(doc, env);
        const ws = evaluateWorksheet(doc.mathBlocks, bindings);
        const mathResults = doc.mathBlocks.map((b) => ({
          expr: b.expr,
          resultLatex: ws.results[b.id]?.resultLatex ?? '',
          ...(ws.results[b.id]?.error ? { error: ws.results[b.id]?.error } : {}),
        }));
        const mathErrors = mathResults.filter((m) => m.error);
        const circuitErrors = diag ? diag.items.filter((i) => i.severity === 'error') : [];
        const ok = mathErrors.length === 0 && circuitErrors.length === 0 && (simResult ? simResult.ok : true);

        if (ok) {
          widgets.push({
            kind: 'obw_script',
            id: nextWidgetId('obw'),
            title: doc.title || 'Skrypt ObwodyScript',
            script,
            verified: true,
            summary: `${doc.circuit.components.length} elem. • ${doc.mathBlocks.length} bloków math`,
            mathPreview: mathResults.slice(0, 6).map((m) => ({
              expr: m.expr,
              resultLatex: m.resultLatex,
            })),
          });
          if (args.load_to_canvas && ctx.onLoadDocument) {
            ctx.onLoadDocument(doc, script);
          }
        }

        return {
          summary: ok
            ? args.load_to_canvas
              ? `Zweryfikowano i załadowano „${doc.title}” na canvas ✓`
              : `Zweryfikowano skrypt „${doc.title}” ✓`
            : 'Skrypt .obw zawiera błędy — wymaga poprawki',
          widgets,
          result: {
            ok,
            loadedToCanvas: Boolean(ok && args.load_to_canvas && ctx.onLoadDocument),
            title: doc.title,
            components: doc.circuit.components.length,
            mathResults,
            circuitError: simResult?.error,
            circuitDiagnostics: circuitErrors.map((e) => ({ title: e.title, detail: e.detail })),
          },
        };
      }

      case 'search_knowledge': {
        const query = typeof args.query === 'string' ? args.query : '';
        const topK = typeof args.top_k === 'number' ? args.top_k : 4;
        const hits = searchKnowledge(query, topK);

        if (hits.length > 0) {
          widgets.push({
            kind: 'knowledge_sources',
            id: nextWidgetId('know'),
            query,
            sources: hits.map((h) => ({
              id: h.id,
              title: h.title,
              sourceLabel: h.sourceLabel,
              snippet: h.snippet,
              docsPageId: h.docsPageId,
              sectionId: h.sectionId,
              sourceUrl: h.sourceUrl,
            })),
          });
        }

        return {
          summary: `Znaleziono ${hits.length} źródeł dla „${query.slice(0, 36)}”`,
          widgets,
          result: {
            ok: true,
            query,
            hits: hits.map((h) => ({
              id: h.id,
              title: h.title,
              source: h.sourceLabel,
              score: h.score,
              snippet: h.snippet,
              ...(h.formula ? { formula: h.formula } : {}),
            })),
          },
        };
      }

      case 'read_knowledge': {
        const id = typeof args.id === 'string' ? args.id : '';
        const entry = readKnowledgeEntry(id);
        if (!entry) {
          return {
            summary: `Nie znaleziono wpisu ${id}`,
            widgets,
            result: { ok: false, error: `Nie znaleziono wpisu wiedzy o id "${id}". Użyj najpierw search_knowledge.` },
          };
        }
        if (entry.formula) {
          widgets.push({
            kind: 'formula_card',
            id: nextWidgetId('kform'),
            title: entry.title,
            badge: 'WZORY',
            equations: [entry.formula],
            summary: entry.tip,
          });
        }
        return {
          summary: `Odczytano źródło: ${entry.title}`,
          widgets,
          result: {
            ok: true,
            id: entry.id,
            title: entry.title,
            source: entry.sourceLabel,
            body: entry.body.slice(0, 2600),
            ...(entry.formula ? { formula: entry.formula } : {}),
            ...(entry.formulaNotes ? { formulaNotes: entry.formulaNotes } : {}),
            ...(entry.tip ? { tip: entry.tip } : {}),
            ...(entry.workedProblem ? { workedProblem: entry.workedProblem } : {}),
            ...(entry.workedSteps ? { workedSteps: entry.workedSteps } : {}),
          },
        };
      }

      case 'generate_practice_problem': {
        const topic = (typeof args.topic === 'string' ? args.topic : 'random') as ProblemTopic;
        const difficulty = (typeof args.difficulty === 'string' ? args.difficulty : 'kolokwium') as ProblemDifficulty;
        const loadToCanvas = args.load_to_canvas !== false;
        const problem = generateRandomProblem(topic, difficulty);

        if (loadToCanvas && ctx.onLoadDocument) {
          ctx.onLoadDocument(problem.doc);
        }

        const parsed = parseLogicalCircuit(
          { schematic: problem.doc.circuit as unknown as Record<string, unknown> },
          { checkExpressions: false }
        );
        widgets.push({
          kind: 'circuit_diagram',
          id: nextWidgetId('prob'),
          title: problem.title,
          diagram: buildStepDiagramFromParsed(parsed, problem.title),
          obwScript: documentToObwodyScript(problem.doc),
          caption: problem.statement,
        });

        return {
          summary: `Wylosowano zadanie: ${problem.title}`,
          widgets,
          result: {
            ok: true,
            seed: problem.seed,
            topic: problem.topic,
            difficulty: problem.difficulty,
            title: problem.title,
            prompt: problem.statement,
            loadedToCanvas: Boolean(loadToCanvas && ctx.onLoadDocument),
            hint: 'Przedstaw użytkownikowi treść zadania bez zdradzania odpowiedzi końcowej, dopóki nie poprosi o rozwiązanie lub sprawdzenie.',
          },
        };
      }

      default:
        return {
          summary: `Nieznane narzędzie: ${name}`,
          widgets,
          result: { ok: false, error: `Nieznane narzędzie "${name}".` },
        };
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      summary: `Błąd narzędzia ${name}`,
      widgets,
      result: { ok: false, error: message },
    };
  }
}
