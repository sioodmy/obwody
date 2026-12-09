/**
 * Verified synthetic fine-tuning dataset generator for Qwen3-1.7B + obwody tooling.
 *
 * Every single tool response in the generated JSONL is produced by executing the REAL
 * obwody TypeScript circuit/math/knowledge engine (zero hallucinated numbers or formulas).
 *
 * Output format: OpenAI/Qwen3 ChatML JSONL with `messages` and `tools`:
 *   training/data/train.jsonl
 *   training/data/eval.jsonl
 */

import fs from 'node:fs';
import path from 'node:path';
import { executeAiTool, OPENAI_TOOLS, SYSTEM_PROMPT } from '../src/ai/tools';
import { chapters } from '../src/components/Docs/course/lessons';
import { SCRAPED_KNOWLEDGE } from '../src/ai/scrapedKnowledge';
import { PRESETS } from '../src/data/presets';
import { generateRandomProblem, type ProblemDifficulty, type ProblemTopic } from '../src/engine/solver/problemGenerator';
import type { WorkspaceDocument } from '../src/types/canvas';

interface TrainToolCall {
  id: string;
  type: 'function';
  function: { name: string; arguments: string };
}

interface TrainMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_calls?: TrainToolCall[];
  tool_call_id?: string;
  name?: string;
}

interface TrainExample {
  category: string;
  tools: typeof OPENAI_TOOLS;
  messages: TrainMessage[];
}

// Deterministic PRNG (mulberry32) so dataset is reproducible
function makeRng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rng = makeRng(20261209);
const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(rng() * arr.length)];

const BLANK_DOC: WorkspaceDocument = PRESETS.find((p) => p.id === 'blank')!.doc;

let callCounter = 1;
function makeCallId(): string {
  return `call_${(callCounter++).toString(36)}`;
}

function runTool(name: string, args: Record<string, unknown>, doc: WorkspaceDocument = BLANK_DOC) {
  return executeAiTool(name, args, {
    getWorkspaceDocument: () => doc,
  });
}

function asstToolTurn(thinking: string, calls: Array<{ name: string; args: Record<string, unknown> }>) {
  const toolCalls: TrainToolCall[] = calls.map((c) => ({
    id: makeCallId(),
    type: 'function',
    function: { name: c.name, arguments: JSON.stringify(c.args) },
  }));
  return {
    message: {
      role: 'assistant' as const,
      content: `<think>\n${thinking}\n</think>`,
      tool_calls: toolCalls,
    },
    toolCalls,
  };
}

function asstFinalTurn(thinking: string, answer: string): TrainMessage {
  return {
    role: 'assistant',
    content: `<think>\n${thinking}\n</think>\n${answer}`,
  };
}

function toolReply(tc: TrainToolCall, result: Record<string, unknown>): TrainMessage {
  return {
    role: 'tool',
    tool_call_id: tc.id,
    name: tc.function.name,
    content: JSON.stringify(result),
  };
}

function fmtVal(v: unknown): string {
  if (typeof v === 'number') return String(v);
  if (typeof v === 'object' && v !== null) {
    const o = v as Record<string, number>;
    if ('re' in o && 'im' in o) {
      const sign = o.im >= 0 ? '+' : '-';
      return `${o.re} ${sign} j${Math.abs(o.im)} \\; (${o.mag}\\angle ${o.deg}^\\circ)`;
    }
  }
  return String(v);
}

// 1. DC circuits (dividers, bridges, multi-resistor networks)
function generateDcExamples(count: number): TrainExample[] {
  const out: TrainExample[] = [];
  const eVals = [5, 9, 10, 12, 15, 18, 20, 24, 30, 36];
  const rVals = [10, 20, 47, 50, 100, 150, 200, 220, 330, 470, 500, 1000, 2000, 4700];

  for (let i = 0; i < count; i++) {
    const E = pick(eVals);
    const R1 = pick(rVals);
    const R2 = pick(rVals);
    const R3 = pick(rVals);
    const topology = i % 3;

    let elements: Array<Record<string, unknown>>;
    let userPrompt: string;
    let title: string;

    if (topology === 0) {
      elements = [
        { id: 'E1', type: 'V', nodes: ['in', '0'], dc: String(E) },
        { id: 'R1', type: 'R', nodes: ['in', 'out'], value: String(R1) },
        { id: 'R2', type: 'R', nodes: ['out', '0'], value: String(R2) },
      ];
      title = 'Dzielnik napięcia DC';
      userPrompt = pick([
        `Policz napięcie na rezystorze R2 i prąd w dzielniku napięcia: E1 = ${E} V, R1 = ${R1} Ω, R2 = ${R2} Ω.`,
        `Mam szeregowo połączone źródło ${E} V oraz rezystory R1=${R1} Ω i R2=${R2} Ω. Jakie są spadki napięć i moce?`,
        `Zasymuluj prosty dzielnik DC: źródło E1=${E}V, R1=${R1} om, R2=${R2} om.`,
      ]);
    } else if (topology === 1) {
      elements = [
        { id: 'E1', type: 'V', nodes: ['n1', '0'], dc: String(E) },
        { id: 'R1', type: 'R', nodes: ['n1', 'n2'], value: String(R1) },
        { id: 'R2', type: 'R', nodes: ['n2', '0'], value: String(R2) },
        { id: 'R3', type: 'R', nodes: ['n2', '0'], value: String(R3) },
      ];
      title = 'Obwód szeregowo-równoległy DC';
      userPrompt = pick([
        `W obwodzie DC źródło E1 = ${E} V zasila szeregowy rezystor R1 = ${R1} Ω, za którym równolegle połączono R2 = ${R2} Ω i R3 = ${R3} Ω. Wyznacz prądy i napięcie w węźle wspólnym.`,
        `Policz rozpływ prądów: E1=${E} V połączone przez R1=${R1} Ω do równoległej pary R2=${R2} Ω || R3=${R3} Ω.`,
      ]);
    } else {
      const J = pick([0.5, 1, 2, 3, 4]);
      elements = [
        { id: 'E1', type: 'V', nodes: ['n1', '0'], dc: String(E) },
        { id: 'R1', type: 'R', nodes: ['n1', 'n2'], value: String(R1) },
        { id: 'R2', type: 'R', nodes: ['n2', '0'], value: String(R2) },
        { id: 'J1', type: 'I', nodes: ['0', 'n2'], dc: String(J) },
      ];
      title = 'Obwód DC z dwoma źródłami';
      userPrompt = `Oblicz potencjał węzła n2 i prądy w gałęziach obwodu DC: E1=${E} V (n1–0), R1=${R1} Ω (n1–n2), R2=${R2} Ω (n2–0) oraz źródło prądowe J1=${J} A wpływające do węzła n2 z masy.`;
    }

    const args = { elements, title };
    const simOut = runTool('simulate_circuit', args);
    if (!simOut.result.ok) continue;

    const branches = simOut.result.branches as Record<string, Record<string, unknown>>;
    const nodes = simOut.result.nodes as Record<string, Record<string, unknown>>;
    const branchLines = Object.entries(branches)
      .map(([k, v]) => `- **${k}**: $U = ${fmtVal(v.U_V)}\\,\\text{V}$, $I = ${fmtVal(v.I_A)}\\,\\text{A}$, $P = ${v.P_W}\\,\\text{W}$`)
      .join('\n');
    const nodeSummary = Object.entries(nodes)
      .filter(([, n]) => !n.isGround)
      .map(([k, n]) => `$V_{${k}} = ${fmtVal(n.V)}\\,\\text{V}$`)
      .join(', ');

    const { message: callMsg, toolCalls } = asstToolTurn(
      'Zamiast liczyć ręcznie, zbuduję logiczną netlistę z węzłem masy "0" i uruchomię dokładną symulację DC przez simulate_circuit.',
      [{ name: 'simulate_circuit', args }]
    );

    out.push({
      category: 'dc_simulate',
      tools: OPENAI_TOOLS,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: userPrompt },
        callMsg,
        toolReply(toolCalls[0], simOut.result),
        asstFinalTurn(
          'Symulacja DC zakończona pomyślnie bez błędów topologii. Przedstawię zweryfikowane potencjały węzłów oraz rozpływ prądów i mocy.',
          `Symulacja potwierdziła poprawność obwodu (**DC**). Potencjały węzłów: ${nodeSummary}.\n\n**Wyniki dla elementów:**\n${branchLines}\n\nSchemat z wartościami i pełną tabelę wyników znajdziesz w widgetach powyżej — możesz też wstawić obwód jednym kliknięciem na canvas.`
        ),
      ],
    });
  }
  return out;
}

