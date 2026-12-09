import { lookupPostfixUnit, type UnitSpec } from '../units';

export type AstNode =
  | { type: 'number'; value: number; raw?: string; unit?: UnitSpec; imag?: boolean }
  | { type: 'ident'; name: string }
  | { type: 'unary'; op: '+' | '-'; arg: AstNode }
  | { type: 'binary'; op: '+' | '-' | '*' | '/' | '^' | '//' | '∠'; left: AstNode; right: AstNode }
  | { type: 'call'; name: string; args: AstNode[] }
  | { type: 'assign'; target: string; params?: string[]; value: AstNode }
  | { type: 'equation'; left: AstNode; right: AstNode }
  | { type: 'list'; items: AstNode[] }
  | { type: 'index'; target: AstNode; indices: AstNode[] };

interface Token {
  kind: 'num' | 'ident' | 'op' | 'lparen' | 'rparen' | 'lbrack' | 'rbrack' | 'comma' | 'semi' | 'assign' | 'eq' | 'deg' | 'eof';
  text: string;
  pos: number;
}

const UNICODE_REPLACEMENTS: Array<[RegExp, string]> = [
  [/−/g, '-'],
  [/–/g, '-'],
  [/×/g, '*'],
  [/·/g, '*'],
  [/∙/g, '*'],
  [/÷/g, '/'],
  [/∥/g, '//'],
  [/π/g, 'pi'],
  [/ω/g, 'omega'],
  [/φ/g, 'phi'],
  [/ϕ/g, 'phi'],
  [/δ/g, 'delta'],
  [/ρ/g, 'rho'],
  [/β/g, 'beta'],
  [/γ/g, 'gamma'],
  [/α/g, 'alpha'],
  [/τ/g, 'tau'],
  [/√/g, 'sqrt'],
  [/∞/g, 'inf'],
  [/²/g, '^2'],
  [/³/g, '^3'],
];

export function normalizeInput(raw: string): string {
  let s = raw.trim();
  for (const [re, rep] of UNICODE_REPLACEMENTS) {
    s = s.replace(re, rep);
  }
  // Support Polish decimal comma (e.g. "0,5" -> "0.5") safely OUTSIDE parentheses and brackets
  let out = '';
  let depth = 0;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') depth = Math.max(0, depth - 1);
    if (
      ch === ',' &&
      depth === 0 &&
      i > 0 &&
      i < s.length - 1 &&
      /[0-9]/.test(s[i - 1]) &&
      /[0-9]/.test(s[i + 1])
    ) {
      out += '.';
    } else {
      out += ch;
    }
  }
  return out;
}

function isIdentStart(ch: string): boolean {
  return /[A-Za-z_Ωµμ]/.test(ch);
}

