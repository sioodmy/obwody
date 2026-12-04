import {
  Complex,
  c,
  cAdd,
  cSub,
  cMul,
  cDiv,
  cAbs,
  fmtNum,
  snapFraction,
  solveRealLinearSystem,
} from './complex';
import type { LaplaceTerm, PoleZero } from '../types/analysis';

/* ============================================================================
 * 1. Exact BigInt Rational Arithmetic (BigRat)
 * ========================================================================== */

export interface BigRat {
  n: bigint;
  d: bigint;
}

export function bigAbs(a: bigint): bigint {
  return a < 0n ? -a : a;
}

export function bigGcd(a: bigint, b: bigint): bigint {
  let x = bigAbs(a);
  let y = bigAbs(b);
  while (y !== 0n) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x;
}

export function bigLcm(a: bigint, b: bigint): bigint {
  if (a === 0n || b === 0n) return 0n;
  return bigAbs((a / bigGcd(a, b)) * b);
}

export function rat(n: bigint, d: bigint = 1n): BigRat {
  if (d === 0n) throw new Error('Division by zero in BigRat');
  if (n === 0n) return { n: 0n, d: 1n };
  const sign = d < 0n ? -1n : 1n;
  const g = bigGcd(n, d);
  return { n: (sign * n) / g, d: (sign * d) / g };
}

export function ratAdd(a: BigRat, b: BigRat): BigRat {
  return rat(a.n * b.d + b.n * a.d, a.d * b.d);
}

export function ratSub(a: BigRat, b: BigRat): BigRat {
  return rat(a.n * b.d - b.n * a.d, a.d * b.d);
}

export function ratMul(a: BigRat, b: BigRat): BigRat {
  return rat(a.n * b.n, a.d * b.d);
}

export function ratDiv(a: BigRat, b: BigRat): BigRat {
  return rat(a.n * b.d, a.d * b.n);
}

export function ratToFloat(a: BigRat): number {
  if (a.n === 0n) return 0;
  // Safe conversion even for huge BigInts
  const sN = a.n.toString();
  const sD = a.d.toString();
  if (sN.length < 250 && sD.length < 250) {
    return Number(a.n) / Number(a.d);
  }
  const shift = Math.max(sN.length, sD.length) - 18;
  const scale = 10n ** BigInt(Math.max(0, shift));
  return Number(a.n / scale) / Number(a.d / scale);
}

/**
 * Convert a JS float into an exact BigRat via continued fractions.
 * Clean decimals (0.25, 10.61e-3, 1/3, 2/3) snap exactly.
 */
export function floatToBigRat(x: number, maxDen = 1_000_000): BigRat {
  if (!Number.isFinite(x) || Math.abs(x) < 1e-15) return { n: 0n, d: 1n };
  const sign = x < 0 ? -1n : 1n;
  const ax = Math.abs(x);

  // Check exact integer
  if (Number.isInteger(ax) && ax < 1e15) {
    return { n: sign * BigInt(Math.round(ax)), d: 1n };
  }

  // Continued fraction convergents
  let h1 = 1n, h2 = 0n, k1 = 0n, k2 = 1n;
  let b = ax;
  const maxD = BigInt(maxDen);
  let bestN = BigInt(Math.round(ax));
  let bestD = 1n;
  let bestErr = Math.abs(ax - Number(bestN));

  for (let i = 0; i < 30; i++) {
    const a = BigInt(Math.floor(b));
    const h = a * h1 + h2;
    const k = a * k1 + k2;
    if (k > maxD) break;
    const approx = Number(h) / Number(k);
    const err = Math.abs(ax - approx);
    if (err < bestErr) {
      bestErr = err;
      bestN = h;
      bestD = k;
    }
    if (err <= 1e-12 * Math.max(1, ax)) {
      return rat(sign * h, k);
    }
    h2 = h1; h1 = h;
    k2 = k1; k1 = k;
    const frac = b - Number(a);
    if (frac < 1e-13) break;
    b = 1 / frac;
  }

  // Fallback: decimal scaling for tiny engineering values like 10e-6 (10 uF) or 0.2653e-6
  if (bestErr > 1e-7 * ax) {
    const expStr = ax.toExponential(8);
    const [mant, expPart] = expStr.split('e');
    const exp = parseInt(expPart, 10);
    const digits = mant.replace('.', '').replace(/0+$/, '');
    const fracLen = digits.length - 1;
    const netExp = exp - fracLen;
    const nBig = BigInt(digits);
    if (netExp >= 0) {
      return rat(sign * nBig * (10n ** BigInt(netExp)), 1n);
    } else {
      return rat(sign * nBig, 10n ** BigInt(-netExp));
    }
  }

  return rat(sign * bestN, bestD);
}

/* ============================================================================
 * 2. Exact Integer Polynomials Z[s] & Fraction-Free Bareiss Solver
 * ========================================================================== */

/** Polynomial in s over Z: coeffs[k] = coeff of s^k. Empty array = 0. */
export type IntPoly = bigint[];

export function ipTrim(p: IntPoly): IntPoly {
  let end = p.length;
  while (end > 0 && p[end - 1] === 0n) end--;
  return end === p.length ? p : p.slice(0, end);
}

export function ipIsZero(p: IntPoly): boolean {
  return ipTrim(p).length === 0;
}

export function ipDeg(p: IntPoly): number {
  const t = ipTrim(p);
  return t.length - 1;
}

export function ipConst(c0: bigint): IntPoly {
  return c0 === 0n ? [] : [c0];
}

export function ipAdd(a: IntPoly, b: IntPoly): IntPoly {
  const n = Math.max(a.length, b.length);
  const res: bigint[] = new Array(n);
  for (let i = 0; i < n; i++) {
    res[i] = (a[i] ?? 0n) + (b[i] ?? 0n);
  }
  return ipTrim(res);
}

export function ipSub(a: IntPoly, b: IntPoly): IntPoly {
  const n = Math.max(a.length, b.length);
  const res: bigint[] = new Array(n);
  for (let i = 0; i < n; i++) {
    res[i] = (a[i] ?? 0n) - (b[i] ?? 0n);
  }
  return ipTrim(res);
}

export function ipNeg(a: IntPoly): IntPoly {
  return a.map((v) => -v);
}

export function ipScale(a: IntPoly, k: bigint): IntPoly {
  if (k === 0n || a.length === 0) return [];
  return ipTrim(a.map((v) => v * k));
}

