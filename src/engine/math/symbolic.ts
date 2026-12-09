import {
  type Complex,
  C_ZERO,
  C_ONE,
  c,
  cAdd,
  cSub,
  cMul,
  cDiv,
  cNeg,
  cConj,
  cAbs,
  cIsReal,
  cIsZero,
  fmtNum,
  fmtComplexRectLatex,
  snapFraction,
  solveComplexLinearSystem,
} from '../complex';
import { identToLatex } from './latex';

const SYM_EPS = 1e-11;

export interface SymTerm {
  coeff: Complex;
  /** Variable name -> positive integer exponent */
  vars: Record<string, number>;
}

/** Multivariate polynomial over C, keyed by canonical monomial string */
export type SymPoly = Map<string, SymTerm>;

export interface SymRat {
  num: SymPoly;
  den: SymPoly;
}

function cleanComplex(z: Complex): Complex {
  const re = Math.abs(z.re) < SYM_EPS ? 0 : z.re;
  const im = Math.abs(z.im) < SYM_EPS ? 0 : z.im;
  return { re, im };
}

function monoKey(vars: Record<string, number>): string {
  const keys = Object.keys(vars)
    .filter((k) => vars[k] > 0)
    .sort();
  return keys.map((k) => (vars[k] === 1 ? k : `${k}^${vars[k]}`)).join('*');
}

function cloneVars(vars: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(vars)) {
    if (v > 0) out[k] = v;
  }
  return out;
}

function totalDegree(vars: Record<string, number>): number {
  let d = 0;
  for (const v of Object.values(vars)) d += v;
  return d;
}

export function polyZero(): SymPoly {
  return new Map();
}

export function polyConst(z: Complex): SymPoly {
  const cz = cleanComplex(z);
  const m = new Map<string, SymTerm>();
  if (!cIsZero(cz, SYM_EPS)) {
    m.set('', { coeff: cz, vars: {} });
  }
  return m;
}

export function polyVar(name: string): SymPoly {
  const m = new Map<string, SymTerm>();
  const vars = { [name]: 1 };
  m.set(monoKey(vars), { coeff: C_ONE, vars });
  return m;
}

export function polyIsZero(p: SymPoly): boolean {
  return p.size === 0;
}

export function polyIsConst(p: SymPoly): boolean {
  if (p.size === 0) return true;
  return p.size === 1 && p.has('');
}

export function polyConstValue(p: SymPoly): Complex | null {
  if (p.size === 0) return C_ZERO;
  if (p.size === 1 && p.has('')) return p.get('')!.coeff;
  return null;
}

export function polyAdd(a: SymPoly, b: SymPoly): SymPoly {
  const out = new Map<string, SymTerm>();
  for (const [k, t] of a) {
    out.set(k, { coeff: { ...t.coeff }, vars: cloneVars(t.vars) });
  }
  for (const [k, t] of b) {
    const existing = out.get(k);
    if (existing) {
      const sum = cleanComplex(cAdd(existing.coeff, t.coeff));
      if (cIsZero(sum, SYM_EPS)) {
        out.delete(k);
      } else {
        existing.coeff = sum;
      }
    } else {
      const cz = cleanComplex(t.coeff);
      if (!cIsZero(cz, SYM_EPS)) {
        out.set(k, { coeff: cz, vars: cloneVars(t.vars) });
      }
    }
  }
  return out;
}

export function polyNeg(a: SymPoly): SymPoly {
  const out = new Map<string, SymTerm>();
  for (const [k, t] of a) {
    out.set(k, { coeff: cleanComplex(cNeg(t.coeff)), vars: cloneVars(t.vars) });
  }
  return out;
}

export function polySub(a: SymPoly, b: SymPoly): SymPoly {
  return polyAdd(a, polyNeg(b));
}

export function polyScale(a: SymPoly, s: Complex): SymPoly {
  const cs = cleanComplex(s);
  if (cIsZero(cs, SYM_EPS)) return polyZero();
  const out = new Map<string, SymTerm>();
  for (const [k, t] of a) {
    const prod = cleanComplex(cMul(t.coeff, cs));
    if (!cIsZero(prod, SYM_EPS)) {
      out.set(k, { coeff: prod, vars: cloneVars(t.vars) });
    }
  }
  return out;
}

export function polyMul(a: SymPoly, b: SymPoly): SymPoly {
  if (a.size === 0 || b.size === 0) return polyZero();
  const out = new Map<string, SymTerm>();
  for (const ta of a.values()) {
    for (const tb of b.values()) {
      const coeff = cleanComplex(cMul(ta.coeff, tb.coeff));
      if (cIsZero(coeff, SYM_EPS)) continue;
      const vars = cloneVars(ta.vars);
      for (const [vk, ve] of Object.entries(tb.vars)) {
        vars[vk] = (vars[vk] ?? 0) + ve;
      }
      const key = monoKey(vars);
      const existing = out.get(key);
      if (existing) {
        const sum = cleanComplex(cAdd(existing.coeff, coeff));
        if (cIsZero(sum, SYM_EPS)) out.delete(key);
        else existing.coeff = sum;
      } else {
        out.set(key, { coeff, vars });
      }
    }
  }
  return out;
}

