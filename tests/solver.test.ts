import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { PRESETS } from '../src/data/presets';
import { extractMathVariables } from '../src/engine/math/evaluator';
import { solveCircuitStepByStep } from '../src/engine/solver/stepSolver';
import {
  checkStudentAnswer,
  generateRandomProblem,
  GENERATOR_TOPICS,
  type ProblemDifficulty,
} from '../src/engine/solver/problemGenerator';
import {
  generateCustomProblem,
  GENERATOR_QUICK_PRESETS,
  type GeneratorConfig,
} from '../src/engine/solver/customGenerator';
import { diagnoseCircuit } from '../src/engine/circuit/diagnostics';
import { simulateCircuitSteadyState } from '../src/engine/circuit/mna';
import { analyzeTwoPort } from '../src/engine/circuit/twoPort';
import { StepCircuitDiagram } from '../src/components/Solver/StepCircuitDiagram';

describe('Photomath Step-by-Step Solver', () => {
  it('solves the exact image.png 2-mesh AC problem via MPO with R2||C reduction, Norton->Thevenin source transform, and simplified SVG diagrams', () => {
    const preset = PRESETS.find((p) => p.id === 'dwa-oczka-ac-mpo')!;
    expect(preset).toBeDefined();

    const sol = solveCircuitStepByStep(preset.doc.circuit, {
      target: { kind: 'branch_current', componentId: 'l1', direction: 1 },
      method: 'mpo',
    });

    expect(sol.ok).toBe(true);
    expect(sol.methodUsed).toBe('mpo');
    expect(sol.domain).toBe('ac');
    expect(sol.omega).toBeCloseTo(20, 6);

    // Exact RMS phasor I_L = 2.5 - 2.5j A, peak 5 A, phase -pi/4
    expect(sol.finalAnswer?.complexValue?.re).toBeCloseTo(2.5, 5);
    expect(sol.finalAnswer?.complexValue?.im).toBeCloseTo(-2.5, 5);
    expect(sol.finalAnswer?.primaryLatex).toContain('5\\sin');
    expect(sol.finalAnswer?.primaryLatex).toContain('20t');
    expect(sol.finalAnswer?.primaryLatex).toContain('\\frac{\\pi}{4}');

    // Must include: domain conversion, R2||C parallel reduction, Norton->Thevenin source transform, MPO mesh equations, Cramer solution, final extraction
    const badges = sol.steps.map((s) => s.badge);
    expect(badges.some((b) => b.includes('Redukcja równoległa'))).toBe(true);
    expect(badges.some((b) => b.includes('Norton'))).toBe(true);
    expect(badges.some((b) => b.includes('MPO'))).toBe(true);
    expect(badges.some((b) => b.includes('Cramera'))).toBe(true);

    // Verify simplified circuit diagrams exist on transformation steps AND render to valid SVG!
    const diagramSteps = sol.steps.filter((s) => Boolean(s.diagram));
    expect(diagramSteps.length).toBeGreaterThanOrEqual(4);
    for (const st of diagramSteps) {
      const svgHtml = renderToString(React.createElement(StepCircuitDiagram, { diagram: st.diagram! }));
      expect(svgHtml).toContain('<svg');
      expect(svgHtml).toContain(st.diagram!.title);
    }

    // Verify time-domain waveform matches 5 * sin(20*t - pi/4)
    expect(sol.finalAnswer?.evalTime?.(0)).toBeCloseTo(5 * Math.sin(-Math.PI / 4), 5);
    expect(sol.finalAnswer?.evalTime?.(Math.PI / 80)).toBeCloseTo(0, 5);

    // Reversing current direction flips sign cleanly
    const solUp = solveCircuitStepByStep(preset.doc.circuit, {
      target: { kind: 'branch_current', componentId: 'l1', direction: -1 },
      method: 'mpo',
    });
    expect(solUp.ok).toBe(true);
    expect(solUp.finalAnswer?.complexValue?.re).toBeCloseTo(-2.5, 5);
    expect(solUp.finalAnswer?.complexValue?.im).toBeCloseTo(2.5, 5);
  });

  it('gives identical exact answer for the image.png problem across MPO, MNW, Thevenin, Superposition, and Auto', () => {
    const preset = PRESETS.find((p) => p.id === 'dwa-oczka-ac-mpo')!;
    for (const method of ['auto', 'mpo', 'mnw', 'thevenin', 'superposition'] as const) {
      const sol = solveCircuitStepByStep(preset.doc.circuit, {
        target: { kind: 'branch_current', componentId: 'l1', direction: 1 },
        method,
      });
      expect(sol.ok, `Method ${method} failed: ${sol.error}`).toBe(true);
      expect(sol.finalAnswer?.complexValue?.re, `re mismatch for ${method}`).toBeCloseTo(2.5, 5);
      expect(sol.finalAnswer?.complexValue?.im, `im mismatch for ${method}`).toBeCloseTo(-2.5, 5);
      expect(sol.steps.length).toBeGreaterThanOrEqual(3);
    }
  });

  it('solves EVERY circuit preset in PRESETS cleanly with steps and no errors', () => {
    const circuitPresets = PRESETS.filter((p) => p.doc.circuit.components.length > 0);
    expect(circuitPresets.length).toBeGreaterThan(10);

    for (const preset of circuitPresets) {
      const env = extractMathVariables(preset.doc.mathBlocks);
      const sol = solveCircuitStepByStep(preset.doc.circuit, { method: 'auto', env });
      expect(sol.ok, `Preset "${preset.id}" failed: ${sol.error}`).toBe(true);
      expect(sol.steps.length, `Preset "${preset.id}" produced no steps`).toBeGreaterThanOrEqual(2);
      expect(sol.finalAnswer?.primaryLatex, `Preset "${preset.id}" missing primaryLatex`).toBeTruthy();

      for (const st of sol.steps) {
        if (st.diagram) {
          const html = renderToString(React.createElement(StepCircuitDiagram, { diagram: st.diagram }));
          expect(html).toContain('<svg');
        }
      }
    }
  });

  it('checks student answers accurately (real, complex, and time-domain sinusoids)', () => {
    const preset = PRESETS.find((p) => p.id === 'dwa-oczka-ac-mpo')!;
    const sol = solveCircuitStepByStep(preset.doc.circuit, {
      target: { kind: 'branch_current', componentId: 'l1', direction: 1 },
      method: 'mpo',
    });

    expect(checkStudentAnswer('2.5 - 2.5j', sol.finalAnswer).matched).toBe(true);
    expect(checkStudentAnswer('2,5 - 2,5j', sol.finalAnswer).matched).toBe(true);
    expect(checkStudentAnswer('5*sin(20*t - pi/4)', sol.finalAnswer).matched).toBe(true);
    expect(checkStudentAnswer('5*sin(20*t + pi/4)', sol.finalAnswer).matched).toBe(false);
    expect(checkStudentAnswer('10', sol.finalAnswer).matched).toBe(false);
  });
});

