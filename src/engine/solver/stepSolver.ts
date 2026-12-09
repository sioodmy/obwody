import type { CircuitData, CircuitComponent } from '../../types/circuit';
import {
  type Complex,
  C_ZERO,
  C_ONE,
  c,
  cAdd,
  cSub,
  cMul,
  cDiv,
  cNeg,
  cAbs,
  cArg,
  cArgDeg,
  cIsZero,
  cIsReal,
  fmtNum,
  fmtAngleRadLatex,
  fmtComplexRectLatex,
  fmtComplexPolarLatex,
  fmtPhasorToTimeLatex,
  solveComplexLinearSystem,
} from '../complex';
import { evalSimpleExprToReal } from '../math/evaluator';
import { identToLatex } from '../math/latex';
import type { RealEnv } from '../math/laplace';
import { buildNetlist, isSpstClosed, getSpdtActivePin, type Netlist } from '../circuit/netlist';
import { simulateCircuitSteadyState, solveCircuitAtOmega, evaluateSourceSpec } from '../circuit/mna';
import { analyzeTwoPort } from '../circuit/twoPort';
import { analyzeCircuitMethods } from '../circuit/methods';
import { solveCircuitLaplace } from '../circuit/laplaceCircuit';
import type { CircuitSimResult, BranchResult } from '../../types/analysis';
import {
  WorkingGraph,
  type WBranch,
  fmtZ,
  fmtZPlain,
  wrapIfSum,
  formatComplexDivDetails,
  formatComplexMulDetails,
  formatLinearSystemSolution,
  fmtComplexSignedTerm,
  describeComponentDirection,
} from './graphReduce';
import type {
  FinalAnswer,
  ResolvedSolverMethod,
  SolutionStep,
  SolvedTaskResult,
  SolverMethod,
  SolverTarget,
  StepDiagram,
  StepDiagramBranch,
  StepDiagramNode,
} from './types';

const METHOD_LABELS: Record<ResolvedSolverMethod, string> = {
  mpo: 'Metoda prądów oczkowych (MPO)',
  mnw: 'Metoda napięć węzłowych (MNW)',
  reduction: 'Redukcja szeregowo-równoległa',
  thevenin: 'Twierdzenie Thévenina / Nortona',
  superposition: 'Metoda superpozycji',
  laplace: 'Metoda operatorowa (Laplace t ≥ 0)',
};

export function getMethodLabel(m: ResolvedSolverMethod): string {
  return METHOD_LABELS[m];
}

/**
 * Pick a sensible default SolverTarget for any circuit (so pressing "Rozwiąż" works immediately with 0 clicks!).
 */
export function inferDefaultTarget(circuit: CircuitData, netlist?: Netlist): SolverTarget {
  const comps = circuit.components;
  const terminals = comps.filter((cItem) => cItem.kind === 'terminal');
  const hasSources = comps.some((cItem) => cItem.kind === 'voltage_source' || cItem.kind === 'current_source');

  // Pure passive two-port with A and B -> equivalent impedance Z_AB / R_AB
  if (!hasSources && terminals.length >= 2) {
    return { kind: 'equivalent_z' };
  }
  // Active two-port with explicit A and B terminals -> Thevenin equivalent
  if (hasSources && terminals.length >= 2) {
    return { kind: 'thevenin' };
  }
  // Prefer an inductor or capacitor if AC/transient, otherwise middle/load resistor
  const hasSwitchT0 = comps.some(
    (x) =>
      (x.kind === 'switch_spst' && (x.switchMode === 'open_at_t0' || x.switchMode === 'close_at_t0')) ||
      (x.kind === 'switch_spdt' && (x.spdtMode === '1_to_2_at_t0' || x.spdtMode === '2_to_1_at_t0'))
  );
  if (hasSwitchT0) {
    const cap = comps.find((x) => x.kind === 'capacitor');
    if (cap) return { kind: 'branch_voltage', componentId: cap.id, polarity: 1 };
    const ind = comps.find((x) => x.kind === 'inductor');
    if (ind) return { kind: 'branch_current', componentId: ind.id, direction: 1 };
  }
  const ind = comps.find((x) => x.kind === 'inductor');
  if (ind) return { kind: 'branch_current', componentId: ind.id, direction: 1 };
  const cap = comps.find((x) => x.kind === 'capacitor');
  if (cap) return { kind: 'branch_voltage', componentId: cap.id, polarity: 1 };
  const passives = comps.filter((x) => x.kind === 'resistor');
  if (passives.length > 0) {
    const pick = passives[passives.length - 1];
    return { kind: 'branch_current', componentId: pick.id, direction: 1 };
  }
  void netlist;
  return { kind: 'all' };
}

function hasSwitchingOrTimeSource(circuit: CircuitData): boolean {
  return circuit.components.some(
    (cItem) =>
      (cItem.kind === 'switch_spst' && (cItem.switchMode === 'open_at_t0' || cItem.switchMode === 'close_at_t0')) ||
      (cItem.kind === 'switch_spdt' && (cItem.spdtMode === '1_to_2_at_t0' || cItem.spdtMode === '2_to_1_at_t0')) ||
      ((cItem.kind === 'voltage_source' || cItem.kind === 'current_source') && cItem.source?.kind === 'time_expr')
  );
}

function describeTarget(circuit: CircuitData, target: SolverTarget): string {
  if (target.kind === 'branch_current') {
    const comp = circuit.components.find((cItem) => cItem.id === target.componentId);
    if (!comp) return 'Prąd gałęziowy';
    const dir = describeComponentDirection(comp, target.direction);
    return `Prąd przez ${comp.label} (${dir.short})`;
  }
  if (target.kind === 'branch_voltage') {
    const comp = circuit.components.find((cItem) => cItem.id === target.componentId);
    return comp ? `Napięcie na ${comp.label}` : 'Napięcie na elemencie';
  }
  if (target.kind === 'node_voltage') {
    return `Potencjał węzła ${target.nodeName}`;
  }
  if (target.kind === 'equivalent_z') {
    return 'Impedancja / rezystancja zastępcza A–B';
  }
  if (target.kind === 'thevenin') {
    return 'Dwójnik zastępczy Thévenina i Nortona (A–B)';
  }
  if (target.kind === 'power') {
    const comp = target.componentId ? circuit.components.find((cItem) => cItem.id === target.componentId) : undefined;
    return comp ? `Moc wydzielana na ${comp.label}` : 'Bilans mocy obwodu';
  }
  return 'Pełne rozwiązanie obwodu (wszystkie prądy i napięcia)';
}

function formatTargetSymbolLatex(
  comp: CircuitComponent | undefined,
  kind: 'current' | 'voltage',
  isAC: boolean,
  timeDomain = false
): string {
  const lbl = comp ? identToLatex(comp.label) : 'X';
  if (timeDomain) {
    return kind === 'current' ? `i_{${lbl}}(t)` : `u_{${lbl}}(t)`;
  }
  if (isAC) {
    return kind === 'current' ? `\\underline{I}_{${lbl}}` : `\\underline{U}_{${lbl}}`;
  }
  return kind === 'current' ? `I_{${lbl}}` : `U_{${lbl}}`;
}

function buildFinalAnswerForTarget(
  circuit: CircuitData,
  sim: CircuitSimResult,
  target: SolverTarget,
  omega: number
): FinalAnswer {
  const isAC = sim.mode !== 'dc' && omega > 1e-10;

  if (target.kind === 'branch_current' || target.kind === 'branch_voltage') {
    const comp = circuit.components.find((x) => x.id === target.componentId);
    const br: BranchResult | undefined = sim.branches[target.componentId];
    if (comp && br) {
      const sign = target.kind === 'branch_current' ? target.direction : target.polarity;
      const isI = target.kind === 'branch_current';
      const unit = isI ? 'A' : 'V';
      const rawVal = isI ? br.current : br.voltage;
      const val = sign === 1 ? rawVal : cNeg(rawVal);

      if (sim.mode === 'multi_freq') {
        const parts: string[] = [];
        for (const h of br.harmonics) {
          const hv = sign === 1 ? (isI ? h.current : h.voltage) : cNeg(isI ? h.current : h.voltage);
          if (cIsZero(hv, 1e-9)) continue;
          parts.push(fmtPhasorToTimeLatex(hv, h.omega, '').latex);
        }
        const sumTex = parts.join(' + ').replace(/\+\s*-/g, '- ') || '0';
        const symT = formatTargetSymbolLatex(comp, isI ? 'current' : 'voltage', true, true);
        return {
          primaryLatex: `${symT} = ${sumTex}\\,\\text{${unit}}`,
          secondaryLatex: [`\\text{Superpozycja } ${br.harmonics.length} \\text{ częstotliwości}`],
          unit,
          evalTime: (t) => sign * (isI ? br.evalCurrent(t) : br.evalVoltage(t)),
          plotTarget: {
            kind: 'time',
            title: `Przebieg ${isI ? 'i' : 'u'}_${comp.label}(t)`,
            series: [{ expr: `${isI ? 'i' : 'u'}(${comp.label})`, label: `${isI ? 'i' : 'u'}_${comp.label}(t)`, color: '#1d4ed8' }],
            xMax: Number(((4 * Math.PI) / Math.max(0.5, omega)).toPrecision(3)),
          },
        };
      }

      if (isAC) {
        const symT = formatTargetSymbolLatex(comp, isI ? 'current' : 'voltage', true, true);
        const symP = formatTargetSymbolLatex(comp, isI ? 'current' : 'voltage', true, false);
        const timeFmt = fmtPhasorToTimeLatex(val, omega, unit);
        const rmsMag = cAbs(val);
        const deg = cArgDeg(val);
        const radTex = fmtAngleRadLatex(cArg(val));
        return {
          primaryLatex: `${symT} = ${timeFmt.latex}`,
          secondaryLatex: [
            `${symP} = ${fmtComplexRectLatex(val, true)}\\,\\text{${unit}} = ${fmtComplexPolarLatex(val, 'deg')}\\,\\text{${unit}}`,
            `|${symP}| = ${fmtNum(rmsMag, 4)}\\,\\text{${unit}}\\text{ (skut.)},\\quad ${isI ? 'I' : 'U'}_m = ${fmtNum(rmsMag * Math.SQRT2, 4)}\\,\\text{${unit}},\\quad \\varphi = ${fmtNum(deg, 2)}^\\circ = ${radTex}\\,\\text{rad}`,
          ],
          complexValue: val,
          realValue: rmsMag,
          unit,
          evalTime: (t) => sign * (isI ? br.evalCurrent(t) : br.evalVoltage(t)),
          plotTarget: {
            kind: 'time',
            title: `Przebieg ${isI ? 'i' : 'u'}_${comp.label}(t)`,
            series: [{ expr: `${isI ? 'i' : 'u'}(${comp.label})`, label: `${isI ? 'i' : 'u'}_${comp.label}(t)`, color: '#1d4ed8' }],
            xMax: Number(((4 * Math.PI) / omega).toPrecision(3)),
          },
        };
      }

      const symDC = formatTargetSymbolLatex(comp, isI ? 'current' : 'voltage', false, false);
      return {
        primaryLatex: `${symDC} = ${fmtNum(val.re, 4)}\\,\\text{${unit}}`,
        secondaryLatex: [
          `P_{${identToLatex(comp.label)}} = ${fmtNum(br.activePower, 4)}\\,\\text{W}`,
        ],
        complexValue: val,
        realValue: val.re,
        unit,
      };
    }
  }

  if (target.kind === 'node_voltage') {
    const node = sim.nodes.find((n) => n.nodeId === target.nodeId || n.name === target.nodeName);
    if (node) {
      const pot = node.potential;
      if (isAC) {
        const timeFmt = fmtPhasorToTimeLatex(pot, omega, 'V');
        return {
          primaryLatex: `v_{${identToLatex(node.name)}}(t) = ${timeFmt.latex}`,
          secondaryLatex: [
            `\\underline{V}_{${identToLatex(node.name)}} = ${fmtComplexRectLatex(pot, true)}\\,\\text{V} = ${fmtComplexPolarLatex(pot, 'deg')}\\,\\text{V}`,
          ],
          complexValue: pot,
          realValue: cAbs(pot),
          unit: 'V',
        };
      }
      return {
        primaryLatex: `V_{${identToLatex(node.name)}} = ${fmtNum(pot.re, 4)}\\,\\text{V}`,
        secondaryLatex: [],
        complexValue: pot,
        realValue: pot.re,
        unit: 'V',
      };
    }
  }

  if (target.kind === 'power') {
    const comp = target.componentId ? circuit.components.find((x) => x.id === target.componentId) : undefined;
    const br = comp ? sim.branches[comp.id] : undefined;
    if (comp && br) {
      return {
        primaryLatex: `P_{${identToLatex(comp.label)}} = ${fmtNum(br.activePower, 4)}\\,\\text{W}`,
        secondaryLatex: isAC
          ? [`Q_{${identToLatex(comp.label)}} = ${fmtNum(br.reactivePower, 4)}\\,\\text{var},\\quad |S_{${identToLatex(comp.label)}}| = ${fmtNum(br.apparentPower, 4)}\\,\\text{VA}`]
          : [],
        realValue: br.activePower,
        unit: 'W',
      };
    }
    return {
      primaryLatex: `P = ${fmtNum(sim.totalActivePower, 4)}\\,\\text{W}`,
      secondaryLatex: isAC
        ? [`Q = ${fmtNum(sim.totalReactivePower, 4)}\\,\\text{var},\\quad |S| = ${fmtNum(sim.totalApparentPower, 4)}\\,\\text{VA},\\quad \\cos\\varphi = ${fmtNum(sim.powerFactor, 4)}`]
        : [],
      realValue: sim.totalActivePower,
      unit: 'W',
    };
  }

  // Default ('all')
  const passiveBranches = Object.values(sim.branches).filter((b) =>
    ['resistor', 'inductor', 'capacitor'].includes(b.kind)
  );
  const summaryLines = passiveBranches.slice(0, 6).map((br) =>
    isAC
      ? `\\underline{I}_{${identToLatex(br.label)}} = ${fmtComplexRectLatex(br.current, true)}\\,\\text{A},\\quad \\underline{U}_{${identToLatex(br.label)}} = ${fmtComplexRectLatex(br.voltage, true)}\\,\\text{V}`
      : `I_{${identToLatex(br.label)}} = ${fmtNum(br.current.re, 4)}\\,\\text{A},\\quad U_{${identToLatex(br.label)}} = ${fmtNum(br.voltage.re, 4)}\\,\\text{V}`
  );
  return {
    primaryLatex: summaryLines[0] ?? `P = ${fmtNum(sim.totalActivePower, 4)}\\,\\text{W}`,
    secondaryLatex: summaryLines.slice(1),
    realValue: sim.totalActivePower,
    unit: 'W',
  };
}