export function polyPow(base: SymPoly, exp: number): SymPoly {
  if (exp === 0) return polyConst(C_ONE);
  if (exp < 0) throw new Error('Ujemna potęga wielomianu');
  let res = polyConst(C_ONE);
  let cur = base;
  let e = exp;
  while (e > 0) {
    if (e & 1) res = polyMul(res, cur);
    e >>= 1;
    if (e > 0) cur = polyMul(cur, cur);
  }
  return res;
}

export function polyConj(p: SymPoly): SymPoly {
  const out = new Map<string, SymTerm>();
  for (const [k, t] of p) {
    out.set(k, { coeff: cleanComplex(cConj(t.coeff)), vars: cloneVars(t.vars) });
  }
  return out;
}

function polyVars(p: SymPoly): Set<string> {
  const s = new Set<string>();
  for (const t of p.values()) {
    for (const v of Object.keys(t.vars)) {
      if (t.vars[v] > 0) s.add(v);
    }
  }
  return s;
}

/** Sort terms cleanly: higher total degree first, 's' prioritized, then lexicographic */
function sortedTerms(p: SymPoly): SymTerm[] {
  return Array.from(p.values()).sort((a, b) => {
    const da = totalDegree(a.vars);
    const db = totalDegree(b.vars);
    if (da !== db) return db - da;
    const sa = a.vars['s'] ?? 0;
    const sb = b.vars['s'] ?? 0;
    if (sa !== sb) return sb - sa;
    return monoKey(a.vars).localeCompare(monoKey(b.vars));
  });
}

function dividePolyByMono(p: SymPoly, mono: Record<string, number>): SymPoly {
  const out = new Map<string, SymTerm>();
  for (const t of p.values()) {
    const nextVars: Record<string, number> = {};
    for (const [vk, ve] of Object.entries(t.vars)) {
      const rem = ve - (mono[vk] ?? 0);
      if (rem > 0) nextVars[vk] = rem;
    }
    out.set(monoKey(nextVars), { coeff: t.coeff, vars: nextVars });
  }
  return out;
}

/** Univariate polynomial operations over Complex for exact GCD cancellation */
function polyToUnivariate(p: SymPoly, varName: string): Complex[] {
  let maxDeg = 0;
  for (const t of p.values()) {
    maxDeg = Math.max(maxDeg, t.vars[varName] ?? 0);
  }
  const coeffs: Complex[] = Array.from({ length: maxDeg + 1 }, () => C_ZERO);
  for (const t of p.values()) {
    const d = t.vars[varName] ?? 0;
    coeffs[d] = cAdd(coeffs[d], t.coeff);
  }
  while (coeffs.length > 1 && cIsZero(coeffs[coeffs.length - 1], 1e-9)) {
    coeffs.pop();
  }
  return coeffs;
}

function univariateToPoly(coeffs: Complex[], varName: string): SymPoly {
  const out = new Map<string, SymTerm>();
  for (let d = 0; d < coeffs.length; d++) {
    const cz = cleanComplex(coeffs[d]);
    if (cIsZero(cz, 1e-9)) continue;
    const vars = d === 0 ? {} : { [varName]: d };
    out.set(monoKey(vars), { coeff: cz, vars });
  }
  return out;
}

function uniTrim(a: Complex[]): Complex[] {
  const out = a.slice();
  while (out.length > 0 && cIsZero(out[out.length - 1], 1e-9)) out.pop();
  return out;
}

function uniDivMod(a: Complex[], b: Complex[]): { q: Complex[]; r: Complex[] } {
  const num = uniTrim(a);
  const den = uniTrim(b);
  if (den.length === 0) return { q: [], r: num };
  if (num.length < den.length) return { q: [], r: num };
  const r = num.slice();
  const q: Complex[] = Array.from({ length: num.length - den.length + 1 }, () => C_ZERO);
  const lead = den[den.length - 1];
  for (let i = r.length - 1; i >= den.length - 1; i--) {
    if (cIsZero(r[i], 1e-10)) continue;
    const factor = cDiv(r[i], lead);
    const shift = i - (den.length - 1);
    q[shift] = factor;
    for (let j = 0; j < den.length; j++) {
      r[shift + j] = cSub(r[shift + j], cMul(factor, den[j]));
    }
  }
  return { q: uniTrim(q), r: uniTrim(r) };
}

function uniGcd(a: Complex[], b: Complex[]): Complex[] {
  let x = uniTrim(a);
  let y = uniTrim(b);
  for (let iter = 0; iter < 32 && y.length > 0; iter++) {
    const { r } = uniDivMod(x, y);
    x = y;
    y = r;
  }
  if (x.length === 0) return [C_ONE];
  const lead = x[x.length - 1];
  return x.map((z) => cDiv(z, lead));
}

function polyExactProportional(a: SymPoly, b: SymPoly): Complex | null {
  if (a.size !== b.size || a.size === 0) return null;
  let ratio: Complex | null = null;
  for (const [k, ta] of a) {
    const tb = b.get(k);
    if (!tb) return null;
    const r = cDiv(ta.coeff, tb.coeff);
    if (!ratio) {
      ratio = r;
    } else if (cAbs(cSub(r, ratio)) > 1e-8 * Math.max(1, cAbs(ratio))) {
      return null;
    }
  }
  return ratio;
}