// 2. AC symbolic RLC + resonance verification
function generateAcExamples(count: number): TrainExample[] {
  const out: TrainExample[] = [];
  const omegas = [100, 200, 314, 500, 1000, 2000];
  const rVals = [5, 10, 20, 40, 50, 100];
  const lVals = ['10m', '20m', '50m', '100m', '200m'];
  const cVals = ['10u', '20u', '50u', '100u', '200u'];
  const amps = [10, 14.14, 20, 50, 100, 230];

  for (let i = 0; i < count; i++) {
    const w = pick(omegas);
    const R = pick(rVals);
    const L = pick(lVals);
    const C = pick(cVals);
    const amp = pick(amps);

    const elements = [
      { id: 'E1', type: 'V', nodes: ['in', '0'], ac: { amp: String(amp), omega: String(w), phase: '0', wave: 'sin' } },
      { id: 'R1', type: 'R', nodes: ['in', 'n1'], value: String(R) },
      { id: 'L1', type: 'L', nodes: ['n1', 'n2'], value: L },
      { id: 'C1', type: 'C', nodes: ['n2', '0'], value: C },
    ];
    const simArgs = { elements, title: `Szeregowy RLC (ω = ${w} rad/s)` };
    const simOut = runTool('simulate_circuit', simArgs);
    if (!simOut.result.ok) continue;

    const askResonance = i % 2 === 0;
    const mathArgs = {
      expressions: [
        `w0 = 1/sqrt(${L} * ${C})`,
        `f0 = w0/(2*pi)`,
      ],
    };
    const mathOut = askResonance ? runTool('eval_math', mathArgs) : null;

    const userPrompt = askResonance
      ? `Zasymuluj szeregowy obwód RLC ze źródłem $e(t) = ${amp}\\sin(${w}t)\\,\\text{V}$, $R=${R}\\,\\Omega$, $L=${L}\\,\\text{H}$, $C=${C}\\,\\text{F}$ oraz policz częstotliwość rezonansową.`
      : `Rozwiąż metodą symboliczną szeregowy obwód AC: E1 = ${amp} sin(${w}t) V, R1 = ${R} Ω, L1 = ${L} H, C1 = ${C} F. Podaj prąd i napięcia na elementach.`;

    const calls = askResonance
      ? [
          { name: 'simulate_circuit', args: simArgs },
          { name: 'eval_math', args: mathArgs },
        ]
      : [{ name: 'simulate_circuit', args: simArgs }];

    const { message: callMsg, toolCalls } = asstToolTurn(
      askResonance
        ? 'Nie liczę liczb zespolonych ani pierwiastków w głowie. Wywołam simulate_circuit dla analizy AC oraz eval_math do obliczenia pulsacji i częstotliwości rezonansowej.'
        : 'Uruchomię simulate_circuit w trybie AC (metoda symboliczna), aby dokładnie wyznaczyć impedancje, prąd i napięcia skuteczne.',
      calls
    );

    const replies: TrainMessage[] = [toolReply(toolCalls[0], simOut.result)];
    if (askResonance && mathOut) replies.push(toolReply(toolCalls[1], mathOut.result));

    const br = simOut.result.branches as Record<string, Record<string, unknown>>;
    const rBr = br.R1;
    const lBr = br.L1;
    const cBr = br.C1;
    const resLine =
      askResonance && mathOut?.result.ok
        ? `\n\n**Rezonans szeregowy:**\n- Pulsacja rezonansowa: $${(mathOut.result.results as Array<{ resultLatex: string }>)[0].resultLatex}\\,\\text{rad/s}$\n- Częstotliwość rezonansowa: $${(mathOut.result.results as Array<{ resultLatex: string }>)[1].resultLatex}\\,\\text{Hz}$`
        : '';

    out.push({
      category: 'ac_rlc',
      tools: OPENAI_TOOLS,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: userPrompt },
        callMsg,
        ...replies,
        asstFinalTurn(
          'Mam dokładne wyniki zespolone i czasowe z silnika. Zbiorę najważniejsze wartości dla użytkownika.',
          `Analiza metodą symboliczną dla $\\omega = ${w}\\,\\text{rad/s}$:\n- **Prąd w obwodzie** ($R_1$): $\\underline{I} = ${fmtVal(rBr?.I_A)}\\,\\text{A}$\n- **Napięcie na rezystorze $R_1$**: $\\underline{U}_{R1} = ${fmtVal(rBr?.U_V)}\\,\\text{V}$ ($P = ${rBr?.P_W}\\,\\text{W}$)\n- **Napięcie na cewce $L_1$**: $\\underline{U}_{L1} = ${fmtVal(lBr?.U_V)}\\,\\text{V}$\n- **Napięcie na kondensatorze $C_1$**: $\\underline{U}_{C1} = ${fmtVal(cBr?.U_V)}\\,\\text{V}$${resLine}`
        ),
      ],
    });
  }
  return out;
}

