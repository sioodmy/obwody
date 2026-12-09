import { describe, it, expect } from 'vitest';
import {
  SCRIPT_TEMPLATES,
  compileObwodyScript,
  decodeScriptFromHash,
  documentToObwodyScript,
  encodeScriptForHash,
} from '../src/engine/script/compiler';
import { simulateCircuitSteadyState } from '../src/engine/circuit/mna';
import { diagnoseCircuit } from '../src/engine/circuit/diagnostics';
import { analyzeTwoPort } from '../src/engine/circuit/twoPort';
import { extractMathVariables } from '../src/engine/math/evaluator';
import { callTool } from '../mcp/handlers';

describe('ObwodyScript (.obw) compiler, auto-layout, serializer & MCP evaluate_script', () => {
  it('all built-in SCRIPT_TEMPLATES compile, simulate, and evaluate with zero errors', () => {
    for (const tpl of SCRIPT_TEMPLATES) {
      const res = callTool('evaluate_script', { script: tpl.code });
      expect(res.ok, `Template "${tpl.id}" failed: ${JSON.stringify(res)}`).toBe(true);
    }
  });

  it('auto-laid-out AC ladder matches matrix MNW cramer(Y, J) to 1e-8 precision with zero diagnostics', () => {
    const code = `
title "MNW AC weryfikacja"
omega w
circuit {
  V e (n1, 0) = ac(amp=10*sqrt(2), omega=w, phase=0)
  R R1 (n1, n2) = R1
  L L1 (n2, A) = L1
  R R2 (A, 0) = 4
  C C1 (A, 0) = C1
  terminal A (A)
}
math {
  w := 2
  R1 := 2 Ω
  L1 := 1 H
  C1 := 0.25 F
  Z_L := j * w * L1
  Z_C := 1 / (j * w * C1)
  Y := [1/R1 + 1/Z_L, -1/Z_L; -1/Z_L, 1/Z_L + 1/4 + 1/Z_C]
  V_mat := cramer(Y, [10 / R1; 0])
  diff := abs(V_mat[2] - V(A))
}
`;
    const res = callTool('evaluate_script', { script: code }) as {
      ok: boolean;
      mathResults: Array<{ expr: string; resultLatex: string; error?: string }>;
      circuit?: { diagnostics?: unknown[] };
    };
    expect(res.ok).toBe(true);
    expect(res.circuit?.diagnostics).toEqual([]);
    const diffRes = res.mathResults.find((m) => m.expr.startsWith('diff :='));
    expect(diffRes?.resultLatex).toBe('0\\,\\text{V}');
  });

  it('auto-layouts non-adjacent bridge circuits and computes exact two-port resistance', () => {
    const code = `
title "Mostek oporowy"
circuit {
  R R1 (A, n1) = 10
  R R2 (n1, 0) = 10
  R R3 (A, n2) = 10
  R R4 (n2, 0) = 10
  R R5 (n1, n2) = 50
  terminal A (A)
  terminal B (0)
}
math {
  R_check := R_AB
}
`;
    const compiled = compileObwodyScript(code);
    expect(compiled.ok).toBe(true);
    const doc = compiled.doc!;
    const env = extractMathVariables(doc.mathBlocks);
    const sim = simulateCircuitSteadyState(doc.circuit, env);
    const tp = analyzeTwoPort(doc.circuit, env);
    const diag = diagnoseCircuit(doc.circuit, sim, tp, env);
    expect(diag.items.filter((i) => i.severity === 'error')).toEqual([]);
    expect(tp.ok).toBe(true);
    // Balanced Wheatstone bridge of four 10 Ω resistors -> R_AB = 10 Ω
    expect(tp.zg.re).toBeCloseTo(10, 6);
  });

  it('auto-layouts dependent sources (VCVS / CCVS) with exact polarity', () => {
    const code = `
title "Źródło sterowane VCVS"
circuit {
  V E1 (n1, 0) = dc(10)
  R R1 (n1, n2) = 10
  R R2 (n2, 0) = 10
  E Ed (n3, 0) = 3 * U(R2)
  R R3 (n3, 0) = 5
}
math {
  U_R2 := U(R2)
  U_R3 := U(R3)
}
`;
    const res = callTool('evaluate_script', { script: code }) as {
      ok: boolean;
      mathResults: Array<{ expr: string; resultLatex: string }>;
    };
    expect(res.ok).toBe(true);
    // U(R2) = 5 V -> Ed = 3 * 5 = 15 V -> U(R3) = 15 V
    expect(res.mathResults[0].resultLatex).toBe('5\\,\\text{V}');
    expect(res.mathResults[1].resultLatex).toBe('15\\,\\text{V}');
  });

  it('round-trips WorkspaceDocument -> ObwodyScript -> WorkspaceDocument preserving simulation', () => {
    const original = compileObwodyScript(SCRIPT_TEMPLATES[2].code);
    expect(original.ok).toBe(true);
    const serialized = documentToObwodyScript(original.doc!, original.analysisTab);
    const reparsed = compileObwodyScript(serialized);
    expect(reparsed.ok).toBe(true);

    const env1 = extractMathVariables(original.doc!.mathBlocks);
    const env2 = extractMathVariables(reparsed.doc!.mathBlocks);
    const tp1 = analyzeTwoPort(original.doc!.circuit, env1);
    const tp2 = analyzeTwoPort(reparsed.doc!.circuit, env2);
    expect(tp1.ok && tp2.ok).toBe(true);
    expect(tp2.zg.re).toBeCloseTo(tp1.zg.re, 6);
    expect(tp2.eg.re).toBeCloseTo(tp1.eg.re, 6);
  });

  it('encodes and decodes UTF-8 Polish scripts for URL hash losslessly', () => {
    const sample = `title "Ćwiczenie: impedancja Z_we = 4 Ω, √2·sin(ωt)"\nmath {\n  R1 := 10 Ω\n}\n`;
    const encoded = encodeScriptForHash(sample);
    expect(encoded.startsWith('v1:')).toBe(true);
    expect(decodeScriptFromHash(encoded)).toBe(sample);
  });

  it('reports line-numbered compile errors for invalid script lines', () => {
    const bad = `title "Błąd"\nmath {\n  A := [1, 2\n}\n`;
    const res = compileObwodyScript(bad);
    expect(res.ok).toBe(false);
    expect(res.errors.length).toBeGreaterThan(0);
    expect(res.errors[0].line).toBe(3);
  });

  it('parses and round-trips pinned @comment("...") annotations on math blocks', () => {
    const src = `title "Komentarze"\nmath {\n  R1 := 10 Ω @slider(1..50, 1) @comment("Rezystancja $R_1$ gałęzi głównej")\n  H := formula(1 / (1 + s*R1*C)) @comment("Transmitancja filtra RC")\n}\n`;
    const compiled = compileObwodyScript(src);
    expect(compiled.ok).toBe(true);
    expect(compiled.doc!.mathBlocks[0].comment).toBe('Rezystancja $R_1$ gałęzi głównej');
    expect(compiled.doc!.mathBlocks[1].comment).toBe('Transmitancja filtra RC');

    const serialized = documentToObwodyScript(compiled.doc!);
    expect(serialized).toContain('@comment("Rezystancja $R_1$ gałęzi głównej")');
    const reparsed = compileObwodyScript(serialized);
    expect(reparsed.ok).toBe(true);
    expect(reparsed.doc!.mathBlocks[0].comment).toBe('Rezystancja $R_1$ gałęzi głównej');
    expect(reparsed.doc!.mathBlocks[1].comment).toBe('Transmitancja filtra RC');
  });
});
