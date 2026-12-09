import { type AstNode, parseMath, substituteIdent, containsIdent } from './ast';
import {
  type FloatPoly,
  type DelayedRationalTerm,
  type InverseLaplaceResult,
  fpAdd,
  fpSub,
  fpMul,
  fpScale,
  fpTrim,
  fpDeg,
  floatToBigRat,
  ratToFloat,
  bigLcm,
  ipReduceFrac,
  ipToFloatPoly,
  invertLaplaceSum,
  formatRationalLatex,
} from '../polyExact';
import { fmtNum, snapFraction } from '../complex';

export interface RealEnv {
  [name: string]: number;
}

export interface RationalSEnv {
  [name: string]: { num: FloatPoly; den: FloatPoly };
}

/* ============================================================================
 * 1. Algebraic Rational-in-s + Delay Engine (for ilaplace & combining terms)
 * ========================================================================== */

interface DelayRatTerm {
  delay: number;
  num: FloatPoly;
  den: FloatPoly;
}

function normalizeDelayKey(tau: number): number {
  return Math.abs(tau) < 1e-10 ? 0 : Math.round(tau * 1e6) / 1e6;
}

function reduceFloatRat(num: FloatPoly, den: FloatPoly): { num: FloatPoly; den: FloatPoly; exactNum?: bigint[]; exactDen?: bigint[] } {
  const tn = fpTrim(num, 1e-11);
  const td = fpTrim(den, 1e-11);
  if (td.length === 0) throw new Error('Dzielenie przez zero w funkcji zmiennej s');
  if (tn.length === 0) return { num: [], den: [1], exactNum: [], exactDen: [1n] };

  // Try exact BigInt GCD cancellation so pole-zero cancellations are exact!
  const lcD = td[td.length - 1];
  const nNorm = fpScale(tn, 1 / lcD);
  const dNorm = fpScale(td, 1 / lcD);

  const allVals = [...nNorm, ...dNorm];
  const rats = allVals.map((v) => floatToBigRat(v, 100_000));
  let allClose = true;
  for (let i = 0; i < allVals.length; i++) {
    if (Math.abs(ratToFloat(rats[i]) - allVals[i]) > 1e-7 * Math.max(1, Math.abs(allVals[i]))) {
      allClose = false;
      break;
    }
  }
  if (allClose) {
    let lcmD = 1n;
    for (const r of rats) {
      lcmD = bigLcm(lcmD, r.d);
      if (lcmD > 10n ** 24n) {
        allClose = false;
        break;
      }
    }
    if (allClose) {
      const nInt = rats.slice(0, nNorm.length).map((r) => (r.n * lcmD) / r.d);
      const dInt = rats.slice(nNorm.length).map((r) => (r.n * lcmD) / r.d);
      const red = ipReduceFrac(nInt, dInt);
      return {
        num: ipToFloatPoly(red.num),
        den: ipToFloatPoly(red.den),
        exactNum: red.num,
        exactDen: red.den,
      };
    }
  }

  return { num: nNorm, den: dNorm };
}

function drAdd(a: DelayRatTerm[], b: DelayRatTerm[]): DelayRatTerm[] {
  const map = new Map<number, DelayRatTerm>();
  const addOne = (t: DelayRatTerm) => {
    if (fpTrim(t.num).length === 0) return;
    const key = normalizeDelayKey(t.delay);
    const cur = map.get(key);
    if (!cur) {
      const red = reduceFloatRat(t.num, t.den);
      map.set(key, { delay: key, num: red.num, den: red.den });
    } else {
      const num = fpAdd(fpMul(cur.num, t.den), fpMul(t.num, cur.den));
      const den = fpMul(cur.den, t.den);
      const red = reduceFloatRat(num, den);
      if (red.num.length === 0) map.delete(key);
      else map.set(key, { delay: key, num: red.num, den: red.den });
    }
  };
  for (const t of a) addOne(t);
  for (const t of b) addOne(t);
  return Array.from(map.values());
}

function drNeg(a: DelayRatTerm[]): DelayRatTerm[] {
  return a.map((t) => ({ delay: t.delay, num: fpScale(t.num, -1), den: t.den }));
}

function drMul(a: DelayRatTerm[], b: DelayRatTerm[]): DelayRatTerm[] {
  let acc: DelayRatTerm[] = [];
  for (const ta of a) {
    for (const tb of b) {
      const red = reduceFloatRat(fpMul(ta.num, tb.num), fpMul(ta.den, tb.den));
      if (red.num.length > 0) {
        acc = drAdd(acc, [{ delay: normalizeDelayKey(ta.delay + tb.delay), num: red.num, den: red.den }]);
      }
    }
  }
  return acc;
}

