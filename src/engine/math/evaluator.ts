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
  computeInverseLaplaceRational,
  type RealEnv,
  type RationalSEnv,
} from './laplace';
import {
  type SymRat,
  type SymMatrix,
  symConst,
  symVar,
  symAdd,
  symSub,
  symNeg,
  symMul,
  symDiv,
  symPow,
  symConj,
  symParallel,
  symSubs,
  symMatSubs,
  symDiff,
  symToUnivariateFloat,
  symToComplex,
  symToLatex,
  complexMatToSym,
  symMatToComplex,
  symMatToLatex,
  complexMatToLatex,
  symMatAdd,
  symMatScale,
  symMatDivScalar,
  symMatMul,
  symMatTranspose,
  symMatConjTranspose,
  symMatTrace,
  symMatEye,
  symMatFill,
  symMatDiag,
  symMatDet,
  symMatCofactor,
  symMatAdj,
  symMatInv,
  symMatPow,
  symMatCramer,
  symMatSolve,
  complexMatRref,
  symVecDot,
  symVecCross,
  symVecFlat,
  matDims,
  symOne,
  symZero,
} from './symbolic';
import type { MathBlock } from '../../types/canvas';
import {
  type InverseLaplaceResult,
  factorDenominatorRoots,
  fpDeg,
  fpTrim,
} from '../polyExact';

export interface Quantity {
  kind: 'scalar';
  val: Complex;
  dim: Dim;
}

export interface MatrixValue {
  kind: 'matrix';
  rows: Complex[][];
}

export interface SymbolicValue {
  kind: 'symbolic';
  rat: SymRat;
}

export interface SymbolicMatrixValue {
  kind: 'sym_matrix';
  rows: SymMatrix;
}

export interface CramerSolutionValue {
  kind: 'cramer';
  det: SymRat;
  colDets: SymRat[];
  x: SymRat[];
  matrix: SymMatrix;
}