export function ipMul(a: IntPoly, b: IntPoly): IntPoly {
  const ta = ipTrim(a);
  const tb = ipTrim(b);
  if (ta.length === 0 || tb.length === 0) return [];
  const res: bigint[] = new Array(ta.length + tb.length - 1).fill(0n);
  for (let i = 0; i < ta.length; i++) {
    if (ta[i] === 0n) continue;
    for (let j = 0; j < tb.length; j++) {
      res[i + j] += ta[i] * tb[j];
    }
  }
  return ipTrim(res);
}

/** Exact division in Z[s] when b divides a exactly */
export function ipDivExact(a: IntPoly, b: IntPoly): IntPoly {
  const ta = ipTrim(a);
  const tb = ipTrim(b);
  if (tb.length === 0) throw new Error('Polynomial division by zero');
  if (ta.length === 0) return [];
  const degA = ta.length - 1;
  const degB = tb.length - 1;
  if (degA < degB) throw new Error('ipDivExact: deg(a) < deg(b)');
  const rem = ta.slice();
  const q: bigint[] = new Array(degA - degB + 1).fill(0n);
  const lcB = tb[degB];
  for (let i = degA; i >= degB; i--) {
    const cVal = rem[i];
    if (cVal === 0n) continue;
    const qi = cVal / lcB;
    q[i - degB] = qi;
    for (let j = 0; j <= degB; j++) {
      rem[i - degB + j] -= qi * tb[j];
    }
  }
  return ipTrim(q);
}

export function ipContent(p: IntPoly): bigint {
  const t = ipTrim(p);
  if (t.length === 0) return 0n;
  let g = 0n;
  for (const v of t) {
    g = bigGcd(g, v);
    if (g === 1n) break;
  }
  return g;
}

export function ipPrimitive(p: IntPoly): IntPoly {
  const t = ipTrim(p);
  if (t.length === 0) return [];
  const g = ipContent(t);
  const sign = t[t.length - 1] < 0n ? -1n : 1n;
  const div = g * sign;
  return t.map((v) => v / div);
}

export function ipPseudoRem(a: IntPoly, b: IntPoly): IntPoly {
  let r = ipTrim(a).slice();
  const tb = ipTrim(b);
  const degB = tb.length - 1;
  if (degB < 0) throw new Error('ipPseudoRem by zero');
  const lcB = tb[degB];
  while (r.length - 1 >= degB) {
    const degR = r.length - 1;
    const lcR = r[degR];
    const shift = degR - degB;
    const g = bigGcd(lcR, lcB);
    const multR = lcB / g;
    const multB = lcR / g;
    for (let i = 0; i < r.length; i++) r[i] *= multR;
    for (let j = 0; j <= degB; j++) {
      r[shift + j] -= multB * tb[j];
    }
    r = ipTrim(r);
  }
  return r;
}

export function ipGcd(a: IntPoly, b: IntPoly): IntPoly {
  let u = ipTrim(a);
  let v = ipTrim(b);
  if (u.length === 0) return ipPrimitive(v);
  if (v.length === 0) return ipPrimitive(u);
  const cu = ipContent(u);
  const cv = ipContent(v);
  const cg = bigGcd(cu, cv);
  u = ipPrimitive(u);
  v = ipPrimitive(v);
  if (u.length < v.length) {
    [u, v] = [v, u];
  }
  while (v.length > 0) {
    const r = ipPseudoRem(u, v);
    u = v;
    v = r.length > 0 ? ipPrimitive(r) : [];
  }
  return ipScale(ipPrimitive(u), cg);
}

export function ipDeriv(p: IntPoly): IntPoly {
  const t = ipTrim(p);
  if (t.length <= 1) return [];
  const res: bigint[] = new Array(t.length - 1);
  for (let i = 1; i < t.length; i++) {
    res[i - 1] = t[i] * BigInt(i);
  }
  return ipTrim(res);
}

/**
 * Reduce fraction num/den in Z[s] by exact GCD and make den have positive leading coefficient.
 */
export function ipReduceFrac(num: IntPoly, den: IntPoly): { num: IntPoly; den: IntPoly } {
  const tn = ipTrim(num);
  const td = ipTrim(den);
  if (td.length === 0) throw new Error('Zero denominator in rational function');
  if (tn.length === 0) return { num: [], den: [1n] };
  const g = ipGcd(tn, td);
  let rn = ipDivExact(tn, g);
  let rd = ipDivExact(td, g);
  if (rd[rd.length - 1] < 0n) {
    rn = ipNeg(rn);
    rd = ipNeg(rd);
  }
  return { num: rn, den: rd };
}

/**
 * Fraction-Free Gauss-Jordan Bareiss elimination over Z[s]
 * Solves A(s) * X(s) = B(s) where A is n x n and B is n x m (multiple RHS columns).
 * Returns exact reduced rational functions X[i][col] = num / den.
 */
export function solveIntPolySystemBareiss(
  A: IntPoly[][],
  B: IntPoly[][]
): { ok: boolean; solutions?: Array<Array<{ num: IntPoly; den: IntPoly }>>; det?: IntPoly; error?: string } {
  const n = A.length;
  const m = B[0]?.length ?? 0;
  if (n === 0) return { ok: true, solutions: [], det: [1n] };

  const M: IntPoly[][] = A.map((row) => row.map((p) => ipTrim(p)));
  const R: IntPoly[][] = B.map((row) => row.map((p) => ipTrim(p)));

  let prevPivot: IntPoly = [1n];

  for (let k = 0; k < n; k++) {
    // Pick nonzero pivot with minimal polynomial degree (keeps degree growth tiny!)
    let pivotRow = -1;
    let bestDeg = Infinity;
    for (let i = k; i < n; i++) {
      if (!ipIsZero(M[i][k])) {
        const d = ipDeg(M[i][k]);
        if (d < bestDeg) {
          bestDeg = d;
          pivotRow = i;
        }
      }
    }
    if (pivotRow === -1) {
      return { ok: false, error: 'Osobliwa macierz operatorowa A(s) — układ nie ma jednoznacznego rozwiązania.' };
    }
    if (pivotRow !== k) {
      [M[k], M[pivotRow]] = [M[pivotRow], M[k]];
      [R[k], R[pivotRow]] = [R[pivotRow], R[k]];
    }

    const piv = M[k][k];

    for (let i = 0; i < n; i++) {
      if (i === k) continue;
      const mik = M[i][k];
      for (let j = k + 1; j < n; j++) {
        const num = ipSub(ipMul(piv, M[i][j]), ipMul(mik, M[k][j]));
        M[i][j] = ipIsZero(num) ? [] : ipDivExact(num, prevPivot);
      }
      for (let cIdx = 0; cIdx < m; cIdx++) {
        const num = ipSub(ipMul(piv, R[i][cIdx]), ipMul(mik, R[k][cIdx]));
        R[i][cIdx] = ipIsZero(num) ? [] : ipDivExact(num, prevPivot);
      }
      M[i][k] = [];
      if (i < k) {
        // Diagonal entries i < k scale cleanly to piv
        M[i][i] = piv;
      }
    }

    prevPivot = piv;
  }

  const det = prevPivot;
  if (ipIsZero(det)) {
    return { ok: false, error: 'Wyznacznik macierzy operatorowej det(A(s)) = 0.' };
  }

  const solutions: Array<Array<{ num: IntPoly; den: IntPoly }>> = [];
  for (let i = 0; i < n; i++) {
    const rowSol: Array<{ num: IntPoly; den: IntPoly }> = [];
    for (let cIdx = 0; cIdx < m; cIdx++) {
      rowSol.push(ipReduceFrac(R[i][cIdx], det));
    }
    solutions.push(rowSol);
  }

  return { ok: true, solutions, det };
}