/* ============================================================================
 * STEP 1 BUILDER: Domain Conversion (t -> jω phasors OR DC steady state)
 * ========================================================================== */

function buildDomainConversionStep(
  circuit: CircuitData,
  omega: number,
  isAC: boolean,
  env: RealEnv,
  netlist: Netlist,
  target: SolverTarget
): SolutionStep {
  const defaultOmega = evalSimpleExprToReal(circuit.defaultOmegaExpr, env) ?? 1;
  const equations: string[] = [];
  const details: string[] = [];

  if (isAC) {
    equations.push(`\\omega = ${fmtNum(omega, 4)}\\,\\frac{\\text{rad}}{\\text{s}}\\quad \\left(f = \\frac{\\omega}{2\\pi} \\approx ${fmtNum(omega / (2 * Math.PI), 3)}\\,\\text{Hz}\\right)`);

    // Sources -> RMS phasors
    for (const comp of circuit.components) {
      if ((comp.kind === 'voltage_source' || comp.kind === 'current_source') && comp.source) {
        const spec = evaluateSourceSpec(comp.source, defaultOmega, env);
        const unit = comp.kind === 'voltage_source' ? 'V' : 'A';
        const lbl = identToLatex(comp.label);
        if (comp.source.kind === 'ac_sin' || comp.source.kind === 'ac_cos') {
          const um = evalSimpleExprToReal(comp.source.amplitudeExpr, env) ?? 0;
          const phi = evalSimpleExprToReal(comp.source.phaseExpr, env) ?? 0;
          const effPhi = comp.source.kind === 'ac_cos' ? phi + Math.PI / 2 : phi;
          const rms = um / Math.SQRT2;
          const phiTex = fmtAngleRadLatex(effPhi);
          const timeStr = fmtPhasorToTimeLatex(spec.phasor, spec.omega, unit).latex;
          equations.push(
            `\\underline{${lbl}} = \\frac{${fmtNum(um, 4)}}{\\sqrt{2}} e^{j(${phiTex})} = ${fmtComplexRectLatex(spec.phasor, true)}\\,\\text{${unit}}`
          );
          details.push(
            `${lbl}(t) = ${timeStr} \\implies |\\underline{${lbl}}| = ${fmtNum(rms, 4)}\\,\\text{${unit}},\\; \\varphi = ${phiTex}`
          );
        } else {
          equations.push(
            `\\underline{${lbl}} = ${fmtComplexRectLatex(spec.phasor, true)}\\,\\text{${unit}} = ${fmtComplexPolarLatex(spec.phasor, 'deg')}\\,\\text{${unit}}`
          );
        }
      }
    }

    // Impedances R, jωL, 1/(jωC)
    const zParts: string[] = [];
    for (const comp of circuit.components) {
      const val = evalSimpleExprToReal(comp.valueExpr, env) ?? 1;
      const lbl = identToLatex(comp.label);
      if (comp.kind === 'resistor') {
        zParts.push(`${lbl} = ${fmtNum(val, 4)}\\,\\Omega`);
      } else if (comp.kind === 'inductor') {
        const xl = omega * val;
        zParts.push(`\\underline{Z}_{${lbl}} = j\\omega ${lbl} = j\\cdot ${fmtNum(omega, 4)} \\cdot ${fmtNum(val, 4)} = j${fmtNum(xl, 4)}\\,\\Omega`);
      } else if (comp.kind === 'capacitor') {
        const xc = 1 / (omega * val);
        zParts.push(`\\underline{Z}_{${lbl}} = \\frac{1}{j\\omega ${lbl}} = \\frac{-j}{${fmtNum(omega, 4)} \\cdot ${fmtNum(val, 5)}} = -j${fmtNum(xc, 4)}\\,\\Omega`);
      }
    }
    if (zParts.length > 0) {
      equations.push(...zParts);
    }

    // Check for resonance hint (X_L == X_C)!
    const inds = circuit.components.filter((x) => x.kind === 'inductor');
    const caps = circuit.components.filter((x) => x.kind === 'capacitor');
    let tip: string | undefined;
    for (const lComp of inds) {
      const xl = omega * (evalSimpleExprToReal(lComp.valueExpr, env) ?? 0);
      for (const cComp of caps) {
        const cVal = evalSimpleExprToReal(cComp.valueExpr, env) ?? 0;
        const xc = cVal > 0 ? 1 / (omega * cVal) : 0;
        if (xl > 0 && Math.abs(xl - xc) < 1e-6 * xl) {
          tip = `Zauważ równość reaktancji: $X_{${identToLatex(lComp.label)}} = X_{${identToLatex(cComp.label)}} = ${fmtNum(xl, 4)}\\,\\Omega$! Przy tej pulsacji cewka i kondensator mogą się znosić (rezonans), co mocno uprości rachunki.`;
        }
      }
    }

    const g0 = WorkingGraph.fromCircuit(circuit, omega, env, netlist);
    const targetCompId =
      target.kind === 'branch_current' || target.kind === 'branch_voltage' ? target.componentId : undefined;
    const targetComp = targetCompId ? circuit.components.find((x) => x.id === targetCompId) : undefined;
    const diagram = g0.toDiagram('Schemat symboliczny (dziedzina jω)', {
      targetCompId,
      targetArrow:
        target.kind === 'branch_current' && targetComp
          ? { label: `I_${targetComp.label}`, dir: target.direction }
          : undefined,
      caption: 'Wszystkie źródła zapisano jako wskazy skuteczne (RMS), a L i C jako impedancje zespolone.',
    });

    return {
      id: 'step_domain',
      index: 1,
      badge: 'Metoda symboliczna',
      title: 'Przejście do dziedziny zespolonej (wskazy RMS i impedancje)',
      commentary:
        'Zamieniamy przebiegi sinusoidalne na **wskazy skuteczne** (dzielimy amplitudę przez $\\sqrt{2}$ i zachowujemy fazę) oraz obliczamy impedancje cewek ($\\underline{Z}_L = j\\omega L$) i kondensatorów ($\\underline{Z}_C = -j/(\\omega C)$). Dzięki temu równania różniczkowe zamieniają się w zwykłą algebrę zespoloną.',
      tip,
      equations,
      detailsLatex: details,
      diagram,
    };
  }

  // DC domain
  const dcNotes: string[] = [];
  for (const comp of circuit.components) {
    const lbl = identToLatex(comp.label);
    if (comp.kind === 'resistor') {
      const v = evalSimpleExprToReal(comp.valueExpr, env) ?? 1;
      dcNotes.push(`${lbl} = ${fmtNum(v, 4)}\\,\\Omega`);
    } else if (comp.kind === 'voltage_source' && comp.source) {
      const v = evaluateSourceSpec(comp.source, defaultOmega, env).phasor.re;
      dcNotes.push(`${lbl} = ${fmtNum(v, 4)}\\,\\text{V}`);
    } else if (comp.kind === 'current_source' && comp.source) {
      const v = evaluateSourceSpec(comp.source, defaultOmega, env).phasor.re;
      dcNotes.push(`${lbl} = ${fmtNum(v, 4)}\\,\\text{A}`);
    } else if (comp.kind === 'inductor') {
      dcNotes.push(`${lbl} \\to \\text{zwarcie } (0\\,\\Omega)`);
    } else if (comp.kind === 'capacitor') {
      dcNotes.push(`${lbl} \\to \\text{rozwarcie } (I = 0)`);
    }
  }
  const g0 = WorkingGraph.fromCircuit(circuit, 0, env, netlist);
  const targetCompId =
    target.kind === 'branch_current' || target.kind === 'branch_voltage' ? target.componentId : undefined;
  const targetComp = targetCompId ? circuit.components.find((x) => x.id === targetCompId) : undefined;
  return {
    id: 'step_domain',
    index: 1,
    badge: 'Dane wejściowe',
    title: 'Zestawienie danych obwodu prądu stałego (DC)',
    commentary:
      'W stanie ustalonym prądu stałego (DC) wszystkie wielkości są liczbami rzeczywistymi. Jeśli w układzie występują cewki, zachowują się jak zwarcie, a kondensatory jak przerwa (rozwarcie).',
    equations: dcNotes.length > 0 ? [dcNotes.slice(0, 6).join(',\\quad ')] : [],
    diagram: g0.toDiagram('Schemat wyjściowy (DC)', {
      targetCompId,
      targetArrow:
        target.kind === 'branch_current' && targetComp
          ? { label: `I_${targetComp.label}`, dir: target.direction }
          : undefined,
    }),
  };
}

/* ============================================================================
 * METHOD 1: MPO (Metoda Prądów Oczkowych) WITH SOURCE TRANSFORMATION & DIAGRAMS!
 * ========================================================================== */

