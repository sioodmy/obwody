import type { Complex } from '../src/engine/complex';
import type {
  CircuitSimResult,
  LaplaceCircuitResult,
  MethodsResult,
  TwoPortResult,
} from '../src/types/analysis';

export interface FormattedComplex {
  re: number | string;
  im: number | string;
  mag: number | string;
  deg: number | string;
}

export function roundValue(value: number, digits = 6): number | string {
  if (!Number.isFinite(value)) {
    if (Number.isNaN(value)) return 'NaN';
    return value > 0 ? 'Infinity' : '-Infinity';
  }
  const rounded = Number(value.toPrecision(digits));
  return Object.is(rounded, -0) ? 0 : rounded;
}

/** Plain number for real DC values, rectangular+polar object otherwise. */
export function formatComplex(z: Complex, forcePolar = false): number | string | FormattedComplex {
  const magnitude = Math.hypot(z.re, z.im);
  const significantImag = Math.abs(z.im) > 1e-9 * Math.max(1, Math.abs(z.re));
  if (!forcePolar && !significantImag) return roundValue(z.re);
  return {
    re: roundValue(z.re),
    im: roundValue(z.im),
    mag: roundValue(magnitude),
    deg: roundValue((Math.atan2(z.im, z.re) * 180) / Math.PI),
  };
}

export function formatSimulation(sim: CircuitSimResult): Record<string, unknown> {
  const ac = sim.mode !== 'dc';
  const nodes: Record<string, unknown> = {};
  for (const node of sim.nodes) {
    nodes[node.name] = {
      id: node.nodeId,
      isGround: node.isGround,
      V: formatComplex(node.potential, ac),
      ...(sim.mode === 'multi_freq'
        ? {
            harmonics: node.harmonics.map((harmonic) => ({
              omega: roundValue(harmonic.omega),
              V: formatComplex(harmonic.potential, true),
            })),
          }
        : {}),
    };
  }

  const branches: Record<string, unknown> = {};
  for (const branch of Object.values(sim.branches)) {
    branches[branch.label || branch.componentId] = {
      id: branch.componentId,
      kind: branch.kind,
      U: formatComplex(branch.voltage, ac),
      I: formatComplex(branch.current, ac),
      ...(branch.impedance ? { Z: formatComplex(branch.impedance, ac) } : {}),
      P: roundValue(branch.activePower),
      Q: roundValue(branch.reactivePower),
      S: roundValue(branch.apparentPower),
      u: branch.voltageTimeExpr,
      i: branch.currentTimeExpr,
      uLatex: branch.voltageTimeLatex,
      iLatex: branch.currentTimeLatex,
    };
  }

  return {
    ok: true,
    mode: sim.mode,
    frequencyHz: sim.omega > 0 ? roundValue(sim.omega / (2 * Math.PI)) : 0,
    omega: roundValue(sim.omega),
    frequencies: sim.frequencies.map((omega) => roundValue(omega)),
    nodes,
    branches,
    totals: {
      P: roundValue(sim.totalActivePower),
      Q: roundValue(sim.totalReactivePower),
      S: roundValue(sim.totalApparentPower),
      powerFactor: roundValue(sim.powerFactor),
    },
    warnings: sim.warnings,
  };
}

function matchesSignal(
  key: string,
  label: string,
  target: string,
  targetLabel: string,
  filter: string
): boolean {
  const normalize = (value: string): string =>
    value
      .trim()
      .toLowerCase()
      .replace(/\\/g, '')
      .replace(/[_{}\s]/g, '')
      .replace(/\(t\)$/g, '');
  const needle = normalize(filter);
  if (!needle) return false;
  return [key, label, target, targetLabel].some((value) => normalize(value) === needle);
}