// 3. Laplace transients (RC / RL / switching)
function generateLaplaceExamples(count: number): TrainExample[] {
  const out: TrainExample[] = [];
  const eVals = [5, 10, 12, 20, 24];
  const rVals = ['100', '500', '1k', '2k', '4.7k'];
  const cVals = ['10u', '47u', '100u', '220u', '1m'];
  const lVals = ['10m', '50m', '100m', '200m', '500m'];

  for (let i = 0; i < count; i++) {
    const E = pick(eVals);
    const R = pick(rVals);
    const isRC = i % 2 === 0;
    const C = pick(cVals);
    const L = pick(lVals);

    const elements = isRC
      ? [
          { id: 'E1', type: 'V', nodes: ['in', '0'], time: `${E}*u(t)` },
          { id: 'R1', type: 'R', nodes: ['in', 'out'], value: R },
          { id: 'C1', type: 'C', nodes: ['out', '0'], value: C },
        ]
      : [
          { id: 'E1', type: 'V', nodes: ['in', '0'], time: `${E}*u(t)` },
          { id: 'R1', type: 'R', nodes: ['in', 'out'], value: R },
          { id: 'L1', type: 'L', nodes: ['out', '0'], value: L },
        ];
    const signals = isRC ? ['U:C1', 'I:R1'] : ['I:L1', 'U:L1'];
    const args = { elements, signals, laplaceInitMode: 'zero' };
    const lapOut = runTool('simulate_transient', args);
    if (!lapOut.result.ok) continue;

    const sigMap = lapOut.result.signals as Record<string, Record<string, string>>;
    const primaryKey = signals[0];
    const primarySig = sigMap[primaryKey];
    if (!primarySig) continue;

    const userPrompt = isRC
      ? `Wyznacz metodą operatorową Laplace’a napięcie $u_C(t)$ na rozładowanym kondensatorze w obwodzie RC: $e(t) = ${E}\\cdot 1(t)\\,\\text{V}$, $R = ${R}\\,\\Omega$, $C = ${C}\\,\\text{F}$. Pokaż wykres.`
      : `Policz przebieg prądu $i_L(t)$ dla $t \\ge 0$ w szeregowym obwodzie RL (zerowe warunki początkowe): $e(t) = ${E}\\cdot 1(t)\\,\\text{V}$, $R = ${R}\\,\\Omega$, $L = ${L}\\,\\text{H}$.`;

    const { message: callMsg, toolCalls } = asstToolTurn(
      'To zadanie ze stanów nieustalonych (t >= 0). Wywołam simulate_transient z zerowymi warunkami początkowymi, aby silnik policzył transformatę Laplace’a, rozkład na ułamki proste i przebieg czasowy.',
      [{ name: 'simulate_transient', args }]
    );

    out.push({
      category: 'laplace_transient',
      tools: OPENAI_TOOLS,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: userPrompt },
        callMsg,
        toolReply(toolCalls[0], lapOut.result),
        asstFinalTurn(
          'Silnik Laplace’a wyznaczył dokładną postać w dziedzinie s oraz przebieg czasowy i wygenerował wykres. Podsumuję wzory.',
          `Rozwiązanie metodą operatorową Laplace’a dla $t \\ge 0$:\n\n**W dziedzinie operatorowej $s$:**\n$$${primarySig.sDomainLatex}$$\n\n**W dziedzinie czasu $t \\ge 0$:**\n$$${primarySig.timeDomainLatex}$$\n\nInteraktywny wykres przebiegu oraz schemat znajdziesz w widgetach powyżej.`
        ),
      ],
    });
  }
  return out;
}

// 4. Thevenin / Norton / P_max two-port analysis
function generateTwoPortExamples(count: number): TrainExample[] {
  const out: TrainExample[] = [];
  const eVals = [10, 12, 18, 24, 30];
  const rVals = [10, 20, 30, 40, 60, 100, 200];

  for (let i = 0; i < count; i++) {
    const E = pick(eVals);
    const R1 = pick(rVals);
    const R2 = pick(rVals);
    const R3 = pick(rVals);

    const elements = [
      { id: 'E1', type: 'V', nodes: ['n1', '0'], dc: String(E) },
      { id: 'R1', type: 'R', nodes: ['n1', 'n2'], value: String(R1) },
      { id: 'R2', type: 'R', nodes: ['n2', '0'], value: String(R2) },
      { id: 'R3', type: 'R', nodes: ['n2', 'out'], value: String(R3) },
    ];
    const args = { elements, port_a: 'out', port_b: '0' };
    const tpOut = runTool('analyze_two_port', args);
    if (!tpOut.result.ok) continue;

    const matching = tpOut.result.matching as Record<string, unknown> | undefined;
    const userPrompt = pick([
      `Wyznacz parametry dwójnika zastępczego Thévenina ($E_g$, $R_g$) oraz maksymalną moc $P_{\\max}$ na zaciskach (out, 0) dla układu: E1=${E}V (n1–0), R1=${R1}Ω (n1–n2), R2=${R2}Ω (n2–0), R3=${R3}Ω (n2–out).`,
      `Znajdź schemat zastępczy Thévenina i Nortona między węzłem out a masą 0: źródło ${E} V zasila dzielnik R1=${R1} Ω, R2=${R2} Ω, a od węzła środkowego odchodzi R3=${R3} Ω do wyjścia out.`,
    ]);

    const { message: callMsg, toolCalls } = asstToolTurn(
      'Do wyznaczenia dwójnika zastępczego Thévenina/Nortona oraz mocy maksymalnej użyję narzędzia analyze_two_port dla zacisków port_a="out", port_b="0".',
      [{ name: 'analyze_two_port', args }]
    );

    out.push({
      category: 'two_port_thevenin',
      tools: OPENAI_TOOLS,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: userPrompt },
        callMsg,
        toolReply(toolCalls[0], tpOut.result),
        asstFinalTurn(
          'Otrzymałem dokładne parametry E_g, I_g, Z_g oraz moc maksymalną P_max. Sformatuję odpowiedź z wzorami.',
          `Parametry dwójnika zastępczego na zaciskach **out–0**:\n- **Napięcie Thévenina (bieg jałowy):** $E_g = ${fmtVal(tpOut.result.Eg_V)}\\,\\text{V}$\n- **Prąd Nortona (zwarcie):** $I_g = ${fmtVal(tpOut.result.Ig_A)}\\,\\text{A}$\n- **Rezystancja wewnętrzna:** $R_g = ${fmtVal(tpOut.result.Zg_Ohm)}\\,\\Omega$${
            matching
              ? `\n- **Dopasowanie mocy:** obciążenie $R_{0} = ${fmtVal(tpOut.result.Zg_Ohm)}\\,\\Omega$ daje maksymalną moc czynną $P_{\\max} = ${matching.P_max_W}\\,\\text{W}$.`
              : ''
          }`
        ),
      ],
    });
  }
  return out;
}

