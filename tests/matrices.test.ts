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

describe('Symbolic Math & Matrix Engine', () => {
  it('supports semicolon and nested matrix literals, multiplication, powers, transpose, trace, rank, rref', () => {
    const ws = evalLines([
      'A := [2, -1, 0; -1, 3, -1; 0, -1, 2]',
      'B := [[1, 2, 0], [0, 1, 1], [2, 0, 1]]',
      'AB := A * B',
      'dA := det(A)',
      'tA := tr(A)',
      'rA := rank(A)',
      'AT := A^T',
      'A2 := A^2',
      'Icheck := A * A^(-1)',
      'e21 := AB[2, 1]',
      'Rref := rref([1, 2, 3; 2, 4, 6; 1, 1, 1])',
    ]);

    for (const [id, r] of Object.entries(ws.results)) {
      expect(r.error, `Block ${id} (${r.inputLatex}) failed: ${r.error}`).toBeUndefined();
    }

    // det(A) = 2*(6-1) - (-1)*(-2) = 10 - 2 = 8
    expect(ws.results.m4.value?.kind).toBe('scalar');
    if (ws.results.m4.value?.kind === 'scalar') {
      expect(ws.results.m4.value.val.re).toBeCloseTo(8, 8);
    }

    // tr(A) = 2 + 3 + 2 = 7
    if (ws.results.m5.value?.kind === 'scalar') {
      expect(ws.results.m5.value.val.re).toBeCloseTo(7, 8);
    }

    // rank(A) = 3
    if (ws.results.m6.value?.kind === 'scalar') {
      expect(ws.results.m6.value.val.re).toBe(3);
    }

    // A * A^(-1) = I_3
    expect(ws.results.m9.value?.kind).toBe('matrix');
    if (ws.results.m9.value?.kind === 'matrix') {
      const M = ws.results.m9.value.rows;
      for (let i = 0; i < 3; i++) {
        for (let j = 0; j < 3; j++) {
          expect(M[i][j].re).toBeCloseTo(i === j ? 1 : 0, 8);
          expect(M[i][j].im).toBeCloseTo(0, 8);
        }
      }
    }

    // AB[2, 1] = (-1)*1 + 3*0 + (-1)*2 = -3
    if (ws.results.m10.value?.kind === 'scalar') {
      expect(ws.results.m10.value.val.re).toBeCloseTo(-3, 8);
    }

    // rref of rank-2 matrix has zero bottom row
    if (ws.results.m11.value?.kind === 'matrix') {
      const lastRow = ws.results.m11.value.rows[2];
      expect(lastRow.every((z) => Math.abs(z.re) < 1e-9)).toBe(true);
    }
  });

  it('handles complex matrices, Hermitian transpose, complex determinants, and Cramer rule with steps', () => {
    const ws = evalLines([
      'Y := [0.5 - 0.5j, 0.5j; 0.5j, 0.25]',
      'W := det(Y)',
      'YH := Y^H',
      'V := cramer(Y, [5; 0])',
      'V2 := V[2]',
    ]);

    for (const r of Object.values(ws.results)) {
      expect(r.error).toBeUndefined();
    }

    // det(Y) = (0.5 - 0.5j)*0.25 - (0.5j)^2 = 0.125 - 0.125j + 0.25 = 0.375 - 0.125j
    if (ws.results.m2.value?.kind === 'scalar') {
      expect(ws.results.m2.value.val.re).toBeCloseTo(0.375, 8);
      expect(ws.results.m2.value.val.im).toBeCloseTo(-0.125, 8);
    }

    // Hermitian transpose flips imaginary signs
    if (ws.results.m3.value?.kind === 'matrix') {
      expect(ws.results.m3.value.rows[0][0].re).toBeCloseTo(0.5, 8);
      expect(ws.results.m3.value.rows[0][0].im).toBeCloseTo(0.5, 8);
      expect(ws.results.m3.value.rows[0][1].im).toBeCloseTo(-0.5, 8);
    }

    // Cramer result includes W and W_1, W_2 step details and exact V2 = 2 - 6j
    expect(ws.results.m4.value?.kind).toBe('cramer');
    expect(ws.results.m4.detailsLatex?.length).toBeGreaterThanOrEqual(2);
    if (ws.results.m5.value?.kind === 'scalar') {
      expect(ws.results.m5.value.val.re).toBeCloseTo(2, 8);
      expect(ws.results.m5.value.val.im).toBeCloseTo(-6, 8);
    }
  });

  it('computes symbolic determinants, symbolic inverses, symbolic Cramer, and rational simplifications', () => {
    const ws = evalLines([
      'd2 := det([a, b; c, d])',
      'sym(s, R, L)',
      'Z := [R + s*L, -s*L; -s*L, 2*R + s*L]',
      'detZ := det(Z)',
      'invZ := inv(Z)',
      'prod := Z * invZ',
      'I_s := cramer(Z, [1; 0])',
      'simp1 := simplify((s^2 - 1) / (s - 1))',
      'simp2 := simplify(R1 // R2)',
    ]);

    for (const [id, r] of Object.entries(ws.results)) {
      expect(r.error, `Block ${id} failed: ${r.error}`).toBeUndefined();
    }

    expect(ws.results.m1.resultLatex).toContain('a');
    expect(ws.results.m1.resultLatex).toContain('d');
    expect(ws.results.m4.resultLatex).toBe('3\\,L\\,R\\,s + 2\\,R^{2}');

    // Symbolic Z * inv(Z) collapses identically to the numeric identity matrix I_2!
    expect(ws.results.m6.value?.kind).toBe('matrix');
    if (ws.results.m6.value?.kind === 'matrix') {
      expect(ws.results.m6.value.rows[0][0].re).toBeCloseTo(1, 8);
      expect(ws.results.m6.value.rows[0][1].re).toBeCloseTo(0, 8);
      expect(ws.results.m6.value.rows[1][0].re).toBeCloseTo(0, 8);
      expect(ws.results.m6.value.rows[1][1].re).toBeCloseTo(1, 8);
    }

    // Symbolic Cramer produces details & exact rational solution
    expect(ws.results.m7.value?.kind).toBe('cramer');
    expect(ws.results.m7.detailsLatex?.[0]).toContain('3\\,L\\,R\\,s + 2\\,R^{2}');

    // Univariate polynomial GCD cancellation: (s^2 - 1)/(s - 1) = s + 1
    expect(ws.results.m8.resultLatex).toBe('s + 1');

    // Parallel symbolic resistors: R1 // R2 = R_1 R_2 / (R_1 + R_2)
    expect(ws.results.m9.resultLatex).toContain('\\frac{');
  });

  it('supports matrix constructors and vector helpers: eye, zeros, ones, diag, dot, cross, norm, adj', () => {
    const ws = evalLines([
      'I3 := eye(3)',
      'D := diag(2, 3, 4)',
      'dD := det(D)',
      'u := [1; 0; 0]',
      'v := [0; 1; 0]',
      'cp := cross(u, v)',
      'dp := dot([1; 2; 3], [4; 5; 6])',
      'nv := norm([3; 4])',
      'adjA := adj([1, 2; 3, 4])',
    ]);

    for (const r of Object.values(ws.results)) {
      expect(r.error).toBeUndefined();
    }
    if (ws.results.m3.value?.kind === 'scalar') expect(ws.results.m3.value.val.re).toBeCloseTo(24, 8);
    if (ws.results.m6.value?.kind === 'matrix') {
      expect(ws.results.m6.value.rows[2][0].re).toBeCloseTo(1, 8);
    }
    if (ws.results.m7.value?.kind === 'scalar') expect(ws.results.m7.value.val.re).toBeCloseTo(32, 8);
    if (ws.results.m8.value?.kind === 'scalar') expect(ws.results.m8.value.val.re).toBeCloseTo(5, 8);
    if (ws.results.m9.value?.kind === 'matrix') {
      expect(ws.results.m9.value.rows[0][0].re).toBeCloseTo(4, 8);
      expect(ws.results.m9.value.rows[0][1].re).toBeCloseTo(-2, 8);
      expect(ws.results.m9.value.rows[1][0].re).toBeCloseTo(-3, 8);
      expect(ws.results.m9.value.rows[1][1].re).toBeCloseTo(1, 8);
    }
  });

  it('supports formula, subs, symbolic ilaplace, ivt, fvt, poles, zeros, diff, symbolic linsolve, and ABCD matrices', () => {
    const ws = evalLines([
      'R1 := 2',
      'R2 := 4',
      'L := 1',
      'C := 0.25',
      'H_sym := formula((R2 // (1/(s*C))) / (R1 + s*L + (R2 // (1/(s*C)))))',
      'H_s := subs(H_sym)',
      'h_step := ilaplace(10 * H_s / s)',
      'v0 := ivt(6*(s + 1)/(2*s^2 + 2*s + 1))',
      'vinf := fvt(10 * H_s / s)',
      'p := poles(H_s)',
      'pr := poles(1 / ((s + 1)*(s + 4)))',
      'zr := zeros((s + 3) / (s^2 + 3*s + 2))',
      'A_T := abcd_series(formula(R1)) * abcd_shunt(formula(s*C)) * abcd_series(formula(s*L))',
      'rec := det(A_T)',
      'h_fn(t) := 2*(exp(-t) - exp(-4*t))',
      'dh := diff(h_fn, t)',
      'solve(dh(tau) = 0, tau)',
      'sym(s)',
      'linsolve([I_s = U_s + s*U_s - 3, (2 + s)*I_s + U_s = 4/(s + 1) + 3], [U_s, I_s])',
      'u_t := ilaplace(U_s)',
    ]);

    for (const [id, r] of Object.entries(ws.results)) {
      expect(r.error, `Block ${id} (${r.inputLatex}) failed: ${r.error}`).toBeUndefined();
    }

    // H_sym stays literal in R1, R2, L, C, s even though R1..C are numeric above
    expect(ws.results.m5.value?.kind).toBe('symbolic');
    expect(ws.results.m5.resultLatex).toContain('R_{2}');

    // H_s is univariate in s after auto-subs, and h_step is a live inverse Laplace result
    expect(ws.results.m6.value?.kind).toBe('symbolic');
    expect(ws.results.m7.value?.kind).toBe('laplace');
    if (ws.results.m7.value?.kind === 'laplace' && ws.results.m7.value.invResult) {
      // Final value of 10 * H_s / s = 10 * R2 / (R1 + R2) = 40/6 = 20/3
      expect(ws.results.m7.value.invResult.evalTime(100)).toBeCloseTo(20 / 3, 4);
    }

    // IVT = 3, FVT = 20/3
    if (ws.results.m8.value?.kind === 'scalar') expect(ws.results.m8.value.val.re).toBeCloseTo(3, 6);
    if (ws.results.m9.value?.kind === 'scalar') expect(ws.results.m9.value.val.re).toBeCloseTo(20 / 3, 6);

    // Real poles {-1, -4} and zero {-3}
    expect(ws.results.m11.value?.kind).toBe('solutions');
    if (ws.results.m11.value?.kind === 'solutions') {
      const vals = ws.results.m11.value.entries.map((e) => e.val.re).sort((a, b) => a - b);
      expect(vals[0]).toBeCloseTo(-4, 6);
      expect(vals[1]).toBeCloseTo(-1, 6);
    }
    expect(ws.results.m12.value?.kind).toBe('solutions');
    if (ws.results.m12.value?.kind === 'solutions') {
      expect(ws.results.m12.value.entries[0].val.re).toBeCloseTo(-3, 6);
    }

    // Reciprocity theorem: det(A_T) === 1 symbolically!
    expect(ws.results.m14.value?.kind).toBe('scalar');
    if (ws.results.m14.value?.kind === 'scalar') {
      expect(ws.results.m14.value.val.re).toBeCloseTo(1, 9);
    }

    // diff + solve finds exact tau = ln(4)/3
    expect(ws.realEnv['tau']).toBeCloseTo(Math.log(4) / 3, 5);

    // Symbolic linsolve + ilaplace gives exact u_C(0) = 3
    if (ws.results.m20.value?.kind === 'laplace' && ws.results.m20.value.invResult) {
      expect(ws.results.m20.value.invResult.evalTime(0)).toBeCloseTo(3, 4);
    }
  });
});