/**
 * Exact Yun's Square-Free Factorization in Z[s]:
 * Primitive polynomial D(s) = prod_m (F_m(s))^m where each F_m is square-free.
 */
export function ipSquareFreeFactorize(p: IntPoly): Array<{ poly: IntPoly; multiplicity: number }> {
  const f = ipPrimitive(p);
  if (ipDeg(f) <= 0) return [];
  const df = ipDeriv(f);
  const g = ipGcd(f, df);
  if (ipDeg(g) === 0) {
    return [{ poly: f, multiplicity: 1 }];
  }

  const factors: Array<{ poly: IntPoly; multiplicity: number }> = [];
  let cPoly = g;
  let w = ipDivExact(f, g);
  let i = 1;
  while (ipDeg(w) > 0) {
    const y = ipGcd(w, cPoly);
    const z = ipDivExact(w, y);
    if (ipDeg(z) > 0) {
      factors.push({ poly: ipPrimitive(z), multiplicity: i });
    }
    w = y;
    cPoly = ipDivExact(cPoly, y);
    i++;
  }
  return factors;
}

/**
 * Convert IntPoly to FloatPoly (normalized so leading coeff of denominator = 1 when paired)
 */
export function ipToFloatPoly(p: IntPoly): number[] {
  const t = ipTrim(p);
  if (t.length === 0) return [];
  // Scale down if coefficients are huge BigInts so float doesn't overflow
  let maxLen = 0;
  for (const v of t) {
    const len = bigAbs(v).toString().length;
    if (len > maxLen) maxLen = len;
  }
  if (maxLen < 250) {
    return t.map((v) => Number(v));
  }
  const shift = maxLen - 18;
  const scale = 10n ** BigInt(shift);
  return t.map((v) => Number(v / scale));
}

/* ============================================================================
 * 3. Float Polynomials, Root Finding (Aberth-Ehrlich) & Inverse Laplace PFE
 * ========================================================================== */

export type FloatPoly = number[];

export function fpTrim(p: FloatPoly, tol = 1e-11): FloatPoly {
  const maxC = p.reduce((acc, v) => Math.max(acc, Math.abs(v)), 0);
  const eps = tol * Math.max(1, maxC);
  const cleaned = p.map((v) => (Math.abs(v) <= eps ? 0 : v));
  let end = cleaned.length;
  while (end > 0 && cleaned[end - 1] === 0) end--;
  return cleaned.slice(0, end);
}

export function fpDeg(p: FloatPoly): number {
  return fpTrim(p).length - 1;
}

export function fpAdd(a: FloatPoly, b: FloatPoly): FloatPoly {
  const n = Math.max(a.length, b.length);
  const out = new Array<number>(n).fill(0);
  for (let i = 0; i < n; i++) out[i] = (a[i] ?? 0) + (b[i] ?? 0);
  return fpTrim(out);
}

export function fpSub(a: FloatPoly, b: FloatPoly): FloatPoly {
  const n = Math.max(a.length, b.length);
  const out = new Array<number>(n).fill(0);
  for (let i = 0; i < n; i++) out[i] = (a[i] ?? 0) - (b[i] ?? 0);
  return fpTrim(out);
}

export function fpMul(a: FloatPoly, b: FloatPoly): FloatPoly {
  const ta = fpTrim(a);
  const tb = fpTrim(b);
  if (ta.length === 0 || tb.length === 0) return [];
  const out = new Array<number>(ta.length + tb.length - 1).fill(0);
  for (let i = 0; i < ta.length; i++) {
    for (let j = 0; j < tb.length; j++) {
      out[i + j] += ta[i] * tb[j];
    }
  }
  return fpTrim(out);
}

export function fpScale(a: FloatPoly, s: number): FloatPoly {
  if (Math.abs(s) < 1e-15) return [];
  return fpTrim(a.map((v) => v * s));
}

export function fpDivRem(a: FloatPoly, b: FloatPoly): { q: FloatPoly; r: FloatPoly } {
  const ta = fpTrim(a);
  const tb = fpTrim(b);
  if (tb.length === 0) throw new Error('FloatPoly division by zero');
  const degB = tb.length - 1;
  const r = ta.slice();
  if (r.length - 1 < degB) return { q: [], r };
  const q = new Array<number>(r.length - degB).fill(0);
  const lcB = tb[degB];
  for (let i = r.length - 1; i >= degB; i--) {
    const coeff = r[i] / lcB;
    q[i - degB] = coeff;
    for (let j = 0; j <= degB; j++) {
      r[i - degB + j] -= coeff * tb[j];
    }
  }
  return { q: fpTrim(q), r: fpTrim(r) };
}

export function fpEvalComplex(p: FloatPoly, z: Complex): Complex {
  let acc = c(0, 0);
  for (let i = p.length - 1; i >= 0; i--) {
    acc = cAdd(cMul(acc, z), c(p[i], 0));
  }
  return acc;
}

export function fpDeriv(p: FloatPoly): FloatPoly {
  if (p.length <= 1) return [];
  const out = new Array<number>(p.length - 1);
  for (let i = 1; i < p.length; i++) out[i - 1] = p[i] * i;
  return fpTrim(out);
}

/**
 * Find all roots of a SQUARE-FREE real polynomial using exact formulas for deg <= 2
 * and Aberth-Ehrlich iteration for deg >= 3.
 */
