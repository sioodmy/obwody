import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { App } from '../src/App';
import { PRESETS } from '../src/data/presets';
import { defaultSourceConfig, type CircuitData } from '../src/types/circuit';
import { extractMathVariables } from '../src/engine/math/evaluator';
import { simulateCircuitSteadyState } from '../src/engine/circuit/mna';
import { analyzeTwoPort } from '../src/engine/circuit/twoPort';
import { diagnoseCircuit, findFloatingPins } from '../src/engine/circuit/diagnostics';

describe('Student-friendly Circuit Doctor diagnostics & UX integrity', () => {
  it('All built-in solved presets produce zero false-positive errors or floating pins', () => {
    for (const preset of PRESETS) {
      if (preset.id === 'blank') continue;
      const env = extractMathVariables(preset.doc.mathBlocks);
      const sim = simulateCircuitSteadyState(preset.doc.circuit, env);
      const tp = analyzeTwoPort(preset.doc.circuit, env);
      const diag = diagnoseCircuit(preset.doc.circuit, sim, tp, env);

      expect(diag.floatingPins, `Preset "${preset.id}" should have no floating pins`).toEqual([]);
      expect(diag.hasActionableIssue, `Preset "${preset.id}" should have no actionable issues`).toBe(false);
    }
  });

  it('Detects unconnected (floating) pins and populates openPinKeys accurately', () => {
    const circuit: CircuitData = {
      defaultOmegaExpr: '0',
      laplaceInitMode: 'steady_state',
      couplings: [],
      components: [
        {
          id: 'e1',
          kind: 'voltage_source',
          label: 'E1',
          x: 100,
          y: 200,
          rotation: 270,
          valueExpr: '',
          source: { ...defaultSourceConfig('dc'), dcExpr: '12' },
        },
        { id: 'r1', kind: 'resistor', label: 'R1', x: 240, y: 160, rotation: 0, valueExpr: '100' },
        { id: 'g1', kind: 'ground', label: 'GND', x: 100, y: 260, rotation: 0, valueExpr: '' },
      ],
      wires: [
        // Connect E1 top (100,160) to R1 left (200,160), leave R1 right (280,160) unconnected!
        { id: 'w1', points: [{ x: 100, y: 160 }, { x: 200, y: 160 }] },
      ],
    };

    const floating = findFloatingPins(circuit);
    expect(floating.some((p) => p.compId === 'r1' && p.pinIndex === 1)).toBe(true);

    const sim = simulateCircuitSteadyState(circuit, {});
    const tp = analyzeTwoPort(circuit, {});
    const diag = diagnoseCircuit(circuit, sim, tp, {});
    expect(diag.hasActionableIssue).toBe(true);
    expect(diag.openPinKeys.has('r1:1')).toBe(true);
    expect(diag.items.some((it) => it.id === 'floating-pins')).toBe(true);
  });

  it('Diagnoses a shorted ideal voltage source in plain Polish', () => {
    const circuit: CircuitData = {
      defaultOmegaExpr: '0',
      laplaceInitMode: 'steady_state',
      couplings: [],
      components: [
        {
          id: 'e1',
          kind: 'voltage_source',
          label: 'E1',
          x: 100,
          y: 200,
          rotation: 270,
          valueExpr: '',
          source: { ...defaultSourceConfig('dc'), dcExpr: '12' },
        },
        { id: 'g1', kind: 'ground', label: 'GND', x: 100, y: 260, rotation: 0, valueExpr: '' },
      ],
      wires: [
        // Direct wire shorting E1 top (100,160) to E1 bottom (100,240)
        { id: 'w1', points: [{ x: 100, y: 160 }, { x: 160, y: 160 }, { x: 160, y: 240 }, { x: 100, y: 240 }] },
      ],
    };

    const sim = simulateCircuitSteadyState(circuit, {});
    const tp = analyzeTwoPort(circuit, {});
    const diag = diagnoseCircuit(circuit, sim, tp, {});

    expect(diag.isBroken).toBe(true);
    expect(diag.items.some((it) => it.id === 'shorted-vsource')).toBe(true);
  });

  it('Flags controlled sources missing controlRef and undefined variables with 1-click fixes', () => {
    const circuit: CircuitData = {
      defaultOmegaExpr: '0',
      laplaceInitMode: 'steady_state',
      couplings: [],
      components: [
        { id: 'r1', kind: 'resistor', label: 'R1', x: 200, y: 140, rotation: 0, valueExpr: 'Rx' },
        { id: 'ed1', kind: 'ccvs', label: 'Ed1', x: 200, y: 240, rotation: 0, valueExpr: '2' },
        { id: 'g1', kind: 'ground', label: 'GND', x: 160, y: 260, rotation: 0, valueExpr: '' },
      ],
      wires: [
        { id: 'w1', points: [{ x: 160, y: 140 }, { x: 160, y: 240 }] },
        { id: 'w2', points: [{ x: 240, y: 140 }, { x: 240, y: 240 }] },
      ],
    };

    const sim = simulateCircuitSteadyState(circuit, {});
    const tp = analyzeTwoPort(circuit, {});
    const diag = diagnoseCircuit(circuit, sim, tp, {});

    const varItem = diag.items.find((it) => it.id === 'undef-var-Rx');
    expect(varItem).toBeDefined();
    expect(varItem?.action?.kind).toBe('define_var');

    const ctrlItem = diag.items.find((it) => it.id === 'missing-ctrl-ed1');
    expect(ctrlItem).toBeDefined();
    expect(ctrlItem?.action?.kind).toBe('select_component');
  });

  it('App SSR renders labeled student-friendly toolbar and quick help trigger cleanly', () => {
    const html = renderToString(React.createElement(App));
    expect(html).toContain('Jak zacząć?');
    expect(html).toContain('Pomiary');
    expect(html).toContain('Przewód');
    expect(html).toContain('Źródło U');
    expect(html).toContain('Masa');
    expect(html).toContain('Dokumentacja');
  });
});