function drDiv(a: DelayRatTerm[], b: DelayRatTerm[]): DelayRatTerm[] {
  if (b.length === 0) throw new Error('Dzielenie przez zero');
  if (b.length > 1) {
    throw new Error('Dzielenie przez sumę składników z różnymi opóźnieniami e^{-as} nie jest obsługiwane w ilaplace.');
  }
  const tb = b[0];
  if (fpTrim(tb.num).length === 0) throw new Error('Dzielenie przez zero');
  return drMul(a, [{ delay: -tb.delay, num: tb.den, den: tb.num }]);
}

function drPow(a: DelayRatTerm[], exp: number): DelayRatTerm[] {
  if (!Number.isInteger(exp)) throw new Error('Wykładnik w ilaplace musi być liczbą całkowitą');
  if (exp === 0) return [{ delay: 0, num: [1], den: [1] }];
  if (exp < 0) return drDiv([{ delay: 0, num: [1], den: [1] }], drPow(a, -exp));
  let res: DelayRatTerm[] = [{ delay: 0, num: [1], den: [1] }];
  let base = a;
  let e = exp;
  while (e > 0) {
    if (e & 1) res = drMul(res, base);
    base = drMul(base, base);
    e >>= 1;
  }
  return res;
}

function astToDelayedRat(
  node: AstNode,
  sVar: string,
  env: RealEnv,
  ratEnv: RationalSEnv = {}
): DelayRatTerm[] {
  switch (node.type) {
    case 'number': {
      const v = node.value * (node.unit?.scale ?? 1);
      return v === 0 ? [] : [{ delay: 0, num: [v], den: [1] }];
    }
    case 'ident': {
      if (node.name === sVar) return [{ delay: 0, num: [0, 1], den: [1] }];
      if (node.name === 'pi') return [{ delay: 0, num: [Math.PI], den: [1] }];
      if (node.name === 'e') return [{ delay: 0, num: [Math.E], den: [1] }];
      if (node.name in ratEnv) {
        const r = ratEnv[node.name];
        return fpTrim(r.num).length === 0 ? [] : [{ delay: 0, num: r.num, den: r.den }];
      }
      if (node.name in env && Number.isFinite(env[node.name])) {
        const v = env[node.name];
        return v === 0 ? [] : [{ delay: 0, num: [v], den: [1] }];
      }
      throw new Error(`Nieznana zmienna "${node.name}" w wyrażeniu zmiennej s`);
    }
    case 'unary': {
      const inner = astToDelayedRat(node.arg, sVar, env, ratEnv);
      return node.op === '-' ? drNeg(inner) : inner;
    }
    case 'binary': {
      if (node.op === '+') return drAdd(astToDelayedRat(node.left, sVar, env, ratEnv), astToDelayedRat(node.right, sVar, env, ratEnv));
      if (node.op === '-') return drAdd(astToDelayedRat(node.left, sVar, env, ratEnv), drNeg(astToDelayedRat(node.right, sVar, env, ratEnv)));
      if (node.op === '*') return drMul(astToDelayedRat(node.left, sVar, env, ratEnv), astToDelayedRat(node.right, sVar, env, ratEnv));
      if (node.op === '/') return drDiv(astToDelayedRat(node.left, sVar, env, ratEnv), astToDelayedRat(node.right, sVar, env, ratEnv));
      if (node.op === '//') {
        const l = astToDelayedRat(node.left, sVar, env, ratEnv);
        const r = astToDelayedRat(node.right, sVar, env, ratEnv);
        return drDiv(drMul(l, r), drAdd(l, r));
      }
      if (node.op === '^') {
        // Check e^(a*s + b)
        if (node.left.type === 'ident' && node.left.name === 'e') {
          return expArgToDelayedRat(node.right, sVar, env, ratEnv);
        }
        const expVal = evalRealConst(node.right, env);
        if (expVal !== null && Number.isInteger(expVal)) {
          return drPow(astToDelayedRat(node.left, sVar, env, ratEnv), expVal);
        }
        throw new Error('Nieobsługiwany wykładnik w wyrażeniu operatorowym F(s)');
      }
      throw new Error(`Operator "${node.op}" nieobsługiwany w wyrażeniu F(s)`);
    }
    case 'call': {
      const fn = node.name.toLowerCase();
      if (fn === 'exp' && node.args.length === 1) {
        return expArgToDelayedRat(node.args[0], sVar, env, ratEnv);
      }
      const cVal = evalRealConst(node, env);
      if (cVal !== null) {
        return cVal === 0 ? [] : [{ delay: 0, num: [cVal], den: [1] }];
      }
      throw new Error(`Funkcja "${node.name}" nieobsługiwana bezpośrednio w ilaplace`);
    }
    default:
      throw new Error('Nieprawidłowe wyrażenie dla transformaty odwrotnej');
  }
}