/** Normalize SymRat by cancelling common monomials, proportional polys, univariate GCD, and leading sign/scalars */
export function normalizeSymRat(numIn: SymPoly, denIn: SymPoly): SymRat {
  if (polyIsZero(denIn)) {
    throw new Error('Dzielenie przez zero w wyrażeniu symbolicznym');
  }
  if (polyIsZero(numIn)) {
    return { num: polyZero(), den: polyConst(C_ONE) };
  }

  let num = numIn;
  let den = denIn;

  // 1. Check if num is an exact scalar multiple of den
  const prop = polyExactProportional(num, den);
  if (prop) {
    return { num: polyConst(prop), den: polyConst(C_ONE) };
  }

  // 2. Cancel common monomial across all terms of num and den
  const firstTerm = num.values().next().value as SymTerm;
  const commonMono: Record<string, number> = cloneVars(firstTerm.vars);
  const intersectMono = (p: SymPoly) => {
    for (const t of p.values()) {
      for (const vk of Object.keys(commonMono)) {
        const exp = t.vars[vk] ?? 0;
        if (exp === 0) delete commonMono[vk];
        else if (exp < commonMono[vk]) commonMono[vk] = exp;
      }
      if (Object.keys(commonMono).length === 0) break;
    }
  };
  intersectMono(num);
  if (Object.keys(commonMono).length > 0) intersectMono(den);
  if (Object.keys(commonMono).length > 0) {
    num = dividePolyByMono(num, commonMono);
    den = dividePolyByMono(den, commonMono);
  }

  // 3. Univariate GCD cancellation when num and den share at most 1 variable
  const vars = new Set([...polyVars(num), ...polyVars(den)]);
  if (vars.size === 1) {
    const vName = vars.values().next().value as string;
    const ua = polyToUnivariate(num, vName);
    const ub = polyToUnivariate(den, vName);
    if (ua.length > 1 && ub.length > 1) {
      const g = uniGcd(ua, ub);
      if (g.length > 1) {
        const qa = uniDivMod(ua, g);
        const qb = uniDivMod(ub, g);
        if (qa.r.length === 0 && qb.r.length === 0) {
          num = univariateToPoly(qa.q, vName);
          den = univariateToPoly(qb.q, vName);
        }
      }
    }
  }

  // 4. Scalar normalization of denominator
  const denConst = polyConstValue(den);
  if (denConst) {
    return { num: polyScale(num, cDiv(C_ONE, denConst)), den: polyConst(C_ONE) };
  }

  // Normalize leading term of denominator to be positive real (or 1 if fractional/complex)
  const denSorted = sortedTerms(den);
  const lead = denSorted[0].coeff;
  if (cIsReal(lead, 1e-9)) {
    if (lead.re < 0) {
      num = polyNeg(num);
      den = polyNeg(den);
    }
    // If all coeffs in num & den are real, try scaling out common integer GCD or clearing small denominators
    const allTerms = [...num.values(), ...den.values()];
    if (allTerms.every((t) => cIsReal(t.coeff, 1e-9))) {
      // If denominator leading coeff is not an integer or has ugly decimals, normalize lead to 1
      const allInts = allTerms.every((t) => Math.abs(t.coeff.re - Math.round(t.coeff.re)) < 1e-7);
      if (allInts) {
        const gcdInt = (a: number, b: number): number => (b === 0 ? a : gcdInt(b, a % b));
        let g = 0;
        for (const t of allTerms) {
          g = gcdInt(g, Math.abs(Math.round(t.coeff.re)));
        }
        if (g > 1) {
          num = polyScale(num, c(1 / g, 0));
          den = polyScale(den, c(1 / g, 0));
        }
      } else {
        const invLead = cDiv(C_ONE, sortedTerms(den)[0].coeff);
        num = polyScale(num, invLead);
        den = polyScale(den, invLead);
      }
    }
  } else {
    const invLead = cDiv(C_ONE, lead);
    num = polyScale(num, invLead);
    den = polyScale(den, invLead);
  }

  return { num, den };
}

export function symZero(): SymRat {
  return { num: polyZero(), den: polyConst(C_ONE) };
}

export function symOne(): SymRat {
  return { num: polyConst(C_ONE), den: polyConst(C_ONE) };
}

export function symConst(z: Complex): SymRat {
  return { num: polyConst(z), den: polyConst(C_ONE) };
}

export function symVar(name: string): SymRat {
  return { num: polyVar(name), den: polyConst(C_ONE) };
}

export function symIsZero(a: SymRat): boolean {
  return polyIsZero(a.num);
}

export function symToComplex(a: SymRat): Complex | null {
  const n = polyConstValue(a.num);
  const d = polyConstValue(a.den);
  if (n && d && !cIsZero(d, SYM_EPS)) {
    return cleanComplex(cDiv(n, d));
  }
  return null;
}

export function symAdd(a: SymRat, b: SymRat): SymRat {
  if (symIsZero(a)) return b;
  if (symIsZero(b)) return a;
  const num = polyAdd(polyMul(a.num, b.den), polyMul(b.num, a.den));
  const den = polyMul(a.den, b.den);
  return normalizeSymRat(num, den);
}

export function symNeg(a: SymRat): SymRat {
  return { num: polyNeg(a.num), den: a.den };
}

