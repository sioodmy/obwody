import { describe, expect, it } from 'vitest';
import { findParallelVoltmeter, findWireInsertion, splitWireForInsertion } from '../src/engine/circuit/insertion';
import { buildNetlist } from '../src/engine/circuit/netlist';
import { simulateCircuitSteadyState } from '../src/engine/circuit/mna';
import { defaultSourceConfig, rotateOffset, type CircuitComponent, type CircuitData, type WirePoint } from '../src/types/circuit';

function circuitWithWire(points: WirePoint[]): CircuitData {
  return {
    components: [], wires: [{ id: 'wire', points }], couplings: [],
    defaultOmegaExpr: '0', laplaceInitMode: 'zero',
  };
}

function insert(circuit: CircuitData, point: WirePoint, kind: CircuitComponent['kind'] = 'resistor'): CircuitData {
  const target = findWireInsertion(circuit, kind, point);
  expect(target).not.toBeNull();
  expect(target?.blockedReason).toBeUndefined();
  const component: CircuitComponent = {
    id: 'inserted', kind, label: 'Inserted', x: target!.x, y: target!.y,
    rotation: target!.rotation, valueExpr: '100',
  };
  return {
    ...circuit, components: [...circuit.components, component],
    wires: splitWireForInsertion(circuit.wires, target!, component.id),
  };
}

const loop: CircuitData = {
  ...circuitWithWire([{ x: 0, y: 120 }, { x: 240, y: 120 }]),
  components: [
    { id: 'source', label: 'E', kind: 'voltage_source', x: 0, y: 160, rotation: 270,
      valueExpr: '', source: { ...defaultSourceConfig(), dcExpr: '12' } },
    { id: 'load', label: 'R', kind: 'resistor', x: 280, y: 120, rotation: 0, valueExpr: '100' },
    { id: 'ground', label: 'GND', kind: 'ground', x: 0, y: 260, rotation: 0, valueExpr: '' },
  ],
  wires: [
    { id: 'supply', points: [{ x: 0, y: 120 }, { x: 240, y: 120 }] },
    { id: 'return', points: [{ x: 320, y: 120 }, { x: 400, y: 120 }, { x: 400, y: 240 }, { x: 0, y: 240 }, { x: 0, y: 200 }] },
  ],
};