function expArgToDelayedRat(arg: AstNode, sVar: string, env: RealEnv, ratEnv: RationalSEnv = {}): DelayRatTerm[] {
  const dr = astToDelayedRat(arg, sVar, env, ratEnv);
  if (dr.length === 0) return [{ delay: 0, num: [1], den: [1] }];
  if (dr.length !== 1 || dr[0].delay !== 0 || fpDeg(dr[0].den) > 0 || fpDeg(dr[0].num) > 1) {
    throw new Error('Wykładnik e^{...} w F(s) musi być liniowy w s (np. e^{-2s})');
  }
  const c0 = (dr[0].num[0] ?? 0) / dr[0].den[0];
  const c1 = (dr[0].num[1] ?? 0) / dr[0].den[0];
  return [{ delay: normalizeDelayKey(-c1), num: [Math.exp(c0)], den: [1] }];
}

export function evalRealConst(node: AstNode, env: RealEnv): number | null {
  switch (node.type) {
    case 'number':
      if (node.imag) return null;
      return node.value * (node.unit?.scale ?? 1);
    case 'ident':
      if (node.name === 'pi') return Math.PI;
      if (node.name === 'e') return Math.E;
      if (node.name in env && Number.isFinite(env[node.name])) return env[node.name];
      return null;
    case 'unary': {
      const a = evalRealConst(node.arg, env);
      return a === null ? null : node.op === '-' ? -a : a;
    }
    case 'binary': {
      const l = evalRealConst(node.left, env);
      const r = evalRealConst(node.right, env);
      if (l === null || r === null) return null;
      switch (node.op) {
        case '+': return l + r;
        case '-': return l - r;
        case '*': return l * r;
        case '/': return l / r;
        case '^': return Math.pow(l, r);
        case '//': return (l * r) / (l + r);
        default: return null;
      }
    }
    case 'call': {
      const fn = node.name.toLowerCase();
      const vals = node.args.map((a) => evalRealConst(a, env));
      if (vals.some((v) => v === null)) return null;
      const a = vals as number[];
      if (fn === 'sin') return Math.sin(a[0]);
      if (fn === 'cos') return Math.cos(a[0]);
      if (fn === 'tan') return Math.tan(a[0]);
      if (fn === 'sqrt') return Math.sqrt(a[0]);
      if (fn === 'exp') return Math.exp(a[0]);
      if (fn === 'ln' || fn === 'log') return Math.log(a[0]);
      if (fn === 'abs') return Math.abs(a[0]);
      if (fn === 'atan' || fn === 'arctan') return Math.atan(a[0]);
      if (fn === 'asin' || fn === 'arcsin') return Math.asin(a[0]);
      if (fn === 'acos' || fn === 'arccos') return Math.acos(a[0]);
      return null;
    }
    default:
      return null;
  }
}

/**
 * Compute Inverse Laplace Transform of an AST in s (e.g. from ilaplace(...))
 */
export function computeInverseLaplace(
  ast: AstNode,
  sVar = 's',
  env: RealEnv = {},
  ratEnv: RationalSEnv = {}
): InverseLaplaceResult {
  const drTerms = astToDelayedRat(ast, sVar, env, ratEnv);
  const terms: DelayedRationalTerm[] = drTerms.map((t) => {
    const red = reduceFloatRat(t.num, t.den);
    return {
      delay: t.delay,
      num: red.num,
      den: red.den,
      exactNum: red.exactNum,
      exactDen: red.exactDen,
    };
  });
  return invertLaplaceSum(terms);
}

/**
 * Invert a pre-computed rational function N(s)/D(s) directly (e.g. from symbolic expression evaluation).
 */
export function computeInverseLaplaceRational(
  num: FloatPoly,
  den: FloatPoly,
  delay = 0
): InverseLaplaceResult {
  const red = reduceFloatRat(num, den);
  return invertLaplaceSum([
    {
      delay,
      num: red.num,
      den: red.den,
      exactNum: red.exactNum,
      exactDen: red.exactDen,
    },
  ]);
}

/* ============================================================================
 * 2. Forward Laplace Transform L{ f(t) } (Symbolic & Numeric)
 * ========================================================================== */

export interface ForwardLaplaceResult {
  ok: boolean;
  latex: string;
  delayedTerms: DelayedRationalTerm[];
  periodicPeriod?: number;
  ruleNotes: string[];
  error?: string;
}

/**
 * Represent a time-domain elementary term (for t >= 0):
 * coeff * t^n * e^{alpha*t} * (1 | cos(beta*t) | sin(beta*t)) * 1(t - delay)
 * OR coeff * delta(t - delay)
 */
interface TimeAtom {
  kind: 'poly_exp' | 'poly_exp_cos' | 'poly_exp_sin' | 'delta';
  coeff: number;
  power: number; // integer n >= 0
  alpha: number; // exponent e^{alpha*t}
  beta: number;  // trig frequency (> 0 for cos/sin)
  delay: number; // shift tau >= 0 (inside 1(t - tau), with atom already shifted so arg is t - tau!)
}

/**
 * Parse a linear function of t: returns { a, b } for a*t + b, or null if not linear.
 */