function isIdentPart(ch: string): boolean {
  return /[A-Za-z0-9_Ωµμ']/.test(ch);
}

export function tokenize(rawInput: string): Token[] {
  const input = normalizeInput(rawInput);
  const tokens: Token[] = [];
  let i = 0;

  while (i < input.length) {
    const ch = input[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    // Multi-char operators
    if (ch === ':' && input[i + 1] === '=') {
      tokens.push({ kind: 'assign', text: ':=', pos: i });
      i += 2;
      continue;
    }
    if (ch === '/' && input[i + 1] === '/') {
      tokens.push({ kind: 'op', text: '//', pos: i });
      i += 2;
      continue;
    }
    if (ch === '=' ) {
      tokens.push({ kind: 'eq', text: '=', pos: i });
      i++;
      continue;
    }
    if (ch === '°') {
      tokens.push({ kind: 'deg', text: '°', pos: i });
      i++;
      continue;
    }
    if (ch === '∠' || ch === '@') {
      tokens.push({ kind: 'op', text: '∠', pos: i });
      i++;
      continue;
    }
    if ('+-*/^'.includes(ch)) {
      tokens.push({ kind: 'op', text: ch, pos: i });
      i++;
      continue;
    }
    if (ch === '(') {
      tokens.push({ kind: 'lparen', text: '(', pos: i });
      i++;
      continue;
    }
    if (ch === ')') {
      tokens.push({ kind: 'rparen', text: ')', pos: i });
      i++;
      continue;
    }
    if (ch === '[') {
      tokens.push({ kind: 'lbrack', text: '[', pos: i });
      i++;
      continue;
    }
    if (ch === ']') {
      tokens.push({ kind: 'rbrack', text: ']', pos: i });
      i++;
      continue;
    }
    if (ch === ',') {
      tokens.push({ kind: 'comma', text: ',', pos: i });
      i++;
      continue;
    }
    if (ch === ';') {
      tokens.push({ kind: 'semi', text: ';', pos: i });
      i++;
      continue;
    }

    // Number literal (with optional scientific notation like 1e-3 or 2.5E6)
    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(input[i + 1] ?? ''))) {
      const start = i;
      while (i < input.length && /[0-9]/.test(input[i])) i++;
      if (input[i] === '.') {
        i++;
        while (i < input.length && /[0-9]/.test(input[i])) i++;
      }
      if ((input[i] === 'e' || input[i] === 'E') && /[0-9+-]/.test(input[i + 1] ?? '')) {
        // Distinguish 5e^(-2t) (implicit mul 5 * e^...) from 1e-3 (scientific notation)!
        // Scientific notation has NO '^' after e and has digits directly (or +/- digits)
        const next1 = input[i + 1];
        const next2 = input[i + 2] ?? '';
        if (/[0-9]/.test(next1) || ((next1 === '+' || next1 === '-') && /[0-9]/.test(next2))) {
          i++;
          if (input[i] === '+' || input[i] === '-') i++;
          while (i < input.length && /[0-9]/.test(input[i])) i++;
        }
      }
      tokens.push({ kind: 'num', text: input.slice(start, i), pos: start });
      continue;
    }

    // Identifier
    if (isIdentStart(ch)) {
      const start = i;
      while (i < input.length && isIdentPart(input[i])) i++;
      tokens.push({ kind: 'ident', text: input.slice(start, i), pos: start });
      continue;
    }

    throw new Error(`Nieznany znak "${ch}" na pozycji ${i + 1}`);
  }

  tokens.push({ kind: 'eof', text: '', pos: input.length });
  return tokens;
}

const NON_FUNCTION_CONSTANTS = new Set(['j', 'pi']);

class Parser {
  private tokens: Token[];
  private idx = 0;

  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  private peek(offset = 0): Token {
    return this.tokens[Math.min(this.idx + offset, this.tokens.length - 1)];
  }

  private next(): Token {
    const t = this.peek();
    this.idx++;
    return t;
  }

  private expect(kind: Token['kind'], msg?: string): Token {
    const t = this.peek();
    if (t.kind !== kind) {
      throw new Error(msg ?? `Oczekiwano "${kind}", znaleziono "${t.text || 'koniec'}"`);
    }
    return this.next();
  }

  parseTopLevel(): AstNode {
    // Check function assignment: f(t) := expr  OR  f(t) = expr
    if (this.peek(0).kind === 'ident' && this.peek(1).kind === 'lparen') {
      const saveIdx = this.idx;
      const fnName = this.next().text;
      this.next(); // '('
      const params: string[] = [];
      let validFnDef = true;
      if (this.peek().kind !== 'rparen') {
        while (true) {
          if (this.peek().kind !== 'ident') {
            validFnDef = false;
            break;
          }
          params.push(this.next().text);
          if (this.peek().kind === 'comma') {
            this.next();
          } else {
            break;
          }
        }
      }
      if (
        validFnDef &&
        this.peek().kind === 'rparen' &&
        (this.peek(1).kind === 'assign' || this.peek(1).kind === 'eq')
      ) {
        this.next(); // ')'
        this.next(); // ':=' or '='
        const value = this.parseExpression();
        this.expect('eof', `Nieoczekiwany token "${this.peek().text}"`);
        return { type: 'assign', target: fnName, params, value };
      }
      this.idx = saveIdx;
    }

    // Check simple assignment: X := expr  OR  X = expr (super intuitive for students!)
    if (this.peek(0).kind === 'ident' && (this.peek(1).kind === 'assign' || this.peek(1).kind === 'eq')) {
      const target = this.next().text;
      this.next(); // ':=' or '='
      const value = this.parseExpression();
      this.expect('eof', `Nieoczekiwany token "${this.peek().text}"`);
      return { type: 'assign', target, value };
    }

    const expr = this.parseEquationOrExpr();
    this.expect('eof', `Nieoczekiwany token "${this.peek().text}"`);
    return expr;
  }

