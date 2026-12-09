import { describe, it, expect } from 'vitest';
import { evaluateWorksheet } from '../src/engine/math/evaluator';
import type { MathBlock } from '../src/types/canvas';

function evalLines(lines: string[]) {
  const blocks: MathBlock[] = lines.map((expr, i) => ({
    id: `m${i + 1}`,
    x: 0,
    y: i * 60,
    expr,
  }));
  return evaluateWorksheet(blocks);
}

describe('Complex implicit multiplication & phasor underlines', () => {
  it('evaluates -j(1/(10C1)), j(...), 2j(...), pi(...), and scalar a(b+c)', () => {
    const ws = evalLines([
      'C1 := 0.01',
      'Zc := -j(1/(10C1))',
      'Zpos := j(3 + 4)',
      'Zscaled := 2j(1 + 2)',
      'Pval := pi(2 + 3)',
      'a := 4',
      'Prod := a(2 + 3)',
    ]);

    for (const [id, r] of Object.entries(ws.results)) {
      expect(r.error, `Block ${id} (${r.inputLatex}) failed: ${r.error}`).toBeUndefined();
    }

    // Zc = -j * (1 / 0.1) = -10j
    expect(ws.results.m2.value?.kind).toBe('scalar');
    if (ws.results.m2.value?.kind === 'scalar') {
      expect(ws.results.m2.value.val.re).toBeCloseTo(0, 8);
      expect(ws.results.m2.value.val.im).toBeCloseTo(-10, 8);
    }

    // Zpos = 7j
    if (ws.results.m3.value?.kind === 'scalar') {
      expect(ws.results.m3.value.val.re).toBeCloseTo(0, 8);
      expect(ws.results.m3.value.val.im).toBeCloseTo(7, 8);
    }

    // Zscaled = 6j
    if (ws.results.m4.value?.kind === 'scalar') {
      expect(ws.results.m4.value.val.re).toBeCloseTo(0, 8);
      expect(ws.results.m4.value.val.im).toBeCloseTo(6, 8);
    }

    // Pval = 5*pi
    if (ws.results.m5.value?.kind === 'scalar') {
      expect(ws.results.m5.value.val.re).toBeCloseTo(5 * Math.PI, 8);
      expect(ws.results.m5.value.val.im).toBeCloseTo(0, 8);
    }

    // Prod = 4 * 5 = 20
    if (ws.results.m7.value?.kind === 'scalar') {
      expect(ws.results.m7.value.val.re).toBeCloseTo(20, 8);
      expect(ws.results.m7.value.val.im).toBeCloseTo(0, 8);
    }
  });

  it('underlines complex variables on the LHS and in subsequent references, but not real variables', () => {
    const ws = evalLines([
      'R1 := 10',
      'C1 := 0.01',
      'Zc := -j(1/(10C1))',
      'Z_AB := R1 + Zc',
      'E1 := 10∠0°',
      'I1 := E1 / Z_AB',
    ]);

    for (const [id, r] of Object.entries(ws.results)) {
      expect(r.error, `Block ${id} failed: ${r.error}`).toBeUndefined();
    }

    // Real quantities are NOT underlined
    expect(ws.results.m1.inputLatex).toBe('R_{1} := 10');
    expect(ws.results.m2.inputLatex).toBe('C_{1} := 0.01');

    // Complex quantities ARE underlined (base symbol only, subscript stays outside)
    expect(ws.results.m3.inputLatex).toContain('\\underline{Z}_{c} :=');
    expect(ws.results.m3.inputLatex).not.toContain('\\operatorname{j}');
    expect(ws.results.m4.inputLatex).toBe('\\underline{Z}_{AB} := R_{1} + \\underline{Z}_{c}');
    expect(ws.results.m5.inputLatex).toContain('\\underline{E}_{1} :=');
    expect(ws.results.m6.inputLatex).toBe('\\underline{I}_{1} := \\frac{\\underline{E}_{1}}{\\underline{Z}_{AB}}');
  });

  it('underlines symbolic complex assignments and complex linsolve solutions', () => {
    const ws = evalLines([
      'sym(C1)',
      'Zc := -j(1/(10C1))',
      'linsolve([I1*(1 + j) = 2], [I1])',
    ]);

    for (const [id, r] of Object.entries(ws.results)) {
      expect(r.error, `Block ${id} failed: ${r.error}`).toBeUndefined();
    }

    expect(ws.results.m2.inputLatex).toContain('\\underline{Z}_{c} :=');
    expect(ws.results.m3.resultLatex).toContain('\\underline{I}_{1} =');
  });
});