export function symSub(a: SymRat, b: SymRat): SymRat {
  return symAdd(a, symNeg(b));
}

export function symMul(a: SymRat, b: SymRat): SymRat {
  if (symIsZero(a) || symIsZero(b)) return symZero();
  return normalizeSymRat(polyMul(a.num, b.num), polyMul(a.den, b.den));
}

export function symDiv(a: SymRat, b: SymRat): SymRat {
  if (symIsZero(b)) throw new Error('Dzielenie przez zero w wyrażeniu symbolicznym');
  if (symIsZero(a)) return symZero();
  return normalizeSymRat(polyMul(a.num, b.den), polyMul(a.den, b.num));
}

export function symParallel(a: SymRat, b: SymRat): SymRat {
  return symDiv(symMul(a, b), symAdd(a, b));
}

export function symPow(a: SymRat, exp: number): SymRat {
  if (!Number.isInteger(exp)) {
    const cv = symToComplex(a);
    if (cv) {
      throw new Error('Potęga niecałkowita dostępna tylko dla liczb');
    }
    throw new Error('Wyrażenia symboliczne obsługują wyłącznie potęgi całkowite');
  }
  if (exp === 0) return symOne();
  if (exp < 0) {
    if (symIsZero(a)) throw new Error('Dzielenie przez zero (0 do potęgi ujemnej)');
    return normalizeSymRat(polyPow(a.den, -exp), polyPow(a.num, -exp));
  }
  return normalizeSymRat(polyPow(a.num, exp), polyPow(a.den, exp));
}

export function symConj(a: SymRat): SymRat {
  return normalizeSymRat(polyConj(a.num), polyConj(a.den));
}

/* ============================================================================
 * LaTeX Formatting for Symbolic Polynomials & Rationals
 * ========================================================================== */

function formatRealCoeffLatex(x: number): string {
  const frac = snapFraction(x, 36, 1e-8);
  if (frac && frac.q > 1 && frac.q <= 20 && Math.abs(x - Math.round(x)) > 1e-7) {
    return `${frac.p < 0 ? '-' : ''}\\frac{${Math.abs(frac.p)}}{${frac.q}}`;
  }
  return fmtNum(x, 4);
}

function formatVarPowerLatex(name: string, exp: number): string {
  // Opaque function symbol like "sin(x)" stays intact
  const base = name.includes('(') ? name : identToLatex(name);
  if (exp === 1) return base;
  return `${base}^{${exp}}`;
}

function formatMonoLatex(vars: Record<string, number>): string {
  const entries = Object.entries(vars)
    .filter(([, e]) => e > 0)
    .sort(([a], [b]) => {
      // Put 's' or 'w'/'omega' last for nice engineering notation like R_1 L s
      const rank = (k: string) => (k === 's' ? 2 : k === 'w' || k === 'omega' ? 1 : 0);
      const ra = rank(a);
      const rb = rank(b);
      if (ra !== rb) return ra - rb;
      return a.localeCompare(b);
    });
  return entries.map(([k, e]) => formatVarPowerLatex(k, e)).join('\\,');
}

export function polyToLatex(p: SymPoly): string {
  if (p.size === 0) return '0';
  const terms = sortedTerms(p);
  const parts: string[] = [];

  for (let i = 0; i < terms.length; i++) {
    const t = terms[i];
    const mono = formatMonoLatex(t.vars);
    const hasMono = mono.length > 0;
    const z = cleanComplex(t.coeff);

    if (cIsReal(z, 1e-9)) {
      const val = z.re;
      const neg = val < 0;
      const absVal = Math.abs(val);
      let termStr = '';
      if (!hasMono) {
        termStr = formatRealCoeffLatex(absVal);
      } else if (Math.abs(absVal - 1) < 1e-9) {
        termStr = mono;
      } else {
        termStr = `${formatRealCoeffLatex(absVal)}\\,${mono}`;
      }
      if (i === 0) {
        parts.push(neg ? `-${termStr}` : termStr);
      } else {
        parts.push(neg ? ` - ${termStr}` : ` + ${termStr}`);
      }
    } else if (Math.abs(z.re) < 1e-9) {
      // Pure imaginary
      const im = z.im;
      const neg = im < 0;
      const absIm = Math.abs(im);
      const jPart = Math.abs(absIm - 1) < 1e-9 ? 'j' : `${formatRealCoeffLatex(absIm)}j`;
      const termStr = hasMono ? `${jPart}\\,${mono}` : jPart;
      if (i === 0) {
        parts.push(neg ? `-${termStr}` : termStr);
      } else {
        parts.push(neg ? ` - ${termStr}` : ` + ${termStr}`);
      }
    } else {
      // Full complex coefficient (a + bj)
      const cStr = fmtComplexRectLatex(z, true);
      const termStr = hasMono ? `\\left(${cStr}\\right)${mono}` : cStr;
      if (i === 0) {
        parts.push(termStr);
      } else {
        parts.push(` + ${termStr}`);
      }
    }
  }

  return parts.join('');
}