export function findSimpleRoots(poly: FloatPoly): Complex[] {
  const p = fpTrim(poly);
  const deg = p.length - 1;
  if (deg <= 0) return [];
  const lc = p[deg];
  const monic = p.map((v) => v / lc);

  // Pull out zero root if present
  if (Math.abs(monic[0]) < 1e-12) {
    return [c(0, 0), ...findSimpleRoots(monic.slice(1))];
  }

  if (deg === 1) {
    return [c(-monic[0], 0)];
  }
  if (deg === 2) {
    // s^2 + b*s + c = 0
    const b = monic[1];
    const c0 = monic[0];
    const disc = b * b - 4 * c0;
    if (disc >= -1e-12) {
      const sd = Math.sqrt(Math.max(0, disc));
      return [c((-b + sd) / 2, 0), c((-b - sd) / 2, 0)];
    } else {
      const sd = Math.sqrt(-disc);
      return [c(-b / 2, sd / 2), c(-b / 2, -sd / 2)];
    }
  }

  // Aberth-Ehrlich method for degree >= 3
  const dp = fpDeriv(monic);
  // Cauchy upper bound on root magnitude
  let maxCoeff = 0;
  for (let i = 0; i < deg; i++) maxCoeff = Math.max(maxCoeff, Math.abs(monic[i]));
  const radius = 1 + maxCoeff;
  // Center at -a_{n-1} / n
  const center = -monic[deg - 1] / deg;

  const roots: Complex[] = [];
  for (let k = 0; k < deg; k++) {
    const angle = (2 * Math.PI * k) / deg + 0.1234567;
    roots.push(c(center + radius * 0.5 * Math.cos(angle), radius * 0.5 * Math.sin(angle)));
  }

  for (let iter = 0; iter < 150; iter++) {
    let maxStep = 0;
    for (let i = 0; i < deg; i++) {
      const zi = roots[i];
      const pVal = fpEvalComplex(monic, zi);
      if (cAbs(pVal) < 1e-14) continue;
      const dpVal = fpEvalComplex(dp, zi);
      const ratio = cDiv(pVal, dpVal);
      let sum = c(0, 0);
      for (let j = 0; j < deg; j++) {
        if (i === j) continue;
        const diff = cSub(zi, roots[j]);
        if (cAbs(diff) > 1e-15) {
          sum = cAdd(sum, cDiv(c(1, 0), diff));
        }
      }
      const denom = cSub(c(1, 0), cMul(ratio, sum));
      const w = cDiv(ratio, denom);
      if (Number.isFinite(w.re) && Number.isFinite(w.im)) {
        roots[i] = cSub(zi, w);
        maxStep = Math.max(maxStep, cAbs(w));
      }
    }
    if (maxStep < 1e-13) break;
  }

  return roots.map((z) => (Math.abs(z.im) < 1e-8 ? c(z.re, 0) : z));
}

export interface RootGroup {
  isComplex: boolean;
  alpha: number; // real part (or real root)
  beta: number;  // positive imaginary part (> 0 if isComplex, 0 if real)
  multiplicity: number;
}

/**
 * Factor a FloatPoly (or optional exact IntPoly) into exact root groups with multiplicities.
 */
export function factorDenominatorRoots(denFloat: FloatPoly, denExact?: IntPoly): RootGroup[] {
  const groups: RootGroup[] = [];

  if (denExact && ipDeg(denExact) > 0) {
    const sqf = ipSquareFreeFactorize(denExact);
    for (const { poly, multiplicity } of sqf) {
      const fp = ipToFloatPoly(poly);
      const simpleRoots = findSimpleRoots(fp);
      const used = new Array<boolean>(simpleRoots.length).fill(false);
      for (let i = 0; i < simpleRoots.length; i++) {
        if (used[i]) continue;
        const r = simpleRoots[i];
        if (Math.abs(r.im) < 1e-7) {
          used[i] = true;
          groups.push({ isComplex: false, alpha: snapNearInt(r.re), beta: 0, multiplicity });
        } else {
          // Find conjugate partner
          let partner = -1;
          let bestDist = Infinity;
          for (let j = i + 1; j < simpleRoots.length; j++) {
            if (used[j]) continue;
            const d = Math.hypot(simpleRoots[j].re - r.re, simpleRoots[j].im + r.im);
            if (d < bestDist) {
              bestDist = d;
              partner = j;
            }
          }
          used[i] = true;
          if (partner !== -1) used[partner] = true;
          groups.push({
            isComplex: true,
            alpha: snapNearInt(r.re),
            beta: snapNearInt(Math.abs(r.im)),
            multiplicity,
          });
        }
      }
    }
    return mergeCloseRootGroups(groups);
  }

  // Float-only path: first try rationalizing to exact IntPoly!
  const trimmed = fpTrim(denFloat);
  if (trimmed.length <= 1) return [];
  const lc = trimmed[trimmed.length - 1];
  const monic = trimmed.map((v) => v / lc);

  // Convert monic float poly to exact IntPoly via rational approximation
  const rats = monic.map((v) => floatToBigRat(v, 50_000));
  let allClose = true;
  for (let i = 0; i < monic.length; i++) {
    if (Math.abs(ratToFloat(rats[i]) - monic[i]) > 1e-7 * Math.max(1, Math.abs(monic[i]))) {
      allClose = false;
      break;
    }
  }
  if (allClose) {
    let commonDen = 1n;
    for (const r of rats) commonDen = bigLcm(commonDen, r.d);
    if (commonDen < 10n ** 18n) {
      const exactPoly = rats.map((r) => (r.n * commonDen) / r.d);
      return factorDenominatorRoots(monic, exactPoly);
    }
  }

  // Fallback float Aberth + clustering
  const rawRoots = findSimpleRoots(monic);
  const used = new Array<boolean>(rawRoots.length).fill(false);
  for (let i = 0; i < rawRoots.length; i++) {
    if (used[i]) continue;
    const r = rawRoots[i];
    if (Math.abs(r.im) < 1e-5) {
      let mult = 1;
      let sumRe = r.re;
      used[i] = true;
      for (let j = i + 1; j < rawRoots.length; j++) {
        if (!used[j] && Math.abs(rawRoots[j].im) < 1e-5 && Math.abs(rawRoots[j].re - r.re) < 1e-4) {
          used[j] = true;
          sumRe += rawRoots[j].re;
          mult++;
        }
      }
      groups.push({ isComplex: false, alpha: snapNearInt(sumRe / mult), beta: 0, multiplicity: mult });
    } else if (r.im > 0) {
      let mult = 0;
      let sumRe = 0;
      let sumIm = 0;
      for (let j = i; j < rawRoots.length; j++) {
        if (!used[j] && Math.hypot(rawRoots[j].re - r.re, rawRoots[j].im - r.im) < 1e-4) {
          used[j] = true;
          sumRe += rawRoots[j].re;
          sumIm += rawRoots[j].im;
          mult++;
          // Mark conjugate
          for (let k = 0; k < rawRoots.length; k++) {
            if (!used[k] && Math.hypot(rawRoots[k].re - r.re, rawRoots[k].im + r.im) < 1e-4) {
              used[k] = true;
              break;
            }
          }
        }
      }
      if (mult > 0) {
        groups.push({
          isComplex: true,
          alpha: snapNearInt(sumRe / mult),
          beta: snapNearInt(sumIm / mult),
          multiplicity: mult,
        });
      }
    }
  }
  return mergeCloseRootGroups(groups);
}

