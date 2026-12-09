import type { AstNode } from './ast';
import { fmtNum } from '../complex';

const GREEK_MAP: Record<string, string> = {
  pi: '\\pi',
  omega: '\\omega',
  phi: '\\varphi',
  theta: '\\theta',
  delta: '\\delta',
  rho: '\\rho',
  beta: '\\beta',
  gamma: '\\gamma',
  alpha: '\\alpha',
  tau: '\\tau',
  sigma: '\\sigma',
  lambda: '\\lambda',
  inf: '\\infty',
};

/**
 * Format an engineering identifier cleanly to LaTeX:
 * R1 -> R_{1}, u_C -> u_{C}, Z_AB -> Z_{AB}, omega -> \omega, iL1 -> i_{L1}
 */
export function identToLatex(name: string, underline = false): string {
  const wrap = (base: string) => (underline ? `\\underline{${base}}` : base);

  if (GREEK_MAP[name]) return wrap(GREEK_MAP[name]);

  if (name.includes('_')) {
    const idx = name.indexOf('_');
    const base = name.slice(0, idx);
    const sub = name.slice(idx + 1);
    const baseTex = GREEK_MAP[base] ?? base;
    return `${wrap(baseTex)}_{${sub.replace(/_/g, ',')}}`;
  }

  // Trailing digits or element suffix like R1, R12, C1, L2, I1, U3, E2, V0, Rab, Zg
  const m = name.match(/^([A-Za-z])([0-9]+)$/);
  if (m) {
    return `${wrap(m[1])}_{${m[2]}}`;
  }

  // Known two-char prefixes like Rx, Ro, Zo, Zg, Eg, Ig, Rab, Zab, Um, Im, Uc, Il, iC, uL, iz1
  const m2 = name.match(/^([A-Za-z])([A-Za-z0-9]{1,3})$/);
  if (m2 && ['R', 'L', 'C', 'Z', 'Y', 'E', 'I', 'U', 'V', 'J', 'G', 'X', 'P', 'Q', 'S', 'i', 'u', 'e'].includes(m2[1])) {
    if (!['in', 'im', 're', 'ln', 'pi', 'eg', 'sin', 'cos', 'tan', 'exp', 'abs', 'arg', 'deg', 'rad', 'det', 'inv', 'adj', 'tr', 'sym', 'dot', 'eye'].includes(name.toLowerCase())) {
      return `${wrap(m2[1])}_{${m2[2]}}`;
    }
  }

  return wrap(name);
}

function precedence(node: AstNode): number {
  switch (node.type) {
    case 'assign':
    case 'equation':
      return 0;
    case 'binary':
      if (node.op === '+' || node.op === '-') return 1;
      if (node.op === '*' || node.op === '/' || node.op === '//') return 2;
      if (node.op === '∠') return 3;
      if (node.op === '^') return 5;
      return 2;
    case 'unary':
      return 4;
    default:
      return 6;
  }
}