function parseLinearInT(node: AstNode, tVar: string, env: RealEnv): { a: number; b: number } | null {
  const cVal = evalRealConst(node, env);
  if (cVal !== null) return { a: 0, b: cVal };
  if (node.type === 'ident' && node.name === tVar) return { a: 1, b: 0 };
  if (node.type === 'unary') {
    const sub = parseLinearInT(node.arg, tVar, env);
    if (!sub) return null;
    return node.op === '-' ? { a: -sub.a, b: -sub.b } : sub;
  }
  if (node.type === 'binary') {
    const l = parseLinearInT(node.left, tVar, env);
    const r = parseLinearInT(node.right, tVar, env);
    if (!l || !r) return null;
    if (node.op === '+') return { a: l.a + r.a, b: l.b + r.b };
    if (node.op === '-') return { a: l.a - r.a, b: l.b - r.b };
    if (node.op === '*') {
      if (l.a === 0) return { a: l.b * r.a, b: l.b * r.b };
      if (r.a === 0) return { a: r.b * l.a, b: r.b * l.b };
      return null;
    }
    if (node.op === '/' && r.a === 0 && Math.abs(r.b) > 1e-15) {
      return { a: l.a / r.b, b: l.b / r.b };
    }
  }
  return null;
}

/**
 * Represent a time-domain sum of products before applying shift theorem:
 * Each piece has a base expression (in t) multiplied by optional Heaviside step u(t - tau) (default tau = 0).
 */
interface ShiftedExprPiece {
  sign: number;
  delay: number; // from u(t - delay)
  isDelta?: boolean;
  body: AstNode; // without the u(t - delay) factor
}

function splitAddSub(node: AstNode, sign = 1): Array<{ sign: number; node: AstNode }> {
  if (node.type === 'binary' && (node.op === '+' || node.op === '-')) {
    return [
      ...splitAddSub(node.left, sign),
      ...splitAddSub(node.right, node.op === '-' ? -sign : sign),
    ];
  }
  if (node.type === 'unary' && node.op === '-') {
    return splitAddSub(node.arg, -sign);
  }
  if (node.type === 'unary' && node.op === '+') {
    return splitAddSub(node.arg, sign);
  }
  return [{ sign, node }];
}

/** Expand top-level products of sums so e.g. 5*cos(pi/2*t)*(u(t) - u(t-1)) splits cleanly */
function expandTopLevelDistributive(node: AstNode): AstNode[] {
  if (node.type === 'binary' && node.op === '+') {
    return [...expandTopLevelDistributive(node.left), ...expandTopLevelDistributive(node.right)];
  }
  if (node.type === 'binary' && node.op === '-') {
    return [
      ...expandTopLevelDistributive(node.left),
      ...expandTopLevelDistributive(node.right).map((r): AstNode => ({ type: 'unary', op: '-', arg: r })),
    ];
  }
  if (node.type === 'unary' && node.op === '-') {
    return expandTopLevelDistributive(node.arg).map((r): AstNode => ({ type: 'unary', op: '-', arg: r }));
  }
  if (node.type === 'binary' && node.op === '*') {
    const lefts = expandTopLevelDistributive(node.left);
    const rights = expandTopLevelDistributive(node.right);
    const out: AstNode[] = [];
    for (const l of lefts) {
      for (const r of rights) {
        out.push({ type: 'binary', op: '*', left: l, right: r });
      }
    }
    return out;
  }
  if (node.type === 'binary' && node.op === '/') {
    const lefts = expandTopLevelDistributive(node.left);
    return lefts.map((l): AstNode => ({ type: 'binary', op: '/', left: l, right: node.right }));
  }
  if (node.type === 'binary' && node.op === '^') {
    // Expand (a + b)^n for small positive integer n when base contains t
    const expVal = evalRealConst(node.right, {});
    if (expVal !== null && Number.isInteger(expVal) && expVal >= 2 && expVal <= 5 && containsIdent(node.left, 't')) {
      let cur: AstNode = node.left;
      for (let i = 1; i < expVal; i++) {
        cur = { type: 'binary', op: '*', left: cur, right: node.left };
      }
      return expandTopLevelDistributive(cur);
    }
  }
  return [node];
}

function collectMulFactors(node: AstNode): { sign: number; factors: AstNode[]; denoms: AstNode[] } {
  if (node.type === 'unary' && node.op === '-') {
    const sub = collectMulFactors(node.arg);
    return { sign: -sub.sign, factors: sub.factors, denoms: sub.denoms };
  }
  if (node.type === 'unary' && node.op === '+') {
    return collectMulFactors(node.arg);
  }
  if (node.type === 'binary' && node.op === '*') {
    const l = collectMulFactors(node.left);
    const r = collectMulFactors(node.right);
    return {
      sign: l.sign * r.sign,
      factors: [...l.factors, ...r.factors],
      denoms: [...l.denoms, ...r.denoms],
    };
  }
  if (node.type === 'binary' && node.op === '/') {
    const l = collectMulFactors(node.left);
    const r = collectMulFactors(node.right);
    return {
      sign: l.sign * r.sign,
      factors: [...l.factors, ...r.denoms],
      denoms: [...l.denoms, ...r.factors],
    };
  }
  return { sign: 1, factors: [node], denoms: [] };
}