function snapNearInt(v: number): number {
  if (Math.abs(v) < 1e-9) return 0;
  const r = Math.round(v);
  if (Math.abs(v - r) < 1e-9) return r;
  return v;
}

function mergeCloseRootGroups(groups: RootGroup[]): RootGroup[] {
  const merged: RootGroup[] = [];
  for (const g of groups) {
    const existing = merged.find(
      (m) =>
        m.isComplex === g.isComplex &&
        Math.abs(m.alpha - g.alpha) < 1e-6 &&
        Math.abs(m.beta - g.beta) < 1e-6
    );
    if (existing) {
      existing.multiplicity += g.multiplicity;
    } else {
      merged.push({ ...g });
    }
  }
  // Sort deterministically: real poles first (0 first, then ascending |alpha|), then complex
  merged.sort((a, b) => {
    if (a.isComplex !== b.isComplex) return a.isComplex ? 1 : -1;
    if (Math.abs(a.alpha) !== Math.abs(b.alpha)) return Math.abs(a.alpha) - Math.abs(b.alpha);
    return a.beta - b.beta;
  });
  return merged;
}

/* ============================================================================
 * 4. Partial Fraction Expansion & Exact Inverse Laplace Transform
 * ========================================================================== */

export interface DelayedRationalTerm {
  delay: number; // tau >= 0 (from e^{-tau * s})
  num: FloatPoly;
  den: FloatPoly;
  exactNum?: IntPoly;
  exactDen?: IntPoly;
}

export interface InverseLaplaceResult {
  sDomainLatex: string;
  pfeLatex: string;
  timeDomainLatex: string;
  steadyStateLatex: string;
  transientLatex: string;
  hasImpulse: boolean;
  impulseLatex?: string;
  terms: LaplaceTerm[];
  poles: PoleZero[];
  zeros: PoleZero[];
  evalTime: (t: number) => number;
  evalSteady: (t: number) => number;
  evalTransient: (t: number) => number;
}

function factorial(n: number): number {
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
}

function polyPow(base: FloatPoly, exp: number): FloatPoly {
  let res: FloatPoly = [1];
  for (let i = 0; i < exp; i++) res = fpMul(res, base);
  return res;
}

export function formatPolyLatex(p: FloatPoly, variable = 's', preferFrac = false): string {
  const t = fpTrim(p, 1e-10);
  if (t.length === 0) return '0';
  const parts: string[] = [];
  for (let i = t.length - 1; i >= 0; i--) {
    const val = t[i];
    if (Math.abs(val) < 1e-10) continue;
    const neg = val < 0;
    const av = Math.abs(val);
    let coeffStr = '';
    if (preferFrac) {
      const f = snapFraction(av, 48, 1e-7);
      if (f && f.q > 1 && f.q <= 24) {
        coeffStr = `\\frac{${f.p}}{${f.q}}`;
      } else {
        coeffStr = fmtNum(av, 4);
      }
    } else {
      coeffStr = fmtNum(av, 4);
    }

    let term = '';
    if (i === 0) {
      term = coeffStr;
    } else {
      const vPart = i === 1 ? variable : `${variable}^{${i}}`;
      term = Math.abs(av - 1) < 1e-9 ? vPart : `${coeffStr}${vPart}`;
    }

    if (parts.length === 0) {
      parts.push(neg ? `-${term}` : term);
    } else {
      parts.push(neg ? ` - ${term}` : ` + ${term}`);
    }
  }
  return parts.join('') || '0';
}

export function formatRationalLatex(num: FloatPoly, den: FloatPoly, variable = 's'): string {
  const tn = fpTrim(num, 1e-10);
  const td = fpTrim(den, 1e-10);
  if (tn.length === 0) return '0';
  if (td.length === 0) return '\\infty';
  // Normalize so leading coeff of denominator is positive and clean
  const lcD = td[td.length - 1];
  let scale = 1 / lcD;
  // If dividing by lcD makes ugly decimals whereas original ints were clean, keep clean integers
  const allNiceInt =
    tn.every((v) => Math.abs(v - Math.round(v)) < 1e-7) &&
    td.every((v) => Math.abs(v - Math.round(v)) < 1e-7) &&
    Math.abs(lcD) <= 10000;
  if (allNiceInt) {
    scale = lcD < 0 ? -1 : 1;
  }
  const nScaled = fpScale(tn, scale);
  const dScaled = fpScale(td, scale);
  if (dScaled.length === 1) {
    return formatPolyLatex(fpScale(nScaled, 1 / dScaled[0]), variable, true);
  }
  return `\\frac{${formatPolyLatex(nScaled, variable)}}{${formatPolyLatex(dScaled, variable)}}`;
}

function fmtCoeffClean(val: number, allowFrac = true): string {
  const av = Math.abs(val);
  if (allowFrac) {
    const f = snapFraction(av, 60, 1e-7);
    if (f && f.q > 1 && f.q <= 24) {
      return `\\frac{${f.p}}{${f.q}}`;
    }
  }
  return fmtNum(av, 4);
}

/**
 * Invert a sum of delayed rational functions: F(s) = sum_k e^{-tau_k s} * N_k(s) / D_k(s)
 */