export function symToLatex(r: SymRat): string {
  const cv = symToComplex(r);
  if (cv) {
    if (cIsReal(cv, 1e-9)) {
      return formatRealCoeffLatex(cv.re);
    }
    return fmtComplexRectLatex(cv, true);
  }

  const denConst = polyConstValue(r.den);
  if (denConst && Math.abs(denConst.re - 1) < 1e-9 && Math.abs(denConst.im) < 1e-9) {
    return polyToLatex(r.num);
  }

  return `\\frac{${polyToLatex(r.num)}}{${polyToLatex(r.den)}}`;
}

/* ============================================================================
 * Unified Numeric & Symbolic Matrix Algebra
 * ========================================================================== */

export type SymMatrix = SymRat[][];

export function complexMatToSym(rows: Complex[][]): SymMatrix {
  return rows.map((r) => r.map((z) => symConst(z)));
}

export function symMatToComplex(rows: SymMatrix): Complex[][] | null {
  const out: Complex[][] = [];
  for (const r of rows) {
    const rowC: Complex[] = [];
    for (const cell of r) {
      const cv = symToComplex(cell);
      if (!cv) return null;
      rowC.push(cv);
    }
    out.push(rowC);
  }
  return out;
}

export function symMatToLatex(rows: SymMatrix): string {
  const body = rows.map((r) => r.map((cell) => symToLatex(cell)).join(' & ')).join(' \\\\ ');
  return `\\begin{bmatrix} ${body} \\end{bmatrix}`;
}

export function complexMatToLatex(rows: Complex[][]): string {
  const body = rows.map((r) => r.map((z) => fmtComplexRectLatex(z, true)).join(' & ')).join(' \\\\ ');
  return `\\begin{bmatrix} ${body} \\end{bmatrix}`;
}

export function matDims(M: unknown[][]): { rows: number; cols: number } {
  const rows = M.length;
  const cols = rows > 0 ? M[0].length : 0;
  if (rows === 0 || cols === 0 || M.some((r) => r.length !== cols)) {
    throw new Error('Nieprawidłowe wymiary macierzy (wiersze muszą mieć równą długość)');
  }
  return { rows, cols };
}

export function symMatAdd(A: SymMatrix, B: SymMatrix, sign: 1 | -1 = 1): SymMatrix {
  const dA = matDims(A);
  const dB = matDims(B);
  if (dA.rows !== dB.rows || dA.cols !== dB.cols) {
    throw new Error(`Niezgodne wymiary macierzy: ${dA.rows}×${dA.cols} i ${dB.rows}×${dB.cols}`);
  }
  return A.map((row, i) =>
    row.map((el, j) => (sign === 1 ? symAdd(el, B[i][j]) : symSub(el, B[i][j])))
  );
}

export function symMatScale(A: SymMatrix, s: SymRat): SymMatrix {
  return A.map((row) => row.map((el) => symMul(el, s)));
}

export function symMatDivScalar(A: SymMatrix, s: SymRat): SymMatrix {
  if (symIsZero(s)) throw new Error('Dzielenie macierzy przez zero');
  return A.map((row) => row.map((el) => symDiv(el, s)));
}

export function symMatMul(A: SymMatrix, B: SymMatrix): SymMatrix {
  const dA = matDims(A);
  const dB = matDims(B);
  if (dA.cols !== dB.rows) {
    throw new Error(`Nie można pomnożyć macierzy ${dA.rows}×${dA.cols} i ${dB.rows}×${dB.cols}`);
  }
  return Array.from({ length: dA.rows }, (_, i) =>
    Array.from({ length: dB.cols }, (_, j) => {
      let acc = symZero();
      for (let k = 0; k < dA.cols; k++) {
        acc = symAdd(acc, symMul(A[i][k], B[k][j]));
      }
      return acc;
    })
  );
}

export function symMatTranspose(A: SymMatrix): SymMatrix {
  const { rows, cols } = matDims(A);
  return Array.from({ length: cols }, (_, j) => Array.from({ length: rows }, (_, i) => A[i][j]));
}

export function symMatConjTranspose(A: SymMatrix): SymMatrix {
  const { rows, cols } = matDims(A);
  return Array.from({ length: cols }, (_, j) => Array.from({ length: rows }, (_, i) => symConj(A[i][j])));
}

export function symMatTrace(A: SymMatrix): SymRat {
  const { rows, cols } = matDims(A);
  if (rows !== cols) throw new Error('Ślad tr(A) jest zdefiniowany tylko dla macierzy kwadratowej');
  let acc = symZero();
  for (let i = 0; i < rows; i++) acc = symAdd(acc, A[i][i]);
  return acc;
}

export function symMatEye(n: number): SymMatrix {
  if (!Number.isInteger(n) || n < 1 || n > 16) {
    throw new Error('Rozmiar macierzy jednostkowej musi być liczbą całkowitą od 1 do 16');
  }
  return Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => (i === j ? symOne() : symZero()))
  );
}

export function symMatFill(rows: number, cols: number, val: SymRat): SymMatrix {
  if (!Number.isInteger(rows) || !Number.isInteger(cols) || rows < 1 || cols < 1 || rows > 16 || cols > 16) {
    throw new Error('Wymiary macierzy muszą być liczbami całkowitymi od 1 do 16');
  }
  return Array.from({ length: rows }, () => Array.from({ length: cols }, () => val));
}