  parseEquationOrExpr(): AstNode {
    const left = this.parseExpression();
    if (this.peek().kind === 'eq') {
      this.next();
      const right = this.parseExpression();
      return { type: 'equation', left, right };
    }
    return left;
  }

  parseExpression(): AstNode {
    return this.parseAddSub();
  }

  private parseAddSub(): AstNode {
    let left = this.parseMulDiv();
    while (this.peek().kind === 'op' && (this.peek().text === '+' || this.peek().text === '-')) {
      const op = this.next().text as '+' | '-';
      const right = this.parseMulDiv();
      left = { type: 'binary', op, left, right };
    }
    return left;
  }

  private parseMulDiv(): AstNode {
    let left = this.parseAngle();
    while (true) {
      const t = this.peek();
      if (t.kind === 'op' && (t.text === '*' || t.text === '/' || t.text === '//')) {
        const op = this.next().text as '*' | '/' | '//';
        const right = this.parseAngle();
        left = { type: 'binary', op, left, right };
        continue;
      }
      // Implicit multiplication: e.g. 2s, 3sqrt(2), (s+1)(s+2), 5e^(-2t), t*sin(2t) -> t sin(2t), 2j
      if (this.canStartImplicitMul(t, left)) {
        const right = this.parseAngle();
        left = { type: 'binary', op: '*', left, right };
        continue;
      }
      break;
    }
    return left;
  }

  private canStartImplicitMul(nextTok: Token, prevNode: AstNode): boolean {
    if (nextTok.kind === 'ident') {
      // If prev was a number and nextTok is a postfix unit, handled inside parsePrimary!
      return true;
    }
    if (nextTok.kind === 'lparen') {
      // Avoid treating identifier call as implicit mul (calls are already parsed in parsePrimary),
      // except non-function constants like `j(...)` or `pi(...)`.
      return prevNode.type !== 'ident' || NON_FUNCTION_CONSTANTS.has(prevNode.name);
    }
    return false;
  }

  private parseAngle(): AstNode {
    let left = this.parseUnary();
    while (this.peek().kind === 'op' && this.peek().text === '∠') {
      this.next();
      const right = this.parseUnary();
      left = { type: 'binary', op: '∠', left, right };
    }
    return left;
  }

  private parseUnary(): AstNode {
    const t = this.peek();
    if (t.kind === 'op' && (t.text === '+' || t.text === '-')) {
      const op = this.next().text as '+' | '-';
      const arg = this.parseUnary();
      return { type: 'unary', op, arg };
    }
    return this.parsePower();
  }

  private parsePower(): AstNode {
    let base = this.parsePostfix();
    if (this.peek().kind === 'op' && this.peek().text === '^') {
      this.next();
      const exp = this.parseUnary();
      base = { type: 'binary', op: '^', left: base, right: exp };
    }
    return base;
  }

  private parsePostfix(): AstNode {
    let node = this.parsePrimary();
    while (true) {
      if (this.peek().kind === 'deg') {
        this.next();
        // Convert degrees to radians: node * (pi / 180)
        node = {
          type: 'binary',
          op: '*',
          left: node,
          right: {
            type: 'binary',
            op: '/',
            left: { type: 'ident', name: 'pi' },
            right: { type: 'number', value: 180 },
          },
        };
        continue;
      }
      if (this.peek().kind === 'lbrack') {
        this.next(); // '['
        const indices: AstNode[] = [];
        if (this.peek().kind !== 'rbrack') {
          while (true) {
            indices.push(this.parseExpression());
            if (this.peek().kind === 'comma') {
              this.next();
            } else {
              break;
            }
          }
        }
        this.expect('rbrack', 'Brak zamykającego nawiasu "]" w indeksowaniu');
        node = { type: 'index', target: node, indices };
        continue;
      }
      break;
    }
    return node;
  }