function solveByMPO(
  circuit: CircuitData,
  sim: CircuitSimResult,
  omega: number,
  env: RealEnv,
  netlist: Netlist,
  target: SolverTarget
): SolutionStep[] {
  const isAC = omega > 1e-10;
  const steps: SolutionStep[] = [];
  steps.push(buildDomainConversionStep(circuit, omega, isAC, env, netlist, target));

  const targetCompId =
    target.kind === 'branch_current' || target.kind === 'branch_voltage' ? target.componentId : undefined;
  const targetComp = targetCompId ? circuit.components.find((x) => x.id === targetCompId) : undefined;
  const targetArrow =
    target.kind === 'branch_current' && targetComp
      ? { compId: targetComp.id, label: isAC ? `I_${targetComp.label}` : `I_${targetComp.label}`, dir: target.direction }
      : undefined;

  const hasDepOrCoupling =
    circuit.couplings.length > 0 ||
    circuit.components.some((x) => ['vcvs', 'vccs', 'ccvs', 'cccs'].includes(x.kind));

  // If controlled sources or mutual couplings exist, use exact analyzeCircuitMethods directly
  if (hasDepOrCoupling) {
    const m = analyzeCircuitMethods(circuit, env, netlist);
    if (m.ok && m.mpo.meshes.length > 0) {
      steps.push({
        id: 'mpo_direct_eqs',
        index: steps.length + 1,
        badge: 'Równania MPO',
        title: `Układ równań oczkowych (${m.mpo.meshes.length} ${m.mpo.meshes.length === 1 ? 'oczko' : 'oczka'})`,
        commentary:
          'Ze względu na obecność sprzężeń magnetycznych lub źródeł sterowanych układamy równania prądów oczkowych bezpośrednio na pełnym schemacie (uwzględniając spadki napięć od sprzężenia $j\\omega M$ / sterowania).',
        tip: m.mpo.notes[0],
        equations: m.mpo.equationsLatex,
      });
      steps.push({
        id: 'mpo_direct_sol',
        index: steps.length + 1,
        badge: 'Prądy oczkowe',
        title: 'Wyznaczone prądy oczkowe i prądy gałęziowe',
        commentary: 'Po rozwiązaniu układu liniowego odczytujemy prądy oczkowe i składamy z nich prądy gałęziowe.',
        equations: [
          ...m.mpo.meshes.map((ms) => `${ms.name} = ${ms.currentLatex}`),
          ...m.mpo.branchMappingLatex.slice(0, 6),
        ],
      });
      appendTargetExtractionStep(steps, circuit, sim, target, omega, isAC);
      return steps;
    }
  }

  // Build mutable WorkingGraph and simplify before setting up meshes!
  const g = WorkingGraph.fromCircuit(circuit, omega, env, netlist);
  const protectedComps = new Set<string>();
  if (targetCompId) protectedComps.add(targetCompId);
  const protectedNodes = new Set<number>();
  if (target.kind === 'node_voltage') protectedNodes.add(target.nodeId);

  // Iterative simplification aimed at MPO:
  // 1) Merge parallel passive branches (e.g. R2 || C -> Z1)
  // 2) Transform Norton current sources (J || Z_p -> E_z + Z_p)
  // 3) Merge series passive branches ONLY if they don't touch target
  for (let iter = 0; iter < 12; iter++) {
    const par = g.tryParallelPassiveMerge(protectedComps, targetArrow);
    if (par) {
      steps.push({
        id: `mpo_red_${steps.length}`,
        index: steps.length + 1,
        badge: par.badge,
        title: par.title,
        commentary: par.commentary,
        tip: par.tip,
        equations: par.equations,
        detailsLatex: par.detailsLatex,
        diagram: par.diagram,
      });
      continue;
    }

    const n2t = g.tryNortonToThevenin(protectedComps, targetArrow);
    if (n2t) {
      steps.push({
        id: `mpo_red_${steps.length}`,
        index: steps.length + 1,
        badge: n2t.badge,
        title: n2t.title,
        commentary: n2t.commentary,
        tip: n2t.tip,
        equations: n2t.equations,
        detailsLatex: n2t.detailsLatex,
        diagram: n2t.diagram,
      });
      continue;
    }

    const ser = g.trySeriesPassiveMerge(protectedComps, protectedNodes, targetArrow);
    if (ser) {
      steps.push({
        id: `mpo_red_${steps.length}`,
        index: steps.length + 1,
        badge: ser.badge,
        title: ser.title,
        commentary: ser.commentary,
        equations: ser.equations,
        detailsLatex: ser.detailsLatex,
        diagram: ser.diagram,
      });
      continue;
    }
    break;
  }

  // Now extract fundamental cycles (meshes) on the simplified graph!
  const meshResult = computeSimplifiedMeshes(g, isAC);
  if (!meshResult.ok || meshResult.cycles.length === 0) {
    // Fallback to direct MNA extraction if degenerate single branch / open circuit
    appendTargetExtractionStep(steps, circuit, sim, target, omega, isAC);
    return steps;
  }

  const { cycles, Zmat, Evec, varNames, unknownIndices, knownMap, equationsSymbolic, equationsNumeric } = meshResult;

  // Build mesh overlay diagram!
  const meshColors = ['#1d4ed8', '#0f766e', '#b45309', '#7c3aed'];
  const meshOverlays = cycles.map((cy, idx) => ({
    label: `I${idx + 1}`,
    branchIds: cy.steps.map((s) => s.branch.id),
    color: meshColors[idx % meshColors.length],
    orientation: 'cw' as const,
  }));

  const meshDiagram = g.toDiagram(`Oczka niezależne (${cycles.length}) — Metoda Prądów Oczkowych`, {
    targetCompId,
    targetArrow: targetArrow ? { label: targetArrow.label, dir: targetArrow.dir } : undefined,
    meshes: meshOverlays,
    caption: 'Przyjęto zgodne (prawoskrętne) obiegi prądów oczkowych.',
  });

  const knownNotes: string[] = [];
  for (const [mi, info] of knownMap.entries()) {
    knownNotes.push(
      `Oczko ${mi + 1} zawiera idealne źródło prądowe $${info.branch.latexLabel}$, więc jego prąd oczkowy jest od razu znany: $${info.varName} = ${info.sign === 1 ? '' : '-'}${info.branch.latexLabel} = ${fmtZ(info.val, isAC, '\\text{A}')}$.`
    );
  }

  steps.push({
    id: 'mpo_equations',
    index: steps.length + 1,
    badge: 'Równania oczkowe (MPO)',
    title: `Ułożenie układu równań dla ${cycles.length} ${cycles.length === 1 ? 'oczka' : cycles.length < 5 ? 'oczek' : 'oczek'}`,
    commentary:
      'Dla każdego niezależnego oczka zapisujemy II prawo Kirchhoffa: po lewej stronie wpisujemy sumę impedancji własnych oczka ze znakiem $+$ oraz impedancji gałęzi wspólnych ze znakiem $-$ (przy przeciwnych zwrotach prądów oczkowych), a po prawej sumę sił elektromotorycznych (ze znakiem $+$, gdy strzałka źródła jest zgodna z obiegiem oczka).',
    tip: knownNotes.length > 0 ? knownNotes.join(' ') : undefined,
    equations: [...equationsSymbolic, ...equationsNumeric],
    diagram: meshDiagram,
  });

  // Solve reduced linear system for the unknown meshes!
  const mCount = unknownIndices.length;
  const fullMeshCurrents: Complex[] = new Array(cycles.length).fill(C_ZERO);
  for (const [mi, info] of knownMap.entries()) {
    fullMeshCurrents[mi] = info.val;
  }

  if (mCount > 0) {
    const subA: Complex[][] = unknownIndices.map((r) => unknownIndices.map((col) => Zmat[r][col]));
    const subB: Complex[] = unknownIndices.map((r) => {
      let rhs = Evec[r];
      for (const [knownIdx, info] of knownMap.entries()) {
        rhs = cSub(rhs, cMul(Zmat[r][knownIdx], info.val));
      }
      return rhs;
    });
    const subNames = unknownIndices.map((i) => varNames[i]);
    const linSol = solveComplexLinearSystem(subA, subB);
    if (linSol.ok) {
      unknownIndices.forEach((mi, k) => {
        fullMeshCurrents[mi] = linSol.x[k];
      });
      const formatted = formatLinearSystemSolution(subA, subB, subNames, linSol.x, isAC, '\\text{A}');
      const zeroMeshIdx = unknownIndices.find((mi) => cIsZero(fullMeshCurrents[mi], 1e-8));
      const zeroTip =
        zeroMeshIdx !== undefined
          ? `Prąd oczkowy $${varNames[zeroMeshIdx]} = 0$! Oznacza to równowagę napięć w tym oczku (częsty efekt celowego doboru danych z rezonansem $X_L = X_C$).`
          : undefined;
      steps.push({
        id: 'mpo_solve',
        index: steps.length + 1,
        badge: mCount <= 3 ? 'Wzory Cramera' : 'Rozwiązanie układu',
        title: mCount === 1 ? 'Wyznaczenie prądu oczkowego' : `Rozwiązanie układu ${mCount}×${mCount}`,
        commentary:
          mCount === 1
            ? 'Mamy tylko jedną niewiadomą, więc wyznaczamy ją bezpośrednio przez dzielenie.'
            : 'Zapisujemy układ w postaci macierzowej $\\mathbf{Z} \\cdot \\mathbf{I} = \\mathbf{E}$ i rozwiązujemy go metodą wyznaczników Cramera (rozwiń „Pokaż rachunki”, aby zobaczyć pełne działania na liczbach zespolonych).',
        tip: zeroTip,
        equations: [formatted.matrixLatex, ...formatted.equations],
        detailsLatex: formatted.details,
      });
    }
  }

  // Extract target branch current from mesh currents!
  if (target.kind === 'branch_current' && targetComp) {
    const targetBr = g.branches.find((b) => b.sourceCompIds.includes(targetComp.id));
    if (targetBr) {
      const contributors: Array<{ meshIdx: number; sign: 1 | -1 }> = [];
      cycles.forEach((cy, mi) => {
        for (const st of cy.steps) {
          if (st.branch.id === targetBr.id) {
            // st.dir = +1 means mesh traverses targetBr.u -> targetBr.v (pin0 -> pin1)
            const effSign = (st.dir * target.direction) as 1 | -1;
            contributors.push({ meshIdx: mi, sign: effSign });
          }
        }
      });

      if (contributors.length > 0) {
        let computed = C_ZERO;
        const symTerms: string[] = [];
        const numTerms: string[] = [];
        contributors.forEach((ct, idx) => {
          const val = fullMeshCurrents[ct.meshIdx];
          computed = ct.sign === 1 ? cAdd(computed, val) : cSub(computed, val);
          const nm = varNames[ct.meshIdx];
          symTerms.push(idx === 0 ? (ct.sign === 1 ? nm : `-${nm}`) : ct.sign === 1 ? `+ ${nm}` : `- ${nm}`);
          const vStr = wrapIfSum(fmtZ(val, isAC, ''));
          numTerms.push(idx === 0 ? (ct.sign === 1 ? vStr : `-${vStr}`) : ct.sign === 1 ? `+ ${vStr}` : `- ${vStr}`);
        });

        const symI = formatTargetSymbolLatex(targetComp, 'current', isAC, false);
        const dirDesc = describeComponentDirection(targetComp, target.direction);
        const eqs: string[] = [
          `${symI} = ${symTerms.join(' ')} = ${numTerms.join(' ')} = ${fmtZ(computed, isAC, '\\text{A}')}`,
        ];
        if (isAC) {
          const timeFmt = fmtPhasorToTimeLatex(computed, omega, 'A');
          const symT = formatTargetSymbolLatex(targetComp, 'current', true, true);
          eqs.push(`${symI} = ${fmtComplexPolarLatex(computed, 'deg')}\\,\\text{A} = ${fmtNum(cAbs(computed), 4)} e^{j(${fmtAngleRadLatex(cArg(computed))})}\\,\\text{A}`);
          eqs.push(`${symT} = |${symI}|\\sqrt{2}\\sin(\\omega t + \\varphi) = ${timeFmt.latex}`);
        }
        steps.push({
          id: 'mpo_target',
          index: steps.length + 1,
          badge: 'Wynik końcowy',
          title: `Wyznaczenie prądu $${formatTargetSymbolLatex(targetComp, 'current', isAC, isAC)}$ (${dirDesc.short})`,
          commentary: isAC
            ? `Prąd w gałęzi z elementem $${identToLatex(targetComp.label)}$ (zwrot **${dirDesc.full}**) jest sumą algebraiczną prądów oczek przechodzących przez tę gałąź. Na koniec przechodzimy ze wskazów skutecznych z powrotem do dziedziny czasu, mnożąc moduł przez $\\sqrt{2}$.`
            : `Prąd w gałęzi z elementem $${identToLatex(targetComp.label)}$ (zwrot **${dirDesc.full}**) wyznaczamy jako sumę algebraiczną prądów oczek przechodzących przez tę gałąź.`,
          equations: eqs,
        });
        return steps;
      }
    }
  }

  appendTargetExtractionStep(steps, circuit, sim, target, omega, isAC);
  return steps;
}

interface SimplifiedMeshAnalysis {
  ok: boolean;
  cycles: Array<{ steps: Array<{ branch: WBranch; dir: 1 | -1 }> }>;
  Zmat: Complex[][];
  Evec: Complex[];
  varNames: string[];
  unknownIndices: number[];
  knownMap: Map<number, { branch: WBranch; varName: string; sign: 1 | -1; val: Complex }>;
  equationsSymbolic: string[];
  equationsNumeric: string[];
}

function computeSimplifiedMeshes(g: WorkingGraph, isAC: boolean): SimplifiedMeshAnalysis {
  const edges = g.branches.filter((b) => b.u !== b.v);
  if (edges.length === 0) {
    return {
      ok: false,
      cycles: [],
      Zmat: [],
      Evec: [],
      varNames: [],
      unknownIndices: [],
      knownMap: new Map(),
      equationsSymbolic: [],
      equationsNumeric: [],
    };
  }

  // Spanning tree: prefer voltage sources & shared internal branches (degree >= 3 endpoints), keep current sources in co-tree!
  const nodeDeg = new Map<number, number>();
  for (const e of edges) {
    nodeDeg.set(e.u, (nodeDeg.get(e.u) ?? 0) + 1);
    nodeDeg.set(e.v, (nodeDeg.get(e.v) ?? 0) + 1);
  }
  const priority = (e: WBranch): number => {
    if (e.kind === 'current_source') return 1000;
    // Prefer middle branches (higher min degree) in tree so outer branches become clean chords!
    const du = nodeDeg.get(e.u) ?? 1;
    const dv = nodeDeg.get(e.v) ?? 1;
    if (du >= 3 && dv >= 3) return 1;
    if (e.kind === 'voltage_source') return 20;
    return 10;
  };
  const sorted = [...edges].sort((a, b) => priority(a) - priority(b));

  const parent = new Map<number, number>();
  const find = (x: number): number => {
    let cur = x;
    while ((parent.get(cur) ?? cur) !== cur) cur = parent.get(cur)!;
    return cur;
  };

  const treeEdges: WBranch[] = [];
  const cotreeEdges: WBranch[] = [];
  for (const e of sorted) {
    const ru = find(e.u);
    const rv = find(e.v);
    if (ru !== rv) {
      parent.set(rv, ru);
      treeEdges.push(e);
    } else {
      cotreeEdges.push(e);
    }
  }

  // Sort chords left-to-right by hintX so Mesh 1 is on the left, Mesh 2 is on the right!
  cotreeEdges.sort((a, b) => (a.hintX ?? 0) - (b.hintX ?? 0));

  const treeAdj = new Map<number, Array<{ to: number; branch: WBranch; dir: 1 | -1 }>>();
  for (const e of treeEdges) {
    treeAdj.set(e.u, [...(treeAdj.get(e.u) ?? []), { to: e.v, branch: e, dir: 1 }]);
    treeAdj.set(e.v, [...(treeAdj.get(e.v) ?? []), { to: e.u, branch: e, dir: -1 }]);
  }

  const cycles: Array<{ steps: Array<{ branch: WBranch; dir: 1 | -1 }>; chord: WBranch }> = [];
  for (const chord of cotreeEdges) {
    const prev = new Map<number, { from: number; branch: WBranch; dir: 1 | -1 }>();
    const queue = [chord.v];
    const seen = new Set<number>([chord.v]);
    while (queue.length > 0 && !seen.has(chord.u)) {
      const cur = queue.shift()!;
      for (const nxt of treeAdj.get(cur) ?? []) {
        if (!seen.has(nxt.to)) {
          seen.add(nxt.to);
          prev.set(nxt.to, { from: cur, branch: nxt.branch, dir: nxt.dir });
          queue.push(nxt.to);
        }
      }
    }
    if (!seen.has(chord.u)) continue;

    const pathBack: Array<{ branch: WBranch; dir: 1 | -1 }> = [];
    let cur = chord.u;
    while (cur !== chord.v) {
      const p = prev.get(cur)!;
      pathBack.push({ branch: p.branch, dir: p.dir });
      cur = p.from;
    }
    pathBack.reverse();
    let steps: Array<{ branch: WBranch; dir: 1 | -1 }> = [{ branch: chord, dir: 1 }, ...pathBack];

    // Orient clockwise using branch center coordinates (shoelace > 0 in screen y-down)
    if (chord.kind !== 'current_source' && steps.length >= 3) {
      let area2 = 0;
      const pts = steps.map((s) => ({
        x: s.branch.hintX ?? g.nodes.get(s.dir === 1 ? s.branch.u : s.branch.v)?.hintX ?? 0,
        y: s.branch.hintY ?? g.nodes.get(s.dir === 1 ? s.branch.u : s.branch.v)?.hintY ?? 0,
      }));
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        area2 += a.x * b.y - b.x * a.y;
      }
      if (area2 < -1e-3) {
        steps = steps.reverse().map((s) => ({ branch: s.branch, dir: (s.dir === 1 ? -1 : 1) as 1 | -1 }));
      }
    }
    cycles.push({ steps, chord });
  }

  const m = cycles.length;
  const Zmat: Complex[][] = Array.from({ length: m }, () => new Array<Complex>(m).fill(C_ZERO));
  const Evec: Complex[] = new Array<Complex>(m).fill(C_ZERO);
  const varNames = cycles.map((_, i) => (isAC ? `\\underline{I}_{${i + 1}}` : `I_{${i + 1}}`));
  const knownMap = new Map<number, { branch: WBranch; varName: string; sign: 1 | -1; val: Complex }>();
  const unknownIndices: number[] = [];

  const branchMeshes = new Map<string, Array<{ meshIdx: number; dir: 1 | -1 }>>();
  cycles.forEach((cy, mi) => {
    for (const s of cy.steps) {
      branchMeshes.set(s.branch.id, [...(branchMeshes.get(s.branch.id) ?? []), { meshIdx: mi, dir: s.dir }]);
    }
  });

  const equationsSymbolic: string[] = [];
  const equationsNumeric: string[] = [];

  for (let i = 0; i < m; i++) {
    const cy = cycles[i];
    if (cy.chord.kind === 'current_source') {
      const chordStep = cy.steps.find((s) => s.branch.id === cy.chord.id)!;
      const val = chordStep.dir === 1 ? cy.chord.sourceVal : cNeg(cy.chord.sourceVal);
      knownMap.set(i, { branch: cy.chord, varName: varNames[i], sign: chordStep.dir, val });
      equationsSymbolic.push(
        `${varNames[i]} = ${chordStep.dir === 1 ? '' : '-'}${cy.chord.latexLabel} = ${fmtZ(val, isAC, '\\text{A}')}`
      );
      continue;
    }
    unknownIndices.push(i);

    const selfSyms: string[] = [];
    const mutualSyms = new Map<number, { sign: 1 | -1; syms: string[] }>();
    const emfSyms: string[] = [];

    for (const st of cy.steps) {
      const br = st.branch;
      if (g.isPassive(br)) {
        selfSyms.push(br.latexLabel);
        Zmat[i][i] = cAdd(Zmat[i][i], br.z);
        for (const other of branchMeshes.get(br.id) ?? []) {
          if (other.meshIdx === i) continue;
          const relSign = (st.dir * other.dir) as 1 | -1;
          Zmat[i][other.meshIdx] = cAdd(Zmat[i][other.meshIdx], relSign === 1 ? br.z : cNeg(br.z));
          const rec = mutualSyms.get(other.meshIdx) ?? { sign: relSign, syms: [] };
          rec.syms.push(relSign === rec.sign ? br.latexLabel : `-${br.latexLabel}`);
          mutualSyms.set(other.meshIdx, rec);
        }
      } else if (br.kind === 'voltage_source') {
        const sgn = st.dir === 1 ? '+' : '-';
        emfSyms.push(`${sgn}${br.latexLabel}`);
        Evec[i] = st.dir === 1 ? cAdd(Evec[i], br.sourceVal) : cSub(Evec[i], br.sourceVal);
      }
    }

    // Symbolic equation
    const symLhs: string[] = [];
    if (selfSyms.length > 0) {
      const inner = selfSyms.join(' + ');
      symLhs.push(`${selfSyms.length > 1 ? `(${inner})` : inner}${varNames[i]}`);
    }
    for (const [j, info] of mutualSyms.entries()) {
      const inner = info.syms.join(' + ').replace(/\+ -/g, '- ');
      symLhs.push(`${info.sign === 1 ? '+' : '-'} ${info.syms.length > 1 ? `(${inner})` : inner}${varNames[j]}`);
    }
    const symRhs = emfSyms.join(' ').replace(/^\+\s*/, '') || '0';
    equationsSymbolic.push(`${symLhs.join(' ') || '0'} = ${symRhs}`);

    // Numeric equation
    const numLhs: string[] = [];
    for (let j = 0; j < m; j++) {
      const term = fmtComplexSignedTerm(Zmat[i][j], isAC, varNames[j], numLhs.length === 0);
      if (term) numLhs.push(term);
    }
    equationsNumeric.push(`${numLhs.join(' ') || '0'} = ${fmtZ(Evec[i], isAC, '')}`);
  }

  return {
    ok: true,
    cycles,
    Zmat,
    Evec,
    varNames,
    unknownIndices,
    knownMap,
    equationsSymbolic,
    equationsNumeric,
  };
}