export function invertLaplaceSum(delayedTerms: DelayedRationalTerm[]): InverseLaplaceResult {
  const allTerms: LaplaceTerm[] = [];
  const sParts: string[] = [];
  const pfeParts: string[] = [];
  const impulseParts: string[] = [];
  const allPoles: PoleZero[] = [];
  const allZeros: PoleZero[] = [];

  for (const dt of delayedTerms) {
    const tau = Math.abs(dt.delay) < 1e-10 ? 0 : dt.delay;
    const tn = fpTrim(dt.num, 1e-10);
    const td = fpTrim(dt.den, 1e-10);
    if (tn.length === 0) continue;

    // Normalize denominator to monic
    const lcD = td[td.length - 1];
    const numMonic = fpScale(tn, 1 / lcD);
    const denMonic = fpScale(td, 1 / lcD);

    // Format s-domain term
    const ratTex = formatRationalLatex(tn, td, 's');
    const delayPrefix =
      tau === 0
        ? ''
        : Math.abs(tau - 1) < 1e-9
          ? 'e^{-s}\\cdot '
          : `e^{-${fmtNum(tau, 4)}s}\\cdot `;
    sParts.push(`${delayPrefix}${ratTex}`);

    // Collect poles & zeros (only from first/main term or deduplicated)
    const rootGroups = factorDenominatorRoots(denMonic, dt.exactDen);
    for (const rg of rootGroups) {
      if (rg.isComplex) {
        addUniquePZ(allPoles, { re: rg.alpha, im: rg.beta, multiplicity: rg.multiplicity });
        addUniquePZ(allPoles, { re: rg.alpha, im: -rg.beta, multiplicity: rg.multiplicity });
      } else {
        addUniquePZ(allPoles, { re: rg.alpha, im: 0, multiplicity: rg.multiplicity });
      }
    }
    const zeroGroups = factorDenominatorRoots(numMonic, dt.exactNum);
    for (const zg of zeroGroups) {
      if (zg.isComplex) {
        addUniquePZ(allZeros, { re: zg.alpha, im: zg.beta, multiplicity: zg.multiplicity });
        addUniquePZ(allZeros, { re: zg.alpha, im: -zg.beta, multiplicity: zg.multiplicity });
      } else {
        addUniquePZ(allZeros, { re: zg.alpha, im: 0, multiplicity: zg.multiplicity });
      }
    }

    // 1. Long division -> improper polynomial part Q(s) + strictly proper R(s)/D(s)
    const { q, r } = fpDivRem(numMonic, denMonic);
    const termPfePieces: string[] = [];

    for (let k = 0; k < q.length; k++) {
      if (Math.abs(q[k]) < 1e-10) continue;
      const sign = q[k] < 0 ? '-' : '';
      const cStr = fmtCoeffClean(q[k]);
      const sPow = k === 0 ? '' : k === 1 ? 's' : `s^{${k}}`;
      termPfePieces.push(`${sign}${Math.abs(Math.abs(q[k]) - 1) < 1e-9 && k > 0 ? '' : cStr}${sPow}`);
      const kind = k === 0 ? 'delta' : `delta_d${k}`;
      allTerms.push({
        delay: tau,
        coeff: q[k],
        kind,
        alpha: 0,
        beta: 0,
        power: k,
        isSteadyState: false,
      });
      const argTex = tau === 0 ? 't' : `t - ${fmtNum(tau, 4)}`;
      const deltaTex = k === 0 ? `\\delta(${argTex})` : `\\delta^{(${k})}(${argTex})`;
      const coeffTex = Math.abs(Math.abs(q[k]) - 1) < 1e-9 ? '' : fmtCoeffClean(q[k]);
      impulseParts.push(`${q[k] < 0 ? '-' : ''}${coeffTex}${deltaTex}`);
    }

    // 2. Partial fraction expansion for strictly proper R(s) / D(s)
    const degD = denMonic.length - 1;
    if (degD > 0 && r.length > 0) {
      interface BasisItem {
        group: RootGroup;
        power: number;
        part: 'real' | 'cos' | 'sin';
        polyMult: FloatPoly; // D(s) / basis_denom * basis_num
      }
      const basis: BasisItem[] = [];

      // Rebuild clean factor polynomials for each root group
      const groupBasePolys: FloatPoly[] = rootGroups.map((rg) =>
        rg.isComplex
          ? [rg.alpha * rg.alpha + rg.beta * rg.beta, -2 * rg.alpha, 1] // (s - alpha)^2 + beta^2
          : [-rg.alpha, 1] // (s - alpha)
      );

      for (let gi = 0; gi < rootGroups.length; gi++) {
        const rg = rootGroups[gi];
        // Product of all OTHER factors
        let otherProd: FloatPoly = [1];
        for (let gj = 0; gj < rootGroups.length; gj++) {
          if (gj === gi) continue;
          otherProd = fpMul(otherProd, polyPow(groupBasePolys[gj], rootGroups[gj].multiplicity));
        }

        for (let k = 1; k <= rg.multiplicity; k++) {
          const remFactor = polyPow(groupBasePolys[gi], rg.multiplicity - k);
          const common = fpMul(otherProd, remFactor);
          if (!rg.isComplex) {
            basis.push({ group: rg, power: k, part: 'real', polyMult: common });
          } else {
            // (s - alpha) / ((s-alpha)^2 + beta^2)^k
            basis.push({
              group: rg,
              power: k,
              part: 'cos',
              polyMult: fpMul(common, [-rg.alpha, 1]),
            });
            // beta / ((s-alpha)^2 + beta^2)^k
            basis.push({
              group: rg,
              power: k,
              part: 'sin',
              polyMult: fpScale(common, rg.beta),
            });
          }
        }
      }

      if (basis.length === degD) {
        const matA: number[][] = Array.from({ length: degD }, () => new Array(degD).fill(0));
        const vecB: number[] = new Array(degD).fill(0);
        for (let row = 0; row < degD; row++) {
          vecB[row] = r[row] ?? 0;
          for (let col = 0; col < degD; col++) {
            matA[row][col] = basis[col].polyMult[row] ?? 0;
          }
        }
        const sol = solveRealLinearSystem(matA, vecB);
        if (sol.ok) {
          for (let idx = 0; idx < basis.length; idx++) {
            const cVal = sol.x[idx];
            if (Math.abs(cVal) < 1e-9) continue;
            const b = basis[idx];
            const rg = b.group;
            const isSteady = rg.alpha >= -1e-6 && b.power === 1;

            if (b.part === 'real') {
              // PFE piece: cVal / (s - alpha)^k
              termPfePieces.push(formatRealPfePiece(cVal, rg.alpha, b.power));
              const factor = factorial(b.power - 1);
              allTerms.push({
                delay: tau,
                coeff: cVal / factor,
                kind: b.power === 1 ? 'exp' : 't_exp',
                alpha: rg.alpha,
                beta: 0,
                power: b.power - 1,
                isSteadyState: isSteady,
              });
            } else if (b.part === 'cos') {
              // cVal * (s - alpha) / ((s-alpha)^2 + beta^2)^k
              termPfePieces.push(formatComplexPfePiece(cVal, 0, rg.alpha, rg.beta, b.power));
              if (b.power === 1) {
                allTerms.push({
                  delay: tau,
                  coeff: cVal,
                  kind: 'exp_cos',
                  alpha: rg.alpha,
                  beta: rg.beta,
                  power: 0,
                  isSteadyState: isSteady,
                });
              } else if (b.power === 2) {
                // L^{-1}{ (s-a)/((s-a)^2+b^2)^2 } = (1/(2b)) * t * e^{at} * sin(bt)
                allTerms.push({
                  delay: tau,
                  coeff: cVal / (2 * rg.beta),
                  kind: 't_exp_sin',
                  alpha: rg.alpha,
                  beta: rg.beta,
                  power: 1,
                  isSteadyState: false,
                });
              } else {
                // General repeated complex pole k >= 3 via recursive identity
                const extra = expandRepeatedComplexCos(cVal, rg.alpha, rg.beta, b.power, tau);
                allTerms.push(...extra);
              }
            } else if (b.part === 'sin') {
              // cVal * beta / ((s-alpha)^2 + beta^2)^k
              termPfePieces.push(formatComplexPfePiece(0, cVal, rg.alpha, rg.beta, b.power));
              if (b.power === 1) {
                allTerms.push({
                  delay: tau,
                  coeff: cVal,
                  kind: 'exp_sin',
                  alpha: rg.alpha,
                  beta: rg.beta,
                  power: 0,
                  isSteadyState: isSteady,
                });
              } else if (b.power === 2) {
                // L^{-1}{ b / ((s-a)^2+b^2)^2 } = (1/(2b^2)) * e^{at} * (sin(bt) - b*t*cos(bt))
                allTerms.push({
                  delay: tau,
                  coeff: cVal / (2 * rg.beta * rg.beta),
                  kind: 'exp_sin',
                  alpha: rg.alpha,
                  beta: rg.beta,
                  power: 0,
                  isSteadyState: false,
                });
                allTerms.push({
                  delay: tau,
                  coeff: -cVal / (2 * rg.beta),
                  kind: 't_exp_cos',
                  alpha: rg.alpha,
                  beta: rg.beta,
                  power: 1,
                  isSteadyState: false,
                });
              } else {
                const extra = expandRepeatedComplexSin(cVal, rg.alpha, rg.beta, b.power, tau);
                allTerms.push(...extra);
              }
            }
          }
        }
      }
    }

    if (termPfePieces.length > 0) {
      const joined = joinSignedLatex(termPfePieces);
      pfeParts.push(tau === 0 ? joined : `${delayPrefix}\\left(${joined}\\right)`);
    }
  }

  const mergedTerms = coalesceLaplaceTerms(allTerms);
  const steadyTerms = mergedTerms.filter((t) => t.isSteadyState);
  const transientTerms = mergedTerms.filter((t) => !t.isSteadyState);

  const timeDomainLatex = formatLaplaceTermsLatex(mergedTerms);
  const steadyStateLatex = formatLaplaceTermsLatex(steadyTerms);
  const transientLatex = formatLaplaceTermsLatex(transientTerms);

  return {
    sDomainLatex: joinSignedLatex(sParts) || '0',
    pfeLatex: joinSignedLatex(pfeParts) || '0',
    timeDomainLatex,
    steadyStateLatex,
    transientLatex,
    hasImpulse: impulseParts.length > 0,
    impulseLatex: impulseParts.length > 0 ? joinSignedLatex(impulseParts) : undefined,
    terms: mergedTerms,
    poles: allPoles,
    zeros: allZeros,
    evalTime: (t) => evaluateLaplaceTerms(mergedTerms, t),
    evalSteady: (t) => evaluateLaplaceTerms(steadyTerms, t),
    evalTransient: (t) => evaluateLaplaceTerms(transientTerms, t),
  };
}