describe('Inserting components in existing circuits', () => {
  it.each([
    [[{ x: 0, y: 0 }, { x: 240, y: 0 }], { x: 101, y: 4 }, 0],
    [[{ x: 240, y: 0 }, { x: 0, y: 0 }], { x: 101, y: -4 }, 0],
    [[{ x: 0, y: 0 }, { x: 0, y: 240 }], { x: 4, y: 101 }, 90],
    [[{ x: 0, y: 240 }, { x: 0, y: 0 }], { x: -4, y: 101 }, 90],
  ] as const)('snaps and splits wires in either direction: %j', (points, point, rotation) => {
    const circuit = circuitWithWire([...points]);
    const result = insert(circuit, point);
    expect(result.components[0].rotation).toBe(rotation);
    expect(result.wires).toHaveLength(2);
    expect(new Set(result.wires.map(wire => wire.id)).size).toBe(2);
    const netlist = buildNetlist(result);
    expect(netlist.compNodes.inserted[0]).not.toBe(netlist.compNodes.inserted[1]);
    expect(circuit.wires[0].points).toEqual(points);
  });

  it('uses a continuous run with redundant vertices and retains junctions outside the gap', () => {
    const circuit = circuitWithWire([
      { x: 0, y: 80 }, { x: 0, y: 0 }, { x: 20, y: 0 }, { x: 60, y: 0 },
      { x: 100, y: 0 }, { x: 180, y: 0 }, { x: 240, y: 0 }, { x: 240, y: 80 },
    ]);
    circuit.wires.push({ id: 'crossing', points: [{ x: 20, y: -20 }, { x: 20, y: 20 }] });
    const result = insert(circuit, { x: 140, y: 0 });
    expect(result.wires[0].points).toContainEqual({ x: 20, y: 0 });
    expect(result.wires[0].points[0]).toEqual({ x: 0, y: 80 });
    expect(result.wires[1].points.at(-1)).toEqual({ x: 240, y: 80 });
    const netlist = buildNetlist(result);
    expect(netlist.wireToNode.crossing).toBe(netlist.compNodes.inserted[0]);
  });

  it.each([0, 80])('fits an element at an endpoint without zero-length wires (%s)', x => {
    const result = insert(circuitWithWire([{ x: 0, y: 0 }, { x: 80, y: 0 }]), { x, y: 0 });
    expect(result.components[0].x).toBe(40);
    expect(result.wires).toEqual([]);
  });

  it('rejects short runs, branches, crossings, overlapping wires and occupied pins', () => {
    const short = circuitWithWire([{ x: 0, y: 0 }, { x: 60, y: 0 }]);
    expect(findWireInsertion(short, 'resistor', { x: 20, y: 0 })?.blockedReason).toBeTruthy();
    for (const points of [
      [{ x: 100, y: 0 }, { x: 100, y: 80 }],
      [{ x: 100, y: -40 }, { x: 100, y: 80 }],
      [{ x: 40, y: 0 }, { x: 200, y: 0 }],
      [{ x: 80, y: -20 }, { x: 120, y: 20 }],
    ]) {
      const circuit = circuitWithWire([{ x: 0, y: 0 }, { x: 240, y: 0 }]);
      circuit.wires.push({ id: 'branch', points });
      const target = findWireInsertion(circuit, 'ammeter', { x: 100, y: 0 });
      expect(target?.blockedReason).toBeTruthy();
      expect(splitWireForInsertion(circuit.wires, target!, 'inserted')).toBe(circuit.wires);
    }
    const circuit = circuitWithWire([{ x: 0, y: 0 }, { x: 240, y: 0 }]);
    circuit.components.push({ id: 'gnd', kind: 'ground', label: 'GND', x: 100, y: 20, rotation: 0, valueExpr: '' });
    expect(findWireInsertion(circuit, 'resistor', { x: 100, y: 0 })?.blockedReason).toBeTruthy();
    expect(findWireInsertion(circuit, 'ground', { x: 100, y: 0 })).toBeNull();
    expect(findWireInsertion(circuit, 'switch_spdt', { x: 100, y: 0 })).toBeNull();
    expect(findWireInsertion(circuit, 'resistor', { x: 100, y: 40 })).toBeNull();
  });

  it('keeps branches attached at the new pins', () => {
    const circuit = circuitWithWire([{ x: 0, y: 0 }, { x: 240, y: 0 }]);
    circuit.wires.push({ id: 'branch', points: [{ x: 60, y: 0 }, { x: 60, y: 80 }] });
    const result = insert(circuit, { x: 100, y: 0 });
    const netlist = buildNetlist(result);
    expect(netlist.wireToNode.branch).toBe(netlist.compNodes.inserted[0]);
  });

  it('inserts a resistor in series without leaving a bypass', () => {
    const result = simulateCircuitSteadyState(insert(loop, { x: 120, y: 120 }), {});
    expect(result.ok, result.warnings.join(', ')).toBe(true);
    expect(result.branches.load.current.re).toBeCloseTo(0.06);
    expect(result.branches.inserted.voltage.re).toBeCloseTo(6);
  });

  it('inserts an ammeter in series without changing the circuit current', () => {
    const result = simulateCircuitSteadyState(insert(loop, { x: 120, y: 120 }, 'ammeter'), {});
    expect(result.ok, result.warnings.join(', ')).toBe(true);
    expect(result.branches.inserted.current.re).toBeCloseTo(0.12);
    expect(result.branches.load.current.re).toBeCloseTo(0.12);
  });

  it.each([0, 90, 180, 270] as const)('adds a parallel voltmeter with correct polarity at rotation %s°', rotation => {
    const turnPoint = (point: WirePoint) => {
      const { dx: x, dy: y } = rotateOffset(point.x, point.y, rotation);
      return { x, y };
    };
    const circuit: CircuitData = {
      ...loop,
      components: loop.components.map(comp => ({
        ...comp, ...turnPoint(comp), rotation: (comp.rotation + rotation) % 360 as CircuitComponent['rotation'],
      })),
      wires: loop.wires.map(wire => ({ ...wire, points: wire.points.map(turnPoint) })),
    };
    const placement = findParallelVoltmeter(circuit, 'load');
    expect(placement).not.toBeNull();
    const meter: CircuitComponent = { id: 'meter', label: 'V1', kind: 'voltmeter', valueExpr: '',
      x: placement!.x, y: placement!.y, rotation: placement!.rotation };
    const measured = {
      ...circuit, components: [...circuit.components, meter],
      wires: [...circuit.wires, ...placement!.wires.map((points, i) => ({ id: `meter${i}`, points }))],
    };
    const result = simulateCircuitSteadyState(measured, {});
    expect(result.ok, result.warnings.join(', ')).toBe(true);
    expect(result.branches.meter.voltage.re).toBeCloseTo(12);
    expect(result.branches.load.current.re).toBeCloseTo(0.12);
    expect(result.branches.meter.current.re).toBe(0);
  });

  it('preserves voltage source polarity when adding a parallel voltmeter', () => {
    const placement = findParallelVoltmeter(loop, 'source');
    expect(placement).not.toBeNull();
    const measured: CircuitData = {
      ...loop,
      components: [...loop.components, { id: 'meter', label: 'V1', kind: 'voltmeter', valueExpr: '',
        x: placement!.x, y: placement!.y, rotation: placement!.rotation }],
      wires: [...loop.wires, ...placement!.wires.map((points, i) => ({ id: `meter${i}`, points }))],
    };
    const result = simulateCircuitSteadyState(measured, {});
    expect(result.ok, result.warnings.join(', ')).toBe(true);
    expect(result.branches.meter.voltage.re).toBeCloseTo(result.branches.source.voltage.re);
  });

  it('finds another side for a parallel voltmeter when a wire occupies the first choice', () => {
    const circuit = structuredClone(loop);
    circuit.wires.push({ id: 'obstacle', points: [{ x: 260, y: 40 }, { x: 300, y: 40 }] });
    const placement = findParallelVoltmeter(circuit, 'load');
    expect(placement).not.toBeNull();
    expect(placement!.y).not.toBe(40);
    expect(findParallelVoltmeter(circuit, 'ground')).toBeNull();
  });

  it('avoids an unrelated pin along a new voltmeter lead', () => {
    const circuit = structuredClone(loop);
    circuit.components.push({ id: 'unrelated', label: 'R2', kind: 'resistor', x: 200, y: 80, rotation: 0, valueExpr: '100' });
    const placement = findParallelVoltmeter(circuit, 'load');
    expect(placement).not.toBeNull();
    expect(placement!.y).toBeGreaterThan(120);
  });
});