/* ============================================================================
 * METHOD 2: MNW (Metoda Napięć Węzłowych) + Millman Shortcut!
 * ========================================================================== */

function solveByMNW(
  circuit: CircuitData,
  sim: CircuitSimResult,
  omega: number,
  env: RealEnv,
  netlist: Netlist,
  target: SolverTarget
): SolutionStep[] {
  const isAC = omega > 1e-10;
  const steps: SolutionStep[] = [];
  steps.push(buildDomainConversionStep(circuit, omega, isAC, env, netlist, target));

  const targetCompId =
    target.kind === 'branch_current' || target.kind === 'branch_voltage' ? target.componentId : undefined;
  const targetComp = targetCompId ? circuit.components.find((x) => x.id === targetCompId) : undefined;
  const targetArrow =
    target.kind === 'branch_current' && targetComp
      ? { compId: targetComp.id, label: `I_${targetComp.label}`, dir: target.direction }
      : undefined;

  const hasDepOrCoupling =
    circuit.couplings.length > 0 ||
    circuit.components.some((x) => ['vcvs', 'vccs', 'ccvs', 'cccs'].includes(x.kind));

  const g = WorkingGraph.fromCircuit(circuit, omega, env, netlist);
  const protectedComps = new Set<string>();
  if (targetCompId) protectedComps.add(targetCompId);
  const protectedNodes = new Set<number>();
  if (target.kind === 'node_voltage') protectedNodes.add(target.nodeId);

  // Transform Thevenin branches (E + Z) -> Norton (J || Z) to collapse internal nodes for clean MNW!
  if (!hasDepOrCoupling) {
    for (let iter = 0; iter < 8; iter++) {
      const t2n = g.tryTheveninToNorton(protectedComps, protectedNodes, targetArrow);
      if (t2n) {
        steps.push({
          id: `mnw_red_${steps.length}`,
          index: steps.length + 1,
          badge: t2n.badge,
          title: t2n.title,
          commentary: t2n.commentary,
          equations: t2n.equations,
          detailsLatex: t2n.detailsLatex,
          diagram: t2n.diagram,
        });
        continue;
      }
      break;
    }
  }

  // Check if all remaining voltage sources were eliminated -> pure Y * V = I nodal system!
  const remainingVSources = g.branches.filter((b) => b.kind === 'voltage_source');
  const nonGroundNodes = Array.from(g.nodes.values()).filter((n) => !n.isGround);

  if (!hasDepOrCoupling && remainingVSources.length === 0 && nonGroundNodes.length > 0) {
    const n = nonGroundNodes.length;
    const nodeIdxMap = new Map<number, number>();
    nonGroundNodes.forEach((nd, i) => nodeIdxMap.set(nd.id, i));

    const Ymat: Complex[][] = Array.from({ length: n }, () => new Array<Complex>(n).fill(C_ZERO));
    const Ivec: Complex[] = new Array<Complex>(n).fill(C_ZERO);
    const varNames = nonGroundNodes.map((nd, i) =>
      isAC ? `\\underline{V}_{${nd.name || i + 1}}` : `V_{${nd.name || i + 1}}`
    );

    const kclEqs: string[] = [];

    for (let i = 0; i < n; i++) {
      const nd = nonGroundNodes[i];
      const selfSyms: string[] = [];
      const mutSyms = new Map<number, string[]>();
      const rhsSyms: string[] = [];

      for (const br of g.branches) {
        if (br.u !== nd.id && br.v !== nd.id) continue;
        const other = br.u === nd.id ? br.v : br.u;
        if (g.isPassive(br) && !cIsZero(br.z, 1e-12)) {
          const y = cDiv(C_ONE, br.z);
          const ySym = `\\frac{1}{${br.latexLabel}}`;
          selfSyms.push(ySym);
          Ymat[i][i] = cAdd(Ymat[i][i], y);
          const jIdx = nodeIdxMap.get(other);
          if (jIdx !== undefined) {
            Ymat[i][jIdx] = cSub(Ymat[i][jIdx], y);
            mutSyms.set(jIdx, [...(mutSyms.get(jIdx) ?? []), ySym]);
          }
        } else if (br.kind === 'current_source') {
          const enters = br.v === nd.id;
          rhsSyms.push(`${enters ? '+' : '-'}${br.latexLabel}`);
          Ivec[i] = enters ? cAdd(Ivec[i], br.sourceVal) : cSub(Ivec[i], br.sourceVal);
        }
      }

      const lhs: string[] = [];
      if (selfSyms.length > 0) {
        lhs.push(`\\left(${selfSyms.join(' + ')}\\right)${varNames[i]}`);
      }
      for (const [jIdx, syms] of mutSyms.entries()) {
        lhs.push(`- \\left(${syms.join(' + ')}\\right)${varNames[jIdx]}`);
      }
      kclEqs.push(`${lhs.join(' ') || '0'} = ${rhsSyms.join(' ').replace(/^\+\s*/, '') || '0'}`);
    }

    const linSol = solveComplexLinearSystem(Ymat, Ivec);
    const nodeBadges = new Map<number, string>();
    if (linSol.ok) {
      nonGroundNodes.forEach((nd, i) => {
        nodeBadges.set(nd.id, `${nd.name} = ${fmtZPlain(linSol.x[i], isAC, 'V')}`);
      });
    }

    const mnwDiagram = g.toDiagram(
      n === 1 ? 'Układ z jednym węzłem (wzór Millmana)' : `Oznaczenie potencjałów węzłów (MNW · ${n} węzły)`,
      {
        targetCompId,
        targetArrow: targetArrow ? { label: targetArrow.label, dir: targetArrow.dir } : undefined,
        nodeBadges,
        caption: 'Węzeł odniesienia (masa) ma potencjał 0 V.',
      }
    );

    steps.push({
      id: 'mnw_kcl',
      index: steps.length + 1,
      badge: n === 1 ? 'Wzór Millmana (MNW)' : 'Równania węzłowe (MNW)',
      title: n === 1 ? 'Jedno równanie węzłowe (metoda dwóch węzłów)' : `Układ ${n} równań węzłowych (I prawo Kirchhoffa)`,
      commentary:
        n === 1
          ? 'Po zamianie źródeł został nam tylko **jeden węzeł** poza masą! Jego potencjał liczymy w jednej linijce z bilansu prądów (twierdzenie Millmana): dzielimy sumę prądów wpływających przez sumę admitancji wszystkich gałęzi.'
          : 'Dla każdego węzła poza masą (0 V) zapisujemy bilans prądów (I prawo Kirchhoffa): suma admitancji własnych razy potencjał węzła minus admitancje gałęzi łączących z sąsiednimi węzłami równa się sumie prądów źródeł wpływających do węzła.',
      equations: kclEqs,
      diagram: mnwDiagram,
    });

    if (linSol.ok) {
      const formatted = formatLinearSystemSolution(Ymat, Ivec, varNames, linSol.x, isAC, '\\text{V}');
      steps.push({
        id: 'mnw_solve',
        index: steps.length + 1,
        badge: 'Potencjały węzłów',
        title: n === 1 ? 'Wyznaczenie potencjału węzła' : 'Rozwiązanie układu równań węzłowych',
        commentary: 'Wyznaczamy potencjały wszystkich węzłów względem masy.',
        equations: n === 1 ? formatted.equations : [formatted.matrixLatex, ...formatted.equations],
        detailsLatex: formatted.details,
      });
    }

    appendTargetExtractionStep(steps, circuit, sim, target, omega, isAC);
    return steps;
  }

  // Fallback for ideal voltage sources / controlled sources / couplings: use analyzeCircuitMethods MNW
  const m = analyzeCircuitMethods(circuit, env, netlist);
  if (m.ok) {
    const nodeBadges = new Map<number, string>();
    for (const nd of sim.nodes) {
      if (!nd.isGround) nodeBadges.set(nd.nodeId, `${nd.name} = ${fmtZPlain(nd.potential, isAC, 'V')}`);
    }
    steps.push({
      id: 'mnw_direct',
      index: steps.length + 1,
      badge: 'Równania MNW',
      title: 'Układ równań węzłowych (z więzami źródeł napięciowych)',
      commentary:
        'Układamy bilans prądów (I prawo Kirchhoffa) dla każdego węzła poza masą oraz dopisujemy równania więzów dla idealnych źródeł napięciowych ($V_+ - V_- = E$).',
      equations: m.mnw.equationsLatex,
      diagram: g.toDiagram('Potencjały węzłów (MNW)', { targetCompId, nodeBadges }),
    });
    steps.push({
      id: 'mnw_solutions',
      index: steps.length + 1,
      badge: 'Potencjały węzłów',
      title: 'Wyznaczone potencjały węzłów',
      commentary: 'Rozwiązujemy układ równań węzłowych i odczytujemy potencjały względem masy 0 V.',
      equations: m.mnw.matrixLatex ? [m.mnw.matrixLatex, ...m.mnw.solutionsLatex] : m.mnw.solutionsLatex,
    });
  }

  appendTargetExtractionStep(steps, circuit, sim, target, omega, isAC);
  return steps;
}

/* ============================================================================
 * METHOD 3: REDUCTION (Series / Parallel / Δ→Y + Divider Back-propagation)
 * ========================================================================== */

