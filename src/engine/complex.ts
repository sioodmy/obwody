export interface Complex {
  re: number;
  im: number;
}

export const C_ZERO: Complex = { re: 0, im: 0 };
export const C_ONE: Complex = { re: 1, im: 0 };
export const C_J: Complex = { re: 0, im: 1 };

export const EPS = 1e-10;

export function c(re: number, im = 0): Complex {
  return {
    re: Math.abs(re) < 1e-14 ? 0 : re,
    im: Math.abs(im) < 1e-14 ? 0 : im,
  };
}

export function cFromPolar(mag: number, angleRad: number): Complex {
  return c(mag * Math.cos(angleRad), mag * Math.sin(angleRad));
}

export function cAdd(a: Complex, b: Complex): Complex {
  return c(a.re + b.re, a.im + b.im);
}

export function cSub(a: Complex, b: Complex): Complex {
  return c(a.re - b.re, a.im - b.im);
}

export function cMul(a: Complex, b: Complex): Complex {
  return c(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
}

export function cScale(a: Complex, s: number): Complex {
  return c(a.re * s, a.im * s);
}

export function cDiv(a: Complex, b: Complex): Complex {
  const denom = b.re * b.re + b.im * b.im;
  if (denom === 0) return { re: NaN, im: NaN };
  return c((a.re * b.re + a.im * b.im) / denom, (a.im * b.re - a.re * b.im) / denom);
}

export function cNeg(a: Complex): Complex {
  return c(-a.re, -a.im);
}

export function cConj(a: Complex): Complex {
  return c(a.re, -a.im);
}

export function cAbs(a: Complex): number {
  return Math.hypot(a.re, a.im);
}

export function cArg(a: Complex): number {
  if (Math.abs(a.re) < 1e-13 && Math.abs(a.im) < 1e-13) return 0;
  return Math.atan2(a.im, a.re);
}

export function cArgDeg(a: Complex): number {
  return (cArg(a) * 180) / Math.PI;
}

export function cPow(a: Complex, b: Complex): Complex {
  if (Math.abs(b.im) < 1e-14 && Number.isInteger(b.re) && b.re >= 0 && b.re <= 20) {
    let res = C_ONE;
    let base = a;
    let exp = b.re;
    while (exp > 0) {
      if (exp & 1) res = cMul(res, base);
      base = cMul(base, base);
      exp >>= 1;
    }
    return res;
  }
  const r = cAbs(a);
  if (r === 0) return b.re === 0 && b.im === 0 ? C_ONE : C_ZERO;
  const theta = cArg(a);
  // exp(b * (ln(r) + j*theta))
  const lnR = Math.log(r);
  const reExp = b.re * lnR - b.im * theta;
  const imExp = b.im * lnR + b.re * theta;
  return cFromPolar(Math.exp(reExp), imExp);
}

export function cExp(z: Complex): Complex {
  return cFromPolar(Math.exp(z.re), z.im);
}

export function cLn(z: Complex): Complex {
  return c(Math.log(cAbs(z)), cArg(z));
}

export function cSqrt(z: Complex): Complex {
  return cFromPolar(Math.sqrt(cAbs(z)), cArg(z) / 2);
}

export function cSin(z: Complex): Complex {
  return c(Math.sin(z.re) * Math.cosh(z.im), Math.cos(z.re) * Math.sinh(z.im));
}

export function cCos(z: Complex): Complex {
  return c(Math.cos(z.re) * Math.cosh(z.im), -Math.sin(z.re) * Math.sinh(z.im));
}

export function cTan(z: Complex): Complex {
  return cDiv(cSin(z), cCos(z));
}

export function cParallel(a: Complex, b: Complex): Complex {
  const sum = cAdd(a, b);
  if (cAbs(sum) < 1e-15) return { re: Infinity, im: 0 };
  return cDiv(cMul(a, b), sum);
}

export function cIsReal(z: Complex, tol = 1e-9): boolean {
  return Math.abs(z.im) <= tol * Math.max(1, Math.abs(z.re));
}

export function cIsZero(z: Complex, tol = 1e-11): boolean {
  return cAbs(z) <= tol;
}

export function normalizeAngleRad(rad: number): number {
  let a = ((rad + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
  if (Math.abs(a + Math.PI) < 1e-10) a = Math.PI;
  if (Math.abs(a) < 1e-10) a = 0;
  return a;
}

/**
 * Try to represent x as a clean small fraction p/q (with |q| <= maxDen)
 */
export function snapFraction(x: number, maxDen = 120, tol = 1e-8): { p: number; q: number } | null {
  if (!Number.isFinite(x)) return null;
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  if (ax < tol) return { p: 0, q: 1 };
  // Continued fraction convergents
  let h1 = 1, h2 = 0, k1 = 0, k2 = 1;
  let b = ax;
  for (let i = 0; i < 20; i++) {
    const a = Math.floor(b);
    const h = a * h1 + h2;
    const k = a * k1 + k2;
    if (k > maxDen) break;
    if (Math.abs(ax - h / k) <= tol * Math.max(1, ax)) {
      return { p: sign * h, q: k };
    }
    h2 = h1; h1 = h;
    k2 = k1; k1 = k;
    const frac = b - a;
    if (frac < 1e-12) break;
    b = 1 / frac;
  }
  return null;
}

/**
 * Format a clean number without floating-point noise (e.g. 2.000000001 -> "2")
 */
export function fmtNum(x: number, sigDigits = 4): string {
  const digits = Math.max(1, Math.min(21, Math.round(sigDigits)));
  if (!Number.isFinite(x)) return Number.isNaN(x) ? 'NaN' : x > 0 ? '\\infty' : '-\\infty';
  if (Math.abs(x) < 1e-11) return '0';
  const roundedInt = Math.round(x);
  if (Math.abs(x - roundedInt) < 1e-9 * Math.max(1, Math.abs(x))) {
    return String(roundedInt);
  }
  const abs = Math.abs(x);
  if (abs >= 1e6 || (abs > 0 && abs < 1e-3)) {
    const expStr = x.toExponential(Math.max(0, digits - 1));
    const [m, e] = expStr.split('e');
    const cleanM = m.replace(/\.?0+$/, '');
    return `${cleanM}\\cdot 10^{${parseInt(e, 10)}}`;
  }
  // Up to digits significant figures, strip trailing zeros
  const fixed = Number(x.toPrecision(digits)).toString();
  return fixed;
}

export function fmtNumPlain(x: number, sigDigits = 4): string {
  const digits = Math.max(1, Math.min(21, Math.round(sigDigits)));
  if (!Number.isFinite(x)) return String(x);
  if (Math.abs(x) < 1e-11) return '0';
  const roundedInt = Math.round(x);
  if (Math.abs(x - roundedInt) < 1e-9 * Math.max(1, Math.abs(x))) {
    return String(roundedInt);
  }
  const abs = Math.abs(x);
  if (abs >= 1e6 || (abs > 0 && abs < 1e-3)) {
    return x.toExponential(Math.max(0, digits - 1)).replace(/\.?0+e/, 'e');
  }
  return Number(x.toPrecision(digits)).toString();
}

export function fmtDeg(deg: number, decimals = 1): string {
  if (!Number.isFinite(deg)) return '0';
  const d = Math.abs(deg) < 1e-9 ? 0 : deg;
  if (decimals <= 0) return String(Math.round(d));
  return d.toFixed(decimals).replace(/\.0+$/, '').replace(/(\.\d*?)0+$/, '$1');
}

/**
 * Format angle cleanly in radians (recognizing clean multiples of pi like pi/4, -3pi/4) or degrees
 */
export function fmtAngleRadLatex(rad: number): string {
  const a = normalizeAngleRad(rad);
  if (Math.abs(a) < 1e-9) return '0';
  const overPi = a / Math.PI;
  const frac = snapFraction(overPi, 24, 1e-6);
  if (frac && frac.q <= 12) {
    const sign = frac.p < 0 ? '-' : '';
    const ap = Math.abs(frac.p);
    if (frac.q === 1) return ap === 1 ? `${sign}\\pi` : `${sign}${ap}\\pi`;
    const num = ap === 1 ? '\\pi' : `${ap}\\pi`;
    return `${sign}\\frac{${num}}{${frac.q}}`;
  }
  return fmtNum(a, 4);
}

export function fmtComplexRectLatex(z: Complex, preferFraction = false): string {
  if (!Number.isFinite(z.re) || !Number.isFinite(z.im)) return '\\text{NaN}';
  const reZ = Math.abs(z.re) < 1e-10 ? 0 : z.re;
  const imZ = Math.abs(z.im) < 1e-10 ? 0 : z.im;

  const fmtPart = (v: number): string => {
    if (preferFraction) {
      const f = snapFraction(v, 48, 1e-7);
      if (f && f.q > 1 && f.q <= 24) {
        return f.p < 0 ? `-\\frac{${Math.abs(f.p)}}{${f.q}}` : `\\frac{${f.p}}{${f.q}}`;
      }
    }
    return fmtNum(v, 4);
  };

  if (imZ === 0) return fmtPart(reZ);
  const imAbs = Math.abs(imZ);
  const imPart = Math.abs(imAbs - 1) < 1e-9 ? 'j' : `${fmtPart(imAbs)}j`;
  if (reZ === 0) return imZ < 0 ? `-${imPart}` : imPart;
  return `${fmtPart(reZ)} ${imZ < 0 ? '-' : '+'} ${imPart}`;
}

export function fmtComplexPolarLatex(z: Complex, angleUnit: 'deg' | 'rad' = 'deg'): string {
  const mag = cAbs(z);
  if (mag < 1e-11) return '0';
  const ang = normalizeAngleRad(cArg(z));
  if (angleUnit === 'deg') {
    const deg = (ang * 180) / Math.PI;
    return `${fmtNum(mag, 4)}\\angle ${fmtNum(deg, 4)}^\\circ`;
  }
  return `${fmtNum(mag, 4)} e^{j(${fmtAngleRadLatex(ang)})}`;
}

/**
 * Format an RMS phasor back into a Polish textbook time-domain sinusoid:
 * x(t) = Um * sin(omega * t + phi)
 * where Um = sqrt(2) * |X_rms|
 */
export function fmtPhasorToTimeLatex(
  rmsPhasor: Complex,
  omega: number,
  unit = ''
): { latex: string; expr: string; amplitude: number; phaseRad: number } {
  const magRms = cAbs(rmsPhasor);
  if (magRms < 1e-10) {
    return {
      latex: unit ? `0\\,\\text{${unit}}` : '0',
      expr: '0',
      amplitude: 0,
      phaseRad: 0,
    };
  }
  if (Math.abs(omega) < 1e-12) {
    const v = rmsPhasor.re;
    return {
      latex: `${fmtNum(v, 4)}${unit ? `\\,\\text{${unit}}` : ''}`,
      expr: fmtNumPlain(v, 6),
      amplitude: v,
      phaseRad: 0,
    };
  }
  const amp = magRms * Math.SQRT2;
  const phase = normalizeAngleRad(cArg(rmsPhasor));
  const phaseDeg = (phase * 180) / Math.PI;

  // Format omega nicely (e.g. 1 -> "", 2 -> "2", 6000*pi -> "6000\pi")
  let wLatex = '';
  let wExpr = `${fmtNumPlain(omega, 6)}*t`;
  const wOverPi = omega / Math.PI;
  const wPiInt = Math.round(wOverPi);
  if (Math.abs(omega - 1) < 1e-9) {
    wLatex = 't';
    wExpr = 't';
  } else if (wPiInt !== 0 && Math.abs(wOverPi - wPiInt) < 1e-7) {
    wLatex = wPiInt === 1 ? '\\pi t' : `${wPiInt}\\pi t`;
    wExpr = `${wPiInt}*pi*t`;
  } else {
    wLatex = `${fmtNum(omega, 4)}t`;
  }

  // Format amplitude nicely (detect clean k*sqrt(2))
  let ampLatex = fmtNum(amp, 4);
  const ampOverSqrt2 = amp / Math.SQRT2;
  const fracSqrt2 = snapFraction(ampOverSqrt2, 12, 1e-6);
  if (fracSqrt2 && Math.abs(amp - Math.round(amp)) > 1e-5) {
    if (fracSqrt2.q === 1) {
      ampLatex = fracSqrt2.p === 1 ? '\\sqrt{2}' : `${fracSqrt2.p}\\sqrt{2}`;
    } else if (fracSqrt2.p === 1) {
      ampLatex = `\\frac{\\sqrt{2}}{${fracSqrt2.q}}`;
    } else {
      ampLatex = `\\frac{${fracSqrt2.p}\\sqrt{2}}{${fracSqrt2.q}}`;
    }
  } else if (Math.abs(amp - 1) < 1e-8) {
    ampLatex = '';
  }

  let phaseLatex = '';
  if (Math.abs(phase) >= 1e-7) {
    const radStr = fmtAngleRadLatex(Math.abs(phase));
    const degStr = `${fmtNum(Math.abs(phaseDeg), 3)}^\\circ`;
    const sign = phase < 0 ? ' - ' : ' + ';
    // Prefer pi fraction if exact, otherwise show rad (or deg) cleanly
    if (radStr.includes('\\pi')) {
      phaseLatex = `${sign}${radStr}`;
    } else {
      phaseLatex = `${sign}${degStr}`;
    }
  }

  const exprPhase = Math.abs(phase) < 1e-9 ? '' : phase < 0 ? ` - ${fmtNumPlain(Math.abs(phase), 6)}` : ` + ${fmtNumPlain(phase, 6)}`;
  const unitSuffix = unit ? `\\,\\text{${unit}}` : '';
  return {
    latex: `${ampLatex}\\sin\\left(${wLatex}${phaseLatex}\\right)${unitSuffix}`,
    expr: `${fmtNumPlain(amp, 6)}*sin(${wExpr}${exprPhase})`,
    amplitude: amp,
    phaseRad: phase,
  };
}

/**
 * Solve A * x = b for complex n x n matrix A and complex vector b
 * using Gaussian elimination with partial pivoting.
 */
export function solveComplexLinearSystem(
  A: Complex[][],
  b: Complex[]
): { ok: boolean; x: Complex[]; det?: Complex; error?: string } {
  const n = b.length;
  if (n === 0) return { ok: true, x: [], det: C_ONE };

  const M: Complex[][] = A.map((row, i) => [...row.map((v) => ({ ...v })), { ...b[i] }]);
  let detSign = 1;
  let det = C_ONE;

  for (let col = 0; col < n; col++) {
    // Partial pivot by magnitude
    let pivotRow = col;
    let maxMag = cAbs(M[col][col]);
    for (let r = col + 1; r < n; r++) {
      const mag = cAbs(M[r][col]);
      if (mag > maxMag) {
        maxMag = mag;
        pivotRow = r;
      }
    }

    if (maxMag < 1e-13 || !Number.isFinite(maxMag)) {
      return { ok: false, x: [], error: 'Układ osobliwy (macierz nieodwracalna — sprawdź masę GND, pętle idealnych źródeł napięciowych lub otwarte źródła prądowe).' };
    }

    if (pivotRow !== col) {
      const tmp = M[col];
      M[col] = M[pivotRow];
      M[pivotRow] = tmp;
      detSign = -detSign;
    }

    const pivot = M[col][col];
    det = cMul(det, pivot);

    for (let r = col + 1; r < n; r++) {
      const factor = cDiv(M[r][col], pivot);
      if (cAbs(factor) < 1e-15) continue;
      M[r][col] = C_ZERO;
      for (let k = col + 1; k <= n; k++) {
        M[r][k] = cSub(M[r][k], cMul(factor, M[col][k]));
      }
    }
  }

  // Back substitution
  const x: Complex[] = new Array(n).fill(C_ZERO);
  for (let i = n - 1; i >= 0; i--) {
    let sum = M[i][n];
    for (let k = i + 1; k < n; k++) {
      sum = cSub(sum, cMul(M[i][k], x[k]));
    }
    x[i] = cDiv(sum, M[i][i]);
  }

  return { ok: true, x, det: detSign < 0 ? cNeg(det) : det };
}

/**
 * Solve real n x n system A * x = b
 */
export function solveRealLinearSystem(A: number[][], b: number[]): { ok: boolean; x: number[]; error?: string } {
  const n = b.length;
  if (n === 0) return { ok: true, x: [] };
  const M = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxVal = Math.abs(M[col][col]);
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(M[r][col]) > maxVal) {
        maxVal = Math.abs(M[r][col]);
        pivotRow = r;
      }
    }
    if (maxVal < 1e-13 || !Number.isFinite(maxVal)) {
      return { ok: false, x: [], error: 'Układ osobliwy (wyznacznik = 0).' };
    }
    if (pivotRow !== col) {
      [M[col], M[pivotRow]] = [M[pivotRow], M[col]];
    }
    const pivot = M[col][col];
    for (let r = col + 1; r < n; r++) {
      const f = M[r][col] / pivot;
      if (Math.abs(f) < 1e-15) continue;
      M[r][col] = 0;
      for (let k = col + 1; k <= n; k++) {
        M[r][k] -= f * M[col][k];
      }
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let sum = M[i][n];
    for (let k = i + 1; k < n; k++) sum -= M[i][k] * x[k];
    x[i] = sum / M[i][i];
  }
  return { ok: true, x };
}
