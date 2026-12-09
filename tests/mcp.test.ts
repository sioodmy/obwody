import { describe, expect, it } from 'vitest';
import { callTool, TOOLS } from '../mcp/handlers';
import { PRESETS } from '../src/data/presets';

type Json = Record<string, any>;

const divider: Json = {
  elements: [
    { id: 'V1', type: 'V', nodes: ['in', '0'], dc: '12' },
    { id: 'R1', type: 'R', nodes: ['in', 'out'], value: '1k' },
    { id: 'R2', type: 'R', nodes: ['out', '0'], value: '1k' },
  ],
};

const rcStep: Json = {
  elements: [
    { id: 'V1', type: 'V', nodes: ['in', '0'], time: '10*u(t)' },
    { id: 'R1', type: 'R', nodes: ['in', 'out'], value: '1k' },
    { id: 'C1', type: 'C', nodes: ['out', '0'], value: '1u' },
  ],
  laplaceInitMode: 'zero',
};

describe('MCP circuit tools', () => {
  it('exposes the expected tool set', () => {
    expect(TOOLS.map((tool) => tool.name)).toEqual([
      'simulate_circuit',
      'simulate_transient',
      'analyze_methods',
      'analyze_two_port',
      'check_circuit',
      'circuit_guide',
      'evaluate_script',
    ]);
    for (const tool of TOOLS) {
      expect(tool.description.length).toBeGreaterThan(20);
      expect(tool.inputSchema.type).toBe('object');
    }
  });

  it('solves a DC divider with intuitive source polarity', () => {
    const result = callTool('simulate_circuit', divider);
    expect(result.ok).toBe(true);
    const nodes = result.nodes as Json;
    expect(nodes.in.V).toBeCloseTo(12, 6);
    expect(nodes.out.V).toBeCloseTo(6, 6);
    const branches = result.branches as Json;
    expect(branches.V1.I).toBeCloseTo(0.006, 9);
    expect(branches.R1.I).toBeCloseTo(0.006, 9);
    expect(branches.R2.U).toBeCloseTo(6, 6);
    expect(branches.R2.P).toBeCloseTo(0.036, 9);
  });

  it('solves an AC RC low-pass at the cutoff frequency', () => {
    const result = callTool('simulate_circuit', {
      elements: [
        { id: 'V1', type: 'V', nodes: ['in', '0'], ac: { amp: '10', omega: '1000' } },
        { id: 'R1', type: 'R', nodes: ['in', 'out'], value: '1k' },
        { id: 'C1', type: 'C', nodes: ['out', '0'], value: '1u' },
      ],
      omega: '1000',
    });
    expect(result.ok).toBe(true);
    const nodes = result.nodes as Json;
    expect(nodes.in.V.mag).toBeCloseTo(10 / Math.SQRT2, 4);
    expect(nodes.out.V.mag).toBeCloseTo(5, 4);
    expect(nodes.out.V.deg).toBeCloseTo(-45, 4);
  });

  it('samples transient signals with exact initial conditions', () => {
    const result = callTool('simulate_transient', {
      ...rcStep,
      signals: ['u_C1(t)'],
      times: [0, 0.001, 0.005],
    });
    expect(result.ok).toBe(true);
    const signal = (result.signals as Json)['U:C1'];
    expect(signal).toBeDefined();
    expect(signal.samples[0].value).toBeCloseTo(0);
    expect(signal.samples[1].value).toBeCloseTo(10 * (1 - Math.exp(-1)), 4);
    expect(signal.samples[2].value).toBeCloseTo(10 * (1 - Math.exp(-5)), 4);
    const initial = (result.initialConditions as Json[])[0];
    expect(initial.kind).toBe('capacitor');
    expect(initial.value).toBeCloseTo(0);
  });

  it('computes a Thevenin/Norton equivalent and symbolic resistance', () => {
    const result = callTool('analyze_two_port', {
      ...divider,
      port: { a: 'out', b: '0' },
    });
    expect(result.ok).toBe(true);
    expect((result.thevenin as Json).Eg).toBeCloseTo(6);
    expect((result.thevenin as Json).Zg).toBeCloseTo(500);
    expect((result.norton as Json).Ig).toBeCloseTo(0.012);
    expect((result.norton as Json).Yg).toBeCloseTo(0.002);

    const passive = callTool('analyze_two_port', {
      elements: [
        { id: 'R1', type: 'R', nodes: ['a', 'b'], value: 'R' },
        { id: 'R2', type: 'R', nodes: ['b', '0'], value: '2*R' },
      ],
      port: { a: 'a', b: '0' },
      ground: '0',
    });
    expect(passive.ok).toBe(true);
    expect((passive.symbolic as Json).Z_AB_R).toContain('3R');
  });

  it('solves a VCVS with a control reference', () => {
    const result = callTool('simulate_circuit', {
      elements: [
        { id: 'V1', type: 'V', nodes: ['in', '0'], dc: '10' },
        { id: 'R1', type: 'R', nodes: ['in', '0'], value: '1k' },
        { id: 'E1', type: 'E', nodes: ['out', '0'], value: '2', control: 'R1' },
        { id: 'R2', type: 'R', nodes: ['out', '0'], value: '1k' },
      ],
    });
    expect(result.ok).toBe(true);
    expect((result.nodes as Json).out.V).toBeCloseTo(20, 6);
  });

  it('uses the declared current-source direction', () => {
    const circuitWith = (nodes: string[]): Json => ({
      elements: [
        { id: 'I1', type: 'I', nodes, dc: '1m' },
        { id: 'R1', type: 'R', nodes: ['a', '0'], value: '1k' },
      ],
    });
    const intoA = callTool('simulate_circuit', circuitWith(['0', 'a']));
    expect(intoA.ok).toBe(true);
    expect((intoA.nodes as Json).a.V).toBeCloseTo(1, 6);

    const outOfA = callTool('simulate_circuit', circuitWith(['a', '0']));
    expect(outOfA.ok).toBe(true);
    expect((outOfA.nodes as Json).a.V).toBeCloseTo(-1, 6);
  });

  it('warns when a time-domain source is used in steady-state analysis', () => {
    const result = callTool('simulate_circuit', rcStep);
    expect(result.ok).toBe(true);
    expect((result.warnings as string[]).some((warning) => warning.includes('simulate_transient'))).toBe(
      true
    );
  });

  it('rejects invalid element input with a helpful message', () => {
    const result = callTool('simulate_circuit', {
      elements: [{ type: 'R', nodes: ['a', '0'] }],
    });
    expect(result.ok).toBe(false);
    expect(String(result.error)).toContain('needs a "value"');

    const duplicate = callTool('simulate_circuit', {
      elements: [
        { id: 'R1', type: 'R', nodes: ['a', '0'], value: '1' },
        { id: 'R1', type: 'R', nodes: ['a', '0'], value: '2' },
      ],
    });
    expect(duplicate.ok).toBe(false);
    expect(String(duplicate.error)).toContain('Duplicate element id');
  });

  it('detects parallel ideal voltage sources', () => {
    const result = callTool('check_circuit', {
      elements: [
        { id: 'V1', type: 'V', nodes: ['in', '0'], dc: '12' },
        { id: 'V2', type: 'V', nodes: ['in', '0'], dc: '5' },
      ],
    });
    expect(result.ok).toBe(false);
    expect((result.issues as Json[]).some((issue) => issue.code === 'parallel-voltage-sources')).toBe(
      true
    );
  });

  it('accepts a native schematic exported from the app', () => {
    const preset = PRESETS.find((entry) => entry.id === 'siec-rezystorow')!;
    const result = callTool('analyze_two_port', { schematic: preset.doc.circuit });
    expect(result.ok).toBe(true);
    const symbolic = result.symbolic as Json;
    expect(symbolic.Z_AB_R ?? symbolic.Z_AB_jw ?? symbolic.Z_AB_s).toBeTruthy();
  });

  it('returns the guide without touching the solver', () => {
    const result = callTool('circuit_guide', {});
    expect(result.ok).toBe(true);
    expect(String(result.guide)).toContain('## Netlist format');
  });
});