function solveByReduction(
  circuit: CircuitData,
  sim: CircuitSimResult,
  omega: number,
  env: RealEnv,
  netlist: Netlist,
  target: SolverTarget
): SolutionStep[] {
  const isAC = omega > 1e-10;
  const steps: SolutionStep[] = [];
  steps.push(buildDomainConversionStep(circuit, omega, isAC, env, netlist, target));

  const tp = analyzeTwoPort(circuit, env, target.kind === 'equivalent_z' ? target.nodeA : undefined, target.kind === 'equivalent_z' ? target.nodeB : undefined, netlist);
  const indepSources = circuit.components.filter((x) => x.kind === 'voltage_source' || x.kind === 'current_source');
  const isPassiveTwoPort = indepSources.length === 0 || target.kind === 'equivalent_z';

  const g = WorkingGraph.fromCircuit(circuit, omega, env, netlist, {
    zeroSources: isPassiveTwoPort,
    terminalANode: target.kind === 'equivalent_z' ? target.nodeA : undefined,
    terminalBNode: target.kind === 'equivalent_z' ? target.nodeB : undefined,
  });

  const protectedNodes = new Set<number>();
  for (const n of g.nodes.values()) {
    if (n.isTerminalA || n.isTerminalB) protectedNodes.add(n.id);
  }
  if (!isPassiveTwoPort) {
    for (const s of g.branches) {
      if (s.kind === 'voltage_source' || s.kind === 'current_source') {
        protectedNodes.add(s.u);
        protectedNodes.add(s.v);
      }
    }
  }

  g.pruneDanglingBranches(protectedNodes);

  // Reduce step by step (parallel -> series -> delta-to-wye)
  const history: Array<{ kind: string; newLabel: string; oldLabels: string[]; zVal: Complex }> = [];
  for (let iter = 0; iter < 16; iter++) {
    const passives = g.branches.filter((b) => g.isPassive(b));
    if (passives.length <= 1) break;

    const par = g.tryParallelPassiveMerge(new Set());
    if (par) {
      steps.push({
        id: `red_step_${steps.length}`,
        index: steps.length + 1,
        badge: par.badge,
        title: par.title,
        commentary: par.commentary,
        equations: par.equations,
        detailsLatex: par.detailsLatex,
        diagram: par.diagram,
      });
      history.push({ kind: 'parallel', newLabel: par.newBranches[0].label, oldLabels: par.oldBranches.map((o) => o.label), zVal: par.newBranches[0].z });
      continue;
    }

    const ser = g.trySeriesPassiveMerge(new Set(), protectedNodes);
    if (ser) {
      steps.push({
        id: `red_step_${steps.length}`,
        index: steps.length + 1,
        badge: ser.badge,
        title: ser.title,
        commentary: ser.commentary,
        equations: ser.equations,
        detailsLatex: ser.detailsLatex,
        diagram: ser.diagram,
      });
      history.push({ kind: 'series', newLabel: ser.newBranches[0].label, oldLabels: ser.oldBranches.map((o) => o.label), zVal: ser.newBranches[0].z });
      continue;
    }

    const d2y = g.tryDeltaToWye(new Set(), protectedNodes);
    if (d2y) {
      steps.push({
        id: `red_step_${steps.length}`,
        index: steps.length + 1,
        badge: d2y.badge,
        title: d2y.title,
        commentary: d2y.commentary,
        equations: d2y.equations,
        detailsLatex: d2y.detailsLatex,
        diagram: d2y.diagram,
      });
      continue;
    }
    break;
  }

  // Final equivalent impedance step
  if (isPassiveTwoPort && tp.ok) {
    const eqs: string[] = [];
    if (tp.symbolicRLatex) eqs.push(`R_{${tp.terminalA}${tp.terminalB}} = ${tp.symbolicRLatex}`);
    if (tp.symbolicZjwLatex) {
      eqs.push(`Z_{${tp.terminalA}${tp.terminalB}}(s) = ${tp.symbolicZsLatex}`);
      eqs.push(`Z_{${tp.terminalA}${tp.terminalB}}(j\\omega) = ${tp.symbolicZjwLatex}`);
    }
    eqs.push(
      isAC
        ? `\\underline{Z}_{${tp.terminalA}${tp.terminalB}} = ${fmtComplexRectLatex(tp.zg, true)}\\,\\Omega = ${fmtComplexPolarLatex(tp.zg, 'deg')}\\,\\Omega`
        : `R_{${tp.terminalA}${tp.terminalB}} = ${fmtNum(tp.zg.re, 5)}\\,\\Omega`
    );
    steps.push({
      id: 'red_final_z',
      index: steps.length + 1,
      badge: 'Wynik końcowy',
      title: isAC ? 'Impedancja zastępcza dwójnika' : 'Rezystancja zastępcza dwójnika',
      commentary: `Po kolejnych redukcjach cały dwójnik między zaciskami ${tp.terminalA} i ${tp.terminalB} sprowadza się do jednej ${isAC ? 'impedancji zastępczej' : 'rezystancji zastępczej'}.`,
      equations: eqs,
    });
    return steps;
  }

  // Single-source circuit: compute total source current then extract target!
  if (indepSources.length === 1) {
    const src = indepSources[0];
    const srcBr = sim.branches[src.id];
    const zEq = g.branches.find((b) => g.isPassive(b));
    if (srcBr && zEq) {
      const iSrc = srcBr.current;
      steps.push({
        id: 'red_total_i',
        index: steps.length + 1,
        badge: 'Prawo Ohma',
        title: `Prąd całkowity wypływający ze źródła $${identToLatex(src.label)}$`,
        commentary: `Znając ${isAC ? 'impedancję zastępczą' : 'rezystancję zastępczą'} $${zEq.latexLabel}$ widzianą przez źródło, obliczamy prąd główny z prawa Ohma.`,
        equations: [
          isAC
            ? `\\underline{I}_{\\text{źr}} = \\frac{\\underline{${identToLatex(src.label)}}}{${zEq.latexLabel}} = ${fmtComplexRectLatex(iSrc, true)}\\,\\text{A} = ${fmtComplexPolarLatex(iSrc, 'deg')}\\,\\text{A}`
            : `I_{\\text{źr}} = \\frac{${identToLatex(src.label)}}{${zEq.latexLabel}} = ${fmtNum(iSrc.re, 4)}\\,\\text{A}`,
        ],
        detailsLatex:
          src.kind === 'voltage_source'
            ? formatComplexDivDetails(isAC ? '\\underline{I}_{\\text{źr}}' : 'I_{\\text{źr}}', srcBr.voltage, zEq.z, isAC, '\\text{A}')
            : [],
      });
    }
  }

  appendTargetExtractionStep(steps, circuit, sim, target, omega, isAC);
  return steps;
}

/* ============================================================================
 * METHOD 4: THÉVENIN / NORTON (Disconnect Load -> Z_g -> E_g -> 1-Loop!)
 * ========================================================================== */