// 5. Pure symbolic / complex / matrix math offloading (eval_math)
function generateMathExamples(count: number): TrainExample[] {
  const out: TrainExample[] = [];
  const templates = [
    () => {
      const a = pick([2, 3, 4, 5, 6]);
      const b = pick([1, 2, 3, 4, 8]);
      const c = pick([1, 2, 3, 5]);
      const d = pick([-4, -3, -2, 2, 4]);
      const exprs = [`z1 := ${a} + ${b}*j`, `z2 := ${c} ${d >= 0 ? '+' : '-'} ${Math.abs(d)}*j`, `z_par := (z1*z2)/(z1+z2)`];
      return {
        prompt: `Policz impedancję równoległego połączenia $Z_1 = ${a} + j${b}\\,\\Omega$ oraz $Z_2 = ${c} ${d >= 0 ? '+' : '-'} j${Math.abs(d)}\\,\\Omega$.`,
        exprs,
        think: 'Zamiast dzielić liczby zespolone ręcznie, użyję kalkulatora symbolicznego eval_math.',
      };
    },
    () => {
      const a11 = pick([4, 5, 6, 8, 10]);
      const a12 = pick([-1, -2, -3]);
      const a22 = pick([5, 6, 7, 9]);
      const b1 = pick([10, 12, 15, 20]);
      const b2 = pick([-5, 0, 5, 10]);
      const exprs = [
        `A := [${a11}, ${a12}; ${a12}, ${a22}]`,
        `b := [${b1}; ${b2}]`,
        `det(A)`,
        `cramer(A, b)`,
      ];
      return {
        prompt: `Rozwiąż metodą Cramera układ równań oczkowych: $${a11} I_1 ${a12} I_2 = ${b1}$ oraz $${a12} I_1 + ${a22} I_2 = ${b2}$.`,
        exprs,
        think: 'Zapiszę układ w postaci macierzowej A i b i wywołam eval_math z funkcjami det(A) oraz cramer(A, b).',
      };
    },
    () => {
      const k = pick([5, 10, 12, 20]);
      const a = pick([2, 4, 5, 10]);
      const exprs = [`ilaplace(${k}/(s*(s + ${a})))`];
      return {
        prompt: `Wyznacz oryginał czasowy (odwrotną transformatę Laplace’a) funkcji $F(s) = \\frac{${k}}{s(s + ${a})}$.`,
        exprs,
        think: 'Użyję funkcji ilaplace(...) w narzędziu eval_math, aby otrzymać dokładny wzór czasowy.',
      };
    },
    () => {
      const a = pick([1, 2, 3, 5]);
      const w = pick([2, 4, 5, 10]);
      const exprs = [`laplace(${a}*exp(-${w}*t))`];
      return {
        prompt: `Oblicz transformatę Laplace’a sygnału $f(t) = ${a}e^{-${w}t}\\cdot 1(t)$.`,
        exprs,
        think: 'Wywołam eval_math z funkcją laplace(...), aby zweryfikować transformatę.',
      };
    },
  ];

  for (let i = 0; i < count; i++) {
    const t = templates[i % templates.length]();
    const args = { expressions: t.exprs };
    const mathOut = runTool('eval_math', args);
    if (!mathOut.result.ok) continue;

    const results = mathOut.result.results as Array<{ expr: string; resultLatex: string }>;
    const summaryLines = results.map((r) => `- \`${r.expr}\` $\\implies ${r.resultLatex}$`).join('\n');

    const { message: callMsg, toolCalls } = asstToolTurn(t.think, [{ name: 'eval_math', args }]);

    out.push({
      category: 'eval_math',
      tools: OPENAI_TOOLS,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: t.prompt },
        callMsg,
        toolReply(toolCalls[0], mathOut.result),
        asstFinalTurn(
          'Wynik został dokładnie policzony przez silnik matematyczny. Przedstawię go zwięźle.',
          `Wyniki obliczeń zweryfikowanych silnikiem:\n${summaryLines}`
        ),
      ],
    });
  }
  return out;
}

// 6. Workspace inspection ("rozwiąż mój obwód na canvasie") + step solver
function generateWorkspaceExamples(count: number): TrainExample[] {
  const out: TrainExample[] = [];
  const topics: ProblemTopic[] = ['dc_reduction', 'dc_mpo', 'ac_symbolic', 'ac_mpo_source', 'ac_mnw', 'thevenin', 'laplace'];

  for (let i = 0; i < count; i++) {
    const topic = topics[i % topics.length];
    const diff: ProblemDifficulty = i % 2 === 0 ? 'podstawowy' : 'kolokwium';
    const prob = generateRandomProblem(topic, diff, `ds_${topic}_${i}`);
    const wsOut = runTool('get_workspace', {}, prob.doc);
    const solveOut = runTool('solve_step_by_step', { use_workspace: true, method: 'auto' }, prob.doc);
    if (!wsOut.result.ok || !solveOut.result.ok) continue;

    const steps = (solveOut.result.steps as Array<{ step: number; title: string; equations: string[] }>) ?? [];
    const ans = solveOut.result.finalAnswer as { primaryLatex?: string } | null;

    const userPrompt = pick([
      'Rozwiąż krok po kroku obwód, który mam teraz na canvasie.',
      'Sprawdź mój schemat na ekranie i policz odpowiedź.',
      'Nie wiem jak ruszyć to zadanie z canvasu — poprowadź mnie krok po kroku.',
    ]);

    const t1 = asstToolTurn(
      'Użytkownik pyta o aktualny schemat na canvasie. Najpierw odczytam workspace przez get_workspace, a potem uruchomię solve_step_by_step.',
      [{ name: 'get_workspace', args: {} }]
    );
    const t2 = asstToolTurn(
      `Odczytałem obwód „${prob.title}”. Teraz uruchomię solve_step_by_step na bieżącym canvasie, aby uzyskać zweryfikowane kroki i odpowiedź końcową.`,
      [{ name: 'solve_step_by_step', args: { use_workspace: true, method: 'auto' } }]
    );

    const stepSummary = steps
      .slice(0, 5)
      .map((s) => `${s.step}. **${s.title}**${s.equations[0] ? `: $${s.equations[0]}$` : ''}`)
      .join('\n');

    out.push({
      category: 'workspace_solve',
      tools: OPENAI_TOOLS,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: userPrompt },
        t1.message,
        toolReply(t1.toolCalls[0], wsOut.result),
        t2.message,
        toolReply(t2.toolCalls[0], solveOut.result),
        asstFinalTurn(
          'Mam zweryfikowane rozwiązanie krok po kroku oraz wynik końcowy. Przedstawię czytelne podsumowanie.',
          `Rozwiązanie dla obwodu **${prob.title}** (metoda: **${String(solveOut.result.method)}**):\n\n${stepSummary}${
            ans?.primaryLatex ? `\n\n**Wynik końcowy:**\n$$${ans.primaryLatex}$$` : ''
          }`
        ),
      ],
    });
  }
  return out;
}