describe('Random Circuit Problem Generator', () => {
  const concreteTopics = GENERATOR_TOPICS.filter((t) => t.id !== 'random').map((t) => t.id);
  const difficulties: ProblemDifficulty[] = ['podstawowy', 'kolokwium', 'egzamin'];

  it('reproduces identical problem from the same seed', () => {
    const a = generateRandomProblem('ac_mpo_source', 'kolokwium', 'MPO-2026');
    const b = generateRandomProblem('ac_mpo_source', 'kolokwium', 'MPO-2026');
    expect(a.statement).toBe(b.statement);
    expect(a.doc.circuit.components.length).toBe(b.doc.circuit.components.length);
  });

  for (const topic of concreteTopics) {
    for (const diff of difficulties) {
      it(`generates valid, simulatable, and step-solvable circuit for "${topic}" (${diff})`, () => {
        const prob = generateRandomProblem(topic, diff, `TEST-${topic}-${diff}`);
        expect(prob.doc.circuit.components.length).toBeGreaterThanOrEqual(4);

        const sim = simulateCircuitSteadyState(prob.doc.circuit);
        const tp = analyzeTwoPort(prob.doc.circuit);
        const diag = diagnoseCircuit(prob.doc.circuit, sim, tp, {});
        expect(diag.isBroken, `Broken circuit in ${topic}/${diff}: ${diag.items.map((i) => i.title).join(', ')}`).toBe(false);

        const sol = solveCircuitStepByStep(prob.doc.circuit, {
          target: prob.recommendedTarget,
          method: prob.recommendedMethod,
        });
        expect(sol.ok, `Solver failed on generated ${topic}/${diff}: ${sol.error}`).toBe(true);
        expect(sol.steps.length).toBeGreaterThanOrEqual(2);
        expect(sol.finalAnswer?.primaryLatex).toBeTruthy();

        // Render every generated step diagram cleanly
        for (const st of sol.steps) {
          if (st.diagram) {
            const html = renderToString(React.createElement(StepCircuitDiagram, { diagram: st.diagram }));
            expect(html).toContain('<svg');
          }
        }
      });
    }
  }
});

