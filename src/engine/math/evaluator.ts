import { type AstNode, parseMath, collectIdents } from './ast';
import { astToLatex, identToLatex } from './latex';
import {
  type Complex,
  C_ZERO,
  C_ONE,
  C_J,
  c,
  cFromPolar,
  cAdd,
  cSub,
  cMul,
  cDiv,
  cNeg,
  cConj,
  cAbs,
  cArg,
  cArgDeg,
  cPow,
  cExp,
  cLn,
  cSqrt,
  cSin,
  cCos,
  cTan,
  cParallel,
  cIsReal,
  fmtNum,
  fmtComplexRectLatex,
  fmtComplexPolarLatex,
  fmtPhasorToTimeLatex,
  snapFraction,
  solveComplexLinearSystem,
} from '../complex';
import {
  type Dim,
  DIM_NONE,
  DIM_V,
  DIM_A,
  DIM_OHM,
  DIM_WATT,
  DIM_FARAD,
  dimEqual,
  dimIsNone,
  dimMul,
  dimDiv,
  dimPow,
  dimToLatexUnit,
} from '../units';
import {
  computeForwardLaplace,
  computeInverseLaplace,
  type RealEnv,
} from './laplace';
import type { MathBlock } from '../../types/canvas';
import type { InverseLaplaceResult } from '../polyExact';

export interface Quantity {
  kind: 'scalar';
  val: Complex;
  dim: Dim;
}

export interface MatrixValue {
  kind: 'matrix';
  rows: Complex[][];
}

export interface FunctionValue {
  kind: 'func';
  params: string[];
  body: AstNode;
  evalFn?: (t: number) => number;
  displayLatex?: string;
}

export interface SolutionSetValue {
  kind: 'solutions';
  entries: Array<{ name: string; val: Complex; symbolicLatex?: string }>;
}

export interface LaplaceValue {
  kind: 'laplace';
  latex: string;
  pfeLatex?: string;
  steadyLatex?: string;
  transientLatex?: string;
  notes?: string[];
  invResult?: InverseLaplaceResult;
}

export interface PowerSummaryValue {
  kind: 'power';
  P: number;
  Q: number;
  S: number;
  cosPhi: number;
  phiDeg: number;
}

export type EvalValue =
  | Quantity
  | MatrixValue
  | FunctionValue
  | SolutionSetValue
  | LaplaceValue
  | PowerSummaryValue;

export interface CircuitBindings {
  /** Component numeric values (only as fallback if not defined in math blocks) */
  componentValues: Record<string, number>;
  /** Probe lookup functions: V('A'), U('R2'), I('L1'), Z('C1'), P('R2') */
  probeVoltage?: (label: string) => Complex | null;
  probeCurrent?: (label: string) => Complex | null;
  probeNode?: (label: string) => Complex | null;
  probeImpedance?: (label: string) => Complex | null;
  probePower?: (label: string) => number | null;
  /** Special live globals from simulation */
  specials: Record<string, { val: Complex; dim: Dim }>;
}

export interface MathBlockResult {
  blockId: string;
  inputLatex: string;
  resultLatex: string;
  secondaryLatex?: string;
  detailsLatex?: string[];
  value?: EvalValue;
  assignedName?: string;
  assignedNumeric?: number;
  error?: string;
}

export interface WorksheetEvalResult {
  results: Record<string, MathBlockResult>;
  env: Record<string, EvalValue>;
  realEnv: RealEnv;
}

function q(val: Complex, dim: Dim = DIM_NONE): Quantity {
  return { kind: 'scalar', val, dim };
}

function qReal(x: number, dim: Dim = DIM_NONE): Quantity {
  return { kind: 'scalar', val: c(x, 0), dim };
}

function asScalar(v: EvalValue): Quantity {
  if (v.kind === 'scalar') return v;
  throw new Error('Oczekiwano wartości skalarnej (liczby rzeczywistej lub zespolonej)');
}

function combineAddDim(a: Dim, b: Dim): Dim {
  if (dimEqual(a, b)) return a;
  if (dimIsNone(a)) return b;
  if (dimIsNone(b)) return a;
  // Don't crash on mixed informal dimensions (e.g. plain omega * L + R)
  return DIM_NONE;
}

/**
 * First pass (no circuit results yet): extract plain numeric variable assignments
 * so the circuit simulator can reference math canvas variables like `R := 10`, `w := 2`.
 */
export function extractMathVariables(blocks: MathBlock[]): RealEnv {
  const res = evaluateWorksheet(blocks);
  return res.realEnv;
}

/**
 * Evaluate a single expression string into a Complex scalar given an environment
 * (used by circuit component value inputs like `2*R`, `3*sqrt(2)`, `2 + 2j`, `5*pi/9`, `10.61m`).
 */
export function evalSimpleExprToComplex(expr: string, env: RealEnv = {}): Complex | null {
  const trimmed = expr.trim().replace(/,/g, '.');
  if (!trimmed) return null;
  try {
    const ast = parseMath(trimmed);
    const fullEnv: Record<string, EvalValue> = {};
    for (const [k, v] of Object.entries(env)) {
      fullEnv[k] = qReal(v);
    }
    const val = evalAst(ast, fullEnv);
    if (val.kind === 'scalar' && Number.isFinite(val.val.re) && Number.isFinite(val.val.im)) {
      return val.val;
    }
    return null;
  } catch {
    return null;
  }
}

