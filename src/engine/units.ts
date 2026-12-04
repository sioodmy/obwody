/**
 * Lightweight SI unit algebra for circuit engineering calculations.
 * Dimensions vector: [V (voltage), A (current), s (time)]
 * Every electrical unit is an exact monomial in (V, A, s):
 *   V       = [ 1,  0,  0]
 *   A       = [ 0,  1,  0]
 *   s       = [ 0,  0,  1]
 *   Ω = V/A = [ 1, -1,  0]
 *   S = A/V = [-1,  1,  0]
 *   W = V*A = [ 1,  1,  0]
 *   H = V*s/A = [1, -1, 1]
 *   F = A*s/V = [-1, 1, 1]
 *   Hz = 1/s = [0, 0, -1]
 *   rad/s    = [0, 0, -1]
 */
export interface Dim {
  v: number;
  a: number;
  s: number;
}

export const DIM_NONE: Dim = { v: 0, a: 0, s: 0 };
export const DIM_V: Dim = { v: 1, a: 0, s: 0 };
export const DIM_A: Dim = { v: 0, a: 1, s: 0 };
export const DIM_S: Dim = { v: 0, a: 0, s: 1 };
export const DIM_OHM: Dim = { v: 1, a: -1, s: 0 };
export const DIM_SIEMENS: Dim = { v: -1, a: 1, s: 0 };
export const DIM_WATT: Dim = { v: 1, a: 1, s: 0 };
export const DIM_HENRY: Dim = { v: 1, a: -1, s: 1 };
export const DIM_FARAD: Dim = { v: -1, a: 1, s: 1 };
export const DIM_FREQ: Dim = { v: 0, a: 0, s: -1 };

export function dimEqual(x: Dim, y: Dim): boolean {
  return x.v === y.v && x.a === y.a && x.s === y.s;
}

export function dimIsNone(x: Dim): boolean {
  return x.v === 0 && x.a === 0 && x.s === 0;
}

export function dimMul(x: Dim, y: Dim): Dim {
  return { v: x.v + y.v, a: x.a + y.a, s: x.s + y.s };
}

export function dimDiv(x: Dim, y: Dim): Dim {
  return { v: x.v - y.v, a: x.a - y.a, s: x.s - y.s };
}

export function dimPow(x: Dim, p: number): Dim {
  return { v: x.v * p, a: x.a * p, s: x.s * p };
}

export interface UnitSpec {
  scale: number;
  dim: Dim;
  symbol: string;
}

const PREFIXES: Array<[string, number]> = [
  ['p', 1e-12],
  ['n', 1e-9],
  ['u', 1e-6],
  ['µ', 1e-6],
  ['μ', 1e-6],
  ['m', 1e-3],
  ['k', 1e3],
  ['M', 1e6],
  ['G', 1e9],
];

const BASE_UNITS: Array<[string, Dim, string]> = [
  ['Ω', DIM_OHM, '\\Omega'],
  ['Ohm', DIM_OHM, '\\Omega'],
  ['ohm', DIM_OHM, '\\Omega'],
  ['V', DIM_V, 'V'],
  ['A', DIM_A, 'A'],
  ['H', DIM_HENRY, 'H'],
  ['F', DIM_FARAD, 'F'],
  ['W', DIM_WATT, 'W'],
  ['VA', DIM_WATT, 'VA'],
  ['var', DIM_WATT, 'var'],
  ['Var', DIM_WATT, 'var'],
  ['War', DIM_WATT, 'var'],
  ['Hz', DIM_FREQ, 'Hz'],
  ['S', DIM_SIEMENS, 'S'],
];

const UNIT_MAP = new Map<string, UnitSpec>();
for (const [name, dim, sym] of BASE_UNITS) {
  UNIT_MAP.set(name, { scale: 1, dim, symbol: sym });
  for (const [pref, mult] of PREFIXES) {
    // Avoid colliding single letters like 'm' or 's' or 'ms'
    const key = pref + name;
    if (!UNIT_MAP.has(key)) {
      const prefLatex = pref === 'u' || pref === 'µ' || pref === 'μ' ? '\\mu ' : pref;
      UNIT_MAP.set(key, { scale: mult, dim, symbol: `${prefLatex}${sym}` });
    }
  }
}