function solveByThevenin(
  circuit: CircuitData,
  sim: CircuitSimResult,
  omega: number,
  env: RealEnv,
  netlist: Netlist,
  target: SolverTarget
): SolutionStep[] {
  const isAC = omega > 1e-10;
  const steps: SolutionStep[] = [];
  steps.push(buildDomainConversionStep(circuit, omega, isAC, env, netlist, target));

  // Case A: Target is a specific passive component -> disconnect it to expose terminals A–B!
  const targetComp =
    target.kind === 'branch_current' || target.kind === 'branch_voltage'
      ? circuit.components.find((cItem) => cItem.id === target.componentId)
      : undefined;

  if (targetComp && ['resistor', 'inductor', 'capacitor'].includes(targetComp.kind)) {
    const cn = netlist.compNodes[targetComp.id] ?? [];
    if (cn.length >= 2 && cn[0] !== cn[1]) {
      const nodeA = target.kind === 'branch_current' && target.direction === -1 ? cn[1] : cn[0];
      const nodeB = target.kind === 'branch_current' && target.direction === -1 ? cn[0] : cn[1];

      // Build circuit without targetComp
      const subCircuit: CircuitData = {
        ...circuit,
        components: circuit.components.filter((x) => x.id !== targetComp.id),
      };
      const subNet = buildNetlist(subCircuit, 'dc_ac');
      // Map nodeA / nodeB coordinates to subNet nodes
      const findMatchingNode = (origNodeId: number): number | undefined => {
        const orig = netlist.nodes.find((n) => n.id === origNodeId);
        if (!orig) return undefined;
        // Find pin on another component that shared origNodeId
        for (const comp of subCircuit.components) {
          const origCn = netlist.compNodes[comp.id] ?? [];
          const subCn = subNet.compNodes[comp.id] ?? [];
          for (let pi = 0; pi < origCn.length; pi++) {
            if (origCn[pi] === origNodeId && subCn[pi] !== undefined) return subCn[pi];
          }
        }
        return undefined;
      };
      const subA = findMatchingNode(nodeA);
      const subB = findMatchingNode(nodeB);
      const tp = subA !== undefined && subB !== undefined && subA !== subB
        ? analyzeTwoPort(subCircuit, env, subA, subB, subNet)
        : null;

      if (tp && tp.ok) {
        // Step: Disconnect target branch
        const gOpen = WorkingGraph.fromCircuit(circuit, omega, env, netlist, {
          removeCompId: targetComp.id,
          terminalANode: nodeA,
          terminalBNode: nodeB,
        });
        steps.push({
          id: 'th_disconnect',
          index: steps.length + 1,
          badge: 'Krok Thévenina 1',
          title: `Odłączenie gałęzi badanej $${identToLatex(targetComp.label)}$ (zaciski A–B)`,
          commentary: `Wycinamy element $${identToLatex(targetComp.label)}$ z obwodu, zostawiając otwarte zaciski **A** i **B**. Całą resztę obwodu zastąpimy jednym źródłem napięciowym $${isAC ? '\\underline{E}_g' : 'E_g'}$ połączonym szeregowo z ${isAC ? 'impedancją wewnętrzną $\\underline{Z}_g$' : 'rezystancją wewnętrzną $R_g$'}.`,
          equations: [],
          diagram: gOpen.toDiagram(`Obwód po odłączeniu ${targetComp.label} (zaciski A–B)`, {
            caption: `Zaciski A–B w miejscu odłączonego elementu ${targetComp.label}`,
          }),
        });

        // Step: Zero sources and reduce to find Z_g!
        const gZero = WorkingGraph.fromCircuit(circuit, omega, env, netlist, {
          removeCompId: targetComp.id,
          zeroSources: true,
          terminalANode: nodeA,
          terminalBNode: nodeB,
        });
        const zeroTermNodes = new Set<number>();
        for (const n of gZero.nodes.values()) {
          if (n.isTerminalA || n.isTerminalB) zeroTermNodes.add(n.id);
        }
        gZero.pruneDanglingBranches(zeroTermNodes);

        steps.push({
          id: 'th_zero',
          index: steps.length + 1,
          badge: 'Krok Thévenina 2 · Z_g',
          title: `Wyznaczenie ${isAC ? 'impedancji zastępczej $\\underline{Z}_g$' : 'rezystancji zastępczej $R_g$'} (pasywacja źródeł)`,
          commentary:
            'Wszystkie niezależne źródła napięciowe **zwieramy** (zastępujemy przewodem), a źródła prądowe **rozwieramy** (usuwamy z obwodu). Następnie redukujemy obwód widziany z zacisków A–B.',
          equations: [
            isAC
              ? `\\underline{Z}_g = ${fmtComplexRectLatex(tp.zg, true)}\\,\\Omega = ${fmtComplexPolarLatex(tp.zg, 'deg')}\\,\\Omega`
              : `R_g = ${fmtNum(tp.zg.re, 4)}\\,\\Omega`,
          ],
          diagram: gZero.toDiagram(`Obwód pasywny do wyznaczenia ${isAC ? 'Z_g' : 'R_g'}`, {
            caption: 'Źródła napięciowe zwarte, źródła prądowe rozwarte.',
          }),
        });

        // Show step-by-step passive reductions for Z_g!
        for (let iter = 0; iter < 6; iter++) {
          if (gZero.branches.filter((b) => gZero.isPassive(b)).length <= 1) break;
          const par = gZero.tryParallelPassiveMerge(new Set());
          if (par) {
            steps.push({
              id: `th_zg_red_${steps.length}`,
              index: steps.length + 1,
              badge: 'Redukcja Z_g',
              title: par.title,
              commentary: par.commentary,
              equations: par.equations,
              detailsLatex: par.detailsLatex,
              diagram: par.diagram,
            });
            continue;
          }
          const ser = gZero.trySeriesPassiveMerge(new Set(), zeroTermNodes);
          if (ser) {
            steps.push({
              id: `th_zg_red_${steps.length}`,
              index: steps.length + 1,
              badge: 'Redukcja Z_g',
              title: ser.title,
              commentary: ser.commentary,
              equations: ser.equations,
              detailsLatex: ser.detailsLatex,
              diagram: ser.diagram,
            });
            continue;
          }
          break;
        }

        // Step: Open-circuit voltage E_g
        steps.push({
          id: 'th_eg',
          index: steps.length + 1,
          badge: 'Krok Thévenina 3 · E_g',
          title: `Napięcie biegu jałowego $${isAC ? '\\underline{E}_g' : 'E_g'} = U_{AB0}$`,
          commentary:
            'Przy rozwartych zaciskach A–B (bez odłączonej gałęzi) wyznaczamy różnicę potencjałów między zaciskami A i B.',
          equations: [
            isAC
              ? `\\underline{E}_g = \\underline{V}_A - \\underline{V}_B = ${fmtComplexRectLatex(tp.eg, true)}\\,\\text{V} = ${fmtComplexPolarLatex(tp.eg, 'deg')}\\,\\text{V}`
              : `E_g = V_A - V_B = ${fmtNum(tp.eg.re, 4)}\\,\\text{V}`,
          ],
        });

        // Step: Reconnect targetComp to 1-loop Thevenin equivalent!
        const brRes = sim.branches[targetComp.id];
        const zLoad = brRes?.impedance ?? c(evalSimpleExprToReal(targetComp.valueExpr, env) ?? 1, 0);
        const zTotal = cAdd(tp.zg, zLoad);
        const iLoad = cDiv(tp.eg, zTotal);
        const uLoad = cMul(iLoad, zLoad);

        const thNodes: StepDiagramNode[] = [
          { id: 0, label: 'B', isGround: true, isTerminalB: true, hintX: 160, hintY: 220 },
          { id: 1, label: 'n1', hintX: 80, hintY: 80 },
          { id: 2, label: 'A', isTerminalA: true, hintX: 260, hintY: 80 },
        ];
        const thBranches: StepDiagramBranch[] = [
          {
            id: 'th_eg',
            kind: 'voltage_source',
            label: isAC ? 'Eg' : 'Eg',
            sublabel: fmtZPlain(tp.eg, isAC, 'V'),
            fromNode: 0,
            toNode: 1,
            highlight: 'changed',
            hintX: 80,
            hintY: 150,
          },
          {
            id: 'th_zg',
            kind: isAC ? 'impedance' : 'resistor',
            label: isAC ? 'Zg' : 'Rg',
            sublabel: fmtZPlain(tp.zg, isAC, 'Ω'),
            fromNode: 1,
            toNode: 2,
            highlight: 'changed',
            hintX: 170,
            hintY: 80,
          },
          {
            id: 'th_load',
            kind: targetComp.kind === 'inductor' ? 'inductor' : targetComp.kind === 'capacitor' ? 'capacitor' : 'resistor',
            label: targetComp.label,
            sublabel: fmtZPlain(zLoad, isAC, 'Ω'),
            fromNode: 2,
            toNode: 0,
            highlight: 'target',
            currentArrow: { label: `I_${targetComp.label}`, dir: 1 },
            hintX: 260,
            hintY: 150,
          },
        ];

        const eqs: string[] = [];
        const details: string[] = [];
        const zLoadTex = isAC ? `\\underline{Z}_{${identToLatex(targetComp.label)}}` : identToLatex(targetComp.label);
        const zgTex = isAC ? '\\underline{Z}_g' : 'R_g';
        const egTex = isAC ? '\\underline{E}_g' : 'E_g';
        const iSym = formatTargetSymbolLatex(targetComp, 'current', isAC, false);
        eqs.push(`${iSym} = \\frac{${egTex}}{${zgTex} + ${zLoadTex}} = \\frac{${fmtZ(tp.eg, isAC, '')}}{${fmtZ(zTotal, isAC, '')}} = ${fmtZ(iLoad, isAC, '\\text{A}')}`);
        details.push(...formatComplexDivDetails(iSym, tp.eg, zTotal, isAC, '\\text{A}'));
        if (target.kind === 'branch_voltage') {
          const uSym = formatTargetSymbolLatex(targetComp, 'voltage', isAC, false);
          eqs.push(`${uSym} = ${iSym} \\cdot ${zLoadTex} = ${fmtZ(uLoad, isAC, '\\text{V}')}`);
        }
        if (isAC) {
          const val = target.kind === 'branch_voltage' ? uLoad : iLoad;
          const unit = target.kind === 'branch_voltage' ? 'V' : 'A';
          const symT = formatTargetSymbolLatex(targetComp, target.kind === 'branch_voltage' ? 'voltage' : 'current', true, true);
          eqs.push(`${symT} = ${fmtPhasorToTimeLatex(val, omega, unit).latex}`);
        }

        steps.push({
          id: 'th_reconnect',
          index: steps.length + 1,
          badge: 'Obwód zastępczy · Wynik',
          title: `Dołączenie $${identToLatex(targetComp.label)}$ do dwójnika Thévenina`,
          commentary: `Podłączamy z powrotem element $${identToLatex(targetComp.label)}$ do naszego prostego jednooczkowego obwodu zastępczego i wyznaczamy szukany prąd z prawa Ohma.`,
          equations: eqs,
          detailsLatex: details,
          diagram: {
            title: `Schemat zastępczy Thévenina z elementem ${targetComp.label}`,
            mode: isAC ? 'phasor' : 'dc',
            nodes: thNodes,
            branches: thBranches,
            caption: 'Cały wielooczkowy obwód sprowadzony do 1 oczka!',
          },
        });
        return steps;
      }
    }
  }

  // Case B: Explicit A–B two-port Thevenin/Norton analysis
  const tp = analyzeTwoPort(circuit, env, target.kind === 'thevenin' ? target.nodeA : undefined, target.kind === 'thevenin' ? target.nodeB : undefined, netlist);
  if (tp.ok) {
    const gZero = WorkingGraph.fromCircuit(circuit, omega, env, netlist, { zeroSources: true });
    steps.push({
      id: 'th_ab_zg',
      index: steps.length + 1,
      badge: 'Pasywacja · Z_g',
      title: `Wyznaczenie ${isAC ? 'impedancji wewnętrznej $\\underline{Z}_g$' : 'rezystancji wewnętrznej $R_g$'}`,
      commentary: `Zwieramy źródła napięciowe i rozwieramy źródła prądowe, a następnie wyznaczamy ${isAC ? 'impedancję' : 'rezystancję'} widzianą między zaciskami ${tp.terminalA} i ${tp.terminalB}.`,
      equations: [
        isAC
          ? `\\underline{Z}_g = ${fmtComplexRectLatex(tp.zg, true)}\\,\\Omega = ${fmtComplexPolarLatex(tp.zg, 'deg')}\\,\\Omega`
          : `R_g = ${fmtNum(tp.zg.re, 5)}\\,\\Omega`,
      ],
      diagram: gZero.toDiagram('Obwód pasywny (wyznaczanie Z_g)'),
    });

    const thNodes: StepDiagramNode[] = [
      { id: 0, label: tp.terminalB, isGround: true, isTerminalB: true, hintX: 240, hintY: 200 },
      { id: 1, label: 'n1', hintX: 80, hintY: 80 },
      { id: 2, label: tp.terminalA, isTerminalA: true, hintX: 240, hintY: 80 },
    ];
    const thBranches: StepDiagramBranch[] = [
      { id: 'eg', kind: 'voltage_source', label: 'Eg', sublabel: fmtZPlain(tp.eg, isAC, 'V'), fromNode: 0, toNode: 1, highlight: 'changed', hintX: 80, hintY: 140 },
      { id: 'zg', kind: isAC ? 'impedance' : 'resistor', label: isAC ? 'Zg' : 'Rg', sublabel: fmtZPlain(tp.zg, isAC, 'Ω'), fromNode: 1, toNode: 2, highlight: 'changed', hintX: 160, hintY: 80 },
    ];

    const eqs = [
      isAC
        ? `\\underline{E}_g = ${fmtComplexRectLatex(tp.eg, true)}\\,\\text{V} = ${fmtComplexPolarLatex(tp.eg, 'deg')}\\,\\text{V}`
        : `E_g = ${fmtNum(tp.eg.re, 5)}\\,\\text{V}`,
      isAC
        ? `\\underline{I}_N = \\frac{\\underline{E}_g}{\\underline{Z}_g} = ${fmtComplexRectLatex(tp.ig, true)}\\,\\text{A}`
        : `I_N = \\frac{E_g}{R_g} = ${fmtNum(tp.ig.re, 5)}\\,\\text{A}`,
    ];
    if (tp.matching) {
      eqs.push(`\\underline{Z}_0 = \\underline{Z}_g^* = ${fmtZ(tp.matching.z0, isAC)},\\quad P_{\\max} = \\frac{|\\underline{E}_g|^2}{4\\operatorname{Re}(\\underline{Z}_g)} = ${fmtNum(tp.matching.pMax, 4)}\\,\\text{W}`);
    }

    steps.push({
      id: 'th_ab_eq',
      index: steps.length + 1,
      badge: 'Dwójnik zastępczy',
      title: `Parametry Thévenina, Nortona${tp.matching ? ' i dopasowanie mocy' : ''}`,
      commentary: `Wyznaczamy napięcie rozwarcia $E_g$ i prąd zwarcia $I_N = E_g / Z_g$ na zaciskach ${tp.terminalA}–${tp.terminalB}.`,
      equations: eqs,
      diagram: {
        title: `Dwójnik zastępczy Thévenina (${tp.terminalA}–${tp.terminalB})`,
        mode: isAC ? 'phasor' : 'dc',
        nodes: thNodes,
        branches: thBranches,
      },
    });
    return steps;
  }

  // Fallback if no A–B terminals and non-branch target
  return solveByMNW(circuit, sim, omega, env, netlist, target);
}

/* ============================================================================
 * METHOD 5: SUPERPOSITION (Each Source Alone with Visual Short/Open Diagrams!)
 * ========================================================================== */

function solveBySuperposition(
  circuit: CircuitData,
  sim: CircuitSimResult,
  omega: number,
  env: RealEnv,
  netlist: Netlist,
  target: SolverTarget
): SolutionStep[] {
  const defaultOmega = evalSimpleExprToReal(circuit.defaultOmegaExpr, env) ?? 1;
  const indepSources = circuit.components.filter(
    (x) => (x.kind === 'voltage_source' || x.kind === 'current_source') && x.source
  );
  const steps: SolutionStep[] = [];
  const isMultiFreq = sim.mode === 'multi_freq';

  if (indepSources.length === 0) {
    return solveByReduction(circuit, sim, omega, env, netlist, target);
  }

  steps.push({
    id: 'sup_intro',
    index: 1,
    badge: 'Zasada superpozycji',
    title: `Rozkład na ${indepSources.length} prostsze podukłady (po jednym źródle)`,
    commentary: isMultiFreq
      ? 'Źródła w obwodzie pracują z **różnymi częstotliwościami $\\omega$**, więc metoda superpozycji jest tu obowiązkowa! Analizujemy każde źródło osobno przy jego własnej pulsacji, a na końcu sumujemy przebiegi czasowe.'
      : 'W układzie liniowym odpowiedź całkowita jest sumą odpowiedzi od każdego niezależnego źródła działającego osobno. Pozostałe źródła napięciowe **zwieramy**, a źródła prądowe **rozwieramy**.',
    equations: indepSources.map((s) => {
      const sp = evaluateSourceSpec(s.source!, defaultOmega, env);
      const u = s.kind === 'voltage_source' ? 'V' : 'A';
      return sp.omega > 0
        ? `\\underline{${identToLatex(s.label)}} = ${fmtComplexRectLatex(sp.phasor, true)}\\,\\text{${u}}\\quad (\\omega = ${fmtNum(sp.omega, 4)}\\,\\text{rad/s})`
        : `${identToLatex(s.label)} = ${fmtNum(sp.phasor.re, 4)}\\,\\text{${u}}\\quad (\\text{DC})`;
    }),
  });

  const targetComp =
    target.kind === 'branch_current' || target.kind === 'branch_voltage'
      ? circuit.components.find((x) => x.id === target.componentId)
      : undefined;

  const partialTimeTerms: string[] = [];
  const partialPhasors: Array<{ srcLabel: string; val: Complex; omega: number }> = [];

  for (let idx = 0; idx < indepSources.length; idx++) {
    const src = indepSources[idx];
    const spec = evaluateSourceSpec(src.source!, defaultOmega, env);
    const subAC = spec.omega > 1e-10;
    const subSol = solveCircuitAtOmega(circuit, {
      omega: spec.omega,
      phase: 'dc_ac',
      netlist,
      env,
      onlySourceId: src.id,
    });
    if (!subSol.ok) continue;

    // Build visual sub-circuit diagram showing active source, shorted V-sources, opened I-sources!
    const gSub = WorkingGraph.fromCircuit(circuit, spec.omega, env, netlist, {
      onlySourceId: src.id,
    });
    const extraBranches: StepDiagramBranch[] = [];
    for (const other of indepSources) {
      if (other.id === src.id) continue;
      const cn = netlist.compNodes[other.id] ?? [];
      if (cn.length < 2) continue;
      if (other.kind === 'current_source' && gSub.nodes.has(cn[0]) && gSub.nodes.has(cn[1])) {
        extraBranches.push({
          id: `open_${other.id}`,
          kind: 'open',
          label: `${other.label}=0`,
          sublabel: 'rozwarcie',
          fromNode: cn[0],
          toNode: cn[1],
          highlight: 'muted',
          hintX: other.x,
          hintY: other.y,
        });
      }
    }

    const eqs: string[] = [];
    if (targetComp && (target.kind === 'branch_current' || target.kind === 'branch_voltage')) {
      const isI = target.kind === 'branch_current';
      const sign = isI ? target.direction : target.polarity;
      const raw = isI ? subSol.branchCurrents[targetComp.id] ?? C_ZERO : subSol.branchVoltages[targetComp.id] ?? C_ZERO;
      const val = sign === 1 ? raw : cNeg(raw);
      const unit = isI ? 'A' : 'V';
      const symBase = isI ? 'I' : 'U';
      const lbl = identToLatex(targetComp.label);
      const supIdx = `(${idx + 1})`;
      if (subAC) {
        eqs.push(`\\underline{${symBase}}_{${lbl}}^{${supIdx}} = ${fmtComplexRectLatex(val, true)}\\,\\text{${unit}} = ${fmtComplexPolarLatex(val, 'deg')}\\,\\text{${unit}}`);
        const tFmt = fmtPhasorToTimeLatex(val, spec.omega, unit);
        eqs.push(`${isI ? 'i' : 'u'}_{${lbl}}^{${supIdx}}(t) = ${tFmt.latex}`);
        if (!cIsZero(val, 1e-9)) partialTimeTerms.push(fmtPhasorToTimeLatex(val, spec.omega, '').latex);
      } else {
        eqs.push(`${symBase}_{${lbl}}^{${supIdx}} = ${fmtNum(val.re, 4)}\\,\\text{${unit}}`);
        if (Math.abs(val.re) > 1e-9) partialTimeTerms.push(fmtNum(val.re, 4));
      }
      partialPhasors.push({ srcLabel: src.label, val, omega: spec.omega });
    } else {
      // Summarize key branches
      for (const comp of circuit.components.filter((x) => ['resistor', 'inductor', 'capacitor'].includes(x.kind)).slice(0, 4)) {
        const iv = subSol.branchCurrents[comp.id] ?? C_ZERO;
        eqs.push(
          subAC
            ? `\\underline{I}_{${identToLatex(comp.label)}}^{(${idx + 1})} = ${fmtComplexRectLatex(iv, true)}\\,\\text{A}`
            : `I_{${identToLatex(comp.label)}}^{(${idx + 1})} = ${fmtNum(iv.re, 4)}\\,\\text{A}`
        );
      }
    }

    const zeroedNames = indepSources
      .filter((o) => o.id !== src.id)
      .map((o) => `${o.label} (${o.kind === 'voltage_source' ? 'zwarcie' : 'rozwarcie'})`)
      .join(', ');

    steps.push({
      id: `sup_src_${idx}`,
      index: steps.length + 1,
      badge: `Składowa ${idx + 1} · ${src.label}`,
      title: `Działa tylko źródło $${identToLatex(src.label)}$${subAC ? ` ($\\omega = ${fmtNum(spec.omega, 4)}$)` : ' (DC)'}`,
      commentary: `Wyłączamy pozostałe źródła: ${zeroedNames}. Obliczamy składową odpowiedź w uproszczonym podukładzie.`,
      equations: eqs,
      diagram: gSub.toDiagram(`Podukład ${idx + 1}: aktywne tylko ${src.label}`, {
        activeSourceId: src.id,
        targetCompId: targetComp?.id,
        targetArrow:
          target.kind === 'branch_current' && targetComp
            ? { label: `I_${targetComp.label}(${idx + 1})`, dir: target.direction }
            : undefined,
        extraBranches,
        caption: `Wyłączono: ${zeroedNames}`,
      }),
    });
  }

  // Final superposition sum
  if (targetComp && (target.kind === 'branch_current' || target.kind === 'branch_voltage')) {
    const isI = target.kind === 'branch_current';
    const unit = isI ? 'A' : 'V';
    const lbl = identToLatex(targetComp.label);
    const sameOmega = partialPhasors.every((p) => Math.abs(p.omega - (partialPhasors[0]?.omega ?? 0)) < 1e-6);
    const eqs: string[] = [];

    if (sameOmega) {
      const total = partialPhasors.reduce((acc, p) => cAdd(acc, p.val), C_ZERO);
      const isAC = (partialPhasors[0]?.omega ?? 0) > 1e-10;
      const sym = isAC ? `\\underline{${isI ? 'I' : 'U'}}_{${lbl}}` : `${isI ? 'I' : 'U'}_{${lbl}}`;
      const sumExpr = partialPhasors.map((_, i) => `${sym}^{(${i + 1})}`).join(' + ');
      eqs.push(`${sym} = ${sumExpr} = ${fmtZ(total, isAC, `\\text{${unit}}`)}`);
      if (isAC) {
        eqs.push(`${isI ? 'i' : 'u'}_{${lbl}}(t) = ${fmtPhasorToTimeLatex(total, partialPhasors[0].omega, unit).latex}`);
      }
    } else {
      const sumStr = partialTimeTerms.join(' + ').replace(/\+\s*-/g, '- ') || '0';
      eqs.push(`${isI ? 'i' : 'u'}_{${lbl}}(t) = ${sumStr}\\,\\text{${unit}}`);
    }

    steps.push({
      id: 'sup_sum',
      index: steps.length + 1,
      badge: 'Suma superpozycji',
      title: 'Zsumowanie wszystkich składowych',
      commentary: sameOmega
        ? 'Ponieważ wszystkie źródła mają tę samą pulsację, możemy dodać ich wskazy bezpośrednio w dziedzinie zespolonej (lub liczby rzeczywiste dla DC).'
        : 'Ponieważ częstotliwości źródeł są różne, dodajemy otrzymane funkcje czasu $x(t) = x^{(1)}(t) + x^{(2)}(t) + \\dots$.',
      equations: eqs,
    });
  }

  return steps;
}