  private parsePrimary(): AstNode {
    const t = this.peek();

    // Number literal, with optional Polish Heaviside `1(t)` / `1(t-1)`, optional `j` suffix, or optional postfix SI unit (`100 Ω`, `10 uF`)
    if (t.kind === 'num') {
      this.next();
      const val = parseFloat(t.text);

      // Polish Heaviside unit step notation: `1(t)` or `1(t - 1)` when literal is exactly "1" and immediately followed by `(`
      if (t.text === '1' && this.peek().kind === 'lparen') {
        const saveIdx = this.idx;
        this.next(); // '('
        const arg = this.parseExpression();
        if (this.peek().kind === 'rparen' && containsIdent(arg, 't')) {
          this.next(); // ')'
          return { type: 'call', name: 'u', args: [arg] };
        }
        this.idx = saveIdx;
      }

      // Check imaginary suffix: `2j` (also works before `(` like `2j(3+4)`)
      if (this.peek().kind === 'ident' && this.peek().text === 'j') {
        this.next();
        return { type: 'number', value: val, raw: t.text, imag: true };
      }

      // Check postfix unit: `100 Ω`, `10 uF`, `10.61 mH`, `3 kHz`, `12 V`, `0.5 A`, `30 deg`
      if (this.peek().kind === 'ident' && this.peek(1).kind !== 'lparen') {
        const nextTok = this.peek();
        const cand = nextTok.text;
        const unit = lookupPostfixUnit(cand);
        if (unit && this.peek(1).text !== '^') {
          this.next();
          if (cand === 'deg') {
            return {
              type: 'binary',
              op: '*',
              left: { type: 'number', value: val, raw: t.text },
              right: {
                type: 'binary',
                op: '/',
                left: { type: 'ident', name: 'pi' },
                right: { type: 'number', value: 180 },
              },
            };
          }
          return { type: 'number', value: val, raw: t.text, unit };
        }

        // Adjacent bare SI engineering prefix directly attached to number: e.g. `10u`, `2k`, `10m`, `100n`, `4.7M`, `22p`
        const isAdjacent = nextTok.pos === t.pos + t.text.length;
        const barePrefixScale: Record<string, number> = {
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
        if (isAdjacent && cand in barePrefixScale && this.peek(1).text !== '^') {
          this.next();
          const scale = barePrefixScale[cand];
          const prefLatex = cand === 'u' || cand === 'µ' || cand === 'μ' ? '\\mu' : cand;
          return {
            type: 'number',
            value: val,
            raw: t.text,
            unit: { scale, dim: { v: 0, a: 0, s: 0 }, symbol: prefLatex },
          };
        }
      }

      return { type: 'number', value: val, raw: t.text };
    }

    // Identifier or function call
    if (t.kind === 'ident') {
      this.next();
      if (this.peek().kind === 'lparen' && !NON_FUNCTION_CONSTANTS.has(t.text)) {
        this.next(); // '('
        const args: AstNode[] = [];
        if (this.peek().kind !== 'rparen') {
          while (true) {
            args.push(this.parseEquationOrExpr());
            if (this.peek().kind === 'comma') {
              this.next();
            } else {
              break;
            }
          }
        }
        this.expect('rparen', 'Brak zamykającego nawiasu ")"');
        return { type: 'call', name: t.text, args };
      }
      return { type: 'ident', name: t.text };
    }

    // Parenthesized expression
    if (t.kind === 'lparen') {
      this.next();
      const inner = this.parseExpression();
      this.expect('rparen', 'Brak zamykającego nawiasu ")"');
      return inner;
    }

    // List or matrix literal: [a, b, c], [[a, b], [c, d]], OR semicolon rows [a, b; c, d]
    if (t.kind === 'lbrack') {
      this.next();
      const rows: AstNode[][] = [];
      let currentRow: AstNode[] = [];
      let sawSemi = false;

      if (this.peek().kind !== 'rbrack') {
        while (true) {
          currentRow.push(this.parseEquationOrExpr());
          if (this.peek().kind === 'comma') {
            this.next();
            if (this.peek().kind === 'rbrack') break;
          } else if (this.peek().kind === 'semi') {
            sawSemi = true;
            this.next();
            rows.push(currentRow);
            currentRow = [];
            if (this.peek().kind === 'rbrack') break;
          } else {
            break;
          }
        }
      }
      if (currentRow.length > 0) rows.push(currentRow);
      this.expect('rbrack', 'Brak zamykającego nawiasu "]"');

      if (sawSemi) {
        return {
          type: 'list',
          items: rows.map((r) => ({ type: 'list', items: r })),
        };
      }
      return { type: 'list', items: rows[0] ?? [] };
    }

    throw new Error(`Nieoczekiwany token "${t.text || 'koniec wyrażenia'}"`);
  }
}

export function containsIdent(node: AstNode, name: string): boolean {
  switch (node.type) {
    case 'number':
      return false;
    case 'ident':
      return node.name === name;
    case 'unary':
      return containsIdent(node.arg, name);
    case 'binary':
      return containsIdent(node.left, name) || containsIdent(node.right, name);
    case 'call':
      return node.args.some((a) => containsIdent(a, name));
    case 'assign':
      return containsIdent(node.value, name);
    case 'equation':
      return containsIdent(node.left, name) || containsIdent(node.right, name);
    case 'list':
      return node.items.some((a) => containsIdent(a, name));
    case 'index':
      return containsIdent(node.target, name) || node.indices.some((a) => containsIdent(a, name));
  }
}

export function collectIdents(node: AstNode, out = new Set<string>()): Set<string> {
  switch (node.type) {
    case 'number':
      break;
    case 'ident':
      out.add(node.name);
      break;
    case 'unary':
      collectIdents(node.arg, out);
      break;
    case 'binary':
      collectIdents(node.left, out);
      collectIdents(node.right, out);
      break;
    case 'call':
      for (const a of node.args) collectIdents(a, out);
      break;
    case 'assign':
      collectIdents(node.value, out);
      break;
    case 'equation':
      collectIdents(node.left, out);
      collectIdents(node.right, out);
      break;
    case 'list':
      for (const a of node.items) collectIdents(a, out);
      break;
    case 'index':
      collectIdents(node.target, out);
      for (const a of node.indices) collectIdents(a, out);
      break;
  }
  return out;
}

export function substituteIdent(node: AstNode, varName: string, replacement: AstNode): AstNode {
  switch (node.type) {
    case 'number':
      return node;
    case 'ident':
      return node.name === varName ? replacement : node;
    case 'unary':
      return { type: 'unary', op: node.op, arg: substituteIdent(node.arg, varName, replacement) };
    case 'binary':
      return {
        type: 'binary',
        op: node.op,
        left: substituteIdent(node.left, varName, replacement),
        right: substituteIdent(node.right, varName, replacement),
      };
    case 'call':
      return {
        type: 'call',
        name: node.name,
        args: node.args.map((a) => substituteIdent(a, varName, replacement)),
      };
    case 'assign':
      return {
        ...node,
        value: substituteIdent(node.value, varName, replacement),
      };
    case 'equation':
      return {
        type: 'equation',
        left: substituteIdent(node.left, varName, replacement),
        right: substituteIdent(node.right, varName, replacement),
      };
    case 'list':
      return {
        type: 'list',
        items: node.items.map((a) => substituteIdent(a, varName, replacement)),
      };
    case 'index':
      return {
        type: 'index',
        target: substituteIdent(node.target, varName, replacement),
        indices: node.indices.map((a) => substituteIdent(a, varName, replacement)),
      };
  }
}

export function parseMath(input: string): AstNode {
  const tokens = tokenize(input);
  const parser = new Parser(tokens);
  return parser.parseTopLevel();
}
