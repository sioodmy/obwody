import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { App } from '../src/App';
import { PRESETS } from '../src/data/presets';
import { extractMathVariables, evaluateWorksheet } from '../src/engine/math/evaluator';
import { simulateCircuitSteadyState } from '../src/engine/circuit/mna';
import { analyzeTwoPort } from '../src/engine/circuit/twoPort';
import { analyzeCircuitMethods } from '../src/engine/circuit/methods';
import { solveCircuitLaplace } from '../src/engine/circuit/laplaceCircuit';
import { buildWireFlowModel, evaluateSegmentCurrent } from '../src/engine/circuit/wireFlow';
import { c } from '../src/engine/complex';
import { DIM_A, DIM_NONE, DIM_OHM, DIM_V, DIM_WATT } from '../src/engine/units';

describe('Presets integrity — all schematics, math blocks & solvers verify cleanly', () => {
  it('App renders cleanly without runtime exceptions', () => {
    const html = renderToString(React.createElement(App));
    expect(html).toContain('obwody');
    expect(html).toContain('Symulacja');
  });

  it('Student-friendly syntax: single "=" assignment and Polish decimal comma "0,5" work seamlessly', () => {
    const ws = evaluateWorksheet([
      { id: 'a', x: 0, y: 0, expr: 'R1 = 100 Ω' },
      { id: 'b', x: 0, y: 40, expr: 'k = 0,5' },
      { id: 'c', x: 0, y: 80, expr: 'R2 = R1 * k' },
      { id: 'd', x: 0, y: 120, expr: 'solve(x + 4 = 10, x)' },
    ]);
    expect(ws.results['a'].error).toBeUndefined();
    expect(ws.results['b'].error).toBeUndefined();
    expect(ws.realEnv['R1']).toBeCloseTo(100, 6);
    expect(ws.realEnv['k']).toBeCloseTo(0.5, 6);
    expect(ws.realEnv['R2']).toBeCloseTo(50, 6);
    expect(ws.realEnv['x']).toBeCloseTo(6, 6);
  });

  it('KCL wire flow model conserves exact current along every wire segment & T-junction', () => {
    const zad5 = PRESETS.find((p) => p.id === 'oczka')!.doc;
    const sim = simulateCircuitSteadyState(zad5.circuit);
    const flow = buildWireFlowModel(zad5.circuit, 'dc_ac');
    const compI: Record<string, number> = {};
    for (const [cid, br] of Object.entries(sim.branches)) {
      compI[cid] = br.current.re;
    }
    // Check wire feeding R1 (between E1 top (120,180) and R1 left (180,140)) carries exact I1 = 7 A!
    const segFromE1 = flow.segments.find(
      (s) => (s.ax === 120 && s.ay === 140 && s.bx === 180 && s.by === 140) ||
             (s.bx === 120 && s.by === 140 && s.ax === 180 && s.ay === 140)
    );
    expect(segFromE1).toBeDefined();
    expect(Math.abs(evaluateSegmentCurrent(segFromE1!, compI))).toBeCloseTo(7, 5);

    // Check wire going down into R2 (320,140 -> 320,180) carries exact I2 = 5 A!
    const segToR2 = flow.segments.find(
      (s) => (s.ax === 320 && s.ay === 140 && s.bx === 320 && s.by === 180) ||
             (s.bx === 320 && s.by === 140 && s.ax === 320 && s.ay === 180)
    );
    expect(segToR2).toBeDefined();
    expect(Math.abs(evaluateSegmentCurrent(segToR2!, compI))).toBeCloseTo(5, 5);
  });

  for (const preset of PRESETS) {
    it(`Preset "${preset.id}" evaluates without errors`, () => {
      const { doc } = preset;
      const realEnv = extractMathVariables(doc.mathBlocks);
      const hasComponents = doc.circuit.components.length > 0;

      const sim = hasComponents ? simulateCircuitSteadyState(doc.circuit, realEnv) : null;
      if (sim) {
        expect(sim.ok).toBe(true);
      }

      const tp = hasComponents ? analyzeTwoPort(doc.circuit, realEnv) : null;

      // Build circuit bindings just like store
      const specials: Record<string, { val: ReturnType<typeof c>; dim: typeof DIM_NONE }> = {};
      if (tp?.ok) {
        specials['Z_AB'] = { val: tp.zg, dim: DIM_OHM };
        specials['R_AB'] = { val: tp.zg, dim: DIM_OHM };
        specials['Z_g'] = { val: tp.zg, dim: DIM_OHM };
        specials['E_g'] = { val: tp.eg, dim: DIM_V };
        specials['I_g'] = { val: tp.ig, dim: DIM_A };
        if (tp.matching) specials['P_max'] = { val: c(tp.matching.pMax, 0), dim: DIM_WATT };
      }
      const ws = evaluateWorksheet(doc.mathBlocks, {
        componentValues: {},
        specials,
        probeNode: (lbl) => sim?.nodes.find((n) => n.name === lbl)?.potential ?? null,
        probeVoltage: (lbl) => Object.values(sim?.branches ?? {}).find((b) => b.label === lbl)?.voltage ?? null,
        probeCurrent: (lbl) => Object.values(sim?.branches ?? {}).find((b) => b.label === lbl)?.current ?? null,
        probeImpedance: (lbl) => Object.values(sim?.branches ?? {}).find((b) => b.label === lbl)?.impedance ?? null,
        probePower: (lbl) => Object.values(sim?.branches ?? {}).find((b) => b.label === lbl)?.activePower ?? null,
      });

      for (const mb of doc.mathBlocks) {
        expect(ws.results[mb.id]?.error, `Error in block "${mb.expr}"`).toBeUndefined();
      }

      // Specific numeric assertions on flagship & showcase presets!
      if (preset.id === 'rlc-sinus') {
        expect(preset.featured).toBe(true);
        expect(doc.plotBlocks.length).toBe(4);
        expect(doc.mathBlocks.some((b) => Boolean(b.comment))).toBe(true);
        const uCalc = ws.env['U_C_wz'];
        const uProbe = ws.env['U_C'];
        expect(uCalc?.kind).toBe('scalar');
        expect(uProbe?.kind).toBe('scalar');
        if (uCalc?.kind === 'scalar' && uProbe?.kind === 'scalar') {
          expect(uCalc.val.re).toBeCloseTo(uProbe.val.re, 6);
          expect(uCalc.val.im).toBeCloseTo(uProbe.val.im, 6);
          expect(uProbe.val.re).toBeCloseTo(2, 5);
          expect(uProbe.val.im).toBeCloseTo(-6, 5);
        }
      }
      if (preset.id === 'sprzezenie-transformator') {
        const iVec = ws.env['I_vec'];
        const iL1 = Object.values(sim!.branches).find((b) => b.label === 'L1')!.current;
        const iL2 = Object.values(sim!.branches).find((b) => b.label === 'L2')!.current;
        expect(iVec?.kind).toBe('cramer');
        if (iVec?.kind === 'cramer') {
          const i1Block = ws.results[doc.mathBlocks.find((b) => b.expr === 'I(L1)')!.id];
          const i2Block = ws.results[doc.mathBlocks.find((b) => b.expr === 'I(L2)')!.id];
          expect(i1Block.error).toBeUndefined();
          expect(i2Block.error).toBeUndefined();
          // Verify Z_M * [I(L1), I(L2)] = [10, 0] with R1=2, R2=4, L1=L2=2, M=1, w=2
          // Z11 = 2+4j, Z12 = 2j, Z22 = 4+4j -> det = (2+4j)(4+4j) - (2j)^2 = -8+24j + 4 = -4+24j
          const detRe = -4, detIm = 24;
          const denom = detRe * detRe + detIm * detIm;
          // I1 = 10*(4+4j)/(-4+24j), I2 = -10*(2j)/(-4+24j)
          const expI1Re = (40 * detRe + 40 * detIm) / denom;
          const expI1Im = (40 * detRe - 40 * detIm) / denom;
          const expI2Re = (-20 * detIm) / denom;
          const expI2Im = (-20 * detRe) / denom;
          expect(iL1.re).toBeCloseTo(expI1Re, 5);
          expect(iL1.im).toBeCloseTo(expI1Im, 5);
          expect(iL2.re).toBeCloseTo(expI2Re, 5);
          expect(iL2.im).toBeCloseTo(expI2Im, 5);
        }
      }
      if (preset.id === 'czwornik-abcd') {
        const detBlock = ws.results[doc.mathBlocks.find((b) => b.expr === 'det(A_T)')!.id];
        expect(detBlock.value?.kind).toBe('scalar');
        if (detBlock.value?.kind === 'scalar') {
          expect(detBlock.value.val.re).toBeCloseTo(1, 8);
        }
        const uObl = ws.env['U_wy_obl'];
        const uRo = Object.values(sim!.branches).find((b) => b.label === 'Ro')!.voltage;
        expect(uObl?.kind).toBe('scalar');
        if (uObl?.kind === 'scalar') {
          expect(uObl.val.re).toBeCloseTo(uRo.re, 5);
          expect(uObl.val.im).toBeCloseTo(uRo.im, 5);
        }
      }
      if (preset.id === 'siec-rezystorow') {
        expect(tp?.ok).toBe(true);
        expect(tp?.zg.re).toBeCloseTo(40, 5);
        expect(analyzeTwoPort(doc.circuit).symbolicRLatex).toBe('\\frac{8}{3}R');
      }
      if (preset.id === 'mostek') {
        expect(tp?.ok).toBe(true);
        expect(tp?.zg.re).toBeCloseTo(24 / 7, 5);
      }
      if (preset.id === 'zamiana-zrodel') {
        const iR3 = Object.values(sim!.branches).find((b) => b.label === 'R3')!.current.re;
        expect(iR3).toBeCloseTo(0.0015, 6);
      }
      if (preset.id === 'harmoniczne') {
        const brR = Object.values(sim!.branches).find((b) => b.label === 'R')!;
        expect(brR.evalVoltage(1.2)).toBeCloseTo(
          4 * Math.SQRT2 * Math.sin(1.2 + Math.PI / 2) + Math.SQRT2 * Math.sin(2.4 - Math.PI / 2),
          4
        );
      }
      if (preset.id === 'dopasowanie') {
        expect(tp?.ok).toBe(true);
        expect(tp?.matching?.pMax).toBeCloseTo(9, 4);
      }
      if (preset.id === 'oczka') {
        const m = analyzeCircuitMethods(doc.circuit, realEnv);
        expect(m.ok).toBe(true);
        expect(m.mpo.meshes.length).toBe(2);
        const iR2 = Object.values(sim!.branches).find((b) => b.label === 'R2')!.current.re;
        expect(iR2).toBeCloseTo(5, 5);
      }
      if (preset.id === 'oczka-ac-superoczko') {
        const m = analyzeCircuitMethods(doc.circuit, realEnv);
        expect(m.ok).toBe(true);
        expect(m.isAC).toBe(true);
        expect(m.mpo.meshes.length).toBe(4);
        const iL = Object.values(sim!.branches).find((b) => b.label === 'L')!.current;
        expect(iL.re).toBeCloseTo(139.5 / 578, 5);
        expect(iL.im).toBeCloseTo(-2068.5 / 578 + 3, 5);
      }
      if (preset.id === 'wezly-ac') {
        const m = analyzeCircuitMethods(doc.circuit, realEnv);
        expect(m.ok).toBe(true);
        const voltage = Object.values(sim!.branches).find(b => b.label === 'R2')!.voltage;
        expect(voltage.re).toBeCloseTo(4 / 3);
        expect(voltage.im).toBeCloseTo(2 / 3);
      }
      if (preset.id === 'skok-rlc') {
        const lap = solveCircuitLaplace(doc.circuit, realEnv);
        expect(lap.ok).toBe(true);
        expect(lap.signals['U:L'].evalTime(1)).toBeCloseTo(3 * Math.exp(-0.5) * (Math.cos(0.5) + Math.sin(0.5)), 5);
      }
      if (preset.id === 'komutacja') {
        const lap = solveCircuitLaplace(doc.circuit, realEnv);
        expect(lap.ok).toBe(true);
        expect(lap.signals['U:C'].evalTime(0)).toBeCloseTo(3, 4);
        const b = Math.sqrt(3) / 2;
        const atOne = 4 / Math.E + Math.exp(-1.5) * (-Math.cos(b) + 5 / Math.sqrt(3) * Math.sin(b));
        expect(lap.signals['U:C'].evalTime(1)).toBeCloseTo(atOne, 5);
      }
      if (preset.id === 'impuls-cewek') {
        const lap = solveCircuitLaplace(doc.circuit, realEnv);
        expect(lap.ok).toBe(true);
        expect(lap.signals['V:A'].hasImpulse).toBe(true);
        expect(lap.signals['V:A'].evalTime(1)).toBeCloseTo(-4 / 9 * Math.exp(-7 / 3), 5);
      }
      if (preset.id === 'impuls-rc') {
        const lap = solveCircuitLaplace(doc.circuit, realEnv);
        expect(lap.ok).toBe(true);
        expect(lap.signals['U:C'].evalTime(0)).toBeCloseTo(2, 4);
        expect(lap.signals['U:C'].evalTime(1)).toBeCloseTo(12 - 10 * Math.exp(-0.5), 4);
        expect(lap.signals['U:C'].evalTime(5)).toBeCloseTo((12 - 10 * Math.exp(-2)) * Math.exp(-0.5), 4);
      }
    });
  }
});
