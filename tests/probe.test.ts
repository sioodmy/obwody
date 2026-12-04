import { describe, expect, it } from 'vitest';
import { PRESETS } from '../src/data/presets';
import { simulateCircuitSteadyState } from '../src/engine/circuit/mna';
import { buildWireFlowModel } from '../src/engine/circuit/wireFlow';
import {
  computeMultiFreqRms,
  computeSegmentCurrentSummary,
  currentDirectionArrow,
  findCircuitProbeTarget,
  formatComponentSpec,
  formatEngValue,
  formatSourceFormula,
  pickStableScale,
  formatWithScale,
} from '../src/engine/circuit/probe';

describe('Circuit probe & measurement formatting', () => {
  it('formats source formulas cleanly without ugly raw * or sqrt syntax', () => {
    const preset = PRESETS.find((p) => p.id === 'harmoniczne')!;
    const e1 = preset.doc.circuit.components.find((c) => c.id === 'e1')!;
    const e2 = preset.doc.circuit.components.find((c) => c.id === 'e2')!;
    const iz = preset.doc.circuit.components.find((c) => c.id === 'iz')!;

    expect(formatSourceFormula(e1)).toBe('6√2 sin(t) V');
    expect(formatSourceFormula(e2)).toBe('6 sin(2t + π/4) V');
    expect(formatSourceFormula(iz)).toBe('5√2 sin(3t) A');

    const r = preset.doc.circuit.components.find((c) => c.id === 'r1')!;
    expect(formatComponentSpec(r)).toEqual({ typeName: 'Rezystor', spec: '2/3 Ω' });
  });

  it('computes accurate multi-frequency RMS potentials and KCL wire currents on harmoniczne preset', () => {
    const preset = PRESETS.find((p) => p.id === 'harmoniczne')!;
    const circuit = preset.doc.circuit;
    const sim = simulateCircuitSteadyState(circuit);
    expect(sim.ok).toBe(true);
    expect(sim.mode).toBe('multi_freq');

    // Node above e1 has potential e1(t) = 6*sqrt(2)*sin(t) -> RMS = 6 V (NOT 0 V!)
    const e1NodeId = sim.pinToNode['e1:1'];
    const e1Node = sim.nodes.find((n) => n.nodeId === e1NodeId)!;
    const v1Rms = computeMultiFreqRms(e1Node.harmonics.map((h) => h.potential));
    expect(v1Rms).toBeCloseTo(6, 5);

    // Top horizontal wire segment entering iz carries iz(t) = 5*sqrt(2)*sin(3t) -> RMS = 5 A
    const flow = buildWireFlowModel(circuit, 'dc_ac');
    const topLeftSeg = flow.segments.find(
      (s) => s.ay === 120 && s.by === 120 && Math.min(s.ax, s.bx) === 140 && Math.max(s.ax, s.bx) === 260
    )!;
    expect(topLeftSeg).toBeDefined();
    const segSummary = computeSegmentCurrentSummary(topLeftSeg, sim);
    expect(segSummary.totalRms).toBeCloseTo(5, 5);
  });

  it('hit-tests components, junctions, and arbitrary points along wires accurately', () => {
    const preset = PRESETS.find((p) => p.id === 'harmoniczne')!;
    const circuit = preset.doc.circuit;
    const sim = simulateCircuitSteadyState(circuit);
    const flow = buildWireFlowModel(circuit, 'dc_ac');

    // Hover directly on resistor R at (300, 260)
    const hitR = findCircuitProbeTarget(300, 260, 1, circuit, sim, flow.segments);
    expect(hitR?.kind).toBe('component');
    if (hitR?.kind === 'component') expect(hitR.comp.id).toBe('r1');

    // Hover on junction (300, 200) where C, R, L meet
    const hitJunction = findCircuitProbeTarget(301, 200, 1, circuit, sim, flow.segments);
    expect(hitJunction?.kind).toBe('junction');
    if (hitJunction?.kind === 'junction') {
      expect(hitJunction.connectedLabels).toEqual(expect.arrayContaining(['C', 'R', 'L']));
    }

    // Hover near top wire midpoint (200, 123) -> snaps orthogonally onto (200, 120)
    const hitWire = findCircuitProbeTarget(200, 123, 1, circuit, sim, flow.segments);
    expect(hitWire?.kind).toBe('wire');
    if (hitWire?.kind === 'wire') {
      expect(hitWire.pointWorld.x).toBeCloseTo(200, 3);
      expect(hitWire.pointWorld.y).toBeCloseTo(120, 3);
    }

    // Hover empty canvas far from circuit
    const hitEmpty = findCircuitProbeTarget(20, 20, 1, circuit, sim, flow.segments);
    expect(hitEmpty).toBeNull();
  });

  it('formats engineering units, stable live scales, and flow arrows cleanly', () => {
    expect(formatEngValue(0, 'V')).toBe('0 V');
    expect(formatEngValue(-0.0045, 'A')).toBe('−4.5 mA');
    expect(formatEngValue(2500, 'W')).toBe('2.5 kW');
    expect(formatEngValue(12.34, 'V')).toBe('12.3 V');

    const scale = pickStableScale(6, 'V');
    expect(scale.unitLabel).toBe('V');
    expect(formatWithScale(0.01, scale, { signed: true })).toBe('+0.01 V');
    expect(formatWithScale(-3.456, scale, { signed: true })).toBe('−3.46 V');

    expect(currentDirectionArrow(0, 0, 100, 0, 1.2)).toBe('→');
    expect(currentDirectionArrow(0, 0, 100, 0, -1.2)).toBe('←');
    expect(currentDirectionArrow(0, 0, 0, 100, 1.2)).toBe('↓');
    expect(currentDirectionArrow(0, 0, 0, 100, -1.2)).toBe('↑');
  });
});