/**
 * Convert a single causal unshifted product term (already evaluated at t -> t + tau) into TimeAtoms.
 */
function productTermToAtoms(
  node: AstNode,
  delay: number,
  tVar: string,
  env: RealEnv
): TimeAtom[] {
  // First expand again after t -> t + delay substitution (e.g. (t + 3)^2 -> t^2 + 6t + 9)
  const expanded = expandTopLevelDistributive(node);
  const allAtoms: TimeAtom[] = [];

  for (const term of expanded) {
    const { sign, factors, denoms } = collectMulFactors(term);
    let coeff = sign;
    let power = 0;
    let alpha = 0;
    let trig: { kind: 'cos' | 'sin'; beta: number; phase: number } | null = null;
    let isDelta = false;
    let deltaShift = 0;

    // Evaluate denominator constants
    for (const d of denoms) {
      const dv = evalRealConst(d, env);
      if (dv === null) throw new Error('Dzielenie przez funkcję zależną od t nie jest obsługiwane w transformacie Laplace’a');
      coeff /= dv;
    }

    for (const f of factors) {
      // Constant factor?
      const cv = evalRealConst(f, env);
      if (cv !== null) {
        coeff *= cv;
        continue;
      }

      // Variable t
      if (f.type === 'ident' && f.name === tVar) {
        power += 1;
        continue;
      }

      // Power: t^n or e^(a*t+b)
      if (f.type === 'binary' && f.op === '^') {
        if (f.left.type === 'ident' && f.left.name === 'e') {
          const lin = parseLinearInT(f.right, tVar, env);
          if (!lin) throw new Error('Wykładnik e^{...} musi być liniowy względem t');
          alpha += lin.a;
          coeff *= Math.exp(lin.b);
          continue;
        }
        if (f.left.type === 'ident' && f.left.name === tVar) {
          const ev = evalRealConst(f.right, env);
          if (ev === null || !Number.isInteger(ev) || ev < 0) {
            throw new Error('Potęga t musi być nieujemną liczbą całkowitą');
          }
          power += ev;
          continue;
        }
      }

      // Function calls: exp, sin, cos, delta, u
      if (f.type === 'call') {
        const fn = f.name.toLowerCase();
        if (fn === 'exp' && f.args.length === 1) {
          const lin = parseLinearInT(f.args[0], tVar, env);
          if (!lin) throw new Error('Argument exp(...) musi być liniowy względem t');
          alpha += lin.a;
          coeff *= Math.exp(lin.b);
          continue;
        }
        if ((fn === 'sin' || fn === 'cos') && f.args.length === 1) {
          const lin = parseLinearInT(f.args[0], tVar, env);
          if (!lin) throw new Error(`Argument ${fn}(...) musi być liniowy względem t`);
          if (Math.abs(lin.a) < 1e-13) {
            coeff *= fn === 'sin' ? Math.sin(lin.b) : Math.cos(lin.b);
            continue;
          }
          if (trig !== null) {
            throw new Error('Iloczyn dwóch funkcji trygonometrycznych — rozpisz za pomocą tożsamości lub użyj sin/cos osobno');
          }
          let beta = lin.a;
          let phase = lin.b;
          if (beta < 0) {
            beta = -beta;
            phase = -phase;
            if (fn === 'sin') coeff = -coeff;
          }
          trig = { kind: fn, beta, phase };
          continue;
        }
        if ((fn === 'delta' || fn === 'dirac') && f.args.length === 1) {
          const lin = parseLinearInT(f.args[0], tVar, env);
          if (!lin || Math.abs(lin.a) < 1e-12) throw new Error('Nieprawidłowy argument delta(...)');
          isDelta = true;
          deltaShift = -lin.b / lin.a;
          coeff /= Math.abs(lin.a);
          continue;
        }
        if ((fn === 'u' || fn === 'step' || fn === 'heaviside') && f.args.length === 1) {
          // Already stripped in outer pass, skip
          continue;
        }
      }

      throw new Error(`Nieobsługiwany czynnik w transformacie Laplace’a`);
    }

    if (Math.abs(coeff) < 1e-13) continue;

    if (isDelta) {
      const totalShift = delay + deltaShift;
      if (totalShift < -1e-9) continue; // delta before t=0 contributes 0 to unilateral Laplace
      // Filtering property: f(t)*delta(t - t0) = f(t0)*delta(t - t0)
      const t0 = deltaShift;
      let val = coeff * Math.exp(alpha * t0) * (power === 0 ? 1 : Math.pow(t0, power));
      if (trig) {
        val *= trig.kind === 'sin' ? Math.sin(trig.beta * t0 + trig.phase) : Math.cos(trig.beta * t0 + trig.phase);
      }
      allAtoms.push({ kind: 'delta', coeff: val, power: 0, alpha: 0, beta: 0, delay: Math.max(0, totalShift) });
      continue;
    }

    if (!trig) {
      allAtoms.push({ kind: 'poly_exp', coeff, power, alpha, beta: 0, delay });
    } else {
      // Split sin(beta*t + phase) = cos(phase)*sin(beta*t) + sin(phase)*cos(beta*t)
      // Split cos(beta*t + phase) = cos(phase)*cos(beta*t) - sin(phase)*sin(beta*t)
      const cp = Math.cos(trig.phase);
      const sp = Math.sin(trig.phase);
      if (trig.kind === 'sin') {
        if (Math.abs(cp) > 1e-12) {
          allAtoms.push({ kind: 'poly_exp_sin', coeff: coeff * cp, power, alpha, beta: trig.beta, delay });
        }
        if (Math.abs(sp) > 1e-12) {
          allAtoms.push({ kind: 'poly_exp_cos', coeff: coeff * sp, power, alpha, beta: trig.beta, delay });
        }
      } else {
        if (Math.abs(cp) > 1e-12) {
          allAtoms.push({ kind: 'poly_exp_cos', coeff: coeff * cp, power, alpha, beta: trig.beta, delay });
        }
        if (Math.abs(sp) > 1e-12) {
          allAtoms.push({ kind: 'poly_exp_sin', coeff: -coeff * sp, power, alpha, beta: trig.beta, delay });
        }
      }
    }
  }

  return allAtoms;
}