export interface SymbolDeclValue {
  kind: 'sym_decl';
  names: string[];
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
  entries: Array<{ name: string; val: Complex; symbolicLatex?: string; symRat?: SymRat }>;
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
  | SymbolicValue
  | SymbolicMatrixValue
  | CramerSolutionValue
  | SymbolDeclValue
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

function symHasImag(rat: SymRat): boolean {
  for (const term of rat.num.values()) {
    if (!cIsReal(term.coeff, 1e-9)) return true;
  }
  for (const term of rat.den.values()) {
    if (!cIsReal(term.coeff, 1e-9)) return true;
  }
  return false;
}

function isComplexEvalValue(val: EvalValue): boolean {
  if (val.kind === 'scalar') return !cIsReal(val.val, 1e-9);
  if (val.kind === 'symbolic') return symHasImag(val.rat);
  return false;
}

function astUsesPhasorOp(node: AstNode): boolean {
  switch (node.type) {
    case 'binary':
      return node.op === '∠' || astUsesPhasorOp(node.left) || astUsesPhasorOp(node.right);
    case 'unary':
      return astUsesPhasorOp(node.arg);
    case 'call':
      return node.args.some(astUsesPhasorOp);
    case 'assign':
      return astUsesPhasorOp(node.value);
    case 'equation':
      return astUsesPhasorOp(node.left) || astUsesPhasorOp(node.right);
    case 'list':
      return node.items.some(astUsesPhasorOp);
    case 'index':
      return astUsesPhasorOp(node.target) || node.indices.some(astUsesPhasorOp);
    default:
      return false;
  }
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
    } else if (
      item.ast.type === 'call' &&
      (item.ast.name.toLowerCase() === 'sym' || item.ast.name.toLowerCase() === 'symbols')
    ) {
      for (const a of item.ast.args) {
        if (a.type === 'ident') definedBy.set(a.name, item.block.id);
      }
    }
  }

  // Topological sort (DFS post-order, cycle safe)
  const itemById = new Map(spatialOrder.map((it) => [it.block.id, it]));
  const visited = new Set<string>();
  const visiting = new Set<string>();
  const ordered: typeof spatialOrder = [];

  const hasAutoSubs = (node: AstNode): boolean => {
    if (node.type === 'call' && node.name.toLowerCase() === 'subs' && node.args.length === 1) return true;
    if (node.type === 'assign') return hasAutoSubs(node.value);
    if (node.type === 'unary') return hasAutoSubs(node.arg);
    if (node.type === 'binary') return hasAutoSubs(node.left) || hasAutoSubs(node.right);
    if (node.type === 'call') return node.args.some(hasAutoSubs);
    return false;
  };

  const dependsOn = (startId: string, targetId: string, seen = new Set<string>()): boolean => {
    if (startId === targetId) return true;
    if (seen.has(startId)) return false;
    seen.add(startId);
    const it = itemById.get(startId);
    if (!it?.ast) return false;
    for (const dep of collectIdents(it.ast)) {
      const defId = definedBy.get(dep);
      if (defId && defId !== startId && dependsOn(defId, targetId, seen)) return true;
    }
    return false;
  };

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
      // If block uses subs(expr) with no explicit args, ensure independent assignments run first (without cycles)
      if (hasAutoSubs(it.ast)) {
        for (const other of spatialOrder) {
          if (
            other.block.id !== id &&
            other.ast?.type === 'assign' &&
            !hasAutoSubs(other.ast) &&
            !dependsOn(other.block.id, id)
          ) {
            visit(other.block.id);
          }
        }
      }
    }
    visiting.delete(id);
    visited.add(id);
    if (it) ordered.push(it);
  };

  for (const it of spatialOrder) visit(it.block.id);

  // Build initial environment with circuit fallbacks & specials
  const env: Record<string, EvalValue> = {};
  const complexIdents = new Set<string>();
  if (circuitBindings) {
    for (const [k, v] of Object.entries(circuitBindings.componentValues)) {
      if (Number.isFinite(v)) env[k] = qReal(v);
    }
    for (const [k, v] of Object.entries(circuitBindings.specials)) {
      const sv = q(v.val, v.dim);
      env[k] = sv;
      if (k !== 'j' && isComplexEvalValue(sv)) complexIdents.add(k);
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

    try {
      const val = evalAst(ast, env, circuitBindings);
      let assignedName: string | undefined;
      let assignedNumeric: number | undefined;

      if (ast.type === 'assign') {
        assignedName = ast.target;
        env[ast.target] = val;
        if (!ast.params && ast.target !== 'j') {
          if (isComplexEvalValue(val) || astUsesPhasorOp(ast.value)) {
            complexIdents.add(ast.target);
          } else {
            complexIdents.delete(ast.target);
          }
        }
        if (val.kind === 'scalar' && cIsReal(val.val, 1e-9)) {
          assignedNumeric = val.val.re;
        }
      } else if (val.kind === 'solutions') {
        const assignedInSet = new Set<string>();
        for (const entry of val.entries) {
          if (!entry.name || assignedInSet.has(entry.name)) continue;
          assignedInSet.add(entry.name);
          if (entry.symRat) {
            const sv = wrapSymScalar(entry.symRat);
            env[entry.name] = sv;
            if (entry.name !== 'j') {
              if (isComplexEvalValue(sv)) complexIdents.add(entry.name);
              else complexIdents.delete(entry.name);
            }
          } else if (Number.isFinite(entry.val.re)) {
            const qv = q(entry.val);
            env[entry.name] = qv;
            if (entry.name !== 'j') {
              if (isComplexEvalValue(qv)) complexIdents.add(entry.name);
              else complexIdents.delete(entry.name);
            }
          }
        }
      } else if (val.kind === 'sym_decl') {
        for (const name of val.names) {
          env[name] = { kind: 'symbolic', rat: symVar(name) };
        }
      }

      const inputLatex = astToLatex(ast, 0, complexIdents);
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
        inputLatex: astToLatex(ast, 0, complexIdents),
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

function isMatrixLike(v: EvalValue): v is MatrixValue | SymbolicMatrixValue | CramerSolutionValue {
  return v.kind === 'matrix' || v.kind === 'sym_matrix' || v.kind === 'cramer';
}

function toSymMatrix(v: MatrixValue | SymbolicMatrixValue | CramerSolutionValue): SymMatrix {
  if (v.kind === 'sym_matrix') return v.rows;
  if (v.kind === 'cramer') return v.matrix;
  return complexMatToSym(v.rows);
}

function wrapSymMatrix(rows: SymMatrix): MatrixValue | SymbolicMatrixValue {
  const num = symMatToComplex(rows);
  if (num) return { kind: 'matrix', rows: num };
  return { kind: 'sym_matrix', rows };
}

function wrapSymScalar(rat: SymRat, dim: Dim = DIM_NONE): Quantity | SymbolicValue {
  const cv = symToComplex(rat);
  if (cv) return q(cv, dim);
  return { kind: 'symbolic', rat };
}

function toSymScalar(v: EvalValue): SymRat {
  if (v.kind === 'symbolic') return v.rat;
  if (v.kind === 'scalar') return symConst(v.val);
  throw new Error('Oczekiwano skalara (liczby lub wyrażenia symbolicznego)');
}

function evalSymbolicBinary(op: string, lv: EvalValue, rv: EvalValue): Quantity | SymbolicValue {
  const a = toSymScalar(lv);
  const b = toSymScalar(rv);
  switch (op) {
    case '+':
      return wrapSymScalar(symAdd(a, b));
    case '-':
      return wrapSymScalar(symSub(a, b));
    case '*':
      return wrapSymScalar(symMul(a, b));
    case '/':
      return wrapSymScalar(symDiv(a, b));
    case '//':
      return wrapSymScalar(symParallel(a, b));
    case '^': {
      const expC = symToComplex(b);
      if (!expC || !cIsReal(expC, 1e-9) || !Number.isInteger(expC.re)) {
        throw new Error('Wyrażenia symboliczne obsługują wyłącznie całkowite wykładniki potęgi');
      }
      return wrapSymScalar(symPow(a, expC.re));
    }
    default:
      throw new Error(`Nieobsługiwany operator "${op}" dla wyrażeń symbolicznych`);
  }
}

export function evalAst(
  node: AstNode,
  env: Record<string, EvalValue>,
  circuitBindings?: CircuitBindings,
  symbolicMode = false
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
      if (symbolicMode) return { kind: 'symbolic', rat: symVar(n) };
      throw new Error(`Nieznana zmienna "${n}"`);
    }

    case 'unary': {
      const v = evalAst(node.arg, env, circuitBindings, symbolicMode);
      if (isMatrixLike(v)) {
        const sm = toSymMatrix(v);
        return node.op === '-' ? wrapSymMatrix(symMatScale(sm, symConst(c(-1, 0)))) : wrapSymMatrix(sm);
      }
      if (v.kind === 'symbolic') {
        return node.op === '-' ? wrapSymScalar(symNeg(v.rat)) : v;
      }
      const sc = asScalar(v);
      return node.op === '-' ? q(cNeg(sc.val), sc.dim) : sc;
    }

    case 'binary': {
      // Special matrix transpose/Hermitian postfix power: A^T or A^H
      if (node.op === '^' && node.right.type === 'ident' && (node.right.name === 'T' || node.right.name === 'H')) {
        const lvOnly = evalAst(node.left, env, circuitBindings, symbolicMode);
        if (isMatrixLike(lvOnly)) {
          const sm = toSymMatrix(lvOnly);
          return wrapSymMatrix(node.right.name === 'T' ? symMatTranspose(sm) : symMatConjTranspose(sm));
        }
      }

      const lv = evalAst(node.left, env, circuitBindings, symbolicMode);
      const rv = evalAst(node.right, env, circuitBindings, symbolicMode);

      // Matrix operations (numeric & symbolic)
      if (isMatrixLike(lv) || isMatrixLike(rv)) {
        return evalMatrixBinary(node.op, lv, rv);
      }

      // Symbolic scalar operations
      if (lv.kind === 'symbolic' || rv.kind === 'symbolic') {
        return evalSymbolicBinary(node.op, lv, rv);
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
      return evalAst(node.value, env, circuitBindings, symbolicMode);
    }

    case 'equation': {
      const lv = evalAst(node.left, env, circuitBindings, symbolicMode);
      const rv = evalAst(node.right, env, circuitBindings, symbolicMode);
      if (lv.kind === 'symbolic' || rv.kind === 'symbolic') {
        return evalSymbolicBinary('-', lv, rv);
      }
      const l = asScalar(lv);
      const r = asScalar(rv);
      return q(cSub(l.val, r.val), combineAddDim(l.dim, r.dim));
    }

    case 'list': {
      const evalEntry = (el: AstNode, sym: boolean): SymRat => {
        const ev = evalAst(el, env, circuitBindings, sym);
        return toSymScalar(ev);
      };

      const buildRows = (sym: boolean): SymMatrix => {
        if (node.items.length > 0 && node.items.every((it) => it.type === 'list')) {
          return node.items.map((rowNode) => {
            if (rowNode.type !== 'list') throw new Error('Oczekiwano wiersza macierzy');
            return rowNode.items.map((el) => evalEntry(el, sym));
          });
        }
        // 1D vector -> column matrix n x 1
        return node.items.map((el) => [evalEntry(el, sym)]);
      };

      try {
        return wrapSymMatrix(buildRows(symbolicMode));
      } catch (err) {
        // Auto-promote matrix literals with free symbols (e.g. [[a, b], [c, d]] or [[s+1, -1], [-1, s+2]])
        if (!symbolicMode && err instanceof Error && err.message.startsWith('Nieznana zmienna')) {
          return wrapSymMatrix(buildRows(true));
        }
        throw err;
      }
    }

    case 'index': {
      const targetVal = evalAst(node.target, env, circuitBindings, symbolicMode);
      if (!isMatrixLike(targetVal)) {
        throw new Error('Indeksowanie [...] działa dla macierzy i wektorów');
      }
      const sm = toSymMatrix(targetVal);
      const { rows, cols } = matDims(sm);
      const idxs = node.indices.map((idxNode) => {
        const iv = asScalar(evalAst(idxNode, env, circuitBindings, false)).val;
        if (!cIsReal(iv, 1e-9) || !Number.isInteger(iv.re)) {
          throw new Error('Indeks macierzy musi być liczbą całkowitą (liczoną od 1)');
        }
        return iv.re;
      });
      if (idxs.length === 1) {
        const k = idxs[0];
        if (cols === 1 && k >= 1 && k <= rows) return wrapSymScalar(sm[k - 1][0]);
        if (rows === 1 && k >= 1 && k <= cols) return wrapSymScalar(sm[0][k - 1]);
        if (k >= 1 && k <= rows) return wrapSymMatrix([sm[k - 1]]);
        throw new Error(`Indeks ${k} poza zakresem macierzy ${rows}×${cols}`);
      }
      if (idxs.length === 2) {
        const [r, colIdx] = idxs;
        if (r < 1 || r > rows || colIdx < 1 || colIdx > cols) {
          throw new Error(`Indeks [${r}, ${colIdx}] poza zakresem macierzy ${rows}×${cols}`);
        }
        return wrapSymScalar(sm[r - 1][colIdx - 1]);
      }
      throw new Error('Indeksowanie macierzy przyjmuje 1 lub 2 indeksy: A[i, j] lub v[i]');
    }

    case 'call':
      return evalCall(node.name, node.args, env, circuitBindings, symbolicMode);
  }
}

function evalMatrixBinary(op: string, lv: EvalValue, rv: EvalValue): EvalValue {
  if (isMatrixLike(lv) && isMatrixLike(rv)) {
    const A = toSymMatrix(lv);
    const B = toSymMatrix(rv);
    if (op === '+') return wrapSymMatrix(symMatAdd(A, B, 1));
    if (op === '-') return wrapSymMatrix(symMatAdd(A, B, -1));
    if (op === '*') return wrapSymMatrix(symMatMul(A, B));
  }
  if (op === '*' && (lv.kind === 'scalar' || lv.kind === 'symbolic') && isMatrixLike(rv)) {
    return wrapSymMatrix(symMatScale(toSymMatrix(rv), toSymScalar(lv)));
  }
  if (op === '*' && isMatrixLike(lv) && (rv.kind === 'scalar' || rv.kind === 'symbolic')) {
    return wrapSymMatrix(symMatScale(toSymMatrix(lv), toSymScalar(rv)));
  }
  if (op === '/' && isMatrixLike(lv) && (rv.kind === 'scalar' || rv.kind === 'symbolic')) {
    return wrapSymMatrix(symMatDivScalar(toSymMatrix(lv), toSymScalar(rv)));
  }
  if (op === '^' && isMatrixLike(lv) && (rv.kind === 'scalar' || rv.kind === 'symbolic')) {
    const expC = rv.kind === 'scalar' ? rv.val : symToComplex(rv.rat);
    if (!expC || !cIsReal(expC, 1e-9) || !Number.isInteger(expC.re)) {
      throw new Error('Wykładnik potęgi macierzy musi być liczbą całkowitą (lub T / H dla transpozycji)');
    }
    return wrapSymMatrix(symMatPow(toSymMatrix(lv), expC.re));
  }
  throw new Error(`Nieobsługiwana operacja macierzowa "${op}"`);
}

function evalCall(
  rawName: string,
  args: AstNode[],
  env: Record<string, EvalValue>,
  circuitBindings?: CircuitBindings,
  symbolicMode = false
): EvalValue {
  const fn = rawName.toLowerCase();

  // 1. Special symbolic / non-strict built-ins (do NOT pre-evaluate args!)
  if (fn === 'sym' || fn === 'symbols') {
    if (args.length < 1) throw new Error('Użycie: sym(a, b, s)');
    const names = args.map((a) => {
      if (a.type !== 'ident') throw new Error('Argumenty sym(...) muszą być nazwami zmiennych (np. sym(R, L, s))');
      return a.name;
    });
    return { kind: 'sym_decl', names };
  }

  if (fn === 'simplify' || fn === 'expand' || fn === 'symbolic') {
    if (args.length !== 1) throw new Error(`Użycie: ${rawName}(wyrażenie)`);
    return evalAst(args[0], env, circuitBindings, true);
  }

  if (fn === 'formula') {
    if (args.length !== 1) throw new Error('Użycie: formula(wyrażenie)');
    // Pure symbolic environment: keep existing symbolic values/matrices, ignore numeric scalars so letters stay literal!
    const symOnlyEnv: Record<string, EvalValue> = {};
    for (const [k, v] of Object.entries(env)) {
      if (v.kind === 'symbolic' || v.kind === 'sym_matrix') {
        symOnlyEnv[k] = v;
      }
    }
    return evalAst(args[0], symOnlyEnv, undefined, true);
  }

  if (fn === 'subs') {
    if (args.length < 1) throw new Error('Użycie: subs(wyrażenie, x = wartość, ...) lub subs(wyrażenie)');
    let targetVal: EvalValue;
    try {
      targetVal = evalAst(args[0], env, circuitBindings, false);
    } catch {
      targetVal = evalAst(args[0], env, circuitBindings, true);
    }

    const bindings: Record<string, SymRat> = {};
    if (args.length === 1) {
      // Auto-substitute all numeric scalars from current worksheet env!
      for (const [k, v] of Object.entries(env)) {
        if (v.kind === 'scalar') {
          bindings[k] = symConst(v.val);
        }
      }
    } else {
      for (let i = 1; i < args.length; i++) {
        const pair = args[i];
        if (pair.type !== 'equation' || pair.left.type !== 'ident') {
          throw new Error('Podstawienia w subs(...) zapisuj jako zmienna = wartość (np. subs(H, s = j*w))');
        }
        const rhsVal = evalAst(pair.right, env, circuitBindings, symbolicMode);
        bindings[pair.left.name] = toSymScalar(rhsVal);
      }
    }

    if (isMatrixLike(targetVal)) {
      return wrapSymMatrix(symMatSubs(toSymMatrix(targetVal), bindings));
    }
    if (targetVal.kind === 'symbolic' || targetVal.kind === 'scalar') {
      return wrapSymScalar(symSubs(toSymScalar(targetVal), bindings));
    }
    throw new Error('subs(...) działa dla wyrażeń symbolicznych i macierzy');
  }

  if (fn === 'diff') {
    if (args.length < 1 || args.length > 2) throw new Error('Użycie: diff(wyrażenie, zmienna)');
    const varName =
      args.length === 2
        ? args[1].type === 'ident'
          ? args[1].name
          : (() => {
              throw new Error('Drugi argument diff(...) musi być nazwą zmiennej (np. t lub s)');
            })()
        : 't';

    // Check if first arg is an identifier pointing to a FunctionValue or LaplaceValue or SymbolicValue
    if (args[0].type === 'ident' && args[0].name in env) {
      const target = env[args[0].name];
      if (target.kind === 'symbolic') {
        return wrapSymScalar(symDiff(target.rat, varName));
      }
      if (target.kind === 'sym_matrix') {
        return wrapSymMatrix(target.rows.map((row) => row.map((cell) => symDiff(cell, varName))));
      }
      if (target.kind === 'func') {
        const dAst = simplifyAst(diffAst(target.body, varName));
        const capturedEnv = { ...env };
        return {
          kind: 'func',
          params: [varName],
          body: dAst,
          evalFn: (x: number) => {
            try {
              const out = evalAst(dAst, { ...capturedEnv, [varName]: qReal(x) }, circuitBindings);
              return out.kind === 'scalar' ? out.val.re : NaN;
            } catch {
              return NaN;
            }
          },
          displayLatex: astToLatex(dAst),
        };
      }
      if (target.kind === 'laplace' && target.invResult?.evalTime) {
        const baseFn = target.invResult.evalTime;
        const h = 1e-5;
        return {
          kind: 'func',
          params: [varName],
          body: args[0],
          evalFn: (x: number) => (baseFn(x + h) - baseFn(x - h)) / (2 * h),
          displayLatex: `\\frac{\\mathrm{d}}{\\mathrm{d}${identToLatex(varName)}}\\left(${target.latex}\\right)`,
        };
      }
    }

    // Try symbolic rational diff first if expression is purely rational in varName
    try {
      const symEval = evalAst(args[0], env, circuitBindings, true);
      if (symEval.kind === 'symbolic') {
        return wrapSymScalar(symDiff(symEval.rat, varName));
      }
      if (symEval.kind === 'sym_matrix') {
        return wrapSymMatrix(symEval.rows.map((row) => row.map((cell) => symDiff(cell, varName))));
      }
      if (symEval.kind === 'scalar') {
        return qReal(0);
      }
    } catch {
      // Fall through to general AST calculus differentiation (exp, sin, cos, ln, etc.)
    }

    const dAst = simplifyAst(diffAst(args[0], varName));
    const capturedEnv = { ...env };
    return {
      kind: 'func',
      params: [varName],
      body: dAst,
      evalFn: (x: number) => {
        try {
          const out = evalAst(dAst, { ...capturedEnv, [varName]: qReal(x) }, circuitBindings);
          return out.kind === 'scalar' ? out.val.re : NaN;
        } catch {
          return NaN;
        }
      },
      displayLatex: astToLatex(dAst),
    };
  }

  if (fn === 'ivt' || fn === 'fvt' || fn === 'poles' || fn === 'zeros') {
    if (args.length !== 1) throw new Error(`Użycie: ${rawName}(F_s)`);
    const uni = extractUnivariateS(args[0], env, circuitBindings);
    if (fn === 'ivt') {
      // lim_{s -> inf} s * F(s)
      const sNum = fpTrim([0, ...uni.num]);
      const den = fpTrim(uni.den);
      const dN = fpDeg(sNum);
      const dD = fpDeg(den);
      if (dN < dD) return qReal(0);
      if (dN === dD) return qReal(sNum[dN] / den[dD]);
      throw new Error('Granica w nieskończoności rozbieżna (w sygnale występuje impuls δ(t))');
    }
    if (fn === 'fvt') {
      // lim_{s -> 0} s * F(s): cancel powers of s at 0, verify stability of remaining poles
      let sNum = fpTrim([0, ...uni.num]);
      let den = fpTrim(uni.den);
      while (sNum.length > 0 && den.length > 0 && Math.abs(sNum[0]) < 1e-11 && Math.abs(den[0]) < 1e-11) {
        sNum = sNum.slice(1);
        den = den.slice(1);
      }
      if (den.length === 0 || Math.abs(den[0]) < 1e-11) {
        throw new Error('Twierdzenie o wartości końcowej nie zachodzi (biegun w s = 0)');
      }
      if (fpDeg(den) >= 1) {
        const rootGroups = factorDenominatorRoots(den);
        for (const rg of rootGroups) {
          if (!rg.isComplex && rg.alpha >= -1e-7) {
            throw new Error('Twierdzenie o wartości końcowej nie zachodzi (biegun z Re(s) ≥ 0)');
          }
          if (rg.isComplex && rg.alpha >= -1e-7) {
            throw new Error('Twierdzenie o wartości końcowej nie zachodzi (bieguny na osi jω lub w prawej półpłaszczyźnie)');
          }
        }
      }
      return qReal((sNum[0] ?? 0) / den[0]);
    }
    const targetPoly = fpTrim(fn === 'poles' ? uni.den : uni.num);
    if (fpDeg(targetPoly) < 1) {
      return {
        kind: 'laplace',
        latex: fn === 'poles' ? '\\emptyset\\;(\\text{brak biegunów})' : '\\emptyset\\;(\\text{brak zer})',
      };
    }
    const groups = factorDenominatorRoots(targetPoly);
    const prefix = fn === 'poles' ? 's' : 'z';
    const entries: SolutionSetValue['entries'] = [];
    let idx = 1;
    for (const g of groups) {
      if (!g.isComplex) {
        for (let m = 0; m < g.multiplicity; m++) {
          entries.push({ name: `${prefix}_${idx++}`, val: c(g.alpha, 0) });
        }
      } else {
        for (let m = 0; m < g.multiplicity; m++) {
          entries.push({ name: `${prefix}_${idx++}`, val: c(g.alpha, g.beta) });
          entries.push({ name: `${prefix}_${idx++}`, val: c(g.alpha, -g.beta) });
        }
      }
    }
    return { kind: 'solutions', entries };
  }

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
    const ratEnv: RationalSEnv = {};
    for (const [k, v] of Object.entries(env)) {
      if (v.kind === 'symbolic') {
        const uni = symToUnivariateFloat(v.rat, 's');
        if (uni) ratEnv[k] = uni;
      }
    }
    let inv: InverseLaplaceResult;
    try {
      inv = computeInverseLaplace(args[0], 's', rEnv, ratEnv);
    } catch (directErr) {
      // Fallback: evaluate argument symbolically (handles ilaplace(I_s[1]), ilaplace(subs(H_sym)/s), etc.)
      try {
        const symVal = evalAst(args[0], env, circuitBindings, true);
        if (symVal.kind === 'symbolic') {
          const uni = symToUnivariateFloat(symVal.rat, 's');
          if (uni) {
            inv = computeInverseLaplaceRational(uni.num, uni.den);
          } else {
            throw directErr;
          }
        } else {
          throw directErr;
        }
      } catch {
        throw directErr;
      }
    }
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
        localEnv[entry.params[i]] = evalAst(args[i], env, circuitBindings, symbolicMode);
      }
      return evalAst(entry.body, localEnv, circuitBindings, symbolicMode);
    }
    if (entry.kind === 'laplace' && entry.invResult && args.length === 1) {
      const tVal = asScalar(evalAst(args[0], env, circuitBindings)).val.re;
      return qReal(entry.invResult.evalTime(tVal));
    }
  }

  // 4. Evaluate arguments eagerly for standard functions
  const evalArgs = args.map((a) => evalAst(a, env, circuitBindings, symbolicMode));

  // Matrix & linear algebra built-ins (numeric AND symbolic!)
  if (fn === 'det' && evalArgs.length === 1 && isMatrixLike(evalArgs[0])) {
    return wrapSymScalar(symMatDet(toSymMatrix(evalArgs[0])));
  }
  if (fn === 'inv' && evalArgs.length === 1 && isMatrixLike(evalArgs[0])) {
    return wrapSymMatrix(symMatInv(toSymMatrix(evalArgs[0])));
  }
  if (fn === 'adj' && evalArgs.length === 1 && isMatrixLike(evalArgs[0])) {
    return wrapSymMatrix(symMatAdj(toSymMatrix(evalArgs[0])));
  }
  if ((fn === 'cofactor' || fn === 'cof') && evalArgs.length === 1 && isMatrixLike(evalArgs[0])) {
    return wrapSymMatrix(symMatCofactor(toSymMatrix(evalArgs[0])));
  }
  if ((fn === 'transpose' || rawName === 'T') && evalArgs.length === 1 && isMatrixLike(evalArgs[0])) {
    return wrapSymMatrix(symMatTranspose(toSymMatrix(evalArgs[0])));
  }
  if ((fn === 'conjt' || fn === 'herm') && evalArgs.length === 1 && isMatrixLike(evalArgs[0])) {
    return wrapSymMatrix(symMatConjTranspose(toSymMatrix(evalArgs[0])));
  }
  if ((fn === 'tr' || fn === 'trace') && evalArgs.length === 1 && isMatrixLike(evalArgs[0])) {
    return wrapSymScalar(symMatTrace(toSymMatrix(evalArgs[0])));
  }
  if (fn === 'rank' && evalArgs.length === 1 && isMatrixLike(evalArgs[0])) {
    const numMat = symMatToComplex(toSymMatrix(evalArgs[0]));
    if (!numMat) throw new Error('Rząd macierzy rank(A) wymaga macierzy liczbowej');
    return qReal(complexMatRref(numMat).rank);
  }
  if (fn === 'rref' && evalArgs.length === 1 && isMatrixLike(evalArgs[0])) {
    const numMat = symMatToComplex(toSymMatrix(evalArgs[0]));
    if (!numMat) throw new Error('Postać schodkowa rref(A) wymaga macierzy liczbowej');
    return { kind: 'matrix', rows: complexMatRref(numMat).rref };
  }
  if (fn === 'eye' && evalArgs.length === 1) {
    const n = asScalar(evalArgs[0]).val.re;
    return wrapSymMatrix(symMatEye(n));
  }
  if (fn === 'zeros' && (evalArgs.length === 1 || evalArgs.length === 2)) {
    const r = asScalar(evalArgs[0]).val.re;
    const cols = evalArgs.length === 2 ? asScalar(evalArgs[1]).val.re : r;
    return wrapSymMatrix(symMatFill(r, cols, symZero()));
  }
  if (fn === 'ones' && (evalArgs.length === 1 || evalArgs.length === 2)) {
    const r = asScalar(evalArgs[0]).val.re;
    const cols = evalArgs.length === 2 ? asScalar(evalArgs[1]).val.re : r;
    return wrapSymMatrix(symMatFill(r, cols, symOne()));
  }
  if (fn === 'diag' && evalArgs.length >= 1) {
    if (evalArgs.length === 1 && isMatrixLike(evalArgs[0])) {
      const sm = toSymMatrix(evalArgs[0]);
      const d = matDims(sm);
      if (d.rows === 1 || d.cols === 1) {
        return wrapSymMatrix(symMatDiag(symVecFlat(sm)));
      }
      // Extract diagonal of a square/rect matrix as a column vector
      const k = Math.min(d.rows, d.cols);
      return wrapSymMatrix(Array.from({ length: k }, (_, i) => [sm[i][i]]));
    }
    return wrapSymMatrix(symMatDiag(evalArgs.map(toSymScalar)));
  }
  if (fn === 'dot' && evalArgs.length === 2 && isMatrixLike(evalArgs[0]) && isMatrixLike(evalArgs[1])) {
    return wrapSymScalar(symVecDot(toSymMatrix(evalArgs[0]), toSymMatrix(evalArgs[1])));
  }
  if (fn === 'cross' && evalArgs.length === 2 && isMatrixLike(evalArgs[0]) && isMatrixLike(evalArgs[1])) {
    return wrapSymMatrix(symVecCross(toSymMatrix(evalArgs[0]), toSymMatrix(evalArgs[1])));
  }
  if (fn === 'norm' && evalArgs.length === 1 && isMatrixLike(evalArgs[0])) {
    const numMat = symMatToComplex(toSymMatrix(evalArgs[0]));
    if (!numMat) throw new Error('Norma wektora/macierzy wymaga wartości liczbowych');
    let sumSq = 0;
    for (const row of numMat) {
      for (const z of row) sumSq += z.re * z.re + z.im * z.im;
    }
    return qReal(Math.sqrt(sumSq));
  }
  if (fn === 'elem' && evalArgs.length === 3 && isMatrixLike(evalArgs[0])) {
    const sm = toSymMatrix(evalArgs[0]);
    const r = asScalar(evalArgs[1]).val.re;
    const colIdx = asScalar(evalArgs[2]).val.re;
    const d = matDims(sm);
    if (!Number.isInteger(r) || !Number.isInteger(colIdx) || r < 1 || r > d.rows || colIdx < 1 || colIdx > d.cols) {
      throw new Error(`Indeks (${r}, ${colIdx}) poza zakresem macierzy ${d.rows}×${d.cols}`);
    }
    return wrapSymScalar(sm[r - 1][colIdx - 1]);
  }
  if (fn === 'msolve' && evalArgs.length === 2 && isMatrixLike(evalArgs[0]) && isMatrixLike(evalArgs[1])) {
    return wrapSymMatrix(symMatSolve(toSymMatrix(evalArgs[0]), toSymMatrix(evalArgs[1])));
  }
  if (fn === 'cramer' && evalArgs.length === 2 && isMatrixLike(evalArgs[0]) && isMatrixLike(evalArgs[1])) {
    const cr = symMatCramer(toSymMatrix(evalArgs[0]), toSymMatrix(evalArgs[1]));
    return {
      kind: 'cramer',
      det: cr.det,
      colDets: cr.colDets,
      x: cr.x,
      matrix: cr.x.map((v) => [v]),
    };
  }
  if (fn === 'parallel' && evalArgs.some((a) => a.kind === 'symbolic')) {
    if (evalArgs.length < 2) throw new Error('parallel wymaga min. 2 argumentów');
    let acc = toSymScalar(evalArgs[0]);
    for (let i = 1; i < evalArgs.length; i++) {
      acc = symParallel(acc, toSymScalar(evalArgs[i]));
    }
    return wrapSymScalar(acc);
  }
  if (fn === 'vdiv' && evalArgs.length === 3 && evalArgs.some((a) => a.kind === 'symbolic')) {
    const uS = toSymScalar(evalArgs[0]);
    const z1 = toSymScalar(evalArgs[1]);
    const zt = toSymScalar(evalArgs[2]);
    return wrapSymScalar(symMul(uS, symDiv(z1, zt)));
  }
  if (fn === 'idiv' && evalArgs.length === 3 && evalArgs.some((a) => a.kind === 'symbolic')) {
    const iS = toSymScalar(evalArgs[0]);
    const zb = toSymScalar(evalArgs[1]);
    const zo = toSymScalar(evalArgs[2]);
    return wrapSymScalar(symMul(iS, symDiv(zo, symAdd(zb, zo))));
  }
  if (fn === 'abcd_series' && evalArgs.length === 1) {
    const Z = toSymScalar(evalArgs[0]);
    return wrapSymMatrix([
      [symOne(), Z],
      [symZero(), symOne()],
    ]);
  }
  if (fn === 'abcd_shunt' && evalArgs.length === 1) {
    const Y = toSymScalar(evalArgs[0]);
    return wrapSymMatrix([
      [symOne(), symZero()],
      [Y, symOne()],
    ]);
  }
  if (fn === 'conj' && evalArgs.length === 1 && evalArgs[0].kind === 'symbolic') {
    return wrapSymScalar(symConj(evalArgs[0].rat));
  }
  if (fn === 'conj' && evalArgs.length === 1 && isMatrixLike(evalArgs[0])) {
    const sm = toSymMatrix(evalArgs[0]);
    return wrapSymMatrix(symMatTranspose(symMatConjTranspose(sm)));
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
  if (fn === 'db') return qReal(20 * Math.log10(Math.max(1e-15, cAbs(sc(0).val))), DIM_NONE);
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

  // Implicit multiplication fallback for scalar/symbolic/matrix variables followed by `(expr)`, e.g. `a(b+c)`
  if (evalArgs.length === 1 && rawName in env) {
    const entry = env[rawName];
    if (entry.kind === 'scalar' || entry.kind === 'symbolic' || isMatrixLike(entry)) {
      const argVal = evalArgs[0];
      if (isMatrixLike(entry) || isMatrixLike(argVal)) {
        return evalMatrixBinary('*', entry, argVal);
      }
      if (entry.kind === 'symbolic' || argVal.kind === 'symbolic') {
        return evalSymbolicBinary('*', entry, argVal);
      }
      const l = asScalar(entry);
      const r = asScalar(argVal);
      return q(cMul(l.val, r.val), dimMul(l.dim, r.dim));
    }
  }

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

  const evalResSym = (xVec: SymRat[]): SymRat[] => {
    const localEnv: Record<string, EvalValue> = { ...env };
    for (let j = 0; j < n; j++) localEnv[vars[j]] = wrapSymScalar(xVec[j]);
    return residuals.map((r) => toSymScalar(evalAst(r, localEnv, circuitBindings, true)));
  };

  // Detect whether any residual evaluates symbolically (e.g. contains s, R, L, C)
  let useSymbolic = false;
  const zeros = new Array<Complex>(n).fill(C_ZERO);
  let f0: Complex[] = [];
  try {
    const localEnv0: Record<string, EvalValue> = { ...env };
    for (let j = 0; j < n; j++) localEnv0[vars[j]] = q(C_ZERO);
    const vals0 = residuals.map((r) => evalAst(r, localEnv0, circuitBindings, false));
    if (vals0.some((v) => v.kind === 'symbolic')) {
      useSymbolic = true;
    } else {
      f0 = vals0.map((v) => asScalar(v).val);
    }
  } catch {
    useSymbolic = true;
  }

  if (useSymbolic) {
    const symZeros = Array.from({ length: n }, () => symZero());
    const sf0 = evalResSym(symZeros);
    const sb: SymMatrix = sf0.map((v) => [symNeg(v)]);
    const sA: SymMatrix = Array.from({ length: n }, () => Array.from({ length: n }, () => symZero()));
    for (let j = 0; j < n; j++) {
      const ej = symZeros.slice();
      ej[j] = symOne();
      const sfj = evalResSym(ej);
      for (let i = 0; i < n; i++) {
        sA[i][j] = symSub(sfj[i], sf0[i]);
      }
    }
    const solMat = symMatSolve(sA, sb);
    const entries: SolutionSetValue['entries'] = vars.map((name, i) => {
      const rat = solMat[i][0];
      const num = symToComplex(rat);
      if (num) return { name, val: num };
      return { name, val: C_ZERO, symbolicLatex: symToLatex(rat), symRat: rat };
    });
    return { kind: 'solutions', entries };
  }

  // Numeric fast path: F(0) = -b
  const evalRes = (xVec: Complex[]): Complex[] => {
    const localEnv: Record<string, EvalValue> = { ...env };
    for (let j = 0; j < n; j++) localEnv[vars[j]] = q(xVec[j]);
    return residuals.map((r) => asScalar(evalAst(r, localEnv, circuitBindings)).val);
  };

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
 * Univariate s-Domain Extractor & Symbolic AST Differentiation Helpers
 * ========================================================================== */

function extractUnivariateS(
  node: AstNode,
  env: Record<string, EvalValue>,
  circuitBindings?: CircuitBindings
): { num: number[]; den: number[] } {
  const val = evalAst(node, env, circuitBindings, true);
  if (val.kind === 'scalar' && cIsReal(val.val, 1e-8)) {
    return { num: [val.val.re], den: [1] };
  }
  if (val.kind === 'symbolic') {
    const uni = symToUnivariateFloat(val.rat, 's');
    if (uni) return uni;
    throw new Error('Funkcja musi zależeć wyłącznie od zmiennej s o współczynnikach rzeczywistych (podstaw pozostałe parametry przez subs)');
  }
  throw new Error('Oczekiwano wymiernej funkcji operatorowej F(s)');
}

function astNum(v: number): AstNode {
  return { type: 'number', value: v };
}

function isAstNum(n: AstNode, v: number): boolean {
  return n.type === 'number' && !n.imag && Math.abs(n.value - v) < 1e-12;
}

function diffAst(node: AstNode, v: string): AstNode {
  switch (node.type) {
    case 'number':
      return astNum(0);
    case 'ident':
      return astNum(node.name === v ? 1 : 0);
    case 'unary':
      return { type: 'unary', op: node.op, arg: diffAst(node.arg, v) };
    case 'binary': {
      const { op, left: u, right: w } = node;
      if (op === '+' || op === '-') {
        return { type: 'binary', op, left: diffAst(u, v), right: diffAst(w, v) };
      }
      if (op === '*') {
        return {
          type: 'binary',
          op: '+',
          left: { type: 'binary', op: '*', left: diffAst(u, v), right: w },
          right: { type: 'binary', op: '*', left: u, right: diffAst(w, v) },
        };
      }
      if (op === '/') {
        return {
          type: 'binary',
          op: '/',
          left: {
            type: 'binary',
            op: '-',
            left: { type: 'binary', op: '*', left: diffAst(u, v), right: w },
            right: { type: 'binary', op: '*', left: u, right: diffAst(w, v) },
          },
          right: { type: 'binary', op: '^', left: w, right: astNum(2) },
        };
      }
      if (op === '^') {
        if (u.type === 'ident' && u.name === 'e') {
          return {
            type: 'binary',
            op: '*',
            left: { type: 'call', name: 'exp', args: [w] },
            right: diffAst(w, v),
          };
        }
        if (w.type === 'number' && !w.imag) {
          return {
            type: 'binary',
            op: '*',
            left: {
              type: 'binary',
              op: '*',
              left: astNum(w.value),
              right: { type: 'binary', op: '^', left: u, right: astNum(w.value - 1) },
            },
            right: diffAst(u, v),
          };
        }
      }
      throw new Error(`Nieobsługiwany operator "${op}" w diff(...)`);
    }
    case 'call': {
      const fn = node.name.toLowerCase();
      if (node.args.length !== 1) throw new Error(`diff(...) nie obsługuje funkcji "${node.name}"`);
      const u = node.args[0];
      const du = diffAst(u, v);
      if (fn === 'exp') {
        return { type: 'binary', op: '*', left: { type: 'call', name: 'exp', args: [u] }, right: du };
      }
      if (fn === 'sin') {
        return { type: 'binary', op: '*', left: { type: 'call', name: 'cos', args: [u] }, right: du };
      }
      if (fn === 'cos') {
        return {
          type: 'binary',
          op: '*',
          left: { type: 'unary', op: '-', arg: { type: 'call', name: 'sin', args: [u] } },
          right: du,
        };
      }
      if (fn === 'ln' || fn === 'log') {
        return { type: 'binary', op: '/', left: du, right: u };
      }
      if (fn === 'sqrt') {
        return {
          type: 'binary',
          op: '/',
          left: du,
          right: { type: 'binary', op: '*', left: astNum(2), right: { type: 'call', name: 'sqrt', args: [u] } },
        };
      }
      throw new Error(`diff(...) nie obsługuje funkcji "${node.name}"`);
    }
    default:
      throw new Error('Nieprawidłowe wyrażenie w diff(...)');
  }
}

function simplifyAst(node: AstNode): AstNode {
  if (node.type === 'unary') {
    const a = simplifyAst(node.arg);
    if (isAstNum(a, 0)) return astNum(0);
    if (node.op === '+') return a;
    if (a.type === 'number' && !a.imag) return astNum(-a.value);
    if (a.type === 'unary' && a.op === '-') return a.arg;
    return { type: 'unary', op: '-', arg: a };
  }
  if (node.type === 'call') {
    return { type: 'call', name: node.name, args: node.args.map(simplifyAst) };
  }
  if (node.type !== 'binary') return node;

  const l = simplifyAst(node.left);
  const r = simplifyAst(node.right);
  const op = node.op;

  if (l.type === 'number' && r.type === 'number' && !l.imag && !r.imag && !l.unit && !r.unit) {
    if (op === '+') return astNum(l.value + r.value);
    if (op === '-') return astNum(l.value - r.value);
    if (op === '*') return astNum(l.value * r.value);
    if (op === '/' && Math.abs(r.value) > 1e-12 && Number.isInteger(l.value / r.value)) return astNum(l.value / r.value);
    if (op === '^') return astNum(Math.pow(l.value, r.value));
  }
  if (op === '+') {
    if (isAstNum(l, 0)) return r;
    if (isAstNum(r, 0)) return l;
    if (r.type === 'unary' && r.op === '-') return simplifyAst({ type: 'binary', op: '-', left: l, right: r.arg });
    if (r.type === 'number' && !r.imag && r.value < 0) return { type: 'binary', op: '-', left: l, right: astNum(-r.value) };
  }
  if (op === '-') {
    if (isAstNum(r, 0)) return l;
    if (isAstNum(l, 0)) return simplifyAst({ type: 'unary', op: '-', arg: r });
    if (r.type === 'unary' && r.op === '-') return simplifyAst({ type: 'binary', op: '+', left: l, right: r.arg });
  }
  if (op === '*') {
    if (isAstNum(l, 0) || isAstNum(r, 0)) return astNum(0);
    if (isAstNum(l, 1)) return r;
    if (isAstNum(r, 1)) return l;
    if (isAstNum(l, -1)) return simplifyAst({ type: 'unary', op: '-', arg: r });
    if (isAstNum(r, -1)) return simplifyAst({ type: 'unary', op: '-', arg: l });
    // Move numeric factor to the left for clean LaTeX: exp(-4t) * (-4) -> -4 * exp(-4t)
    if (r.type === 'number' && !r.imag && l.type !== 'number') {
      if (r.value < 0) return simplifyAst({ type: 'unary', op: '-', arg: { type: 'binary', op: '*', left: astNum(-r.value), right: l } });
      return { type: 'binary', op: '*', left: r, right: l };
    }
    if (l.type === 'number' && !l.imag && l.value < 0) {
      return { type: 'unary', op: '-', arg: simplifyAst({ type: 'binary', op: '*', left: astNum(-l.value), right: r }) };
    }
    // Combine nested numeric factors: 2 * (-4 * exp(-4t)) -> -8 * exp(-4t)
    if (l.type === 'number' && !l.imag && r.type === 'unary' && r.op === '-') {
      return simplifyAst({ type: 'unary', op: '-', arg: simplifyAst({ type: 'binary', op: '*', left: l, right: r.arg }) });
    }
    if (l.type === 'number' && !l.imag && r.type === 'binary' && r.op === '*' && r.left.type === 'number' && !r.left.imag) {
      return simplifyAst({ type: 'binary', op: '*', left: astNum(l.value * r.left.value), right: r.right });
    }
  }
  if (op === '/') {
    if (isAstNum(l, 0)) return astNum(0);
    if (isAstNum(r, 1)) return l;
  }
  if (op === '^') {
    if (isAstNum(r, 0)) return astNum(1);
    if (isAstNum(r, 1)) return l;
  }
  return { type: 'binary', op, left: l, right: r };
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
      // Reject flat asymptotic underflow regions (e.g. exp(-x) == 0 for x >= 50)
      const probe = Math.max(0.1, Math.abs(r) * 0.05);
      const fl = f(r - probe);
      const fh = f(r + probe);
      if (Math.abs(fl) < 1e-11 && Math.abs(fh) < 1e-11) return;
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
      return { primary: complexMatToLatex(val.rows) };
    }

    case 'symbolic': {
      return { primary: symToLatex(val.rat) };
    }

    case 'sym_matrix': {
      return { primary: symMatToLatex(val.rows) };
    }

    case 'cramer': {
      const details: string[] = [];
      details.push(`W = ${symToLatex(val.det)}`);
      const wParts = val.colDets.map((d, idx) => `W_{${idx + 1}} = ${symToLatex(d)}`);
      details.push(wParts.join(',\\quad '));
      return {
        primary: symMatToLatex(val.matrix),
        details,
      };
    }

    case 'sym_decl': {
      return { primary: '' };
    }

    case 'func': {
      if (val.displayLatex) {
        return { primary: val.displayLatex };
      }
      return { primary: ast.type === 'assign' ? '' : astToLatex(val.body) };
    }

    case 'solutions': {
      const parts = val.entries.map((e) => {
        const isComplex = e.symRat ? symHasImag(e.symRat) : !cIsReal(e.val, 1e-8);
        const nameTex = identToLatex(e.name, isComplex);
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