export function astToLatex(node: AstNode, parentPrec = 0, complexIdents?: ReadonlySet<string>): string {
  const rec = (n: AstNode, p = 0) => astToLatex(n, p, complexIdents);
  switch (node.type) {
    case 'number': {
      const nStr = node.raw ?? fmtNum(node.value, 5);
      if (node.imag) {
        return node.value === 1 ? 'j' : `${nStr}j`;
      }
      if (node.unit) {
        return `${nStr}\\,${node.unit.symbol}`;
      }
      return nStr;
    }

    case 'ident':
      return identToLatex(node.name, Boolean(complexIdents?.has(node.name)));

    case 'unary': {
      const inner = rec(node.arg, 4);
      const wrap = precedence(node.arg) < 4 && node.arg.type === 'binary' && (node.arg.op === '+' || node.arg.op === '-');
      return `${node.op}${wrap ? `\\left(${inner}\\right)` : inner}`;
    }

    case 'binary': {
      const myPrec = precedence(node);
      let out = '';
      if (node.op === '/') {
        const num = rec(node.left, 0);
        const den = rec(node.right, 0);
        out = `\\frac{${num}}{${den}}`;
      } else if (node.op === '^') {
        const baseNeedParen = node.left.type === 'binary' || node.left.type === 'unary';
        const base = baseNeedParen ? `\\left(${rec(node.left, 0)}\\right)` : rec(node.left, 6);
        if (node.right.type === 'ident' && (node.right.name === 'T' || node.right.name === 'H')) {
          out = `${base}^{\\mathsf{${node.right.name}}}`;
        } else {
          const exp = rec(node.right, 0);
          out = `${base}^{${exp}}`;
        }
      } else if (node.op === '//') {
        const l = rec(node.left, 2);
        const r = rec(node.right, 2);
        out = `${l} \\parallel ${r}`;
      } else if (node.op === '∠') {
        const l = rec(node.left, 3);
        const r = rec(node.right, 0);
        out = `${l}\\angle ${r}`;
      } else if (node.op === '*') {
        // Detect degree conversion `x * (pi / 180)` -> render cleanly as `x^\circ`
        if (
          node.right.type === 'binary' &&
          node.right.op === '/' &&
          node.right.left.type === 'ident' &&
          node.right.left.name === 'pi' &&
          node.right.right.type === 'number' &&
          node.right.right.value === 180
        ) {
          return `${rec(node.left, 6)}^\\circ`;
        }
        const l = rec(node.left, 2);
        const r = rec(node.right, 2);
        const isUnaryJ =
          node.left.type === 'unary' &&
          node.left.arg.type === 'ident' &&
          node.left.arg.name === 'j';
        const implicitOk =
          (node.left.type === 'number' && !node.left.unit && (node.right.type === 'ident' || node.right.type === 'call')) ||
          (node.left.type === 'ident' && node.left.name === 'j') ||
          isUnaryJ;
        out = implicitOk ? `${l}${r}` : `${l} \\cdot ${r}`;
      } else {
        const l = rec(node.left, myPrec);
        const r = rec(node.right, myPrec + (node.op === '-' ? 1 : 0));
        out = `${l} ${node.op} ${r}`;
      }
      if (myPrec < parentPrec) {
        return `\\left(${out}\\right)`;
      }
      return out;
    }

    case 'call': {
      const fn = node.name.toLowerCase();
      const args = node.args.map((a) => rec(a, 0));
      if (fn === 'sqrt' && args.length === 1) return `\\sqrt{${args[0]}}`;
      if (fn === 'exp' && args.length === 1) return `e^{${args[0]}}`;
      if (fn === 'abs' && args.length === 1) return `\\left|${args[0]}\\right|`;
      if (fn === 'conj' && args.length === 1) return `\\left(${args[0]}\\right)^*`;
      if (fn === 'u' || fn === 'step' || fn === 'heaviside') return `\\mathbf{1}\\left(${args.join(', ')}\\right)`;
      if (fn === 'delta' || fn === 'dirac') return `\\delta\\left(${args.join(', ')}\\right)`;
      if (fn === 'laplace' || fn === 'L') return `\\mathcal{L}\\left\\{${args[0] ?? ''}\\right\\}`;
      if (fn === 'ilaplace' || fn === 'invlaplace') return `\\mathcal{L}^{-1}\\left\\{${args[0] ?? ''}\\right\\}`;
      if (fn === 'sin' || fn === 'cos' || fn === 'tan' || fn === 'ln' || fn === 'log') {
        return `\\${fn}\\left(${args.join(', ')}\\right)`;
      }
      if (fn === 'atan' || fn === 'arctan') return `\\arctan\\left(${args.join(', ')}\\right)`;
      if (fn === 'asin' || fn === 'arcsin') return `\\arcsin\\left(${args.join(', ')}\\right)`;
      if (fn === 'acos' || fn === 'arccos') return `\\arccos\\left(${args.join(', ')}\\right)`;
      if (fn === 're') return `\\operatorname{Re}\\left(${args[0] ?? ''}\\right)`;
      if (fn === 'im') return `\\operatorname{Im}\\left(${args[0] ?? ''}\\right)`;
      if (fn === 'arg') return `\\arg\\left(${args[0] ?? ''}\\right)`;
      if (fn === 'argdeg') return `\\arg^\\circ\\left(${args[0] ?? ''}\\right)`;
      if (fn === 'parallel' && args.length >= 2) return args.join(' \\parallel ');
      if (fn === 'det' && node.args.length === 1) {
        const arg0 = node.args[0];
        if (arg0.type === 'list' && arg0.items.length > 0 && arg0.items.every((it) => it.type === 'list')) {
          const rows = arg0.items
            .map((row) => (row.type === 'list' ? row.items.map((el) => rec(el, 0)).join(' & ') : ''))
            .join(' \\\\ ');
          return `\\begin{vmatrix} ${rows} \\end{vmatrix}`;
        }
        return `\\det\\left(${args[0]}\\right)`;
      }
      if (fn === 'inv' && args.length === 1) return `\\left(${args[0]}\\right)^{-1}`;
      if ((fn === 'transpose' || node.name === 'T') && args.length === 1) return `${args[0]}^{\\mathsf{T}}`;
      if ((fn === 'conjt' || fn === 'herm') && args.length === 1) return `${args[0]}^{\\mathsf{H}}`;
      if ((fn === 'tr' || fn === 'trace') && args.length === 1) return `\\operatorname{tr}\\left(${args[0]}\\right)`;
      if (fn === 'adj' && args.length === 1) return `\\operatorname{adj}\\left(${args[0]}\\right)`;
      if (fn === 'cofactor' && args.length === 1) return `\\operatorname{cof}\\left(${args[0]}\\right)`;
      if (fn === 'rank' && args.length === 1) return `\\operatorname{rz}\\left(${args[0]}\\right)`;
      if (fn === 'rref' && args.length === 1) return `\\operatorname{rref}\\left(${args[0]}\\right)`;
      if (fn === 'eye' && args.length === 1) return `I_{${args[0]}}`;
      if (fn === 'norm' && args.length === 1) return `\\left\\|${args[0]}\\right\\|`;
      if (fn === 'dot' && args.length === 2) return `\\left\\langle ${args[0]},\\, ${args[1]} \\right\\rangle`;
      if (fn === 'cross' && args.length === 2) return `${args[0]} \\times ${args[1]}`;
      if (fn === 'sym' || fn === 'symbols') return `\\text{sym}\\left(${args.join(',\\; ')}\\right)`;
      if (fn === 'formula' && args.length === 1) return args[0];
      if (fn === 'subs' && args.length >= 1) {
        if (args.length === 1) return `\\left.${args[0]}\\right|_{\\text{dane}}`;
        return `\\left.${args[0]}\\right|_{${args.slice(1).join(',\\; ')}}`;
      }
      if (fn === 'diff' && args.length >= 1) {
        const v = args[1] ?? 't';
        return `\\frac{\\mathrm{d}}{\\mathrm{d}${v}}\\left(${args[0]}\\right)`;
      }
      if (fn === 'ivt' && args.length === 1) return `\\lim_{s \\to \\infty} s\\,${args[0]}`;
      if (fn === 'fvt' && args.length === 1) return `\\lim_{s \\to 0} s\\,${args[0]}`;
      if (fn === 'poles' && args.length === 1) return `\\operatorname{bieguny}\\left(${args[0]}\\right)`;
      if (fn === 'zeros' && args.length === 1) return `\\operatorname{zera}\\left(${args[0]}\\right)`;
      if (fn === 'db' && args.length === 1) return `20\\log_{10}\\left|${args[0]}\\right|`;
      if (fn === 'abcd_series' && args.length === 1) return `\\mathbf{A}_{\\text{szer}}\\left(${args[0]}\\right)`;
      if (fn === 'abcd_shunt' && args.length === 1) return `\\mathbf{A}_{\\text{równ}}\\left(${args[0]}\\right)`;
      if (fn === 'vdiv' && args.length === 3) return `${args[0]} \\cdot \\frac{${args[1]}}{${args[2]}}`;
      if (fn === 'idiv' && args.length === 3) return `${args[0]} \\cdot \\frac{${args[2]}}{${args[1]} + ${args[2]}}`;
      return `\\operatorname{${node.name}}\\left(${args.join(', ')}\\right)`;
    }

    case 'assign': {
      const lhs = node.params
        ? `${identToLatex(node.target)}\\left(${node.params.map((p) => identToLatex(p)).join(', ')}\\right)`
        : identToLatex(node.target, Boolean(complexIdents?.has(node.target)));
      return `${lhs} := ${rec(node.value, 0)}`;
    }

    case 'equation':
      return `${rec(node.left, 0)} = ${rec(node.right, 0)}`;

    case 'list': {
      // Check if 2D matrix
      if (node.items.length > 0 && node.items.every((it) => it.type === 'list')) {
        const rows = node.items
          .map((row) => (row.type === 'list' ? row.items.map((el) => rec(el, 0)).join(' & ') : ''))
          .join(' \\\\ ');
        return `\\begin{bmatrix} ${rows} \\end{bmatrix}`;
      }
      return `\\left[${node.items.map((a) => rec(a, 0)).join(',\\; ')}\\right]`;
    }

    case 'index': {
      const tgt = rec(node.target, 6);
      const idxs = node.indices.map((a) => rec(a, 0)).join(', ');
      return `${tgt}_{${idxs}}`;
    }
  }
}
