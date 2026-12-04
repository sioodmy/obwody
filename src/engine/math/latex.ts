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
export function identToLatex(name: string): string {
  if (GREEK_MAP[name]) return GREEK_MAP[name];

  if (name.includes('_')) {
    const idx = name.indexOf('_');
    const base = name.slice(0, idx);
    const sub = name.slice(idx + 1);
    const baseTex = GREEK_MAP[base] ?? base;
    return `${baseTex}_{${sub.replace(/_/g, ',')}}`;
  }

  // Trailing digits or element suffix like R1, R12, C1, L2, I1, U3, E2, V0, Rab, Zg
  const m = name.match(/^([A-Za-z])([0-9]+)$/);
  if (m) {
    return `${m[1]}_{${m[2]}}`;
  }

  // Known two-char prefixes like Rx, Ro, Zo, Zg, Eg, Ig, Rab, Zab, Um, Im, Uc, Il, iC, uL, iz1
  const m2 = name.match(/^([A-Za-z])([A-Za-z0-9]{1,3})$/);
  if (m2 && ['R', 'L', 'C', 'Z', 'Y', 'E', 'I', 'U', 'V', 'J', 'G', 'X', 'P', 'Q', 'S', 'i', 'u', 'e'].includes(m2[1])) {
    if (!['in', 'im', 're', 'ln', 'pi', 'eg', 'sin', 'cos', 'tan', 'exp', 'abs', 'arg', 'deg', 'rad', 'det', 'inv'].includes(name.toLowerCase())) {
      return `${m2[1]}_{${m2[2]}}`;
    }
  }

  return name;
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

export function astToLatex(node: AstNode, parentPrec = 0): string {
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
      return identToLatex(node.name);

    case 'unary': {
      const inner = astToLatex(node.arg, 4);
      const wrap = precedence(node.arg) < 4 && node.arg.type === 'binary' && (node.arg.op === '+' || node.arg.op === '-');
      return `${node.op}${wrap ? `\\left(${inner}\\right)` : inner}`;
    }

    case 'binary': {
      const myPrec = precedence(node);
      let out = '';
      if (node.op === '/') {
        const num = astToLatex(node.left, 0);
        const den = astToLatex(node.right, 0);
        out = `\\frac{${num}}{${den}}`;
      } else if (node.op === '^') {
        const baseNeedParen = node.left.type === 'binary' || node.left.type === 'unary';
        const base = baseNeedParen ? `\\left(${astToLatex(node.left, 0)}\\right)` : astToLatex(node.left, 6);
        const exp = astToLatex(node.right, 0);
        out = `${base}^{${exp}}`;
      } else if (node.op === '//') {
        const l = astToLatex(node.left, 2);
        const r = astToLatex(node.right, 2);
        out = `${l} \\parallel ${r}`;
      } else if (node.op === '∠') {
        const l = astToLatex(node.left, 3);
        const r = astToLatex(node.right, 0);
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
          return `${astToLatex(node.left, 6)}^\\circ`;
        }
        const l = astToLatex(node.left, 2);
        const r = astToLatex(node.right, 2);
        const implicitOk =
          (node.left.type === 'number' && !node.left.unit && (node.right.type === 'ident' || node.right.type === 'call')) ||
          (node.left.type === 'ident' && node.left.name === 'j');
        out = implicitOk ? `${l}${r}` : `${l} \\cdot ${r}`;
      } else {
        const l = astToLatex(node.left, myPrec);
        const r = astToLatex(node.right, myPrec + (node.op === '-' ? 1 : 0));
        out = `${l} ${node.op} ${r}`;
      }
      if (myPrec < parentPrec) {
        return `\\left(${out}\\right)`;
      }
      return out;
    }

    case 'call': {
      const fn = node.name.toLowerCase();
      const args = node.args.map((a) => astToLatex(a, 0));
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
      return `\\operatorname{${node.name}}\\left(${args.join(', ')}\\right)`;
    }

    case 'assign': {
      const lhs = node.params
        ? `${identToLatex(node.target)}\\left(${node.params.map(identToLatex).join(', ')}\\right)`
        : identToLatex(node.target);
      return `${lhs} := ${astToLatex(node.value, 0)}`;
    }

    case 'equation':
      return `${astToLatex(node.left, 0)} = ${astToLatex(node.right, 0)}`;

    case 'list': {
      // Check if 2D matrix
      if (node.items.length > 0 && node.items.every((it) => it.type === 'list')) {
        const rows = node.items
          .map((row) => (row.type === 'list' ? row.items.map((el) => astToLatex(el, 0)).join(' & ') : ''))
          .join(' \\\\ ');
        return `\\begin{bmatrix} ${rows} \\end{bmatrix}`;
      }
      return `\\left[${node.items.map((a) => astToLatex(a, 0)).join(',\\; ')}\\right]`;
    }
  }
}