export function symMatDiag(vals: SymRat[]): SymMatrix {
  const n = vals.length;
  if (n === 0) throw new Error('diag(...) wymaga co najmniej jednego elementu');
  return Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => (i === j ? vals[i] : symZero()))
  );
}

/**
 * Exact determinant for numeric or symbolic matrices.
 * Uses Gaussian elimination for purely numeric matrices (fast for any n),
 * and memoized Laplace cofactor expansion for symbolic matrices (exact, zero division).
 */
export function symMatDet(A: SymMatrix): SymRat {
  const { rows, cols } = matDims(A);
  if (rows !== cols) throw new Error('Wyznacznik det(A) wymaga macierzy kwadratowej');
  const n = rows;

  const numMat = symMatToComplex(A);
  if (numMat) {
    return symConst(complexMatDet(numMat));
  }

  if (n > 8) {
    throw new Error('Symboliczny wyznacznik obsługuje macierze do rozmiaru 8×8');
  }

  const memo = new Map<number, SymRat>();
  const detRec = (row: number, colMask: number): SymRat => {
    if (row === n) return symOne();
    const key = (row << 10) | colMask;
    const cached = memo.get(key);
    if (cached) return cached;

    let acc = symZero();
    let sign = 1;
    for (let cIdx = 0; cIdx < n; cIdx++) {
      if ((colMask & (1 << cIdx)) !== 0) continue;
      const entry = A[row][cIdx];
      if (!symIsZero(entry)) {
        const sub = detRec(row + 1, colMask | (1 << cIdx));
        const term = symMul(entry, sub);
        acc = sign === 1 ? symAdd(acc, term) : symSub(acc, term);
      }
      sign = -sign;
    }
    memo.set(key, acc);
    return acc;
  };

  return detRec(0, 0);
}

export function complexMatDet(A: Complex[][]): Complex {
  const n = A.length;
  if (n === 0) return C_ONE;
  if (n === 1) return A[0][0];
  if (n === 2) return cSub(cMul(A[0][0], A[1][1]), cMul(A[0][1], A[1][0]));

  const M = A.map((row) => row.map((v) => ({ ...v })));
  let sign = 1;
  let det = C_ONE;
  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxMag = cAbs(M[col][col]);
    for (let r = col + 1; r < n; r++) {
      const mag = cAbs(M[r][col]);
      if (mag > maxMag) {
        maxMag = mag;
        pivotRow = r;
      }
    }
    if (maxMag < 1e-13) return C_ZERO;
    if (pivotRow !== col) {
      [M[col], M[pivotRow]] = [M[pivotRow], M[col]];
      sign = -sign;
    }
    const pivot = M[col][col];
    det = cMul(det, pivot);
    for (let r = col + 1; r < n; r++) {
      const f = cDiv(M[r][col], pivot);
      if (cAbs(f) < 1e-15) continue;
      for (let k = col + 1; k < n; k++) {
        M[r][k] = cSub(M[r][k], cMul(f, M[col][k]));
      }
    }
  }
  return cleanComplex(sign < 0 ? cNeg(det) : det);
}

function minorSubmatrix(A: SymMatrix, skipRow: number, skipCol: number): SymMatrix {
  return A.filter((_, r) => r !== skipRow).map((row) => row.filter((_, cIdx) => cIdx !== skipCol));
}

export function symMatCofactor(A: SymMatrix): SymMatrix {
  const { rows, cols } = matDims(A);
  if (rows !== cols) throw new Error('Macierz dopełnień algebraicznych wymaga macierzy kwadratowej');
  const n = rows;
  if (n === 1) return [[symOne()]];
  return Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => {
      const minorDet = symMatDet(minorSubmatrix(A, i, j));
      return (i + j) % 2 === 0 ? minorDet : symNeg(minorDet);
    })
  );
}

export function symMatAdj(A: SymMatrix): SymMatrix {
  return symMatTranspose(symMatCofactor(A));
}

export function symMatInv(A: SymMatrix): SymMatrix {
  const { rows, cols } = matDims(A);
  if (rows !== cols) throw new Error('Macierz odwrotna inv(A) wymaga macierzy kwadratowej');
  const n = rows;

  const numMat = symMatToComplex(A);
  if (numMat) {
    const invCols: Complex[][] = [];
    for (let j = 0; j < n; j++) {
      const e = Array.from({ length: n }, (_, i) => (i === j ? C_ONE : C_ZERO));
      const sol = solveComplexLinearSystem(numMat, e);
      if (!sol.ok) throw new Error('Macierz osobliwa (det = 0 — nie istnieje macierz odwrotna)');
      invCols.push(sol.x);
    }
    const invRows: Complex[][] = Array.from({ length: n }, (_, i) =>
      Array.from({ length: n }, (_, j) => cleanComplex(invCols[j][i]))
    );
    return complexMatToSym(invRows);
  }

  const d = symMatDet(A);
  if (symIsZero(d)) {
    throw new Error('Macierz osobliwa (det = 0 — nie istnieje macierz odwrotna)');
  }
  const adj = symMatAdj(A);
  return adj.map((row) => row.map((cell) => symDiv(cell, d)));
}