export function evalSimpleExprToReal(expr: string, env: RealEnv = {}): number | null {
  const z = evalSimpleExprToComplex(expr, env);
  if (!z || !cIsReal(z, 1e-6)) return null;
  return z.re;
}

/**
 * Evaluate all MathBlocks reactively in topological dependency order (with top-to-bottom tie breaking).
 */
export function evaluateWorksheet(
  blocks: MathBlock[],
  circuitBindings?: CircuitBindings
): WorksheetEvalResult {
  // Parse all blocks
  const parsed = blocks.map((b) => {
    const trimmed = b.expr.trim();
    if (!trimmed) return { block: b, ast: null as AstNode | null, parseErr: undefined as string | undefined };
    try {
      return { block: b, ast: parseMath(trimmed), parseErr: undefined };
    } catch (err) {
      return {
        block: b,
        ast: null,
        parseErr: err instanceof Error ? err.message : String(err),
      };
    }
  });

  // Sort spatially top-to-bottom, left-to-right for tie breaking
  const spatialOrder = [...parsed].sort((a, b) => {
    if (Math.abs(a.block.y - b.block.y) > 28) return a.block.y - b.block.y;
    return a.block.x - b.block.x;
  });

  // Map defined symbol -> block id
  const definedBy = new Map<string, string>();
  for (const item of spatialOrder) {
    if (!item.ast) continue;
    if (item.ast.type === 'assign') {
      definedBy.set(item.ast.target, item.block.id);
    } else if (item.ast.type === 'call' && item.ast.name.toLowerCase() === 'linsolve' && item.ast.args.length >= 2) {
      const varsArg = item.ast.args[1];
      if (varsArg.type === 'list') {
        for (const v of varsArg.items) {
          if (v.type === 'ident') definedBy.set(v.name, item.block.id);
        }
      }
    }
  }

  // Topological sort (DFS post-order, cycle safe)
  const itemById = new Map(spatialOrder.map((it) => [it.block.id, it]));
  const visited = new Set<string>();
  const visiting = new Set<string>();
  const ordered: typeof spatialOrder = [];

  const visit = (id: string) => {
    if (visited.has(id) || visiting.has(id)) return;
    visiting.add(id);
    const it = itemById.get(id);
    if (it?.ast) {
      const deps = collectIdents(it.ast);
      for (const dep of deps) {
        const defId = definedBy.get(dep);
        if (defId && defId !== id) visit(defId);
      }
    }
    visiting.delete(id);
    visited.add(id);
    if (it) ordered.push(it);
  };

  for (const it of spatialOrder) visit(it.block.id);

  // Build initial environment with circuit fallbacks & specials
  const env: Record<string, EvalValue> = {};
  if (circuitBindings) {
    for (const [k, v] of Object.entries(circuitBindings.componentValues)) {
      if (Number.isFinite(v)) env[k] = qReal(v);
    }
    for (const [k, v] of Object.entries(circuitBindings.specials)) {
      env[k] = q(v.val, v.dim);
    }
  }

  const results: Record<string, MathBlockResult> = {};

  for (const { block, ast, parseErr } of ordered) {
    if (!block.expr.trim()) {
      results[block.id] = { blockId: block.id, inputLatex: '', resultLatex: '' };
      continue;
    }
    if (parseErr || !ast) {
      results[block.id] = {
        blockId: block.id,
        inputLatex: `\\text{${block.expr.replace(/[\\{}]/g, '')}}`,
        resultLatex: '',
        error: parseErr ?? 'Błąd składni',
      };
      continue;
    }

    const inputLatex = astToLatex(ast);
    try {
      const val = evalAst(ast, env, circuitBindings);
      let assignedName: string | undefined;
      let assignedNumeric: number | undefined;

      if (ast.type === 'assign') {
        assignedName = ast.target;
        env[ast.target] = val;
        if (val.kind === 'scalar' && cIsReal(val.val, 1e-9)) {
          assignedNumeric = val.val.re;
        }
      } else if (val.kind === 'solutions') {
        for (const entry of val.entries) {
          if (entry.name && Number.isFinite(entry.val.re)) {
            env[entry.name] = q(entry.val);
          }
        }
      }

      const formatted = formatEvalValue(val, block.complexFormat ?? 'both', ast);
      results[block.id] = {
        blockId: block.id,
        inputLatex,
        resultLatex: formatted.primary,
        secondaryLatex: formatted.secondary,
        detailsLatex: formatted.details,
        value: val,
        assignedName,
        assignedNumeric,
      };
    } catch (err) {
      results[block.id] = {
        blockId: block.id,
        inputLatex,
        resultLatex: '',
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  // Build plain realEnv for downstream consumers (circuit values, plots, laplace)
  const realEnv: RealEnv = {};
  for (const [k, v] of Object.entries(env)) {
    if (v.kind === 'scalar' && cIsReal(v.val, 1e-8) && Number.isFinite(v.val.re)) {
      realEnv[k] = v.val.re;
    }
  }

  return { results, env, realEnv };
}

function buildRealEnv(env: Record<string, EvalValue>): RealEnv {
  const out: RealEnv = {};
  for (const [k, v] of Object.entries(env)) {
    if (v.kind === 'scalar' && cIsReal(v.val, 1e-8) && Number.isFinite(v.val.re)) {
      out[k] = v.val.re;
    }
  }
  return out;
}

export function evalAst(
  node: AstNode,
  env: Record<string, EvalValue>,
  circuitBindings?: CircuitBindings
): EvalValue {
  switch (node.type) {
    case 'number': {
      const scaled = node.value * (node.unit?.scale ?? 1);
      if (node.imag) return q(c(0, scaled), node.unit?.dim ?? DIM_NONE);
      return q(c(scaled, 0), node.unit?.dim ?? DIM_NONE);
    }

    case 'ident': {
      const n = node.name;
      if (n === 'j') return q(C_J);
      if (n === 'pi') return qReal(Math.PI);
      if (n === 'e') return qReal(Math.E);
      if (n === 'deg') return qReal(Math.PI / 180);
      if (n === 'rad') return qReal(1);
      if (n in env) return env[n];
      // Also allow 'i' as imaginary unit ONLY if not defined in env
      if (n === 'i') return q(C_J);
      throw new Error(`Nieznana zmienna "${n}"`);
    }

    case 'unary': {
      const v = evalAst(node.arg, env, circuitBindings);
      if (v.kind === 'matrix') {
        return node.op === '-'
          ? { kind: 'matrix', rows: v.rows.map((r) => r.map(cNeg)) }
          : v;
      }
      const sc = asScalar(v);
      return node.op === '-' ? q(cNeg(sc.val), sc.dim) : sc;
    }

    case 'binary': {
      const lv = evalAst(node.left, env, circuitBindings);
      const rv = evalAst(node.right, env, circuitBindings);

      // Matrix operations
      if (lv.kind === 'matrix' || rv.kind === 'matrix') {
        return evalMatrixBinary(node.op, lv, rv);
      }

      const l = asScalar(lv);
      const r = asScalar(rv);

      switch (node.op) {
        case '+':
          return q(cAdd(l.val, r.val), combineAddDim(l.dim, r.dim));
        case '-':
          return q(cSub(l.val, r.val), combineAddDim(l.dim, r.dim));
        case '*':
          return q(cMul(l.val, r.val), dimMul(l.dim, r.dim));
        case '/':
          if (cAbs(r.val) < 1e-15) throw new Error('Dzielenie przez zero');
          return q(cDiv(l.val, r.val), dimDiv(l.dim, r.dim));
        case '//':
          return q(cParallel(l.val, r.val), combineAddDim(l.dim, r.dim));
        case '∠': {
          const mag = cIsReal(l.val) ? l.val.re : cAbs(l.val);
          const ang = r.val.re;
          return q(cFromPolar(mag, ang), l.dim);
        }
        case '^': {
          const res = cPow(l.val, r.val);
          const newDim =
            cIsReal(r.val) && Number.isInteger(r.val.re)
              ? dimPow(l.dim, r.val.re)
              : DIM_NONE;
          return q(res, newDim);
        }
      }
      throw new Error('Nieznany operator binarny');
    }

    case 'assign': {
      if (node.params && node.params.length > 0) {
        // Function definition: e.g. u(t) := 10*sin(1000*t + 5*pi/9)
        const capturedEnv = { ...env };
        const fnVal: FunctionValue = {
          kind: 'func',
          params: node.params,
          body: node.value,
          evalFn:
            node.params.length === 1
              ? (t: number) => {
                  try {
                    const localEnv = { ...capturedEnv, [node.params![0]]: qReal(t) };
                    const out = evalAst(node.value, localEnv, circuitBindings);
                    return out.kind === 'scalar' ? out.val.re : NaN;
                  } catch {
                    return NaN;
                  }
                }
              : undefined,
        };
        return fnVal;
      }
      return evalAst(node.value, env, circuitBindings);
    }

    case 'equation': {
      // Bare equation: evaluate difference or show boolean check
      const l = asScalar(evalAst(node.left, env, circuitBindings));
      const r = asScalar(evalAst(node.right, env, circuitBindings));
      return q(cSub(l.val, r.val), combineAddDim(l.dim, r.dim));
    }

    case 'list': {
      if (node.items.length > 0 && node.items.every((it) => it.type === 'list')) {
        const rows: Complex[][] = node.items.map((rowNode) => {
          if (rowNode.type !== 'list') throw new Error('Oczekiwano wiersza macierzy');
          return rowNode.items.map((el) => asScalar(evalAst(el, env, circuitBindings)).val);
        });
        return { kind: 'matrix', rows };
      }
      // 1D vector -> column matrix n x 1
      const col = node.items.map((el) => [asScalar(evalAst(el, env, circuitBindings)).val]);
      return { kind: 'matrix', rows: col };
    }

    case 'call':
      return evalCall(node.name, node.args, env, circuitBindings);
  }
}

function evalMatrixBinary(op: string, lv: EvalValue, rv: EvalValue): EvalValue {
  if (lv.kind === 'matrix' && rv.kind === 'matrix') {
    const rA = lv.rows.length, cA = lv.rows[0]?.length ?? 0;
    const rB = rv.rows.length, cB = rv.rows[0]?.length ?? 0;
    if (op === '+' || op === '-') {
      if (rA !== rB || cA !== cB) throw new Error('Niezgodne wymiary macierzy');
      return {
        kind: 'matrix',
        rows: lv.rows.map((row, i) =>
          row.map((el, j) => (op === '+' ? cAdd(el, rv.rows[i][j]) : cSub(el, rv.rows[i][j])))
        ),
      };
    }
    if (op === '*') {
      if (cA !== rB) throw new Error(`Nie można pomnożyć macierzy ${rA}×${cA} i ${rB}×${cB}`);
      const rows: Complex[][] = Array.from({ length: rA }, (_, i) =>
        Array.from({ length: cB }, (_, j) => {
          let sum = C_ZERO;
          for (let k = 0; k < cA; k++) sum = cAdd(sum, cMul(lv.rows[i][k], rv.rows[k][j]));
          return sum;
        })
      );
      return { kind: 'matrix', rows };
    }
  }
  if (op === '*' && lv.kind === 'scalar' && rv.kind === 'matrix') {
    return { kind: 'matrix', rows: rv.rows.map((r) => r.map((x) => cMul(lv.val, x))) };
  }
  if (op === '*' && lv.kind === 'matrix' && rv.kind === 'scalar') {
    return { kind: 'matrix', rows: lv.rows.map((r) => r.map((x) => cMul(x, rv.val))) };
  }
  throw new Error(`Nieobsługiwana operacja macierzowa "${op}"`);
}

function evalCall(
  rawName: string,
  args: AstNode[],
  env: Record<string, EvalValue>,
  circuitBindings?: CircuitBindings
): EvalValue {
  const fn = rawName.toLowerCase();

  // 1. Special symbolic / non-strict built-ins (do NOT pre-evaluate args!)
  if (fn === 'laplace' || rawName === 'L') {
    if (args.length < 1) throw new Error('Użycie: laplace(f(t))');
    const rEnv = buildRealEnv(env);
    const res = computeForwardLaplace(args[0], 't', rEnv);
    if (!res.ok) throw new Error(res.error ?? 'Nie udało się obliczyć transformaty Laplace’a');
    return {
      kind: 'laplace',
      latex: res.latex,
      notes: res.ruleNotes,
    };
  }

  if (fn === 'ilaplace' || fn === 'invlaplace') {
    if (args.length < 1) throw new Error('Użycie: ilaplace(F(s))');
    const rEnv = buildRealEnv(env);
    const inv = computeInverseLaplace(args[0], 's', rEnv);
    return {
      kind: 'laplace',
      latex: inv.timeDomainLatex,
      pfeLatex: inv.pfeLatex,
      steadyLatex: inv.steadyStateLatex,
      transientLatex: inv.transientLatex,
      invResult: inv,
    };
  }

  if (fn === 'solve') {
    if (args.length < 2) throw new Error('Użycie: solve(lewa = prawa, x)');
    const eqNode = args[0];
    const varNode = args[1];
    if (varNode.type !== 'ident') throw new Error('Drugi argument solve(...) musi być nazwą zmiennej');
    return solveSingleEquation(eqNode, varNode.name, env, circuitBindings);
  }

  if (fn === 'linsolve') {
    if (args.length !== 2 || args[0].type !== 'list' || args[1].type !== 'list') {
      throw new Error('Użycie: linsolve([równanie1, równanie2, ...], [x1, x2, ...])');
    }
    return solveLinearSystemAst(args[0].items, args[1].items, env, circuitBindings);
  }

  // 2. Circuit probes: V(A), U(R2), I(L1), Z(C1), P(R2) — argument is component/node label!
  if (circuitBindings && args.length === 1 && args[0].type === 'ident') {
    const target = args[0].name;
    if (rawName === 'V' && circuitBindings.probeNode) {
      const v = circuitBindings.probeNode(target);
      if (v) return q(v, DIM_V);
    }
    if (rawName === 'U' && circuitBindings.probeVoltage) {
      const v = circuitBindings.probeVoltage(target);
      if (v) return q(v, DIM_V);
    }
    if (rawName === 'I' && circuitBindings.probeCurrent) {
      const v = circuitBindings.probeCurrent(target);
      if (v) return q(v, DIM_A);
    }
    if (rawName === 'Z' && circuitBindings.probeImpedance) {
      const v = circuitBindings.probeImpedance(target);
      if (v) return q(v, DIM_OHM);
    }
    if (rawName === 'P' && circuitBindings.probePower) {
      const v = circuitBindings.probePower(target);
      if (v !== null) return qReal(v, DIM_WATT);
    }
  }

  // 3. User-defined function call (or evaluating an assigned ilaplace result at t!)
  if (rawName in env) {
    const entry = env[rawName];
    if (entry.kind === 'func') {
      if (args.length !== entry.params.length) {
        throw new Error(`Funkcja ${rawName} oczekuje ${entry.params.length} arg.`);
      }
      const localEnv = { ...env };
      for (let i = 0; i < entry.params.length; i++) {
        localEnv[entry.params[i]] = evalAst(args[i], env, circuitBindings);
      }
      return evalAst(entry.body, localEnv, circuitBindings);
    }
    if (entry.kind === 'laplace' && entry.invResult && args.length === 1) {
      const tVal = asScalar(evalAst(args[0], env, circuitBindings)).val.re;
      return qReal(entry.invResult.evalTime(tVal));
    }
  }

  // 4. Evaluate arguments eagerly for standard functions
  const evalArgs = args.map((a) => evalAst(a, env, circuitBindings));

  // Matrix built-ins
  if (fn === 'det' && evalArgs.length === 1 && evalArgs[0].kind === 'matrix') {
    const rows = evalArgs[0].rows;
    const n = rows.length;
    if (n === 0 || rows.some((r) => r.length !== n)) throw new Error('Macierz musi być kwadratowa');
    const sol = solveComplexLinearSystem(rows, new Array(n).fill(C_ZERO));
    return q(sol.ok && sol.det ? sol.det : C_ZERO);
  }
  if (fn === 'inv' && evalArgs.length === 1 && evalArgs[0].kind === 'matrix') {
    const rows = evalArgs[0].rows;
    const n = rows.length;
    if (n === 0 || rows.some((r) => r.length !== n)) throw new Error('Macierz musi być kwadratowa');
    const invCols: Complex[][] = [];
    for (let j = 0; j < n; j++) {
      const e = Array.from({ length: n }, (_, i) => (i === j ? C_ONE : C_ZERO));
      const sol = solveComplexLinearSystem(rows, e);
      if (!sol.ok) throw new Error(sol.error ?? 'Macierz osobliwa');
      invCols.push(sol.x);
    }
    const invRows: Complex[][] = Array.from({ length: n }, (_, i) =>
      Array.from({ length: n }, (_, j) => invCols[j][i])
    );
    return { kind: 'matrix', rows: invRows };
  }
  if (fn === 'msolve' && evalArgs.length === 2 && evalArgs[0].kind === 'matrix' && evalArgs[1].kind === 'matrix') {
    const A = evalArgs[0].rows;
    const b = evalArgs[1].rows.map((r) => r[0]);
    const sol = solveComplexLinearSystem(A, b);
    if (!sol.ok) throw new Error(sol.error ?? 'Układ osobliwy');
    return { kind: 'matrix', rows: sol.x.map((v) => [v]) };
  }

  const sc = (i: number) => asScalar(evalArgs[i]);

  // Phasor & AC helpers (Polish RMS convention!)
  if (fn === 'rms_sin' || fn === 'phasor') {
    if (evalArgs.length < 1 || evalArgs.length > 2) throw new Error('Użycie: phasor(Um, phi)');
    const um = sc(0).val.re;
    const phi = evalArgs.length === 2 ? sc(1).val.re : 0;
    return q(cFromPolar(um / Math.SQRT2, phi), sc(0).dim);
  }
  if (fn === 'rms_cos') {
    if (evalArgs.length < 1 || evalArgs.length > 2) throw new Error('Użycie: rms_cos(Um, phi)');
    const um = sc(0).val.re;
    const phi = evalArgs.length === 2 ? sc(1).val.re : 0;
    return q(cFromPolar(um / Math.SQRT2, phi + Math.PI / 2), sc(0).dim);
  }
  if (fn === 'totime') {
    if (evalArgs.length < 2) throw new Error('Użycie: toTime(X_rms, omega)');
    const X = sc(0).val;
    const w = sc(1).val.re;
    const unit = dimToLatexUnit(sc(0).dim).replace(/\\text\{|\}/g, '');
    const fmt = fmtPhasorToTimeLatex(X, w, unit);
    const amp = fmt.amplitude;
    const ph = fmt.phaseRad;
    return {
      kind: 'func',
      params: ['t'],
      body: parseMath(fmt.expr),
      evalFn: (t) => amp * Math.sin(w * t + ph),
      displayLatex: fmt.latex,
    };
  }
  if (fn === 'power' && evalArgs.length === 2) {
    const U = sc(0).val;
    const I = sc(1).val;
    const S = cMul(U, cConj(I));
    const Sabs = cAbs(S);
    const phi = cArg(S);
    return {
      kind: 'power',
      P: S.re,
      Q: S.im,
      S: Sabs,
      cosPhi: Sabs > 1e-12 ? S.re / Sabs : 1,
      phiDeg: (phi * 180) / Math.PI,
    };
  }
  if (fn === 'compensate' && evalArgs.length === 5) {
    // compensate(P, U_rms, cos_phi1, cos_phi2, f) -> C [F]
    const P = sc(0).val.re;
    const U = sc(1).val.re;
    const c1 = sc(2).val.re;
    const c2 = sc(3).val.re;
    const f = sc(4).val.re;
    const tan1 = Math.tan(Math.acos(Math.max(-1, Math.min(1, c1))));
    const tan2 = Math.tan(Math.acos(Math.max(-1, Math.min(1, c2))));
    const Qc = P * (tan1 - tan2);
    const Cval = Qc / (2 * Math.PI * f * U * U);
    return qReal(Cval, DIM_FARAD);
  }

  // Parallel & dividers
  if (fn === 'parallel') {
    if (evalArgs.length < 2) throw new Error('parallel wymaga min. 2 argumentów');
    let acc = sc(0).val;
    let dim = sc(0).dim;
    for (let i = 1; i < evalArgs.length; i++) {
      acc = cParallel(acc, sc(i).val);
      dim = combineAddDim(dim, sc(i).dim);
    }
    return q(acc, dim);
  }
  if (fn === 'vdiv' && evalArgs.length === 3) {
    return q(cMul(sc(0).val, cDiv(sc(1).val, sc(2).val)), sc(0).dim);
  }
  if (fn === 'idiv' && evalArgs.length === 3) {
    // idiv(I, Z_branch, Z_other) = I * Z_other / (Z_branch + Z_other)
    const Zb = sc(1).val;
    const Zo = sc(2).val;
    return q(cMul(sc(0).val, cDiv(Zo, cAdd(Zb, Zo))), sc(0).dim);
  }

  // Signal step / pulse functions
  if (fn === 'u' || fn === 'step' || fn === 'heaviside') {
    const x = sc(0).val.re;
    return qReal(x >= 0 ? 1 : 0);
  }
  if (fn === 'delta' || fn === 'dirac') {
    const x = sc(0).val.re;
    return qReal(Math.abs(x) < 1e-9 ? Infinity : 0);
  }
  if (fn === 'rect_pulse' && evalArgs.length === 2) {
    const t = sc(0).val.re;
    const T = sc(1).val.re;
    return qReal(t >= 0 && t <= T ? 1 : 0);
  }

  // Complex & scalar math
  if (fn === 're') return qReal(sc(0).val.re, sc(0).dim);
  if (fn === 'im') return qReal(sc(0).val.im, sc(0).dim);
  if (fn === 'abs') return qReal(cAbs(sc(0).val), sc(0).dim);
  if (fn === 'arg') return qReal(cArg(sc(0).val));
  if (fn === 'argdeg') return qReal(cArgDeg(sc(0).val));
  if (fn === 'conj') return q(cConj(sc(0).val), sc(0).dim);
  if (fn === 'rect') return q(sc(0).val, sc(0).dim);
  if (fn === 'polar') return q(sc(0).val, sc(0).dim);

  if (fn === 'sqrt') return q(cSqrt(sc(0).val), DIM_NONE);
  if (fn === 'exp') return q(cExp(sc(0).val), DIM_NONE);
  if (fn === 'ln' || fn === 'log') return q(cLn(sc(0).val), DIM_NONE);
  if (fn === 'log10') return q(cDiv(cLn(sc(0).val), c(Math.LN10, 0)), DIM_NONE);
  if (fn === 'sin') return q(cSin(sc(0).val), DIM_NONE);
  if (fn === 'cos') return q(cCos(sc(0).val), DIM_NONE);
  if (fn === 'tan' || fn === 'tg') return q(cTan(sc(0).val), DIM_NONE);
  if (fn === 'asin' || fn === 'arcsin') return qReal(Math.asin(sc(0).val.re));
  if (fn === 'acos' || fn === 'arccos') return qReal(Math.acos(sc(0).val.re));
  if (fn === 'atan' || fn === 'arctan' || fn === 'arctg') return qReal(Math.atan(sc(0).val.re));
  if (fn === 'atan2' && evalArgs.length === 2) return qReal(Math.atan2(sc(0).val.re, sc(1).val.re));
  if (fn === 'sinh') return qReal(Math.sinh(sc(0).val.re));
  if (fn === 'cosh') return qReal(Math.cosh(sc(0).val.re));
  if (fn === 'tanh') return qReal(Math.tanh(sc(0).val.re));
  if (fn === 'floor') return qReal(Math.floor(sc(0).val.re));
  if (fn === 'ceil') return qReal(Math.ceil(sc(0).val.re));
  if (fn === 'round') return qReal(Math.round(sc(0).val.re));
  if (fn === 'min') return qReal(Math.min(...evalArgs.map((a) => asScalar(a).val.re)));
  if (fn === 'max') return qReal(Math.max(...evalArgs.map((a) => asScalar(a).val.re)));

  throw new Error(`Nieznana funkcja "${rawName}"`);
}

/* ============================================================================
 * Linear System Solver: linsolve([eq1, eq2, ...], [x1, x2, ...])
 * ========================================================================== */

function solveLinearSystemAst(
  eqNodes: AstNode[],
  varNodes: AstNode[],
  env: Record<string, EvalValue>,
  circuitBindings?: CircuitBindings
): SolutionSetValue {
  const vars = varNodes.map((v) => {
    if (v.type !== 'ident') throw new Error('Lista zmiennych musi zawierać nazwy (np. [I1, I2, I3])');
    return v.name;
  });
  const n = vars.length;
  if (eqNodes.length !== n) {
    throw new Error(`Liczba równań (${eqNodes.length}) nie zgadza się z liczbą niewiadomych (${n})`);
  }

  const residuals: AstNode[] = eqNodes.map((eq) =>
    eq.type === 'equation'
      ? { type: 'binary', op: '-', left: eq.left, right: eq.right }
      : eq
  );

  const evalRes = (xVec: Complex[]): Complex[] => {
    const localEnv: Record<string, EvalValue> = { ...env };
    for (let j = 0; j < n; j++) localEnv[vars[j]] = q(xVec[j]);
    return residuals.map((r) => asScalar(evalAst(r, localEnv, circuitBindings)).val);
  };

  // F(0) = -b
  const zeros = new Array<Complex>(n).fill(C_ZERO);
  const f0 = evalRes(zeros);
  const b = f0.map(cNeg);

  // Column j of A: F(e_j) - F(0)
  const A: Complex[][] = Array.from({ length: n }, () => new Array<Complex>(n).fill(C_ZERO));
  for (let j = 0; j < n; j++) {
    const ej = zeros.slice();
    ej[j] = C_ONE;
    const fj = evalRes(ej);
    for (let i = 0; i < n; i++) {
      A[i][j] = cSub(fj[i], f0[i]);
    }
  }

  const sol = solveComplexLinearSystem(A, b);
  if (!sol.ok) throw new Error(sol.error ?? 'Układ liniowy osobliwy');

  // Verify linearity: residual at solution must be ~0
  const check = evalRes(sol.x);
  const maxErr = check.reduce((m, z) => Math.max(m, cAbs(z)), 0);
  if (maxErr > 1e-5) {
    throw new Error('Równania nie są liniowe względem wskazanych zmiennych');
  }

  return {
    kind: 'solutions',
    entries: vars.map((name, i) => ({ name, val: sol.x[i] })),
  };
}

/* ============================================================================
 * Algebraic 1D Equation Solver: solve(lhs = rhs, x)
 * Supports numeric equations AND single-parameter homogeneous symbolic (e.g. Rab(R))
 * ========================================================================== */

function solveSingleEquation(
  eqNode: AstNode,
  varName: string,
  env: Record<string, EvalValue>,
  circuitBindings?: CircuitBindings
): SolutionSetValue {
  const resAst: AstNode =
    eqNode.type === 'equation'
      ? { type: 'binary', op: '-', left: eqNode.left, right: eqNode.right }
      : eqNode;

  // Detect any single undefined free parameter (e.g. `R` in Lista 1 Zad 3: `Rab = R + (6*R // Rab)`)
  const allIdents = collectIdents(resAst);
  const builtIns = new Set(['pi', 'e', 'j', 'i', 'deg', 'rad', varName]);
  const freeParams = Array.from(allIdents).filter((id) => !builtIns.has(id) && !(id in env));

  if (freeParams.length > 1) {
    throw new Error(`Zbyt wiele nieznanych parametrów w równaniu: ${freeParams.join(', ')}`);
  }

  const findRealRoots = (extraEnv: Record<string, EvalValue>): number[] => {
    const f = (x: number): number => {
      try {
        const val = evalAst(resAst, { ...env, ...extraEnv, [varName]: qReal(x) }, circuitBindings);
        if (val.kind !== 'scalar' || !cIsReal(val.val, 1e-4)) return NaN;
        return val.val.re;
      } catch {
        return NaN;
      }
    };

    const roots: number[] = [];
    const addRoot = (r: number) => {
      if (!Number.isFinite(r)) return;
      const fr = f(r);
      if (!Number.isFinite(fr) || Math.abs(fr) > 1e-5) return;
      if (!roots.some((ex) => Math.abs(ex - r) < 1e-5)) {
        roots.push(Math.abs(r) < 1e-11 ? 0 : r);
      }
    };

    // Dense log-spaced + linear grid bracketing across [-1e4, 1e4]
    const samples: number[] = [];
    for (let k = -40; k <= 40; k++) samples.push(k * 0.5);
    for (const mag of [25, 50, 100, 250, 500, 1000, 5000, 10000]) {
      samples.push(-mag, mag);
    }
    samples.sort((a, b) => a - b);

    // Bisection on sign-change brackets
    for (let i = 0; i < samples.length - 1; i++) {
      const a = samples[i];
      const b = samples[i + 1];
      const fa = f(a);
      const fb = f(b);
      if (Math.abs(fa) < 1e-9) addRoot(a);
      if (Number.isFinite(fa) && Number.isFinite(fb) && fa * fb < 0) {
        let lo = a, hi = b, flo = fa;
        for (let iter = 0; iter < 60; iter++) {
          const mid = 0.5 * (lo + hi);
          const fm = f(mid);
          if (!Number.isFinite(fm)) break;
          if (Math.abs(fm) < 1e-12 || Math.abs(hi - lo) < 1e-12) {
            addRoot(mid);
            break;
          }
          if (flo * fm <= 0) {
            hi = mid;
          } else {
            lo = mid;
            flo = fm;
          }
        }
        addRoot(0.5 * (lo + hi));
      }
    }

    // Secant/Newton refinement from multiple starts (catches tangent / even-multiplicity roots)
    for (const start of [0.1, 1, 2, 5, 10, 20, -1, -5, -10]) {
      let x = start;
      for (let iter = 0; iter < 40; iter++) {
        const fx = f(x);
        if (!Number.isFinite(fx)) break;
        if (Math.abs(fx) < 1e-11) {
          addRoot(x);
          break;
        }
        const h = Math.max(1e-6, Math.abs(x) * 1e-6);
        const dfx = (f(x + h) - f(x - h)) / (2 * h);
        if (!Number.isFinite(dfx) || Math.abs(dfx) < 1e-13) break;
        const step = fx / dfx;
        x -= step;
        if (Math.abs(step) < 1e-11) {
          addRoot(x);
          break;
        }
      }
    }

    // Sort: positive physical solutions first!
    roots.sort((a, b) => {
      if ((a >= 0) !== (b >= 0)) return a >= 0 ? -1 : 1;
      return Math.abs(a) - Math.abs(b);
    });
    return roots;
  };

  if (freeParams.length === 1) {
    const pName = freeParams[0];
    const r1 = findRealRoots({ [pName]: qReal(1) });
    const r2 = findRealRoots({ [pName]: qReal(2) });
    const r3 = findRealRoots({ [pName]: qReal(3) });
    const entries: SolutionSetValue['entries'] = [];
    for (const v1 of r1) {
      // Check linear scaling in parameter pName: v(2) ≈ 2*v(1) and v(3) ≈ 3*v(1)
      const ok2 = r2.some((v2) => Math.abs(v2 - 2 * v1) < 1e-4 * Math.max(1, Math.abs(v1)));
      const ok3 = r3.some((v3) => Math.abs(v3 - 3 * v1) < 1e-4 * Math.max(1, Math.abs(v1)));
      if (ok2 && ok3) {
        const frac = snapFraction(v1, 60, 1e-6);
        const pTex = identToLatex(pName);
        let symTex = '';
        if (frac) {
          if (frac.q === 1) {
            symTex = frac.p === 1 ? pTex : frac.p === -1 ? `-${pTex}` : `${frac.p}${pTex}`;
          } else {
            symTex = `${frac.p < 0 ? '-' : ''}\\frac{${Math.abs(frac.p)}}{${frac.q}}${pTex}`;
          }
        } else {
          symTex = `${fmtNum(v1, 4)}${pTex}`;
        }
        entries.push({ name: varName, val: c(v1, 0), symbolicLatex: symTex });
      }
    }
    if (entries.length === 0) {
      throw new Error(`Nie znaleziono rozwiązania względem ${varName}`);
    }
    return { kind: 'solutions', entries };
  }

  const roots = findRealRoots({});
  if (roots.length === 0) {
    throw new Error(`Brak rozwiązań rzeczywistych dla ${varName}`);
  }
  return {
    kind: 'solutions',
    entries: roots.map((r) => ({ name: varName, val: c(r, 0) })),
  };
}

/* ============================================================================
 * Formatting Evaluation Results to Crisp KaTeX
 * ========================================================================== */

function formatEvalValue(
  val: EvalValue,
  complexFormat: 'both' | 'rect' | 'polar',
  ast: AstNode
): { primary: string; secondary?: string; details?: string[] } {
  switch (val.kind) {
    case 'scalar': {
      const unitTex = dimToLatexUnit(val.dim);
      const unitSuffix = unitTex ? `\\,${unitTex}` : '';
      if (cIsReal(val.val, 1e-9)) {
        // Show exact fraction hint if clean rational like 13/5 or 200/3
        const v = val.val.re;
        const frac = snapFraction(v, 48, 1e-8);
        const primary = `${fmtNum(v, 5)}${unitSuffix}`;
        let secondary: string | undefined;
        if (frac && frac.q > 1 && frac.q <= 24 && Math.abs(v - Math.round(v)) > 1e-7) {
          secondary = `${frac.p < 0 ? '-' : ''}\\frac{${Math.abs(frac.p)}}{${frac.q}}${unitSuffix}`;
        }
        return { primary, secondary };
      }

      const rect = `${fmtComplexRectLatex(val.val)}${unitSuffix}`;
      const polar = `${fmtComplexPolarLatex(val.val, 'deg')}${unitSuffix}`;
      const expForm = `${fmtComplexPolarLatex(val.val, 'rad')}${unitSuffix}`;
      if (complexFormat === 'rect') return { primary: rect };
      if (complexFormat === 'polar') return { primary: polar, secondary: expForm };
      return { primary: rect, secondary: `${polar}\\;\\left(${expForm}\\right)` };
    }

    case 'matrix': {
      const rowsTex = val.rows
        .map((r) => r.map((z) => fmtComplexRectLatex(z)).join(' & '))
        .join(' \\\\ ');
      return { primary: `\\begin{bmatrix} ${rowsTex} \\end{bmatrix}` };
    }

    case 'func': {
      if (val.displayLatex) {
        return { primary: val.displayLatex };
      }
      return { primary: ast.type === 'assign' ? '' : astToLatex(val.body) };
    }

    case 'solutions': {
      const parts = val.entries.map((e) => {
        const nameTex = identToLatex(e.name);
        if (e.symbolicLatex) return `${nameTex} = ${e.symbolicLatex}`;
        const valTex = cIsReal(e.val, 1e-8)
          ? fmtNum(e.val.re, 5)
          : `${fmtComplexRectLatex(e.val)}\\;(${fmtComplexPolarLatex(e.val, 'deg')})`;
        return `${nameTex} = ${valTex}`;
      });
      return { primary: parts.join(',\\quad ') };
    }

    case 'laplace': {
      const details: string[] = [];
      if (val.pfeLatex && val.pfeLatex !== val.latex) {
        details.push(`\\text{Ułamki proste: } ${val.pfeLatex}`);
      }
      if (val.steadyLatex && val.steadyLatex !== '0' && val.transientLatex && val.transientLatex !== '0') {
        details.push(`\\text{Ustalona: } ${val.steadyLatex}`);
        details.push(`\\text{Przejściowa: } ${val.transientLatex}`);
      }
      return {
        primary: val.latex,
        details: details.length > 0 ? details : undefined,
      };
    }

    case 'power': {
      return {
        primary: `P = ${fmtNum(val.P, 4)}\\,\\text{W},\\; Q = ${fmtNum(val.Q, 4)}\\,\\text{var},\\; |S| = ${fmtNum(val.S, 4)}\\,\\text{VA}`,
        secondary: `\\cos\\varphi = ${fmtNum(val.cosPhi, 4)}\\;(\\varphi = ${fmtNum(val.phiDeg, 3)}^\\circ)`,
      };
    }
  }
}
