import { describe, it, expect } from 'vitest';
import { executeAiTool, OPENAI_TOOLS } from '../src/ai/tools';
import { searchKnowledge, readKnowledgeEntry, listKnowledgeStats } from '../src/ai/knowledgeSearch';
import { PRESETS } from '../src/data/presets';

const blankDoc = PRESETS.find((p) => p.id === 'blank')!.doc;
const ctx = { getWorkspaceDocument: () => blankDoc };

describe('AI Tooling & Offline Knowledge Base', () => {
  it('registers all 12 expected OpenAI tool schemas', () => {
    const names = OPENAI_TOOLS.map((t) => t.function.name);
    expect(names).toContain('get_workspace');
    expect(names).toContain('check_circuit');
    expect(names).toContain('simulate_circuit');
    expect(names).toContain('simulate_transient');
    expect(names).toContain('analyze_methods');
    expect(names).toContain('analyze_two_port');
    expect(names).toContain('solve_step_by_step');
    expect(names).toContain('eval_math');
    expect(names).toContain('verify_obw_script');
    expect(names).toContain('search_knowledge');
    expect(names).toContain('read_knowledge');
    expect(names).toContain('generate_practice_problem');
    expect(names.length).toBe(12);
  });

  it('simulates a DC voltage divider accurately and emits diagram + table widgets', () => {
    const out = executeAiTool(
      'simulate_circuit',
      {
        title: 'Dzielnik 12V',
        elements: [
          { id: 'E1', type: 'V', nodes: ['in', '0'], dc: '12' },
          { id: 'R1', type: 'R', nodes: ['in', 'out'], value: '1k' },
          { id: 'R2', type: 'R', nodes: ['out', '0'], value: '2k' },
        ],
      },
      ctx
    );

    expect(out.result.ok).toBe(true);
    const branches = out.result.branches as Record<string, { U_V: number; I_A: number }>;
    expect(branches.R2.U_V).toBeCloseTo(8, 4);
    expect(branches.R1.I_A).toBeCloseTo(0.004, 5);
    expect(out.widgets.some((w) => w.kind === 'circuit_diagram')).toBe(true);
    expect(out.widgets.some((w) => w.kind === 'simulation_table')).toBe(true);
  });

  it('runs Laplace transient analysis and generates waveform chart + formula card', () => {
    const out = executeAiTool(
      'simulate_transient',
      {
        elements: [
          { id: 'E1', type: 'V', nodes: ['in', '0'], time: '10*u(t)' },
          { id: 'R1', type: 'R', nodes: ['in', 'out'], value: '1k' },
          { id: 'C1', type: 'C', nodes: ['out', '0'], value: '100u' },
        ],
        signals: ['U:C1'],
        laplaceInitMode: 'zero',
      },
      ctx
    );

    expect(out.result.ok).toBe(true);
    expect(out.widgets.some((w) => w.kind === 'waveform_chart')).toBe(true);
    expect(out.widgets.some((w) => w.kind === 'formula_card')).toBe(true);
  });

  it('offloads complex & matrix math via eval_math', () => {
    const out = executeAiTool(
      'eval_math',
      {
        expressions: ['A := [4, -1; -1, 5]', 'det(A)', 'z := (3+4*j)*(1-2*j)'],
      },
      ctx
    );
    expect(out.result.ok).toBe(true);
    const results = out.result.results as Array<{ resultLatex: string }>;
    expect(results[1].resultLatex).toContain('19');
  });

  it('catches invalid ObwodyScript and verifies valid ObwodyScript', () => {
    const bad = executeAiTool(
      'verify_obw_script',
      {
        script: 'circuit {\n  V E1 (in, 0) = 12\n  R R1 (in, 0) = 100\n}\nmath {\n  x := U(R999)\n}',
      },
      ctx
    );
    expect(bad.result.ok).toBe(false);

    const good = executeAiTool(
      'verify_obw_script',
      {
        script: 'title "OK"\ncircuit {\n  V E1 (in, 0) = 12\n  R R1 (in, out) = 100\n  R R2 (out, 0) = 200\n}\nmath {\n  U_2 := U(R2)\n}',
      },
      ctx
    );
    expect(good.result.ok).toBe(true);
    expect(good.widgets.some((w) => w.kind === 'obw_script')).toBe(true);
  });

  it('searches both built-in Polish course chapters and local knowledge/*.txt files', () => {
    const stats = listKnowledgeStats();
    expect(stats.courseTopics).toBeGreaterThan(10);
    expect(stats.txtChunks).toBeGreaterThan(5);

    const hits = searchKnowledge('twierdzenie Thevenina dopasowanie mocy', 4);
    expect(hits.length).toBeGreaterThan(0);

    const lineHits = searchKnowledge('impedancja falowa linia bezstratna cwiercfalowy', 4);
    expect(lineHits.length).toBeGreaterThan(0);
    const entry = readKnowledgeEntry(lineHits[0].id);
    expect(entry).not.toBeNull();
    expect(entry!.body.length).toBeGreaterThan(50);

    const toolHits = executeAiTool('search_knowledge', { query: 'czwornik macierz ABCD' }, ctx);
    expect(toolHits.result.ok).toBe(true);
    expect(toolHits.widgets.some((w) => w.kind === 'knowledge_sources')).toBe(true);
  });
});