export function symMatPow(A: SymMatrix, exp: number): SymMatrix {
  const { rows, cols } = matDims(A);
  if (rows !== cols) throw new Error('Potęgowanie macierzy wymaga macierzy kwadratowej');
  if (!Number.isInteger(exp)) throw new Error('Wykładnik potęgi macierzy musi być liczbą całkowitą');
  if (exp === 0) return symMatEye(rows);
  if (exp < 0) return symMatPow(symMatInv(A), -exp);
  if (exp > 30) throw new Error('Zbyt duży wykładnik potęgi macierzy (maks. 30)');

  let res = symMatEye(rows);
  let base = A;
  let e = exp;
  while (e > 0) {
    if (e & 1) res = symMatMul(res, base);
    e >>= 1;
    if (e > 0) base = symMatMul(base, base);
  }
  return res;
}

export interface CramerResult {
  det: SymRat;
  colDets: SymRat[];
  x: SymRat[];
}

export function symMatCramer(A: SymMatrix, bMat: SymMatrix): CramerResult {
  const dA = matDims(A);
  const dB = matDims(bMat);
  if (dA.rows !== dA.cols) throw new Error('Metoda Cramera wymaga macierzy kwadratowej A');
  const n = dA.rows;
  let bVec: SymRat[];
  if (dB.cols === 1 && dB.rows === n) {
    bVec = bMat.map((r) => r[0]);
  } else if (dB.rows === 1 && dB.cols === n) {
    bVec = bMat[0].slice();
  } else {
    throw new Error(`Wektor wyrazów wolnych b musi mieć wymiar ${n}×1`);
  }

  const W = symMatDet(A);
  if (symIsZero(W)) {
    throw new Error('Wyznacznik główny W = 0 — układ nie jest układem Cramera');
  }

  const colDets: SymRat[] = [];
  const x: SymRat[] = [];
  for (let col = 0; col < n; col++) {
    const Ai: SymMatrix = A.map((row, r) => row.map((cell, cIdx) => (cIdx === col ? bVec[r] : cell)));
    const Wi = symMatDet(Ai);
    colDets.push(Wi);
    x.push(symDiv(Wi, W));
  }
  return { det: W, colDets, x };
}

export function symMatSolve(A: SymMatrix, bMat: SymMatrix): SymMatrix {
  const dA = matDims(A);
  const dB = matDims(bMat);
  if (dA.rows !== dA.cols) throw new Error('Macierz A musi być kwadratowa');
  const n = dA.rows;
  if (dB.rows !== n) throw new Error(`Liczba wierszy b (${dB.rows}) musi odpowiadać rozmiarowi A (${n})`);

  const numA = symMatToComplex(A);
  const numB = symMatToComplex(bMat);
  if (numA && numB) {
    const cols: Complex[][] = [];
    for (let j = 0; j < dB.cols; j++) {
      const bv = numB.map((r) => r[j]);
      const sol = solveComplexLinearSystem(numA, bv);
      if (!sol.ok) throw new Error(sol.error ?? 'Układ osobliwy');
      cols.push(sol.x);
    }
    const outRows: Complex[][] = Array.from({ length: n }, (_, i) =>
      Array.from({ length: dB.cols }, (_, j) => cleanComplex(cols[j][i]))
    );
    return complexMatToSym(outRows);
  }

  if (dB.cols === 1) {
    const cr = symMatCramer(A, bMat);
    return cr.x.map((v) => [v]);
  }
  return symMatMul(symMatInv(A), bMat);
}

/** Gauss-Jordan Reduced Row Echelon Form (numeric complex matrices) */
export function complexMatRref(A: Complex[][]): { rref: Complex[][]; rank: number } {
  const { rows, cols } = matDims(A);
  const M = A.map((r) => r.map((v) => ({ ...v })));
  let lead = 0;
  let rank = 0;

  for (let r = 0; r < rows && lead < cols; ) {
    let pivotRow = r;
    let maxMag = cAbs(M[r][lead]);
    for (let i = r + 1; i < rows; i++) {
      const mag = cAbs(M[i][lead]);
      if (mag > maxMag) {
        maxMag = mag;
        pivotRow = i;
      }
    }
    if (maxMag < 1e-11) {
      lead++;
      continue;
    }
    if (pivotRow !== r) {
      [M[r], M[pivotRow]] = [M[pivotRow], M[r]];
    }
    const pv = M[r][lead];
    for (let j = 0; j < cols; j++) {
      M[r][j] = cleanComplex(cDiv(M[r][j], pv));
    }
    for (let i = 0; i < rows; i++) {
      if (i === r) continue;
      const f = M[i][lead];
      if (cAbs(f) < 1e-13) continue;
      for (let j = 0; j < cols; j++) {
        M[i][j] = cleanComplex(cSub(M[i][j], cMul(f, M[r][j])));
      }
    }
    rank++;
    r++;
    lead++;
  }

  return { rref: M, rank };
}

export function symVecFlat(M: SymMatrix): SymRat[] {
  const { rows, cols } = matDims(M);
  if (rows === 1) return M[0].slice();
  if (cols === 1) return M.map((r) => r[0]);
  throw new Error('Oczekiwano wektora (macierzy 1×n lub n×1)');
}