/* ============================================================================
 * METHOD 6: LAPLACE TRANSIENT ANALYSIS (t < 0 -> s-domain -> PFE -> t >= 0!)
 * ========================================================================== */

function solveByLaplace(
  circuit: CircuitData,
  env: RealEnv,
  target: SolverTarget
): { ok: boolean; error?: string; steps: SolutionStep[]; finalAnswer?: FinalAnswer } {
  const lap = solveCircuitLaplace(circuit, env);
  if (!lap.ok) {
    return {
      ok: false,
      error: lap.error ?? 'Nie udało się rozwiązać stanu nieustalonego metodą Laplace’a.',
      steps: [],
    };
  }

  const steps: SolutionStep[] = [];

  // Step 1: Pre-switching steady state (t = 0-)
  const preNet = buildNetlist(circuit, 't_before');
  const gPre = WorkingGraph.fromCircuit(circuit, 0, env, preNet, { phase: 't_before' });
  const initEqs = lap.initialConditions.map((ic) => ic.symbolLatex);
  steps.push({
    id: 'lap_init',
    index: 1,
    badge: 'Warunki początkowe (t = 0⁻)',
    title: 'Stan ustalony przed przełączeniem ($t < 0$)',
    commentary:
      circuit.laplaceInitMode === 'zero'
        ? 'Przyjęto zerowe warunki początkowe — cewki i kondensatory są całkowicie rozładowane w chwili $t = 0^-$.'
        : 'Dla stanu ustalonego przed komutacją ($t < 0$) prąd stały traktuje cewki jak zwarcie ($u_L = 0$), a kondensatory jak przerwę ($i_C = 0$). Wyznaczamy zmienne stanu $i_L(0^-)$ oraz $u_C(0^-)$, które nie mogą zmienić się skokowo w $t = 0$ (prawa komutacji).',
    equations: initEqs.length > 0 ? initEqs : ['\\text{Brak elementów reaktywnych z niezerową energią początkową}'],
    diagram: gPre.toDiagram('Schemat dla t < 0 (stan ustalony DC)', {
      caption: 'L → zwarcie, C → rozwarcie (wyznaczamy i_L(0⁻) i u_C(0⁻))',
    }),
  });

  // Step 2: Operator s-domain equivalent circuit (t >= 0)
  const postNet = buildNetlist(circuit, 't_after');
  const sNodes: StepDiagramNode[] = postNet.nodes.map((n) => ({
    id: n.id,
    label: n.isGround ? '0' : n.name,
    isGround: n.isGround,
    hintX: n.anchor.x,
    hintY: n.anchor.y,
  }));
  const sBranches: StepDiagramBranch[] = [];
  for (const comp of circuit.components) {
    const cn = postNet.compNodes[comp.id] ?? [];
    if (cn.length < 2) continue;
    if (comp.kind === 'switch_spst' && !isSpstClosed(comp, 't_after')) continue;
    const u = cn[0];
    const v = comp.kind === 'switch_spdt' ? cn[getSpdtActivePin(comp, 't_after')] : cn[1];
    if (u === undefined || v === undefined || u === v) continue;
    if (comp.kind === 'resistor') {
      const val = evalSimpleExprToReal(comp.valueExpr, env) ?? 1;
      sBranches.push({ id: comp.id, kind: 'resistor', label: comp.label, sublabel: `${fmtNum(val, 4)} Ω`, fromNode: u, toNode: v, hintX: comp.x, hintY: comp.y });
    } else if (comp.kind === 'inductor') {
      const val = evalSimpleExprToReal(comp.valueExpr, env) ?? 1;
      sBranches.push({ id: comp.id, kind: 'impedance', label: `s${comp.label}`, sublabel: `${fmtNum(val, 4)}s Ω`, fromNode: u, toNode: v, highlight: 'changed', hintX: comp.x, hintY: comp.y });
    } else if (comp.kind === 'capacitor') {
      const val = evalSimpleExprToReal(comp.valueExpr, env) ?? 1;
      sBranches.push({ id: comp.id, kind: 'impedance', label: `1/(s${comp.label})`, sublabel: `${fmtNum(1 / val, 4)}/s Ω`, fromNode: u, toNode: v, highlight: 'changed', hintX: comp.x, hintY: comp.y });
    } else if (comp.kind === 'voltage_source') {
      sBranches.push({ id: comp.id, kind: 'voltage_source', label: `${comp.label}(s)`, sublabel: 'E(s)', fromNode: u, toNode: v, hintX: comp.x, hintY: comp.y });
    } else if (comp.kind === 'current_source') {
      sBranches.push({ id: comp.id, kind: 'current_source', label: `${comp.label}(s)`, sublabel: 'J(s)', fromNode: u, toNode: v, hintX: comp.x, hintY: comp.y });
    }
  }

  steps.push({
    id: 'lap_operator',
    index: 2,
    badge: 'Schemat operatorowy (s)',
    title: 'Przejście do dziedziny operatorowej Laplace’a ($t \\ge 0$)',
    commentary:
      'Każdą cewkę zastępujemy impedancją $sL$ z szeregowym źródłem warunku początkowego $L\\cdot i_L(0^-)$, a każdy kondensator impedancją $\\frac{1}{sC}$ ze źródłem $\\frac{u_C(0^-)}{s}$. Wymuszenia transformujemy do postaci $E(s) = \\mathcal{L}\\{e(t)\\}$.',
    equations: lap.operatorModelsLatex.length > 0 ? lap.operatorModelsLatex : ['Z_L(s) = sL,\\quad Z_C(s) = \\frac{1}{sC}'],
    diagram: {
      title: 'Schemat operatorowy dla t ≥ 0 (dziedzina s)',
      mode: 'laplace',
      nodes: sNodes,
      branches: sBranches,
      caption: 'Elementy L i C zapisane jako impedancje operatorowe sL i 1/(sC)',
    },
  });

  // Pick requested Laplace signal
  let key = '';
  let sign: 1 | -1 = 1;
  if (target.kind === 'branch_current') {
    const comp = circuit.components.find((x) => x.id === target.componentId);
    if (comp) key = `I:${comp.label}`;
    sign = target.direction;
  } else if (target.kind === 'branch_voltage') {
    const comp = circuit.components.find((x) => x.id === target.componentId);
    if (comp) key = `U:${comp.label}`;
    sign = target.polarity;
  } else if (target.kind === 'node_voltage') {
    key = `V:${target.nodeName}`;
  }
  if (!key || !lap.signals[key]) {
    key = lap.availableKeys[0]?.key ?? '';
  }

  const sig = lap.signals[key];
  if (!sig) {
    return { ok: false, error: 'Nie znaleziono wybranego sygnału w analizie Laplace’a.', steps };
  }

  const [pref, lblRaw] = key.split(':');
  const lbl = identToLatex(lblRaw ?? '');
  const symS = `${pref}_{${lbl}}(s)`;
  const symT = `${pref.toLowerCase()}_{${lbl}}(t)`;
  const signPrefix = sign === -1 ? '-' : '';

  steps.push({
    id: 'lap_xs',
    index: 3,
    badge: 'Funkcja operatorowa X(s)',
    title: `Wyznaczenie obrazu operatorowego $${symS}$`,
    commentary:
      'Rozwiązujemy układ algebraiczny w dziedzinie $s$ (dokładną eliminacją w pierścieniu wielomianów $\\mathbb{Z}[s]$), otrzymując dokładną funkcję wymierną $X(s) = L(s)/M(s)$.',
    equations: [`${symS} = ${sign === -1 ? `-(${sig.sDomainLatex})` : sig.sDomainLatex}`],
  });

  const poleStr = sig.poles
    .map((p) => (Math.abs(p.im) < 1e-7 ? `s = ${fmtNum(p.re, 4)}` : `s = ${fmtComplexRectLatex(c(p.re, p.im))}`))
    .join(',\\; ');

  steps.push({
    id: 'lap_pfe',
    index: 4,
    badge: 'Ułamki proste (Heaviside)',
    title: 'Rozkład na ułamki proste i bieguny',
    commentary:
      'Wyznaczamy pierwiastki mianownika (bieguny $s_k$) i rozkładamy funkcję wymierną na ułamki proste metodą residuów (Heaviside’a), aby móc odczytać transformatę odwrotną wprost z tablic.',
    equations: [
      ...(poleStr ? [`\\text{Bieguny: } ${poleStr}`] : []),
      `${symS} = ${sign === -1 ? `-(${sig.pfeLatex})` : sig.pfeLatex}`,
    ],
  });

  const timeEqs = [
    `${symT} = \\mathcal{L}^{-1}\\{${symS}\\} = ${signPrefix}${sig.timeDomainLatex}`,
    `\\text{Składowa ustalona: } ${symT}_u = ${signPrefix}${sig.steadyStateLatex}`,
    `\\text{Składowa przejściowa: } ${symT}_p = ${signPrefix}${sig.transientLatex}`,
  ];
  if (sig.hasImpulse && sig.impulseLatex) {
    timeEqs.push(`\\text{Uwaga — składnik impulsowy: } ${sig.impulseLatex}`);
  }

  steps.push({
    id: 'lap_inv',
    index: 5,
    badge: 'Transformata odwrotna · Wynik',
    title: `Powrót do dziedziny czasu $${symT}$ dla $t \\ge 0$`,
    commentary:
      'Korzystając z tablic transformaty Laplace’a ($\\frac{1}{s-a} \\to e^{at}$, $\\frac{1}{s} \\to 1(t)$), otrzymujemy pełny przebieg czasowy rozbity na część ustaloną i zanikającą przejściową.',
    equations: timeEqs,
  });

  const unit = pref === 'I' ? 'A' : 'V';
  const finalAnswer: FinalAnswer = {
    primaryLatex: `${symT} = ${signPrefix}${sig.timeDomainLatex}\\,\\text{${unit}}`,
    secondaryLatex: [
      `${symS} = ${sign === -1 ? `-(${sig.sDomainLatex})` : sig.sDomainLatex}`,
      `\\text{Ustalona: } ${signPrefix}${sig.steadyStateLatex},\\quad \\text{Przejściowa: } ${signPrefix}${sig.transientLatex}`,
    ],
    unit,
    evalTime: (t) => sign * sig.evalTime(t),
    plotTarget: {
      kind: 'time',
      title: `Stan nieustalony ${pref.toLowerCase()}_${lblRaw}(t)`,
      series: [{ expr: `${pref.toLowerCase()}(${lblRaw})`, label: `${pref.toLowerCase()}_${lblRaw}(t)`, color: '#1d4ed8' }],
      xMax: 10,
    },
  };

  return { ok: true, steps, finalAnswer };
}