/**
 * Differentiate rational function N(s)/D(s) with respect to s: (N'D - ND') / D^2
 */
function ratDeriv(num: FloatPoly, den: FloatPoly): { num: FloatPoly; den: FloatPoly } {
  const dn = fpDerivPoly(num);
  const dd = fpDerivPoly(den);
  const newNum = fpSub(fpMul(dn, den), fpMul(num, dd));
  const newDen = fpMul(den, den);
  const red = reduceFloatRat(newNum, newDen);
  return { num: red.num, den: red.den };
}

function fpDerivPoly(p: FloatPoly): FloatPoly {
  if (p.length <= 1) return [];
  const out: number[] = [];
  for (let i = 1; i < p.length; i++) out.push(p[i] * i);
  return fpTrim(out);
}

/**
 * Transform one TimeAtom into DelayedRationalTerm using exact Laplace pairs & -d/ds rule for t^n.
 */
function atomToDelayedRat(atom: TimeAtom): DelayRatTerm {
  if (atom.kind === 'delta') {
    return { delay: atom.delay, num: [atom.coeff], den: [1] };
  }

  let num: FloatPoly;
  let den: FloatPoly;
  const a = atom.alpha;
  const b = atom.beta;

  if (atom.kind === 'poly_exp') {
    // L{ e^{at} } = 1 / (s - a)
    num = [1];
    den = [-a, 1];
  } else if (atom.kind === 'poly_exp_cos') {
    // L{ e^{at} cos(bt) } = (s - a) / ((s - a)^2 + b^2)
    num = [-a, 1];
    den = [a * a + b * b, -2 * a, 1];
  } else {
    // L{ e^{at} sin(bt) } = b / ((s - a)^2 + b^2)
    num = [b];
    den = [a * a + b * b, -2 * a, 1];
  }

  // Apply L{ t^n f(t) } = (-1)^n d^n/ds^n F(s)
  for (let k = 0; k < atom.power; k++) {
    const d = ratDeriv(num, den);
    num = fpScale(d.num, -1);
    den = d.den;
  }

  const red = reduceFloatRat(fpScale(num, atom.coeff), den);
  return { delay: atom.delay, num: red.num, den: red.den };
}

/**
 * Forward Laplace transform L{ expr } -> symbolic LaTeX + exact DelayedRationalTerm[]
 */