export function formatLaplace(
  result: LaplaceCircuitResult,
  options: { signals?: string[]; times?: number[] } = {}
): Record<string, unknown> {
  const filters = (options.signals ?? []).map((signal) => signal.trim()).filter(Boolean);
  const selected = result.availableKeys.filter((entry) => {
    if (filters.length === 0) return true;
    return filters.some((filter) =>
      matchesSignal(entry.key, entry.label, entry.key.split(':')[1] ?? '', entry.label, filter)
    );
  });

  const unknownFilters = filters.filter(
    (filter) =>
      !result.availableKeys.some((entry) =>
        matchesSignal(entry.key, entry.label, entry.key.split(':')[1] ?? '', entry.label, filter)
      )
  );

  const samples = (options.times ?? []).filter((time) => Number.isFinite(time));
  const signals: Record<string, unknown> = {};
  for (const entry of selected) {
    const signal = result.signals[entry.key];
    if (!signal) continue;
    signals[entry.key] = {
      label: signal.targetLabel,
      kind: signal.targetKind,
      sDomain: signal.sDomainLatex,
      pfe: signal.pfeLatex,
      time: signal.timeDomainLatex,
      steadyState: signal.steadyStateLatex,
      transient: signal.transientLatex,
      hasImpulse: signal.hasImpulse,
      ...(signal.impulseLatex ? { impulse: signal.impulseLatex } : {}),
      poles: signal.poles.map((pole) => ({
        re: roundValue(pole.re),
        im: roundValue(pole.im),
        multiplicity: pole.multiplicity,
      })),
      zeros: signal.zeros.map((zero) => ({
        re: roundValue(zero.re),
        im: roundValue(zero.im),
        multiplicity: zero.multiplicity,
      })),
      ...(samples.length > 0
        ? {
            samples: samples.map((time) => {
              const value = signal.evalTime(time);
              return { t: roundValue(time, 8), value: Number.isFinite(value) ? roundValue(value) : null };
            }),
          }
        : {}),
    };
  }

  return {
    ok: true,
    initialConditions: result.initialConditions.map((condition) => ({
      label: condition.label,
      kind: condition.kind,
      value: roundValue(condition.value),
      source: condition.source,
      latex: condition.symbolLatex,
    })),
    operatorModels: result.operatorModelsLatex,
    signals,
    availableSignals: result.availableKeys.map((entry) => ({ key: entry.key, label: entry.label })),
    ...(unknownFilters.length > 0
      ? { warnings: [`Unknown signal filters: ${unknownFilters.join(', ')}. See availableSignals.`] }
      : {}),
  };
}

export function formatMethods(result: MethodsResult): Record<string, unknown> {
  const ac = result.isAC;
  return {
    ok: true,
    isAC: result.isAC,
    omega: roundValue(result.omega),
    nodalAnalysis: {
      referenceNode: result.mnw.refNode,
      unknownsLatex: result.mnw.unknowns,
      equationsLatex: result.mnw.equationsLatex,
      matrixLatex: result.mnw.matrixLatex,
      solutionsLatex: result.mnw.solutionsLatex,
    },
    meshAnalysis: {
      meshes: result.mpo.meshes.map((mesh) => ({
        name: mesh.name,
        orientation: mesh.orientation,
        componentIds: mesh.componentIds,
        current: formatComplex(mesh.current, ac),
        currentLatex: mesh.currentLatex,
      })),
      equationsLatex: result.mpo.equationsLatex,
      branchMappingLatex: result.mpo.branchMappingLatex,
      notes: result.mpo.notes,
    },
    superposition: {
      sources: result.superposition.sources.map((source) => ({
        sourceId: source.sourceId,
        sourceLabel: source.sourceLabel,
        omega: roundValue(source.omega),
        branches: Object.entries(source.branchCurrents).map(([componentId, current]) => ({
          componentId,
          label: current.label,
          current: formatComplex(current.value, source.omega > 0),
          currentLatex: current.latex,
          voltage: formatComplex(
            source.branchVoltages[componentId]?.value ?? { re: 0, im: 0 },
            source.omega > 0
          ),
          voltageLatex: source.branchVoltages[componentId]?.latex,
        })),
      })),
      totals: Object.entries(result.superposition.totals).map(([componentId, total]) => ({
        componentId,
        label: total.label,
        currentLatex: total.currentLatex,
        voltageLatex: total.voltageLatex,
      })),
    },
  };
}

export function formatTwoPort(result: TwoPortResult): Record<string, unknown> {
  const ac = result.omega > 0;
  return {
    ok: true,
    terminalA: result.terminalA,
    terminalB: result.terminalB,
    omega: roundValue(result.omega),
    thevenin: {
      Eg: formatComplex(result.eg, ac),
      EgTime: result.egTimeLatex,
      Zg: formatComplex(result.zg, ac),
    },
    norton: {
      Ig: formatComplex(result.ig, ac),
      IgTime: result.igTimeLatex,
      Yg: formatComplex(result.yg, ac),
    },
    symbolic: {
      ...(result.symbolicRLatex ? { Z_AB_R: result.symbolicRLatex } : {}),
      ...(result.symbolicZjwLatex ? { Z_AB_jw: result.symbolicZjwLatex } : {}),
      ...(result.symbolicYjwLatex ? { Y_AB_jw: result.symbolicYjwLatex } : {}),
      ...(result.symbolicZsLatex ? { Z_AB_s: result.symbolicZsLatex } : {}),
    },
    reductionSteps: result.reductionSteps,
    ...(result.matching
      ? {
          matching: {
            z0: formatComplex(result.matching.z0, ac),
            y0: formatComplex(result.matching.y0, ac),
            pMax: roundValue(result.matching.pMax),
            series: {
              ...result.matching.series,
              elementValue: roundValue(result.matching.series.elementValue),
            },
            parallel: {
              ...result.matching.parallel,
              elementValue: roundValue(result.matching.parallel.elementValue),
            },
          },
        }
      : {}),
  };
}