/* ============================================================================
 * Helper: Append Final Target Extraction Step
 * ========================================================================== */

function appendTargetExtractionStep(
  steps: SolutionStep[],
  circuit: CircuitData,
  sim: CircuitSimResult,
  target: SolverTarget,
  omega: number,
  isAC: boolean
): void {
  if (target.kind === 'branch_current' || target.kind === 'branch_voltage') {
    const comp = circuit.components.find((x) => x.id === target.componentId);
    const br = sim.branches[target.componentId];
    if (!comp || !br) return;
    const isI = target.kind === 'branch_current';
    const sign = isI ? target.direction : target.polarity;
    const val = sign === 1 ? (isI ? br.current : br.voltage) : cNeg(isI ? br.current : br.voltage);
    const unit = isI ? 'A' : 'V';
    const sym = formatTargetSymbolLatex(comp, isI ? 'current' : 'voltage', isAC, false);
    const eqs: string[] = [];

    if (isI && br.impedance && !cIsZero(br.impedance, 1e-12)) {
      const uVal = sign === 1 ? br.voltage : cNeg(br.voltage);
      const uSym = formatTargetSymbolLatex(comp, 'voltage', isAC, false);
      const zSym = isAC ? `\\underline{Z}_{${identToLatex(comp.label)}}` : identToLatex(comp.label);
      eqs.push(`${sym} = \\frac{${uSym}}{${zSym}} = \\frac{${fmtZ(uVal, isAC, '')}}{${fmtZ(br.impedance, isAC, '')}} = ${fmtZ(val, isAC, `\\text{${unit}}`)}`);
    } else {
      eqs.push(`${sym} = ${fmtZ(val, isAC, `\\text{${unit}}`)}`);
    }

    if (isAC) {
      const symT = formatTargetSymbolLatex(comp, isI ? 'current' : 'voltage', true, true);
      eqs.push(`${sym} = ${fmtComplexPolarLatex(val, 'deg')}\\,\\text{${unit}}`);
      eqs.push(`${symT} = |${sym}|\\sqrt{2}\\sin(\\omega t + \\varphi) = ${fmtPhasorToTimeLatex(val, omega, unit).latex}`);
    }

    steps.push({
      id: 'extract_target',
      index: steps.length + 1,
      badge: 'Wynik końcowy',
      title: isI
        ? `Wyznaczenie prądu $${formatTargetSymbolLatex(comp, 'current', isAC, isAC)}$`
        : `Wyznaczenie napięcia $${formatTargetSymbolLatex(comp, 'voltage', isAC, isAC)}$`,
      commentary: isAC
        ? `Obliczamy szukany wskaz z prawa Ohma / napięć węzłowych i zamieniamy go z powrotem na przebieg czasowy (mnożąc wartość skuteczną przez $\\sqrt{2}$).`
        : 'Obliczamy szukaną wielkość na wskazanym elemencie.',
      equations: eqs,
    });
  } else if (target.kind === 'node_voltage') {
    const nd = sim.nodes.find((n) => n.nodeId === target.nodeId || n.name === target.nodeName);
    if (!nd) return;
    const eqs = [
      isAC
        ? `\\underline{V}_{${identToLatex(nd.name)}} = ${fmtComplexRectLatex(nd.potential, true)}\\,\\text{V} = ${fmtComplexPolarLatex(nd.potential, 'deg')}\\,\\text{V}`
        : `V_{${identToLatex(nd.name)}} = ${fmtNum(nd.potential.re, 4)}\\,\\text{V}`,
    ];
    if (isAC) eqs.push(`v_{${identToLatex(nd.name)}}(t) = ${fmtPhasorToTimeLatex(nd.potential, omega, 'V').latex}`);
    steps.push({
      id: 'extract_node',
      index: steps.length + 1,
      badge: 'Wynik końcowy',
      title: `Potencjał węzła $${identToLatex(nd.name)}$`,
      commentary: 'Odczytujemy wyznaczony potencjał węzła względem masy 0 V.',
      equations: eqs,
    });
  } else if (target.kind === 'power') {
    const comp = target.componentId ? circuit.components.find((x) => x.id === target.componentId) : undefined;
    const br = comp ? sim.branches[comp.id] : undefined;
    const eqs = comp && br
      ? [
          `P_{${identToLatex(comp.label)}} = \\operatorname{Re}(\\underline{U} \\cdot \\underline{I}^*) = ${fmtNum(br.activePower, 4)}\\,\\text{W}`,
          ...(isAC ? [`Q_{${identToLatex(comp.label)}} = ${fmtNum(br.reactivePower, 4)}\\,\\text{var},\\quad |S_{${identToLatex(comp.label)}}| = ${fmtNum(br.apparentPower, 4)}\\,\\text{VA}`] : []),
        ]
      : [
          `P = \\sum P_k = ${fmtNum(sim.totalActivePower, 4)}\\,\\text{W}`,
          ...(isAC ? [`Q = ${fmtNum(sim.totalReactivePower, 4)}\\,\\text{var},\\quad |S| = ${fmtNum(sim.totalApparentPower, 4)}\\,\\text{VA},\\quad \\cos\\varphi = ${fmtNum(sim.powerFactor, 4)}`] : []),
        ];
    steps.push({
      id: 'extract_power',
      index: steps.length + 1,
      badge: 'Bilans mocy',
      title: comp ? `Moc wydzielana na elemencie $${identToLatex(comp.label)}$` : 'Całkowita moc pobierana przez obwód',
      commentary: isAC
        ? 'W obwodach AC moc zespolona wynosi $\\underline{S} = \\underline{U} \\cdot \\underline{I}^* = P + jQ$ (dla wartości skutecznych RMS).'
        : 'W obwodach DC moc czynna na elemencie wynosi $P = U \\cdot I = I^2 R$.',
      equations: eqs,
    });
  }
}

/* ============================================================================
 * MAIN PUBLIC ENTRYPOINT: solveCircuitStepByStep
 * ========================================================================== */

export function solveCircuitStepByStep(
  circuit: CircuitData,
  options?: {
    target?: SolverTarget;
    method?: SolverMethod;
    env?: RealEnv;
  }
): SolvedTaskResult {
  const env = options?.env ?? {};
  const methodRequested: SolverMethod = options?.method ?? 'auto';

  if (circuit.components.length === 0) {
    return {
      ok: false,
      error: 'Plansza jest pusta — narysuj obwód albo wylosuj gotowe zadanie przyciskiem „Losuj zadanie”.',
      methodRequested,
      methodUsed: 'mpo',
      methodLabel: METHOD_LABELS.mpo,
      domain: 'dc',
      omega: 0,
      targetSummary: '',
      steps: [],
    };
  }

  const netlist = buildNetlist(circuit, 'dc_ac');
  const target: SolverTarget = options?.target ?? inferDefaultTarget(circuit, netlist);
  const targetSummary = describeTarget(circuit, target);

  // Detect Laplace mode
  const wantsLaplace = methodRequested === 'laplace' || (methodRequested === 'auto' && hasSwitchingOrTimeSource(circuit));
  if (wantsLaplace) {
    const lapRes = solveByLaplace(circuit, env, target);
    return {
      ok: lapRes.ok,
      error: lapRes.error,
      methodRequested,
      methodUsed: 'laplace',
      methodLabel: METHOD_LABELS.laplace,
      domain: 'laplace',
      omega: 0,
      targetSummary,
      finalAnswer: lapRes.finalAnswer,
      steps: lapRes.steps,
    };
  }

  // Steady-state DC / AC / Multi-freq simulation
  const sim = simulateCircuitSteadyState(circuit, env, netlist);
  if (!sim.ok) {
    return {
      ok: false,
      error: sim.error ?? 'Nie można rozwiązać obwodu — sprawdź połączenia i masę GND.',
      methodRequested,
      methodUsed: 'mpo',
      methodLabel: METHOD_LABELS.mpo,
      domain: 'dc',
      omega: 0,
      targetSummary,
      steps: [],
    };
  }

  const defaultOmega = evalSimpleExprToReal(circuit.defaultOmegaExpr, env) ?? 1;
  const indepSources = circuit.components.filter((x) => x.kind === 'voltage_source' || x.kind === 'current_source');
  const hasReactive = circuit.components.some((x) => x.kind === 'inductor' || x.kind === 'capacitor');
  const omega = sim.mode === 'dc' && indepSources.length === 0 && hasReactive ? defaultOmega : sim.omega;

  // Choose method if 'auto'
  let methodUsed: ResolvedSolverMethod;
  if (methodRequested !== 'auto') {
    methodUsed = methodRequested;
  } else if (sim.mode === 'multi_freq') {
    methodUsed = 'superposition';
  } else if (target.kind === 'thevenin') {
    methodUsed = 'thevenin';
  } else if (target.kind === 'equivalent_z' || indepSources.length === 0) {
    methodUsed = 'reduction';
  } else if (indepSources.length === 1 && circuit.couplings.length === 0 && !circuit.components.some((x) => ['vcvs', 'vccs', 'ccvs', 'cccs'].includes(x.kind))) {
    methodUsed = 'reduction';
  } else {
    // Compare mesh vs node simplicity: prefer MPO for classic 2-mesh circuits, MNW for 1-node circuits
    const nonGnd = netlist.nodes.filter((n) => !n.isGround).length;
    methodUsed = nonGnd <= 2 ? 'mnw' : 'mpo';
  }

  let steps: SolutionStep[] = [];
  if (methodUsed === 'mpo') {
    steps = solveByMPO(circuit, sim, omega, env, netlist, target);
  } else if (methodUsed === 'mnw') {
    steps = solveByMNW(circuit, sim, omega, env, netlist, target);
  } else if (methodUsed === 'reduction') {
    steps = solveByReduction(circuit, sim, omega, env, netlist, target);
  } else if (methodUsed === 'thevenin') {
    steps = solveByThevenin(circuit, sim, omega, env, netlist, target);
  } else if (methodUsed === 'superposition') {
    steps = solveBySuperposition(circuit, sim, omega, env, netlist, target);
  }

  // Re-index steps cleanly 1..N
  steps = steps.map((s, idx) => ({ ...s, index: idx + 1 }));

  // Build final answer (handling equivalent_z and thevenin cleanly!)
  let finalAnswer: FinalAnswer;
  if (target.kind === 'equivalent_z' || target.kind === 'thevenin') {
    const tp = analyzeTwoPort(circuit, env, target.nodeA, target.nodeB, netlist);
    if (tp.ok) {
      const isAC = omega > 1e-10;
      if (target.kind === 'equivalent_z') {
        const primary = tp.symbolicRLatex
          ? `R_{${tp.terminalA}${tp.terminalB}} = ${tp.symbolicRLatex} = ${fmtNum(tp.zg.re, 5)}\\,\\Omega`
          : isAC
            ? `\\underline{Z}_{${tp.terminalA}${tp.terminalB}} = ${fmtComplexRectLatex(tp.zg, true)}\\,\\Omega`
            : `R_{${tp.terminalA}${tp.terminalB}} = ${fmtNum(tp.zg.re, 5)}\\,\\Omega`;
        const sec: string[] = [];
        if (isAC) sec.push(`\\underline{Z}_{${tp.terminalA}${tp.terminalB}} = ${fmtComplexPolarLatex(tp.zg, 'deg')}\\,\\Omega`);
        if (tp.symbolicZjwLatex) sec.push(`Z(j\\omega) = ${tp.symbolicZjwLatex}`);
        finalAnswer = {
          primaryLatex: primary,
          secondaryLatex: sec,
          complexValue: tp.zg,
          realValue: isAC ? cAbs(tp.zg) : tp.zg.re,
          unit: 'Ω',
        };
      } else {
        const sec = [
          isAC
            ? `\\underline{Z}_g = ${fmtComplexRectLatex(tp.zg, true)}\\,\\Omega,\\quad \\underline{I}_N = ${fmtComplexRectLatex(tp.ig, true)}\\,\\text{A}`
            : `R_g = ${fmtNum(tp.zg.re, 5)}\\,\\Omega,\\quad I_N = ${fmtNum(tp.ig.re, 5)}\\,\\text{A}`,
        ];
        if (tp.matching) {
          sec.push(`P_{\\max} = ${fmtNum(tp.matching.pMax, 4)}\\,\\text{W}\\;\\text{dla } \\underline{Z}_0 = ${fmtZ(tp.matching.z0, isAC)}`);
        }
        finalAnswer = {
          primaryLatex: isAC
            ? `\\underline{E}_g = ${fmtComplexRectLatex(tp.eg, true)}\\,\\text{V},\\quad \\underline{Z}_g = ${fmtComplexRectLatex(tp.zg, true)}\\,\\Omega`
            : `E_g = ${fmtNum(tp.eg.re, 4)}\\,\\text{V},\\quad R_g = ${fmtNum(tp.zg.re, 4)}\\,\\Omega`,
          secondaryLatex: sec,
          complexValue: tp.eg,
          realValue: isAC ? cAbs(tp.eg) : tp.eg.re,
          unit: 'V',
        };
      }
    } else {
      finalAnswer = buildFinalAnswerForTarget(circuit, sim, target, omega);
    }
  } else {
    finalAnswer = buildFinalAnswerForTarget(circuit, sim, target, omega);
  }

  return {
    ok: true,
    methodRequested,
    methodUsed,
    methodLabel: METHOD_LABELS[methodUsed],
    domain: sim.mode,
    omega,
    targetSummary,
    finalAnswer,
    steps,
  };
}