export function computeForwardLaplace(
  ast: AstNode,
  tVar = 't',
  env: RealEnv = {}
): ForwardLaplaceResult {
  const ruleNotes: string[] = [];

  // Special case 1: periodic(expr, T) -> (1 / (1 - e^{-T*s})) * L{ expr }
  if (ast.type === 'call' && ast.name.toLowerCase() === 'periodic' && ast.args.length === 2) {
    const T = evalRealConst(ast.args[1], env);
    if (T === null || T <= 0) {
      return { ok: false, latex: '', delayedTerms: [], ruleNotes: [], error: 'Okres T musi być dodatnią liczbą.' };
    }
    const baseRes = computeForwardLaplace(ast.args[0], tVar, env);
    if (!baseRes.ok) return baseRes;
    const tStr = Math.abs(T - 1) < 1e-9 ? 's' : `${fmtNum(T, 4)}s`;
    ruleNotes.push(`Twierdzenie o transformacie funkcji okresowej (T = ${fmtNum(T, 4)}): L{f_T(t)} = F_0(s) / (1 - e^{-Ts})`);
    return {
      ok: true,
      latex: `\\frac{1}{1 - e^{-${tStr}}}\\left(${baseRes.latex}\\right)`,
      delayedTerms: baseRes.delayedTerms,
      periodicPeriod: T,
      ruleNotes: [...baseRes.ruleNotes, ...ruleNotes],
    };
  }

  // Special case 2: symbolic sin(w0*t + phi) or cos(w0*t + phi) when w0 or phi are symbolic (Lista 4a Zad. 2e!)
  const symTrig = trySymbolicTrigLaplace(ast, tVar, env);
  if (symTrig) {
    return symTrig;
  }

  try {
    const expanded = expandTopLevelDistributive(ast);
    const pieces: ShiftedExprPiece[] = [];

    for (const term of expanded) {
      const { sign, factors, denoms } = collectMulFactors(term);
      let maxDelay = 0;
      const bodyFactors: AstNode[] = [];
      let hasStep = false;

      for (const f of factors) {
        if (f.type === 'call' && ['u', 'step', 'heaviside'].includes(f.name.toLowerCase()) && f.args.length === 1) {
          const lin = parseLinearInT(f.args[0], tVar, env);
          if (!lin || lin.a <= 0) {
            throw new Error('Argument funkcji skoku 1(...) musi mieć postać t lub t - t0');
          }
          const tau = -lin.b / lin.a;
          hasStep = true;
          if (tau > maxDelay) maxDelay = tau;
          continue;
        }
        bodyFactors.push(f);
      }

      if (maxDelay > 1e-10) {
        ruleNotes.push(`Przesunięcie w czasie (t_0 = ${fmtNum(maxDelay, 4)}): L{g(t)·1(t - t_0)} = e^{-t_0 s}·L{g(t + t_0)}`);
      }

      // Reconstruct body AST without the 1(t - delay) factor
      let body: AstNode =
        bodyFactors.length === 0
          ? { type: 'number', value: 1 }
          : bodyFactors.reduce((acc, cur) => ({ type: 'binary', op: '*', left: acc, right: cur }));
      if (denoms.length > 0) {
        const denAst = denoms.reduce((acc, cur) => ({ type: 'binary', op: '*', left: acc, right: cur }));
        body = { type: 'binary', op: '/', left: body, right: denAst };
      }
      if (sign < 0) {
        body = { type: 'unary', op: '-', arg: body };
      }

      // Apply shift substitution t -> t + maxDelay!
      const shiftedBody =
        maxDelay > 1e-10
          ? substituteIdent(body, tVar, {
              type: 'binary',
              op: '+',
              left: { type: 'ident', name: tVar },
              right: { type: 'number', value: maxDelay },
            })
          : body;

      pieces.push({ sign: 1, delay: hasStep ? Math.max(0, maxDelay) : 0, body: shiftedBody });
    }

    let combined: DelayRatTerm[] = [];
    for (const p of pieces) {
      const atoms = productTermToAtoms(p.body, p.delay, tVar, env);
      for (const atom of atoms) {
        if (atom.power > 0 && atom.kind !== 'poly_exp') {
          ruleNotes.push('Różniczkowanie obrazu: L{t^n f(t)} = (-1)^n d^n/ds^n F(s)');
        }
        if (Math.abs(atom.alpha) > 1e-9) {
          ruleNotes.push(`Tłumienie (przesunięcie w dziedzinie s o a = ${fmtNum(atom.alpha, 4)})`);
        }
        combined = drAdd(combined, [atomToDelayedRat(atom)]);
      }
    }

    const delayedTerms: DelayedRationalTerm[] = combined.map((t) => {
      const red = reduceFloatRat(t.num, t.den);
      return {
        delay: t.delay,
        num: red.num,
        den: red.den,
        exactNum: red.exactNum,
        exactDen: red.exactDen,
      };
    });

    // Sort by ascending delay
    delayedTerms.sort((a, b) => a.delay - b.delay);

    const latexParts: string[] = [];
    for (const dt of delayedTerms) {
      const ratTex = formatRationalLatex(dt.num, dt.den, 's');
      if (Math.abs(dt.delay) < 1e-10) {
        latexParts.push(ratTex);
      } else {
        const dStr = Math.abs(dt.delay - 1) < 1e-9 ? 's' : `${fmtNum(dt.delay, 4)}s`;
        if (ratTex.startsWith('-')) {
          latexParts.push(`-e^{-${dStr}}\\cdot ${ratTex.slice(1)}`);
        } else {
          latexParts.push(`e^{-${dStr}}\\cdot ${ratTex}`);
        }
      }
    }

    let latex = '';
    for (const p of latexParts) {
      if (!latex) latex = p;
      else if (p.startsWith('-')) latex += ` - ${p.slice(1)}`;
      else latex += ` + ${p}`;
    }

    return {
      ok: true,
      latex: latex || '0',
      delayedTerms,
      ruleNotes: Array.from(new Set(ruleNotes)),
    };
  } catch (err) {
    return {
      ok: false,
      latex: '',
      delayedTerms: [],
      ruleNotes,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

function trySymbolicTrigLaplace(ast: AstNode, tVar: string, env: RealEnv): ForwardLaplaceResult | null {
  // Strip trailing * u(t)
  const { sign, factors, denoms } = collectMulFactors(ast);
  if (denoms.length > 0) return null;
  const nonStep = factors.filter(
    (f) => !(f.type === 'call' && ['u', 'step', 'heaviside'].includes(f.name.toLowerCase()))
  );
  if (nonStep.length !== 1) return null;
  const f = nonStep[0];
  if (f.type !== 'call' || !['sin', 'cos'].includes(f.name.toLowerCase()) || f.args.length !== 1) return null;
  const arg = f.args[0];
  // Check if arg cannot be numerically evaluated (contains symbolic omega_0 or phi)
  if (parseLinearInT(arg, tVar, env) !== null) return null;

  // Match w*t + phi or w*t - phi or w*t
  let wTex = '\\omega_0';
  let phiTex = '';
  let phiSign = '+';
  const matchWT = (n: AstNode): string | null => {
    if (n.type === 'ident' && n.name === tVar) return '1';
    if (n.type === 'binary' && n.op === '*') {
      if (n.right.type === 'ident' && n.right.name === tVar) return symSimpleTex(n.left);
      if (n.left.type === 'ident' && n.left.name === tVar) return symSimpleTex(n.right);
    }
    return null;
  };
  if (arg.type === 'binary' && (arg.op === '+' || arg.op === '-')) {
    const wt = matchWT(arg.left);
    if (!wt) return null;
    wTex = wt;
    phiTex = symSimpleTex(arg.right);
    phiSign = arg.op;
  } else {
    const wt = matchWT(arg);
    if (!wt) return null;
    wTex = wt;
  }

  const sgn = sign < 0 ? '-' : '';
  const fn = f.name.toLowerCase();
  if (!phiTex) {
    const num = fn === 'sin' ? wTex : 's';
    return {
      ok: true,
      latex: `${sgn}\\frac{${num}}{s^2 + ${wTex}^2}`,
      delayedTerms: [],
      ruleNotes: ['Wzór tablicowy dla funkcji trygonometrycznej'],
    };
  }
  const phiArg = phiSign === '-' ? `-${phiTex}` : phiTex;
  if (fn === 'sin') {
    const num = phiSign === '-'
      ? `${wTex}\\cos(${phiTex}) - s\\sin(${phiTex})`
      : `${wTex}\\cos(${phiTex}) + s\\sin(${phiTex})`;
    return {
      ok: true,
      latex: `${sgn}\\frac{${num}}{s^2 + ${wTex}^2}`,
      delayedTerms: [],
      ruleNotes: [`Rozwinięcie sin(ωt ${phiSign} φ) = sin(ωt)cos(φ) ${phiSign} cos(ωt)sin(φ)`],
    };
  } else {
    const num = phiSign === '-'
      ? `s\\cos(${phiTex}) + ${wTex}\\sin(${phiTex})`
      : `s\\cos(${phiTex}) - ${wTex}\\sin(${phiTex})`;
    return {
      ok: true,
      latex: `${sgn}\\frac{${num}}{s^2 + ${wTex}^2}`,
      delayedTerms: [],
      ruleNotes: [`Rozwinięcie cos(ωt ${phiSign} φ), faza ${phiArg}`],
    };
  }
}

function symSimpleTex(n: AstNode): string {
  if (n.type === 'ident') {
    if (n.name === 'omega' || n.name === 'w') return '\\omega';
    if (n.name === 'omega_0' || n.name === 'w0' || n.name === 'omega0') return '\\omega_0';
    if (n.name === 'phi' || n.name === 'fi') return '\\varphi';
    if (n.name === 'pi') return '\\pi';
    return n.name;
  }
  if (n.type === 'number') return fmtNum(n.value, 4);
  return 'c';
}

/**
 * Convenience helper for the Laplace Circuit Solver:
 * Parse a circuit source's timeExpr string directly into DelayedRationalTerm[].
 */
export function sourceTimeExprToLaplace(timeExpr: string, env: RealEnv = {}): ForwardLaplaceResult {
  try {
    const ast = parseMath(timeExpr);
    return computeForwardLaplace(ast, 't', env);
  } catch (err) {
    return {
      ok: false,
      latex: '',
      delayedTerms: [],
      ruleNotes: [],
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export { snapFraction };