describe('Parametric Custom Circuit Generator (method + E/J/R/L/C counts + target)', () => {
  for (const preset of GENERATOR_QUICK_PRESETS) {
    it(`quick preset "${preset.id}" generates exact elements and solves cleanly`, () => {
      const prob = generateCustomProblem({ ...preset.config, seed: `QP-${preset.id}` });
      const comps = prob.doc.circuit.components;

      expect(comps.filter((c) => c.kind === 'voltage_source').length).toBe(preset.config.voltageSources);
      expect(comps.filter((c) => c.kind === 'current_source').length).toBe(preset.config.currentSources);
      expect(comps.filter((c) => c.kind === 'resistor').length).toBe(preset.config.resistors);
      expect(comps.filter((c) => c.kind === 'inductor').length).toBe(preset.config.inductors);
      expect(comps.filter((c) => c.kind === 'capacitor').length).toBe(preset.config.capacitors);

      const sim = simulateCircuitSteadyState(prob.doc.circuit);
      const tp = analyzeTwoPort(prob.doc.circuit);
      const diag = diagnoseCircuit(prob.doc.circuit, sim, tp, {});
      expect(diag.isBroken, `Broken quick preset ${preset.id}: ${diag.items.map((i) => i.title).join(', ')}`).toBe(false);

      const sol = solveCircuitStepByStep(prob.doc.circuit, {
        target: prob.recommendedTarget,
        method: prob.recommendedMethod,
      });
      expect(sol.ok, `Solver failed on ${preset.id}: ${sol.error}`).toBe(true);
      expect(sol.steps.length).toBeGreaterThanOrEqual(2);
      expect(sol.finalAnswer?.primaryLatex).toBeTruthy();
    });
  }

  const customCases: Array<{ name: string; cfg: GeneratorConfig }> = [
    {
      name: '3 voltage sources + 4R + 1L (MPO AC)',
      cfg: { method: 'mpo', askFor: 'current', domain: 'ac', voltageSources: 3, currentSources: 0, resistors: 4, inductors: 1, capacitors: 0, seed: 'C1' },
    },
    {
      name: '0E + 2J + 3R + 1C (pure current sources MNW AC)',
      cfg: { method: 'mnw', askFor: 'node', domain: 'ac', voltageSources: 0, currentSources: 2, resistors: 3, inductors: 0, capacitors: 1, seed: 'C2' },
    },
    {
      name: 'minimal 1E + 1R single-loop DC',
      cfg: { method: 'reduction', askFor: 'current', domain: 'dc', voltageSources: 1, currentSources: 0, resistors: 1, inductors: 0, capacitors: 0, seed: 'C3' },
    },
    {
      name: 'passive RLC Z_AB (0E, 0J, 2R, 1L, 1C)',
      cfg: { method: 'reduction', askFor: 'equivalent_z', domain: 'ac', voltageSources: 0, currentSources: 0, resistors: 2, inductors: 1, capacitors: 1, seed: 'C4' },
    },
    {
      name: '2E + 1J + 3R + 1L + 1C (Superposition 2ω)',
      cfg: { method: 'superposition', askFor: 'voltage', domain: 'multi_freq', voltageSources: 2, currentSources: 1, resistors: 3, inductors: 1, capacitors: 1, seed: 'C5' },
    },
    {
      name: 'Laplace RL transient (1E, 2R, 1L)',
      cfg: { method: 'laplace', askFor: 'current', domain: 'dc', voltageSources: 1, currentSources: 0, resistors: 2, inductors: 1, capacitors: 0, seed: 'C6' },
    },
    {
      name: 'Power balance target (1E, 1J, 2R, 1L, 1C)',
      cfg: { method: 'mpo', askFor: 'power', domain: 'ac', voltageSources: 1, currentSources: 1, resistors: 2, inductors: 1, capacitors: 1, seed: 'C7' },
    },
    {
      name: 'Thévenin with E + J + R + L + C',
      cfg: { method: 'thevenin', askFor: 'thevenin', domain: 'ac', voltageSources: 1, currentSources: 1, resistors: 2, inductors: 1, capacitors: 1, seed: 'C8' },
    },
  ];

  for (const tc of customCases) {
    it(`synthesizes and solves custom config: ${tc.name}`, () => {
      const prob = generateCustomProblem(tc.cfg);
      const sim = simulateCircuitSteadyState(prob.doc.circuit);
      const tp = analyzeTwoPort(prob.doc.circuit);
      const diag = diagnoseCircuit(prob.doc.circuit, sim, tp, {});
      expect(diag.isBroken, `Broken custom case "${tc.name}": ${diag.items.map((i) => i.title).join(', ')}`).toBe(false);

      const sol = solveCircuitStepByStep(prob.doc.circuit, {
        target: prob.recommendedTarget,
        method: prob.recommendedMethod,
      });
      expect(sol.ok, `Solver failed on "${tc.name}": ${sol.error}`).toBe(true);
      expect(sol.steps.length).toBeGreaterThanOrEqual(2);
      expect(sol.finalAnswer?.primaryLatex).toBeTruthy();
    });
  }
});