// 7. ObwodyScript (.obw) authoring + SELF-CORRECTION trajectories!
function generateSelfCorrectionExamples(count: number): TrainExample[] {
  const out: TrainExample[] = [];
  const eVals = [9, 12, 15, 24];
  const r1Vals = ['1k', '2k', '470', '100'];
  const r2Vals = ['2k', '3k', '1k', '200'];

  for (let i = 0; i < count; i++) {
    const E = pick(eVals);
    const R1 = pick(r1Vals);
    const R2 = pick(r2Vals);

    // Deliberate realistic first-attempt bug: missing type prefix or nonexistent probe label
    const brokenScript =
      i % 2 === 0
        ? `title "Dzielnik ${E}V"\ntab sim\n\ncircuit {\n  E1 (in, 0) = ${E}\n  R R1 (in, out) = ${R1}\n  R R2 (out, 0) = ${R2}\n}\n\nmath {\n  U_out := U(R2)\n}`
        : `title "Obwód testowy"\ntab sim\n\ncircuit {\n  V E1 (a, 0) = ${E}\n  R R1 (a, b) = ${R1}\n  R R2 (b, 0) = ${R2}\n}\n\nmath {\n  U_bad := U(R99)\n}`;

    const fixedScript = `title "Dzielnik ${E}V"\ntab sim\n\ncircuit {\n  V E1 (in, 0) = ${E}\n  R R1 (in, out) = ${R1}\n  R R2 (out, 0) = ${R2}\n}\n\nmath {\n  U_out := U(R2)\n  I_1 := I(R1)\n  P_2 := P(R2)\n}`;

    const res1 = runTool('verify_obw_script', { script: brokenScript, load_to_canvas: false });
    const res2 = runTool('verify_obw_script', { script: fixedScript, load_to_canvas: true });
    if (res1.result.ok !== false || res2.result.ok !== true) continue;

    const mathRes = (res2.result.mathResults as Array<{ expr: string; resultLatex: string }>) ?? [];

    const userPrompt = pick([
      `Napisz gotowy skrypt ObwodyScript (.obw) dla dzielnika napięcia E1=${E} V, R1=${R1} Ω, R2=${R2} Ω z obliczeniem napięcia na R2 i wrzuć go na canvas.`,
      `Wygeneruj i zweryfikuj arkusz .obw: źródło ${E} V oraz rezystory R1=${R1} i R2=${R2}, policz U(R2), I(R1) i moc P(R2).`,
    ]);

    const t1 = asstToolTurn(
      'Przygotuję skrypt ObwodyScript (.obw) i od razu zweryfikuję go narzędziem verify_obw_script przed pokazaniem użytkownikowi.',
      [{ name: 'verify_obw_script', args: { script: brokenScript, load_to_canvas: false } }]
    );
    const t2 = asstToolTurn(
      'Weryfikacja wykryła błąd w skrypcie (niepoprawna etykieta elementu lub brak jawnego węzła masy 0). Poprawię skrypt na czysty węzeł "0" i poprawne sondy U(R2), I(R1), P(R2), a następnie zweryfikuję ponownie i załaduję na canvas.',
      [{ name: 'verify_obw_script', args: { script: fixedScript, load_to_canvas: true } }]
    );

    const mathLines = mathRes.map((m) => `- \`${m.expr}\` $\\implies ${m.resultLatex}$`).join('\n');

    out.push({
      category: 'obw_self_correction',
      tools: OPENAI_TOOLS,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: userPrompt },
        t1.message,
        toolReply(t1.toolCalls[0], res1.result),
        t2.message,
        toolReply(t2.toolCalls[0], res2.result),
        asstFinalTurn(
          'Druga próba przeszła pełną kompilację, symulację i ocenę bloków math bez żadnych błędów. Podsumuję zweryfikowane wyniki.',
          `Gotowy, zweryfikowany skrypt \`.obw\` został załadowany na canvas:\n${mathLines}\n\nMożesz edytować kod bezpośrednio w panelu **Kod** albo kliknąć przycisk w widgecie powyżej.`
        ),
      ],
    });
  }
  return out;
}

// 8. Offline Knowledge Base ("fake web search") — covers ALL course chapters + knowledge/*.txt
function generateKnowledgeExamples(): TrainExample[] {
  const out: TrainExample[] = [];
  const questionPatterns = [
    (t: string) => `Wyjaśnij prosto: ${t}. Jakie są najważniejsze wzory?`,
    (t: string) => `Co trzeba wiedzieć na egzamin z tematu „${t}”?`,
    (t: string) => `Jak działa ${t.toLowerCase()} w teorii obwodów?`,
  ];

  // From built-in Polish course chapters
  for (const ch of chapters) {
    for (let idx = 0; idx < ch.topics.length; idx++) {
      const topic = ch.topics[idx];
      for (let v = 0; v < 2; v++) {
        const query = topic.title.replace(/[–—:,()]/g, ' ').trim();
        const searchArgs = { query, top_k: 4 };
        const searchOut = runTool('search_knowledge', searchArgs);
        const hits = (searchOut.result.hits as Array<{ id: string }>) ?? [];
        const targetId = hits.find((h) => h.id === `course:${ch.id}/${topic.id}`)?.id ?? hits[0]?.id;
        if (!targetId) continue;

        const readArgs = { id: targetId };
        const readOut = runTool('read_knowledge', readArgs);
        if (!readOut.result.ok) continue;

        const userPrompt = questionPatterns[(idx + v) % questionPatterns.length](topic.title);

        const t1 = asstToolTurn(
          'To pytanie teoretyczne z teorii obwodów. Przeszukam lokalną bazę wiedzy (search_knowledge), żeby oprzeć się na dokładnych wzorach i definicjach bez zgadywania.',
          [{ name: 'search_knowledge', args: searchArgs }]
        );
        const t2 = asstToolTurn(
          `Znalazłem dopasowany wpis "${targetId}". Odczytam pełną treść i wzory przez read_knowledge.`,
          [{ name: 'read_knowledge', args: readArgs }]
        );

        const notesBullets = (topic.formulaNotes ?? []).slice(0, 3).map((n) => `- ${n}`).join('\n');
        const answer = [
          `**${topic.title}**`,
          topic.metaphor ? `> ${topic.metaphor}` : '',
          topic.text[0] ?? '',
          topic.formula ? `$$${topic.formula}$$` : '',
          notesBullets,
          topic.tip ? `**Wskazówka egzaminacyjna:** ${topic.tip}` : '',
        ]
          .filter(Boolean)
          .join('\n\n');

        out.push({
          category: 'knowledge_course',
          tools: OPENAI_TOOLS,
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            { role: 'user', content: userPrompt },
            t1.message,
            toolReply(t1.toolCalls[0], searchOut.result),
            t2.message,
            toolReply(t2.toolCalls[0], readOut.result),
            asstFinalTurn(
              'Odczytałem pełny materiał z kursu wraz z dokładnym wzorem LaTeX. Przygotuję przystępne wyjaśnienie po polsku.',
              answer
            ),
          ],
        });
      }
    }
  }

  // From local scraped/curated knowledge/*.txt files
  for (let i = 0; i < SCRAPED_KNOWLEDGE.length; i++) {
    const entry = SCRAPED_KNOWLEDGE[i];
    const query = `${entry.title.split('—').pop()?.trim() ?? entry.title} ${entry.tags.slice(0, 2).join(' ')}`;
    const searchArgs = { query, top_k: 4 };
    const searchOut = runTool('search_knowledge', searchArgs);
    const readArgs = { id: entry.id };
    const readOut = runTool('read_knowledge', readArgs);
    if (!readOut.result.ok) continue;

    const userPrompt = pick([
      `Podaj najważniejsze wzory i zasady dla tematu: ${entry.title}.`,
      `Przeszukaj notatki o: ${entry.title.split('—').pop()?.trim() ?? entry.title}.`,
    ]);

    const t1 = asstToolTurn(
      'Przeszukam lokalną bazę wiedzy (w tym pliki .txt w knowledge/), aby podać dokładne wzory i definicje.',
      [{ name: 'search_knowledge', args: searchArgs }]
    );
    const t2 = asstToolTurn(
      `Odczytam pełny wpis "${entry.id}" przez read_knowledge.`,
      [{ name: 'read_knowledge', args: readArgs }]
    );

    out.push({
      category: 'knowledge_txt',
      tools: OPENAI_TOOLS,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: userPrompt },
        t1.message,
        toolReply(t1.toolCalls[0], searchOut.result),
        t2.message,
        toolReply(t2.toolCalls[0], readOut.result),
        asstFinalTurn(
          'Mam pełny fragment notatek z lokalnego pliku tekstowego. Zbiorę najważniejsze punkty.',
          `**${entry.title}**\n\n${entry.content.slice(0, 850)}`
        ),
      ],
    });
  }

  return out;
}