// Time and angular units (careful not to clash with variable `s` in Laplace!)
UNIT_MAP.set('ms', { scale: 1e-3, dim: DIM_S, symbol: 'ms' });
UNIT_MAP.set('us', { scale: 1e-6, dim: DIM_S, symbol: '\\mu s' });
UNIT_MAP.set('µs', { scale: 1e-6, dim: DIM_S, symbol: '\\mu s' });
UNIT_MAP.set('ns', { scale: 1e-9, dim: DIM_S, symbol: 'ns' });
UNIT_MAP.set('sec', { scale: 1, dim: DIM_S, symbol: 's' });
UNIT_MAP.set('deg', { scale: Math.PI / 180, dim: DIM_NONE, symbol: '^\\circ' });
UNIT_MAP.set('°', { scale: Math.PI / 180, dim: DIM_NONE, symbol: '^\\circ' });
UNIT_MAP.set('rad', { scale: 1, dim: DIM_NONE, symbol: 'rad' });

export function lookupUnit(token: string): UnitSpec | undefined {
  return UNIT_MAP.get(token);
}

/**
 * Only recognize safe unambiguous standalone unit tokens (NOT single letters like R, L, C, E, I, U, s, t, j, m, u, a, b)
 * unless they follow a number directly (postfix unit like `100 Ω`, `10 uF`, `50 mH`, `12 V`, `5 A`).
 */
export function lookupPostfixUnit(token: string): UnitSpec | undefined {
  return UNIT_MAP.get(token);
}

export function dimToSymbol(dim: Dim): string {
  if (dimIsNone(dim)) return '';
  if (dimEqual(dim, DIM_OHM)) return 'Ω';
  if (dimEqual(dim, DIM_V)) return 'V';
  if (dimEqual(dim, DIM_A)) return 'A';
  if (dimEqual(dim, DIM_HENRY)) return 'H';
  if (dimEqual(dim, DIM_FARAD)) return 'F';
  if (dimEqual(dim, DIM_WATT)) return 'W';
  if (dimEqual(dim, DIM_SIEMENS)) return 'S';
  if (dimEqual(dim, DIM_S)) return 's';
  if (dimEqual(dim, DIM_FREQ)) return 'rad/s';
  const parts: string[] = [];
  if (dim.v !== 0) parts.push(dim.v === 1 ? 'V' : `V^{${dim.v}}`);
  if (dim.a !== 0) parts.push(dim.a === 1 ? 'A' : `A^{${dim.a}}`);
  if (dim.s !== 0) parts.push(dim.s === 1 ? 's' : `s^{${dim.s}}`);
  return parts.join('\\cdot ');
}

export function dimToLatexUnit(dim: Dim): string {
  const sym = dimToSymbol(dim);
  if (!sym) return '';
  if (sym === 'Ω') return '\\Omega';
  if (sym === 'rad/s') return '\\frac{\\text{rad}}{\\text{s}}';
  if (sym.includes('^') || sym.includes('\\cdot')) return sym;
  return `\\text{${sym}}`;
}

/**
 * Format a numeric value with smart SI engineering prefix (e.g. 0.001 A -> "1 mA", 10000 Ω -> "10 kΩ")
 */
export function formatWithSI(value: number, baseUnit: string, sigDigits = 4): string {
  const digits = Math.max(1, Math.min(21, Math.round(sigDigits)));
  if (!Number.isFinite(value)) return `${value} ${baseUnit}`;
  if (Math.abs(value) < 1e-12) return `0 ${baseUnit}`;
  const abs = Math.abs(value);
  const tiers: Array<[number, string]> = [
    [1e9, 'G'],
    [1e6, 'M'],
    [1e3, 'k'],
    [1, ''],
    [1e-3, 'm'],
    [1e-6, 'µ'],
    [1e-9, 'n'],
    [1e-12, 'p'],
  ];
  for (const [scale, prefix] of tiers) {
    if (abs >= scale * 0.9999 || scale === 1e-12) {
      const scaled = value / scale;
      const numStr = Number(scaled.toPrecision(digits)).toString();
      return `${numStr} ${prefix}${baseUnit}`.trim();
    }
  }
  return `${Number(value.toPrecision(digits))} ${baseUnit}`.trim();
}

/**
 * Parse a simple engineering number literal like "10u", "4.7k", "10.61m", "2/3", "100 Ω"
 */
export function parseEngineeringLiteral(raw: string): number | null {
  const s = raw.trim().replace(',', '.');
  if (!s) return null;
  const m = s.match(/^([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?)\s*(p|n|u|µ|μ|m|k|M|G)?(?:Ω|Ohm|ohm|V|A|H|F|Hz|S|W|s)?$/);
  if (!m) return null;
  const num = parseFloat(m[1]);
  if (!Number.isFinite(num)) return null;
  const p = m[2];
  if (!p) return num;
  const multMap: Record<string, number> = {
    p: 1e-12,
    n: 1e-9,
    u: 1e-6,
    'µ': 1e-6,
    'μ': 1e-6,
    m: 1e-3,
    k: 1e3,
    M: 1e6,
    G: 1e9,
  };
  return num * (multMap[p] ?? 1);
}