function addUniquePZ(list: PoleZero[], pz: PoleZero): void {
  const found = list.find((p) => Math.abs(p.re - pz.re) < 1e-6 && Math.abs(p.im - pz.im) < 1e-6);
  if (found) {
    found.multiplicity = Math.max(found.multiplicity, pz.multiplicity);
  } else {
    list.push(pz);
  }
}

function expandRepeatedComplexCos(
  coeff: number,
  alpha: number,
  beta: number,
  k: number,
  delay: number
): LaplaceTerm[] {
  // Using complex residue: (s-a)/((s-a)^2+b^2)^k = 0.5 * (1/(s-p)^k + 1/(s-p*)^k) * ... approximated cleanly for k=3
  // Specifically for k=3: L^{-1}{(s-a)/((s-a)^2+b^2)^3} = e^{at}/(8b^3) * (b t sin(bt) - b^2 t^2 cos(bt))
  if (k === 3) {
    const b2 = beta * beta;
    const b3 = b2 * beta;
    return [
      { delay, coeff: coeff / (8 * b2), kind: 't_exp_sin', alpha, beta, power: 1, isSteadyState: false },
      { delay, coeff: -coeff / (8 * beta), kind: 't_exp_cos', alpha, beta, power: 2, isSteadyState: false },
    ].filter((x) => Math.abs(x.coeff) > 1e-12 && Number.isFinite(b3));
  }
  return [{ delay, coeff: coeff / (2 * beta), kind: 't_exp_sin', alpha, beta, power: k - 1, isSteadyState: false }];
}

function expandRepeatedComplexSin(
  coeff: number,
  alpha: number,
  beta: number,
  k: number,
  delay: number
): LaplaceTerm[] {
  if (k === 3) {
    const b2 = beta * beta;
    const b4 = b2 * b2;
    return [
      { delay, coeff: (3 * coeff) / (8 * b4), kind: 'exp_sin', alpha, beta, power: 0, isSteadyState: false },
      { delay, coeff: (-3 * coeff) / (8 * b2 * beta), kind: 't_exp_cos', alpha, beta, power: 1, isSteadyState: false },
      { delay, coeff: -coeff / (8 * b2), kind: 't_exp_sin', alpha, beta, power: 2, isSteadyState: false },
    ];
  }
  return [{ delay, coeff: coeff / (2 * beta * beta), kind: 'exp_sin', alpha, beta, power: k - 1, isSteadyState: false }];
}

function formatRealPfePiece(coeff: number, alpha: number, power: number): string {
  const sign = coeff < 0 ? '-' : '';
  const cTex = fmtCoeffClean(coeff);
  let denom = '';
  if (Math.abs(alpha) < 1e-9) {
    denom = power === 1 ? 's' : `s^{${power}}`;
  } else {
    const aTex = fmtCoeffClean(alpha);
    const inner = alpha > 0 ? `s - ${aTex}` : `s + ${aTex}`;
    denom = power === 1 ? inner : `(${inner})^{${power}}`;
  }
  return `${sign}\\frac{${cTex}}{${denom}}`;
}