export function symVecDot(u: SymMatrix, v: SymMatrix): SymRat {
  const a = symVecFlat(u);
  const b = symVecFlat(v);
  if (a.length !== b.length) throw new Error('Wektory muszą mieć tę samą długość');
  let acc = symZero();
  for (let i = 0; i < a.length; i++) acc = symAdd(acc, symMul(a[i], b[i]));
  return acc;
}

export function symVecCross(u: SymMatrix, v: SymMatrix): SymMatrix {
  const a = symVecFlat(u);
  const b = symVecFlat(v);
  if (a.length !== 3 || b.length !== 3) throw new Error('Iloczyn wektorowy cross(u, v) wymaga wektorów 3D');
  return [
    [symSub(symMul(a[1], b[2]), symMul(a[2], b[1]))],
    [symSub(symMul(a[2], b[0]), symMul(a[0], b[2]))],
    [symSub(symMul(a[0], b[1]), symMul(a[1], b[0]))],
  ];
}

/* ============================================================================
 * Symbolic Substitution, Differentiation, and Univariate s-Domain Bridges
 * ========================================================================== */

export function symVars(r: SymRat): Set<string> {
  return new Set([...polyVars(r.num), ...polyVars(r.den)]);
}

function evalPolyWithSubs(p: SymPoly, bindings: Record<string, SymRat>): SymRat {
  let acc = symZero();
  for (const term of p.values()) {
    let termVal = symConst(term.coeff);
    for (const [vName, exp] of Object.entries(term.vars)) {
      if (exp <= 0) continue;
      const rep = vName in bindings ? bindings[vName] : symVar(vName);
      termVal = symMul(termVal, symPow(rep, exp));
    }
    acc = symAdd(acc, termVal);
  }
  return acc;
}

export function symSubs(r: SymRat, bindings: Record<string, SymRat>): SymRat {
  if (Object.keys(bindings).length === 0) return r;
  const numVal = evalPolyWithSubs(r.num, bindings);
  const denVal = evalPolyWithSubs(r.den, bindings);
  return symDiv(numVal, denVal);
}

export function symMatSubs(M: SymMatrix, bindings: Record<string, SymRat>): SymMatrix {
  if (Object.keys(bindings).length === 0) return M;
  return M.map((row) => row.map((cell) => symSubs(cell, bindings)));
}

export function polyDiff(p: SymPoly, varName: string): SymPoly {
  const out = new Map<string, SymTerm>();
  for (const term of p.values()) {
    const exp = term.vars[varName] ?? 0;
    if (exp <= 0) continue;
    const nextVars = cloneVars(term.vars);
    if (exp === 1) delete nextVars[varName];
    else nextVars[varName] = exp - 1;
    const nextCoeff = cleanComplex(cMul(term.coeff, c(exp, 0)));
    if (cIsZero(nextCoeff, SYM_EPS)) continue;
    const key = monoKey(nextVars);
    const existing = out.get(key);
    if (existing) {
      const sum = cleanComplex(cAdd(existing.coeff, nextCoeff));
      if (cIsZero(sum, SYM_EPS)) out.delete(key);
      else existing.coeff = sum;
    } else {
      out.set(key, { coeff: nextCoeff, vars: nextVars });
    }
  }
  return out;
}

export function symDiff(r: SymRat, varName: string): SymRat {
  const dNum = polyDiff(r.num, varName);
  const dDen = polyDiff(r.den, varName);
  if (polyIsZero(dDen)) {
    return normalizeSymRat(dNum, r.den);
  }
  const top = polySub(polyMul(dNum, r.den), polyMul(r.num, dDen));
  const bot = polyMul(r.den, r.den);
  return normalizeSymRat(top, bot);
}

/**
 * Convert a univariate real-coefficient SymRat in `varName` (e.g. 's')
 * to ascending-power FloatPoly arrays { num, den }.
 */
export function symToUnivariateFloat(
  r: SymRat,
  varName = 's'
): { num: number[]; den: number[] } | null {
  const vars = symVars(r);
  for (const v of vars) {
    if (v !== varName) return null;
  }
  const toRealUni = (p: SymPoly): number[] | null => {
    const uni = polyToUnivariate(p, varName);
    const out: number[] = [];
    for (const z of uni) {
      if (!cIsReal(z, 1e-7)) return null;
      out.push(z.re);
    }
    while (out.length > 0 && Math.abs(out[out.length - 1]) < 1e-11) out.pop();
    return out;
  };
  const num = toRealUni(r.num);
  const den = toRealUni(r.den);
  if (!num || !den || den.length === 0) return null;
  return { num, den };
}

/**
 * Evaluate a univariate SymRat in `varName` at a complex point `z` (e.g. s = j*w).
 */
export function symEvalAtComplex(r: SymRat, varName: string, z: Complex): Complex | null {
  const vars = symVars(r);
  for (const v of vars) {
    if (v !== varName) return null;
  }
  const evalP = (p: SymPoly): Complex => {
    let acc = C_ZERO;
    for (const term of p.values()) {
      const exp = term.vars[varName] ?? 0;
      let pow = C_ONE;
      for (let i = 0; i < exp; i++) pow = cMul(pow, z);
      acc = cAdd(acc, cMul(term.coeff, pow));
    }
    return acc;
  };
  const numV = evalP(r.num);
  const denV = evalP(r.den);
  if (cIsZero(denV, 1e-13)) return null;
  return cDiv(numV, denV);
}