// 9. Practice problem generation
function generatePracticeExamples(count: number): TrainExample[] {
  const out: TrainExample[] = [];
  const topics: Array<{ id: ProblemTopic; pl: string }> = [
    { id: 'dc_reduction', pl: 'redukcji rezystorów DC' },
    { id: 'dc_mpo', pl: 'metody prądów oczkowych DC' },
    { id: 'ac_symbolic', pl: 'metody symbolicznej AC (RLC)' },
    { id: 'ac_mpo_source', pl: 'MPO AC z zamianą źródeł' },
    { id: 'ac_mnw', pl: 'metody napięć węzłowych (MNW)' },
    { id: 'thevenin', pl: 'twierdzenia Thévenina i mocy P_max' },
    { id: 'superposition', pl: 'metody superpozycji' },
    { id: 'laplace', pl: 'stanów nieustalonych Laplace’a' },
  ];
  const diffs: ProblemDifficulty[] = ['podstawowy', 'kolokwium', 'egzamin'];

  for (let i = 0; i < count; i++) {
    const t = topics[i % topics.length];
    const d = diffs[i % diffs.length];
    const args = { topic: t.id, difficulty: d, load_to_canvas: true };
    const genOut = runTool('generate_practice_problem', args);
    if (!genOut.result.ok) continue;

    const userPrompt = pick([
      `Wylosuj mi zadanie z ${t.pl} na poziomie ${d} i wrzuć na canvas.`,
      `Daj jakieś ćwiczenie z ${t.pl} (${d}), chcę poćwiczyć przed egzaminem.`,
    ]);

    const { message: callMsg, toolCalls } = asstToolTurn(
      `Użytkownik prosi o zadanie ćwiczeniowe z działu ${t.id} (${d}). Wywołam generate_practice_problem z load_to_canvas=true i przedstawię treść bez zdradzania odpowiedzi.`,
      [{ name: 'generate_practice_problem', args }]
    );

    out.push({
      category: 'practice_problem',
      tools: OPENAI_TOOLS,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: userPrompt },
        callMsg,
        toolReply(toolCalls[0], genOut.result),
        asstFinalTurn(
          'Zadanie zostało wygenerowane i załadowane na canvas. Przedstawię samą treść i zaproszę użytkownika do podania wyniku lub prośby o podpowiedź.',
          `**Wylosowane zadanie (${d}):** ${String(genOut.result.title)}\n\n${String(genOut.result.prompt)}\n\nObwód jest już na Twoim canvasie. Spróbuj rozwiązać go samodzielnie — gdy wpiszesz swoją odpowiedź, sprawdzę ją silnikiem, albo poproś o podpowiedź krok po kroku!`
        ),
      ],
    });
  }
  return out;
}

// 10. Methods (MNW / MPO) analysis
function generateMethodsExamples(count: number): TrainExample[] {
  const out: TrainExample[] = [];
  const eVals = [10, 12, 20, 24];
  const rVals = [2, 4, 5, 10, 20];

  for (let i = 0; i < count; i++) {
    const E1 = pick(eVals);
    const E2 = pick(eVals);
    const R1 = pick(rVals);
    const R2 = pick(rVals);
    const R3 = pick(rVals);

    const elements = [
      { id: 'E1', type: 'V', nodes: ['n1', '0'], dc: String(E1) },
      { id: 'R1', type: 'R', nodes: ['n1', 'n2'], value: String(R1) },
      { id: 'R2', type: 'R', nodes: ['n2', '0'], value: String(R2) },
      { id: 'R3', type: 'R', nodes: ['n2', 'n3'], value: String(R3) },
      { id: 'E2', type: 'V', nodes: ['n3', '0'], dc: String(E2) },
    ];
    const args = { elements };
    const methOut = runTool('analyze_methods', args);
    if (!methOut.result.ok) continue;

    const mnw = methOut.result.mnw as { equationsLatex: string[]; solutionsLatex: string[] };
    const mpo = methOut.result.mpo as { equationsLatex: string[] };

    const userPrompt = `Ułóż równania metodą napięć węzłowych (MNW) oraz prądów oczkowych (MPO) dla obwodu: E1=${E1}V (n1–0), R1=${R1}Ω (n1–n2), R2=${R2}Ω (n2–0), R3=${R3}Ω (n2–n3), E2=${E2}V (n3–0).`;

    const { message: callMsg, toolCalls } = asstToolTurn(
      'Wywołam analyze_methods, żeby silnik automatycznie zbudował i rozwiązał układ równań MNW oraz MPO w zapisie LaTeX.',
      [{ name: 'analyze_methods', args }]
    );

    const mnwEqs = (mnw.equationsLatex ?? []).map((e) => `$$${e}$$`).join('\n');
    const mnwSol = (mnw.solutionsLatex ?? []).map((e) => `$$${e}$$`).join('\n');
    const mpoEqs = (mpo.equationsLatex ?? []).slice(0, 3).map((e) => `$$${e}$$`).join('\n');

    out.push({
      category: 'analyze_methods',
      tools: OPENAI_TOOLS,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: userPrompt },
        callMsg,
        toolReply(toolCalls[0], methOut.result),
        asstFinalTurn(
          'Silnik wyznaczył równania MNW i MPO wraz z rozwiązaniami. Przedstawię je przejrzyście.',
          `**Metoda napięć węzłowych (MNW):**\n${mnwEqs}\n**Rozwiązanie:**\n${mnwSol}${
            mpoEqs ? `\n\n**Metoda prądów oczkowych (MPO):**\n${mpoEqs}` : ''
          }`
        ),
      ],
    });
  }
  return out;
}