function formatComplexPfePiece(
  cosCoeff: number,
  sinCoeff: number,
  alpha: number,
  beta: number,
  power: number
): string {
  const aTex = Math.abs(alpha) < 1e-9 ? '' : alpha > 0 ? ` - ${fmtCoeffClean(alpha)}` : ` + ${fmtCoeffClean(alpha)}`;
  const b2Tex = fmtCoeffClean(beta * beta);
  const quadBase = Math.abs(alpha) < 1e-9 ? `s^2 + ${b2Tex}` : `(s${aTex})^2 + ${b2Tex}`;
  const denom = power === 1 ? quadBase : `(${quadBase})^{${power}}`;

  if (Math.abs(cosCoeff) >= 1e-10) {
    const sign = cosCoeff < 0 ? '-' : '';
    const cTex = Math.abs(Math.abs(cosCoeff) - 1) < 1e-9 ? '' : fmtCoeffClean(cosCoeff);
    const num = Math.abs(alpha) < 1e-9 ? `${cTex}s` : cTex ? `${cTex}(s${aTex})` : `s${aTex}`;
    return `${sign}\\frac{${num}}{${denom}}`;
  } else {
    const sign = sinCoeff < 0 ? '-' : '';
    const num = fmtCoeffClean(sinCoeff * beta);
    return `${sign}\\frac{${num}}{${denom}}`;
  }
}

function joinSignedLatex(parts: string[]): string {
  let out = '';
  for (const raw of parts) {
    const p = raw.trim();
    if (!p) continue;
    if (!out) {
      out = p;
    } else if (p.startsWith('-')) {
      out += ` - ${p.slice(1).trim()}`;
    } else if (p.startsWith('+')) {
      out += ` + ${p.slice(1).trim()}`;
    } else {
      out += ` + ${p}`;
    }
  }
  return out;
}

function coalesceLaplaceTerms(terms: LaplaceTerm[]): LaplaceTerm[] {
  const out: LaplaceTerm[] = [];
  for (const t of terms) {
    if (Math.abs(t.coeff) < 1e-9) continue;
    const match = out.find(
      (o) =>
        o.kind === t.kind &&
        o.power === t.power &&
        Math.abs(o.delay - t.delay) < 1e-7 &&
        Math.abs(o.alpha - t.alpha) < 1e-6 &&
        Math.abs(o.beta - t.beta) < 1e-6
    );
    if (match) {
      match.coeff += t.coeff;
    } else {
      out.push({ ...t });
    }
  }
  return out.filter((t) => Math.abs(t.coeff) > 1e-9);
}

export function formatLaplaceTermsLatex(terms: LaplaceTerm[]): string {
  if (terms.length === 0) return '0';
  // Group terms by delay tau
  const byDelay = new Map<number, LaplaceTerm[]>();
  for (const t of terms) {
    const key = Math.round(t.delay * 1e6) / 1e6;
    const arr = byDelay.get(key) ?? [];
    arr.push(t);
    byDelay.set(key, arr);
  }

  const delayKeys = Array.from(byDelay.keys()).sort((a, b) => a - b);
  const blocks: string[] = [];

  for (const tau of delayKeys) {
    const group = byDelay.get(tau)!;
    const tVar = tau === 0 ? 't' : `(t - ${fmtNum(tau, 4)})`;
    const tVarBare = tau === 0 ? 't' : `t - ${fmtNum(tau, 4)}`;
    const nonImpulsePieces: string[] = [];
    const impulsePieces: string[] = [];

    for (const term of group) {
      if (term.kind.startsWith('delta')) {
        const sign = term.coeff < 0 ? '-' : '';
        const cStr = Math.abs(Math.abs(term.coeff) - 1) < 1e-9 ? '' : fmtCoeffClean(term.coeff);
        const dStr = term.power === 0 ? `\\delta(${tVarBare})` : `\\delta^{(${term.power})}(${tVarBare})`;
        impulsePieces.push(`${sign}${cStr}${dStr}`);
        continue;
      }

      const sign = term.coeff < 0 ? '-' : '';
      const av = Math.abs(term.coeff);
      const isUnit = Math.abs(av - 1) < 1e-9;
      const cStr = fmtCoeffClean(av);

      const expPart =
        Math.abs(term.alpha) < 1e-8
          ? ''
          : Math.abs(term.alpha - 1) < 1e-8
            ? `e^{${tVarBare}}`
            : Math.abs(term.alpha + 1) < 1e-8
              ? `e^{-${tVarBare}}`
              : `e^{${term.alpha < 0 ? '-' : ''}${fmtCoeffClean(term.alpha)}${tau === 0 ? 't' : tVar}}`;

      const tPowPart =
        term.power === 0 ? '' : term.power === 1 ? tVar : `${tVar}^{${term.power}}`;

      let trigPart = '';
      if (term.kind.includes('cos') || term.kind.includes('sin')) {
        const fn = term.kind.includes('cos') ? '\\cos' : '\\sin';
        const bStr = Math.abs(term.beta - 1) < 1e-8 ? '' : `${fmtCoeffClean(term.beta)}`;
        trigPart = `${fn}\\left(${bStr}${tau === 0 ? 't' : tVar}\\right)`;
      }

      const body = [tPowPart, expPart, trigPart].filter(Boolean).join('');
      if (!body) {
        nonImpulsePieces.push(`${sign}${cStr}`);
      } else {
        const prefix = isUnit ? '' : cStr.includes('\\frac') ? `${cStr}` : `${cStr}`;
        const sep = prefix && body.startsWith('(') ? '\\cdot ' : prefix && !cStr.includes('\\frac') && /^[0-9]/.test(body) ? '\\cdot ' : '';
        nonImpulsePieces.push(`${sign}${prefix}${sep}${body}`);
      }
    }

    if (impulsePieces.length > 0) {
      blocks.push(joinSignedLatex(impulsePieces));
    }
    if (nonImpulsePieces.length > 0) {
      const inner = joinSignedLatex(nonImpulsePieces);
      const step = tau === 0 ? '\\mathbf{1}(t)' : `\\mathbf{1}(t - ${fmtNum(tau, 4)})`;
      if (nonImpulsePieces.length > 1) {
        blocks.push(`\\left(${inner}\\right)${step}`);
      } else {
        blocks.push(`${inner}\\,${step}`);
      }
    }
  }

  return joinSignedLatex(blocks) || '0';
}

export function evaluateLaplaceTerms(terms: LaplaceTerm[], t: number): number {
  let sum = 0;
  for (const term of terms) {
    if (term.kind.startsWith('delta')) continue;
    const dt = t - term.delay;
    if (dt < 0) continue;
    const expVal = Math.abs(term.alpha) < 1e-12 ? 1 : Math.exp(term.alpha * dt);
    if (!Number.isFinite(expVal)) continue;
    const tPow = term.power === 0 ? 1 : dt ** term.power;
    let val = term.coeff * tPow * expVal;
    if (term.kind.includes('cos')) {
      val *= Math.cos(term.beta * dt);
    } else if (term.kind.includes('sin')) {
      val *= Math.sin(term.beta * dt);
    }
    sum += val;
  }
  return sum;
}