// 11. Casual / vague / messy student prompts ("pytania studenta bez precyzyjnych danych")
function generateCasualStudentExamples(count: number): TrainExample[] {
  const out: TrainExample[] = [];

  // A. Casual circuit descriptions without node names or formal notation
  const casualCircuitSpecs = [
    {
      prompt: 'ej mam baterie 12v i dwa oporniki 100 i 200 szeregowo, ile wyjdzie na tym wiekszym??',
      think: 'Student opisuje potocznie prosty szeregowy dzielnik napięcia DC: E1=12V, R1=100Ω, R2=200Ω. Zbuduję netlistę z masą 0 i zasymuluję przez simulate_circuit.',
      elements: [
        { id: 'E1', type: 'V', nodes: ['in', '0'], dc: '12' },
        { id: 'R1', type: 'R', nodes: ['in', 'out'], value: '100' },
        { id: 'R2', type: 'R', nodes: ['out', '0'], value: '200' },
      ],
      title: 'Dzielnik 12 V (100 Ω i 200 Ω)',
      explain: (res: Record<string, unknown>) => {
        const br = res.branches as Record<string, Record<string, unknown>>;
        return `Przyjąłem najprostsze połączenie szeregowe ($E_1 = 12\\,\\text{V}$, $R_1 = 100\\,\\Omega$, $R_2 = 200\\,\\Omega$).\n\n- Na większym oporniku **$R_2 = 200\\,\\Omega$** odłoży się **$U_{R2} = ${fmtVal(br.R2.U_V)}\\,\\text{V}$**\n- Na mniejszym **$R_1 = 100\\,\\Omega$** będzie **$U_{R1} = ${fmtVal(br.R1.U_V)}\\,\\text{V}$**\n- Prąd w całej pętli to **$I = ${fmtVal(br.R1.I_A)}\\,\\text{A}$**\n\nNa chłopski rozum: większy opór zabiera proporcjonalnie większą część napięcia ($\\frac{200}{100+200} = \\frac{2}{3}$ z $12\\,\\text{V}$).`;
      },
    },
    {
      prompt: 'jak podlacze 9v do dwoch rownoleglych rezystorow po 1k to jaki bedzie prad ze zrodla',
      think: 'Student pyta o dwa równoległe rezystory 1kΩ zasilane ze źródła 9V. Zbuduję netlistę (in–0) i policzę dokładnie przez simulate_circuit.',
      elements: [
        { id: 'E1', type: 'V', nodes: ['in', '0'], dc: '9' },
        { id: 'R1', type: 'R', nodes: ['in', '0'], value: '1k' },
        { id: 'R2', type: 'R', nodes: ['in', '0'], value: '1k' },
      ],
      title: 'Dwa równoległe 1 kΩ pod 9 V',
      explain: (res: Record<string, unknown>) => {
        const br = res.branches as Record<string, Record<string, unknown>>;
        return `Przy dwóch równoległych opornikach $1\\,\\text{k}\\Omega$ podpiętych do $9\\,\\text{V}$:\n- Przez każdy opornik płynie $I_{R1} = I_{R2} = ${fmtVal(br.R1.I_A)}\\,\\text{A}$ ($9\\,\\text{mA}$)\n- Ze źródła wypływa więc suma obu prądów: **$I = 0.018\\,\\text{A}$ ($18\\,\\text{mA}$)** (bo dwa takie same oporniki równolegle dają połowę oporu, czyli $500\\,\\Omega$).`;
      },
    },
    {
      prompt: 'mam 5v i rezystor 220 omow, ile pradu poplynie i czy sie nie spali',
      think: 'Prosty obwód E1=5V i R1=220Ω. Zasymuluję przez simulate_circuit, żeby dostać dokładny prąd i moc w watach.',
      elements: [
        { id: 'E1', type: 'V', nodes: ['in', '0'], dc: '5' },
        { id: 'R1', type: 'R', nodes: ['in', '0'], value: '220' },
      ],
      title: '5 V na rezystorze 220 Ω',
      explain: (res: Record<string, unknown>) => {
        const br = res.branches as Record<string, Record<string, unknown>>;
        return `Z symulacji dla $5\\,\\text{V}$ i $220\\,\\Omega$:\n- Prąd: **$I = ${fmtVal(br.R1.I_A)}\\,\\text{A}$** (ok. $22.7\\,\\text{mA}$)\n- Wydzielana moc: **$P = ${br.R1.P_W}\\,\\text{W}$** (ok. $0.114\\,\\text{W}$)\n\nZwykły rezystor przewlekany $0.25\\,\\text{W}$ bez problemu to wytrzyma (nie spali się).`;
      },
    },
  ];

  for (let i = 0; i < Math.min(count, 60); i++) {
    const spec = casualCircuitSpecs[i % casualCircuitSpecs.length];
    const args = { elements: spec.elements, title: spec.title };
    const simOut = runTool('simulate_circuit', args);
    if (!simOut.result.ok) continue;

    const { message: callMsg, toolCalls } = asstToolTurn(spec.think, [{ name: 'simulate_circuit', args }]);
    out.push({
      category: 'casual_student',
      tools: OPENAI_TOOLS,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: spec.prompt },
        callMsg,
        toolReply(toolCalls[0], simOut.result),
        asstFinalTurn(
          'Mam dokładne wyniki z silnika. Odpowiem prosto i po ludzku, bez zbędnego żargonu.',
          spec.explain(simOut.result)
        ),
      ],
    });
  }

  // B. Underspecified "pokaż jakiś przykład..." -> pick clean defaults and run engine
  const demoPrompts = [
    'pokaz jak sie laduje kondensator bo nie czaje wykresu',
    'zrob jakis prosty obwod rc zeby zobaczyc stan nieustalony',
    'jak wyglada wykres ladowania kondensatora w czasie?',
  ];
  for (let i = 0; i < 35; i++) {
    const args = {
      elements: [
        { id: 'E1', type: 'V', nodes: ['in', '0'], time: '10*u(t)' },
        { id: 'R1', type: 'R', nodes: ['in', 'out'], value: '1k' },
        { id: 'C1', type: 'C', nodes: ['out', '0'], value: '100u' },
      ],
      signals: ['U:C1', 'I:R1'],
      laplaceInitMode: 'zero',
    };
    const lapOut = runTool('simulate_transient', args);
    if (!lapOut.result.ok) continue;
    const sigMap = lapOut.result.signals as Record<string, Record<string, string>>;
    const uc = sigMap['U:C1'];

    const { message: callMsg, toolCalls } = asstToolTurn(
      'Student nie podał konkretnych liczb, więc dobiorę klasyczny, czytelny przykład RC (E=10V, R=1kΩ, C=100µF, stała czasowa τ=0.1s) i uruchomię simulate_transient, żeby od razu wyrysować wykres.',
      [{ name: 'simulate_transient', args }]
    );

    out.push({
      category: 'casual_student',
      tools: OPENAI_TOOLS,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: demoPrompts[i % demoPrompts.length] },
        callMsg,
        toolReply(toolCalls[0], lapOut.result),
        asstFinalTurn(
          'Wykres i wzory są gotowe. Wytłumaczę intuicyjnie, jak rośnie napięcie na kondensatorze.',
          `Dobrałem prosty przykład: źródło $10\\,\\text{V}$ załączane w $t=0$, opornik $R = 1\\,\\text{k}\\Omega$ i kondensator $C = 100\\,\\mu\\text{F}$ (stała czasowa $\\tau = R \\cdot C = 0.1\\,\\text{s}$).\n\n$$${uc?.timeDomainLatex ?? ''}$$\n\n**Jak to czytać na wykresie powyżej:**\n- Na starcie ($t=0^+$) pusty kondensator ma $0\\,\\text{V}$ i pobiera największy prąd.\n- Po czasie $1\\tau = 0.1\\,\\text{s}$ ładuje się do ok. **63%** napięcia zasilania ($6.3\\,\\text{V}$).\n- Po ok. $5\\tau = 0.5\\,\\text{s}$ jest już praktycznie pełny ($10\\,\\text{V}$), a prąd spada do zera.`
        ),
      ],
    });
  }

  // C. Genuinely missing info on empty canvas -> check_workspace first, then ask clearly (NO hallucination!)
  const vagueMissingPrompts = [
    'ile wyjdzie prad w moim obwodzie?',
    'policz napiecie na R2 bo mi nie wychodzi',
    'mam 3 oporniki i zrodlo, ile bedzie pradu?',
    'pomoz rozwiazac to zadanie',
    'sprawdz czy dobrze policzylem bo wyszlo mi 5A',
  ];
  for (let i = 0; i < 40; i++) {
    const wsOut = runTool('get_workspace', {}, BLANK_DOC);
    const { message: callMsg, toolCalls } = asstToolTurn(
      'Student nie podał wartości ani schematu. Najpierw sprawdzę przez get_workspace, czy ma coś narysowane na canvasie.',
      [{ name: 'get_workspace', args: {} }]
    );

    out.push({
      category: 'casual_student',
      tools: OPENAI_TOOLS,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: vagueMissingPrompts[i % vagueMissingPrompts.length] },
        callMsg,
        toolReply(toolCalls[0], wsOut.result),
        asstFinalTurn(
          'Canvas jest pusty, a w pytaniu brakuje wartości elementów i połączeń. Nie wolno mi zmyślać wyników — krótko poproszę o dane lub narysowanie obwodu.',
          'Twój canvas jest obecnie pusty i nie mam jeszcze danych obwodu — nie chcę zgadywać liczb.\n\nŻebym mógł to dokładnie policzyć:\n1. **Narysuj schemat na canvasie** (albo załaduj przykład z menu *Przykłady*) i napisz „rozwiąż”, **albo**\n2. **Opisz układ swoimi słowami**, np. *„źródło 12V, szeregowo R1=100 Ω i równolegle R2=200 Ω z R3=300 Ω”*.'
        ),
      ],
    });
  }

  // D. Panicked / slang theory questions -> search_knowledge + read_knowledge -> ELI5 Polish explanation
  const slangTheoryQueries = [
    {
      prompt: 'ej wytlumacz mi jak debilowi o co chodzi z tym theveninem bo jutro kolos',
      query: 'twierdzenie Thevenina dwójnik zastepczy',
    },
    {
      prompt: 'czemu w prądzie zmiennym jest jakies j i co to wgl znaczy??',
      query: 'metoda symboliczna wskazory jednostka urojona j',
    },
    {
      prompt: 'o co chodzi z moca bierna i po co sie daje kondensator do silnika',
      query: 'bilans mocy kompensacja mocy biernej kondensator',
    },
    {
      prompt: 'co to jest ten laplace i jakie sa prawa komutacji bo nic nie ogarniam',
      query: 'Laplace prawa komutacji kondensator cewka',
    },
    {
      prompt: 'jak dziala rezonans w rlc tak na chlopski rozum',
      query: 'rezonans szeregowy RLC dobroc',
    },
    {
      prompt: 'co to sa te czworniki i macierz ABCD? potrzebuje na szybko',
      query: 'czwornik macierz lancuchowa ABCD',
    },
  ];
  for (let i = 0; i < 48; i++) {
    const item = slangTheoryQueries[i % slangTheoryQueries.length];
    const searchArgs = { query: item.query, top_k: 3 };
    const searchOut = runTool('search_knowledge', searchArgs);
    const hits = (searchOut.result.hits as Array<{ id: string }>) ?? [];
    if (hits.length === 0) continue;
    const readArgs = { id: hits[0].id };
    const readOut = runTool('read_knowledge', readArgs);
    if (!readOut.result.ok) continue;

    const t1 = asstToolTurn(
      'Student pyta potocznie o teorię i prosi o proste wytłumaczenie. Przeszukam lokalną bazę wiedzy (search_knowledge), żeby podać trafną intuicję i bezbłędne wzory.',
      [{ name: 'search_knowledge', args: searchArgs }]
    );
    const t2 = asstToolTurn(
      `Odczytam pełny wpis "${hits[0].id}" przez read_knowledge.`,
      [{ name: 'read_knowledge', args: readArgs }]
    );

    const title = String(readOut.result.title ?? '');
    const body = String(readOut.result.body ?? '').slice(0, 520);
    const formula = typeof readOut.result.formula === 'string' ? readOut.result.formula : '';
    const tip = typeof readOut.result.tip === 'string' ? readOut.result.tip : '';

    const answer = [
      `Spokojnie, już tłumaczę prosto — **${title}**:`,
      body,
      formula ? `**Najważniejszy wzór:**\n$$${formula}$$` : '',
      tip ? `**Tip na kolokwium:** ${tip}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    out.push({
      category: 'casual_student',
      tools: OPENAI_TOOLS,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: item.prompt },
        t1.message,
        toolReply(t1.toolCalls[0], searchOut.result),
        t2.message,
        toolReply(t2.toolCalls[0], readOut.result),
        asstFinalTurn(
          'Mam sprawdzone materiały z bazy wiedzy. Wytłumaczę po ludzku, zaczynając od intuicji.',
          answer
        ),
      ],
    });
  }

  return out;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function main() {
  const all: TrainExample[] = [
    ...generateDcExamples(180),
    ...generateAcExamples(160),
    ...generateLaplaceExamples(120),
    ...generateTwoPortExamples(120),
    ...generateMathExamples(160),
    ...generateWorkspaceExamples(120),
    ...generateSelfCorrectionExamples(120),
    ...generateKnowledgeExamples(),
    ...generatePracticeExamples(80),
    ...generateMethodsExamples(100),
    ...generateCasualStudentExamples(180),
  ];

  const shuffled = shuffle(all);
  const evalCount = Math.max(40, Math.round(shuffled.length * 0.06));
  const evalSet = shuffled.slice(0, evalCount);
  const trainSet = shuffled.slice(evalCount);

  const outDir = path.resolve(process.cwd(), 'training', 'data');
  fs.mkdirSync(outDir, { recursive: true });

  // Store shared tool schemas once in tools.json so train.jsonl stays compact (~2 MB instead of ~22 MB)
  fs.writeFileSync(
    path.join(outDir, 'tools.json'),
    JSON.stringify(OPENAI_TOOLS, null, 2) + '\n',
    'utf8'
  );
  fs.writeFileSync(
    path.join(outDir, 'train.jsonl'),
    trainSet.map((ex) => JSON.stringify({ category: ex.category, messages: ex.messages })).join('\n') + '\n',
    'utf8'
  );
  fs.writeFileSync(
    path.join(outDir, 'eval.jsonl'),
    evalSet.map((ex) => JSON.stringify({ category: ex.category, messages: ex.messages })).join('\n') + '\n',
    'utf8'
  );

  const countsByCat: Record<string, number> = {};
  for (const ex of all) {
    countsByCat[ex.category] = (countsByCat[ex.category] ?? 0) + 1;
  }

  console.log(`[dataset] Generated ${all.length} verified conversations (${trainSet.length} train / ${evalSet.length} eval)`);
  console.log('[dataset] Breakdown:', countsByCat);
  console.log(`[dataset] Output: ${path.relative(process.cwd(), path.join(outDir, 'train.jsonl'))}`);
}

main();
