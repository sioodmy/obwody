import {
  type CircuitData,
  type CircuitComponent,
  type SourceConfig,
} from '../../types/circuit';
import {
  type Complex,
  C_ZERO,
  C_ONE,
  c,
  cFromPolar,
  cAdd,
  cSub,
  cMul,
  cDiv,
  cNeg,
  cConj,
  cAbs,
  cIsZero,
  fmtNum,
  fmtPhasorToTimeLatex,
  solveComplexLinearSystem,
} from '../complex';
import { evalSimpleExprToComplex, evalSimpleExprToReal } from '../math/evaluator';
import type { RealEnv } from '../math/laplace';
import {
  buildNetlist,
  isSpstClosed,
  getSpdtActivePin,
  type Netlist,
  type SwitchPhase,
} from './netlist';
import type {
  CircuitSimResult,
  BranchResult,
  BranchHarmonic,
  NodeResult,
} from '../../types/analysis';

export interface ParsedSourceAtOmega {
  omega: number;
  phasor: Complex; // RMS phasor (or DC real value if omega === 0)
}

/**
 * Evaluate a source's excitation (omega + RMS phasor).
 * Polish RMS convention:
 *   Um * sin(w*t + phi) -> (Um / sqrt(2)) * e^{j*phi}
 *   Um * cos(w*t + phi) -> (Um / sqrt(2)) * e^{j*(phi + pi/2)}
 */
export function evaluateSourceSpec(
  src: SourceConfig,
  defaultOmega: number,
  env: RealEnv
): ParsedSourceAtOmega {
  if (src.kind === 'dc') {
    const val = evalSimpleExprToReal(src.dcExpr, env) ?? 0;
    return { omega: 0, phasor: c(val, 0) };
  }
  if (src.kind === 'phasor') {
    const z = evalSimpleExprToComplex(src.phasorExpr, env) ?? C_ZERO;
    const w = evalSimpleExprToReal(src.omegaExpr, env) ?? defaultOmega;
    return { omega: Math.max(0, w), phasor: z };
  }
  if (src.kind === 'ac_sin' || src.kind === 'ac_cos') {
    const um = evalSimpleExprToReal(src.amplitudeExpr, env) ?? 0;
    const w = evalSimpleExprToReal(src.omegaExpr, env) ?? defaultOmega;
    const phi = evalSimpleExprToReal(src.phaseExpr, env) ?? 0;
    const angle = src.kind === 'ac_cos' ? phi + Math.PI / 2 : phi;
    if (Math.abs(w) < 1e-12) {
      return { omega: 0, phasor: c(um * Math.sin(angle), 0) };
    }
    return { omega: Math.abs(w), phasor: cFromPolar(um / Math.SQRT2, angle) };
  }
  // time_expr: evaluate DC steady value if constant (e.g. "12" or "3*u(t)")
  const dcFallback = evalSimpleExprToReal(src.dcExpr, env);
  if (dcFallback !== null && src.timeExpr.trim() === '') {
    return { omega: 0, phasor: c(dcFallback, 0) };
  }
  // Try evaluating timeExpr at t=1000? Better: if constant like "12*u(t)" or "12", parse const!
  const constVal = evalSimpleExprToReal(src.timeExpr.replace(/\*?\s*(u|1)\s*\(\s*t\s*\)/g, ''), env);
  return { omega: 0, phasor: c(constVal ?? 0, 0) };
}

export interface SingleFreqSolveOptions {
  omega: number;
  phase?: SwitchPhase;
  /** If set, only this source ID is active (for Superposition) */
  onlySourceId?: string;
  /** Override independent source values (used by Thevenin/Norton test source injection) */
  zeroAllIndependentSources?: boolean;
  /** Optional extra injected test current between (fromNode -> toNode) */
  testCurrent?: { fromNode: number; toNode: number; value: Complex };
  /** Optional extra ideal short or voltage source between (negNode, posNode) */
  testVoltage?: { negNode: number; posNode: number; value: Complex };
  /** Optional forced netlist */
  netlist?: Netlist;
  /** Math variable environment */
  env?: RealEnv;
}

export interface SingleFreqSolution {
  ok: boolean;
  error?: string;
  omega: number;
  netlist: Netlist;
  nodePotentials: Complex[]; // indexed by nodeId
  branchVoltages: Record<string, Complex>;
  branchCurrents: Record<string, Complex>;
  branchImpedances: Record<string, Complex | undefined>;
  testVoltageCurrent?: Complex; // current leaving testVoltage posNode (i.e. flowing neg -> pos inside source)
}

/**
 * Solve linear circuit at a single angular frequency omega (0 = DC, >0 = AC phasor MNA).
 * Handles R, L, C, E, J, VCVS, VCCS, CCVS, CCCS, mutual inductance M, SPST, SPDT, Voltmeter, Ammeter.
 */
export function solveCircuitAtOmega(
  circuit: CircuitData,
  options: SingleFreqSolveOptions
): SingleFreqSolution {
  const omega = options.omega;
  const phase = options.phase ?? 'dc_ac';
  const env = options.env ?? {};
  const netlist = options.netlist ?? buildNetlist(circuit, phase);
  const defaultOmega = evalSimpleExprToReal(circuit.defaultOmegaExpr, env) ?? 1;

  const numNodes = netlist.nodes.length;
  if (numNodes <= 1) {
    return {
      ok: false,
      error: 'Dodaj elementy i połącz je przewodami, aby uruchomić symulację.',
      omega,
      netlist,
      nodePotentials: [C_ZERO],
      branchVoltages: {},
      branchCurrents: {},
      branchImpedances: {},
    };
  }

  // Resolve numeric values for passive components and controlled gains
  const compVal = new Map<string, number>();
  const compByLabel = new Map<string, CircuitComponent>();
  const compById = new Map<string, CircuitComponent>();
  for (const comp of circuit.components) {
    compById.set(comp.id, comp);
    if (comp.label) compByLabel.set(comp.label, comp);
    if (['resistor', 'inductor', 'capacitor', 'vcvs', 'vccs', 'ccvs', 'cccs'].includes(comp.kind)) {
      const v = evalSimpleExprToReal(comp.valueExpr, env);
      compVal.set(comp.id, v ?? 1);
    }
  }

  // Find which passive components MUST be promoted to branch-current variables because a CCVS/CCCS senses them!
  const sensedCurrentCompIds = new Set<string>();
  const resolveControlComp = (comp: CircuitComponent): CircuitComponent | undefined => {
    if (!comp.controlRef) return undefined;
    return compById.get(comp.controlRef) ?? compByLabel.get(comp.controlRef);
  };
  for (const comp of circuit.components) {
    if (comp.kind === 'ccvs' || comp.kind === 'cccs') {
      const ctrl = resolveControlComp(comp);
      if (ctrl) sensedCurrentCompIds.add(ctrl.id);
    }
  }

  // Assign MNA unknown indices:
  // 0 .. (numNodes - 2): non-ground node voltages V_1 .. V_{N-1}
  // Then branch current variables for:
  //   - voltage_source
  //   - inductor (always! handles omega=0 short AND mutual inductance M cleanly!)
  //   - vcvs, ccvs
  //   - ammeter
  //   - closed switch_spst, active throw of switch_spdt
  //   - any resistor/capacitor sensed by CCVS/CCCS
  //   - optional testVoltage
  const nodeVarIdx = (nodeId: number): number => (nodeId === 0 ? -1 : nodeId - 1);
  let nextVar = numNodes - 1;
  const branchVarIdx = new Map<string, number>();

  for (const comp of circuit.components) {
    const needsBranchVar =
      comp.kind === 'voltage_source' ||
      comp.kind === 'inductor' ||
      comp.kind === 'vcvs' ||
      comp.kind === 'ccvs' ||
      comp.kind === 'ammeter' ||
      (comp.kind === 'switch_spst' && isSpstClosed(comp, phase)) ||
      comp.kind === 'switch_spdt' ||
      (sensedCurrentCompIds.has(comp.id) && (comp.kind === 'resistor' || comp.kind === 'capacitor'));

    if (needsBranchVar) {
      branchVarIdx.set(comp.id, nextVar++);
    }
  }

  let testVoltageVar = -1;
  if (options.testVoltage) {
    testVoltageVar = nextVar++;
  }

  // Detect electrically isolated islands (e.g. disconnected switch branch) and pin one node per island to 0V
  // so floating fragments never cause singular matrices!
  const adj: number[][] = Array.from({ length: numNodes }, () => []);
  const addEdge = (a: number, b: number) => {
    if (a === b) return;
    adj[a].push(b);
    adj[b].push(a);
  };
  for (const comp of circuit.components) {
    const cn = netlist.compNodes[comp.id] ?? [];
    if (comp.kind === 'ground' || comp.kind === 'terminal' || comp.kind === 'voltmeter') continue;
    if (comp.kind === 'switch_spst') {
      if (isSpstClosed(comp, phase)) addEdge(cn[0], cn[1]);
      continue;
    }
    if (comp.kind === 'switch_spdt') {
      const act = getSpdtActivePin(comp, phase);
      addEdge(cn[0], cn[act]);
      continue;
    }
    // At DC (omega=0), capacitor is an open circuit! Don't treat capacitor as DC galvanic connection
    if (comp.kind === 'capacitor' && Math.abs(omega) < 1e-12) continue;
    if (cn.length >= 2) addEdge(cn[0], cn[1]);
  }
  if (options.testVoltage) addEdge(options.testVoltage.negNode, options.testVoltage.posNode);
  if (options.testCurrent) addEdge(options.testCurrent.fromNode, options.testCurrent.toNode);

  // BFS from ground (node 0) to find reachable nodes
  const visited = new Array<boolean>(numNodes).fill(false);
  const bfsFrom = (start: number) => {
    const queue = [start];
    visited[start] = true;
    while (queue.length > 0) {
      const u = queue.shift()!;
      for (const v of adj[u]) {
        if (!visited[v]) {
          visited[v] = true;
          queue.push(v);
        }
      }
    }
  };
  bfsFrom(0);

  // Any unvisited node belongs to a floating DC island (e.g. behind open switch or isolated capacitor node)
  const floatingAnchorNodes = new Set<number>();
  for (let n = 1; n < numNodes; n++) {
    if (!visited[n]) {
      floatingAnchorNodes.add(n);
      bfsFrom(n);
    }
  }

  const dim = nextVar;
  const A: Complex[][] = Array.from({ length: dim }, () => new Array<Complex>(dim).fill(C_ZERO));
  const b: Complex[] = new Array<Complex>(dim).fill(C_ZERO);

  const addA = (r: number, col: number, val: Complex) => {
    if (r < 0 || col < 0) return;
    A[r][col] = cAdd(A[r][col], val);
  };
  const addB = (r: number, val: Complex) => {
    if (r < 0) return;
    b[r] = cAdd(b[r], val);
  };

  // Pin floating islands with gentle virtual reference (1e-12 S to ground on anchor node)
  for (const fn of floatingAnchorNodes) {
    const ri = nodeVarIdx(fn);
    if (ri >= 0) addA(ri, ri, c(1e-12, 0));
  }

  // Stamp all components
  for (const comp of circuit.components) {
    const cn = netlist.compNodes[comp.id] ?? [];
    if (comp.kind === 'ground' || comp.kind === 'terminal' || comp.kind === 'voltmeter') continue;

    if (comp.kind === 'resistor') {
      const R = compVal.get(comp.id) ?? 1;
      const n0 = nodeVarIdx(cn[0]);
      const n1 = nodeVarIdx(cn[1]);
      if (branchVarIdx.has(comp.id)) {
        const k = branchVarIdx.get(comp.id)!;
        // KCL: I leaves n0 (+1), enters n1 (-1)
        addA(n0, k, C_ONE);
        addA(n1, k, cNeg(C_ONE));
        // Branch eq: V(n0) - V(n1) - R*I = 0
        addA(k, n0, C_ONE);
        addA(k, n1, cNeg(C_ONE));
        addA(k, k, c(-R, 0));
      } else {
        const G = c(Math.abs(R) < 1e-12 ? 1e12 : 1 / R, 0);
        addA(n0, n0, G);
        addA(n1, n1, G);
        addA(n0, n1, cNeg(G));
        addA(n1, n0, cNeg(G));
      }
      continue;
    }

    if (comp.kind === 'capacitor') {
      const Cval = compVal.get(comp.id) ?? 1;
      const n0 = nodeVarIdx(cn[0]);
      const n1 = nodeVarIdx(cn[1]);
      if (branchVarIdx.has(comp.id)) {
        const k = branchVarIdx.get(comp.id)!;
        addA(n0, k, C_ONE);
        addA(n1, k, cNeg(C_ONE));
        if (Math.abs(omega) < 1e-12) {
          // DC open circuit: I = 0
          addA(k, k, C_ONE);
        } else {
          // j*w*C*(V0 - V1) - I = 0
          const Yc = c(0, omega * Cval);
          addA(k, n0, Yc);
          addA(k, n1, cNeg(Yc));
          addA(k, k, cNeg(C_ONE));
        }
      } else if (Math.abs(omega) >= 1e-12) {
        const Yc = c(0, omega * Cval);
        addA(n0, n0, Yc);
        addA(n1, n1, Yc);
        addA(n0, n1, cNeg(Yc));
        addA(n1, n0, cNeg(Yc));
      }
      continue;
    }

    if (comp.kind === 'inductor') {
      const Lval = compVal.get(comp.id) ?? 1;
      const n0 = nodeVarIdx(cn[0]);
      const n1 = nodeVarIdx(cn[1]);
      const k = branchVarIdx.get(comp.id)!;
      // KCL: I leaves n0 (+1), enters n1 (-1)
      addA(n0, k, C_ONE);
      addA(n1, k, cNeg(C_ONE));
      // Branch eq: V(n0) - V(n1) - j*w*L*I = 0 (at DC w=0 -> V0 - V1 = 0 ideal short!)
      addA(k, n0, C_ONE);
      addA(k, n1, cNeg(C_ONE));
      addA(k, k, c(0, -omega * Lval));
      continue;
    }

    if (comp.kind === 'voltage_source') {
      const n0 = nodeVarIdx(cn[0]); // tail (-)
      const n1 = nodeVarIdx(cn[1]); // head (+)
      const k = branchVarIdx.get(comp.id)!;
      // Convention: I_E flows from n0 -> n1 inside source (so leaves n1 into circuit: KCL at n1 has -I_E, KCL at n0 has +I_E)
      addA(n0, k, C_ONE);
      addA(n1, k, cNeg(C_ONE));
      // Branch eq: V(n1) - V(n0) = E
      addA(k, n1, C_ONE);
      addA(k, n0, cNeg(C_ONE));

      let E = C_ZERO;
      if (!options.zeroAllIndependentSources && (!options.onlySourceId || options.onlySourceId === comp.id)) {
        const parsed = evaluateSourceSpec(comp.source!, defaultOmega, env);
        if (Math.abs(parsed.omega - omega) < 1e-7) {
          E = parsed.phasor;
        }
      }
      addB(k, E);
      continue;
    }

    if (comp.kind === 'current_source') {
      const n0 = nodeVarIdx(cn[0]); // tail (from)
      const n1 = nodeVarIdx(cn[1]); // head (to)
      let J = C_ZERO;
      if (!options.zeroAllIndependentSources && (!options.onlySourceId || options.onlySourceId === comp.id)) {
        const parsed = evaluateSourceSpec(comp.source!, defaultOmega, env);
        if (Math.abs(parsed.omega - omega) < 1e-7) {
          J = parsed.phasor;
        }
      }
      // Current J leaves n0 and enters n1
      addB(n0, cNeg(J));
      addB(n1, J);
      continue;
    }

    if (comp.kind === 'ammeter') {
      const n0 = nodeVarIdx(cn[0]);
      const n1 = nodeVarIdx(cn[1]);
      const k = branchVarIdx.get(comp.id)!;
      addA(n0, k, C_ONE);
      addA(n1, k, cNeg(C_ONE));
      addA(k, n0, C_ONE);
      addA(k, n1, cNeg(C_ONE));
      continue;
    }

    if (comp.kind === 'switch_spst') {
      if (isSpstClosed(comp, phase)) {
        const n0 = nodeVarIdx(cn[0]);
        const n1 = nodeVarIdx(cn[1]);
        const k = branchVarIdx.get(comp.id)!;
        addA(n0, k, C_ONE);
        addA(n1, k, cNeg(C_ONE));
        addA(k, n0, C_ONE);
        addA(k, n1, cNeg(C_ONE));
      }
      continue;
    }

    if (comp.kind === 'switch_spdt') {
      const act = getSpdtActivePin(comp, phase);
      const n0 = nodeVarIdx(cn[0]);
      const nAct = nodeVarIdx(cn[act]);
      const k = branchVarIdx.get(comp.id)!;
      addA(n0, k, C_ONE);
      addA(nAct, k, cNeg(C_ONE));
      addA(k, n0, C_ONE);
      addA(k, nAct, cNeg(C_ONE));
      continue;
    }

    if (comp.kind === 'vcvs') {
      const n0 = nodeVarIdx(cn[0]);
      const n1 = nodeVarIdx(cn[1]);
      const k = branchVarIdx.get(comp.id)!;
      const gain = (compVal.get(comp.id) ?? 1) * (comp.controlPolarity ?? 1);
      addA(n0, k, C_ONE);
      addA(n1, k, cNeg(C_ONE));
      addA(k, n1, C_ONE);
      addA(k, n0, cNeg(C_ONE));
      const ctrl = resolveControlComp(comp);
      if (ctrl) {
        const cNodes = netlist.compNodes[ctrl.id] ?? [];
        const c0 = nodeVarIdx(cNodes[0]);
        const c1 = nodeVarIdx(cNodes[1]);
        // u_ctrl = V(c0) - V(c1) => V(n1) - V(n0) - gain*(V(c0) - V(c1)) = 0
        addA(k, c0, c(-gain, 0));
        addA(k, c1, c(gain, 0));
      }
      continue;
    }

    if (comp.kind === 'vccs') {
      const n0 = nodeVarIdx(cn[0]);
      const n1 = nodeVarIdx(cn[1]);
      const gain = (compVal.get(comp.id) ?? 1) * (comp.controlPolarity ?? 1);
      const ctrl = resolveControlComp(comp);
      if (ctrl) {
        const cNodes = netlist.compNodes[ctrl.id] ?? [];
        const c0 = nodeVarIdx(cNodes[0]);
        const c1 = nodeVarIdx(cNodes[1]);
        // Current J = gain*(V(c0) - V(c1)) flows n0 -> n1 (leaves n0, enters n1)
        // KCL (leaving = 0): at n0 add +J, at n1 add -J
        addA(n0, c0, c(gain, 0));
        addA(n0, c1, c(-gain, 0));
        addA(n1, c0, c(-gain, 0));
        addA(n1, c1, c(gain, 0));
      }
      continue;
    }

    if (comp.kind === 'ccvs') {
      const n0 = nodeVarIdx(cn[0]);
      const n1 = nodeVarIdx(cn[1]);
      const k = branchVarIdx.get(comp.id)!;
      const gain = (compVal.get(comp.id) ?? 1) * (comp.controlPolarity ?? 1);
      addA(n0, k, C_ONE);
      addA(n1, k, cNeg(C_ONE));
      addA(k, n1, C_ONE);
      addA(k, n0, cNeg(C_ONE));
      const ctrl = resolveControlComp(comp);
      if (ctrl && branchVarIdx.has(ctrl.id)) {
        const ck = branchVarIdx.get(ctrl.id)!;
        // V(n1) - V(n0) - gain * I_ctrl = 0
        addA(k, ck, c(-gain, 0));
      }
      continue;
    }

    if (comp.kind === 'cccs') {
      const n0 = nodeVarIdx(cn[0]);
      const n1 = nodeVarIdx(cn[1]);
      const gain = (compVal.get(comp.id) ?? 1) * (comp.controlPolarity ?? 1);
      const ctrl = resolveControlComp(comp);
      if (ctrl && branchVarIdx.has(ctrl.id)) {
        const ck = branchVarIdx.get(ctrl.id)!;
        // Current J = gain * I_ctrl leaves n0 (+J in KCL_n0) and enters n1 (-J in KCL_n1)
        addA(n0, ck, c(gain, 0));
        addA(n1, ck, c(-gain, 0));
      }
      continue;
    }
  }

  // Stamp Mutual Inductances M between coupled inductor pairs!
  if (Math.abs(omega) >= 1e-12) {
    for (const coup of circuit.couplings) {
      const k1 = branchVarIdx.get(coup.l1Id);
      const k2 = branchVarIdx.get(coup.l2Id);
      if (k1 === undefined || k2 === undefined) continue;
      const M = evalSimpleExprToReal(coup.mExpr, env) ?? 0;
      const s1 = coup.dot1 === 0 ? 1 : -1;
      const s2 = coup.dot2 === 0 ? 1 : -1;
      const zm = c(0, -s1 * s2 * omega * M);
      addA(k1, k2, zm);
      addA(k2, k1, zm);
    }
  }

  // Optional test excitations (for Thevenin / Norton / Two-Port Z_AB)
  if (options.testCurrent) {
    const f = nodeVarIdx(options.testCurrent.fromNode);
    const t = nodeVarIdx(options.testCurrent.toNode);
    addB(f, cNeg(options.testCurrent.value));
    addB(t, options.testCurrent.value);
  }
  if (options.testVoltage && testVoltageVar >= 0) {
    const nNeg = nodeVarIdx(options.testVoltage.negNode);
    const nPos = nodeVarIdx(options.testVoltage.posNode);
    addA(nNeg, testVoltageVar, C_ONE);
    addA(nPos, testVoltageVar, cNeg(C_ONE));
    addA(testVoltageVar, nPos, C_ONE);
    addA(testVoltageVar, nNeg, cNeg(C_ONE));
    addB(testVoltageVar, options.testVoltage.value);
  }

  const solved = solveComplexLinearSystem(A, b);
  if (!solved.ok) {
    return {
      ok: false,
      error: solved.error,
      omega,
      netlist,
      nodePotentials: new Array(numNodes).fill(C_ZERO),
      branchVoltages: {},
      branchCurrents: {},
      branchImpedances: {},
    };
  }

  const nodePotentials: Complex[] = [C_ZERO];
  for (let n = 1; n < numNodes; n++) {
    nodePotentials.push(solved.x[n - 1]);
  }

  // Extract branch voltages, currents, impedances
  const branchVoltages: Record<string, Complex> = {};
  const branchCurrents: Record<string, Complex> = {};
  const branchImpedances: Record<string, Complex | undefined> = {};

  for (const comp of circuit.components) {
    const cn = netlist.compNodes[comp.id] ?? [];
    if (cn.length < 2) continue;
    const v0 = nodePotentials[cn[0]];
    const v1 = nodePotentials[cn[1]];

    if (comp.kind === 'resistor') {
      const R = compVal.get(comp.id) ?? 1;
      const u = cSub(v0, v1);
      const i = branchVarIdx.has(comp.id) ? solved.x[branchVarIdx.get(comp.id)!] : cDiv(u, c(R, 0));
      branchVoltages[comp.id] = u;
      branchCurrents[comp.id] = i;
      branchImpedances[comp.id] = c(R, 0);
    } else if (comp.kind === 'capacitor') {
      const Cval = compVal.get(comp.id) ?? 1;
      const u = cSub(v0, v1);
      const z = Math.abs(omega) < 1e-12 ? undefined : c(0, -1 / (omega * Cval));
      const i = branchVarIdx.has(comp.id)
        ? solved.x[branchVarIdx.get(comp.id)!]
        : Math.abs(omega) < 1e-12
          ? C_ZERO
          : cMul(u, c(0, omega * Cval));
      branchVoltages[comp.id] = u;
      branchCurrents[comp.id] = i;
      branchImpedances[comp.id] = z;
    } else if (comp.kind === 'inductor') {
      const Lval = compVal.get(comp.id) ?? 1;
      const u = cSub(v0, v1);
      const i = solved.x[branchVarIdx.get(comp.id)!];
      branchVoltages[comp.id] = u;
      branchCurrents[comp.id] = i;
      branchImpedances[comp.id] = c(0, omega * Lval);
    } else if (comp.kind === 'voltage_source' || comp.kind === 'vcvs' || comp.kind === 'ccvs') {
      // Source convention: U = V(pos/head) - V(neg/tail), I = current flowing tail -> head inside source
      branchVoltages[comp.id] = cSub(v1, v0);
      branchCurrents[comp.id] = solved.x[branchVarIdx.get(comp.id)!];
    } else if (comp.kind === 'current_source') {
      branchVoltages[comp.id] = cSub(v1, v0);
      let J = C_ZERO;
      if (!options.zeroAllIndependentSources && (!options.onlySourceId || options.onlySourceId === comp.id)) {
        const parsed = evaluateSourceSpec(comp.source!, defaultOmega, env);
        if (Math.abs(parsed.omega - omega) < 1e-7) J = parsed.phasor;
      }
      branchCurrents[comp.id] = J;
    } else if (comp.kind === 'vccs') {
      branchVoltages[comp.id] = cSub(v1, v0);
      const ctrl = resolveControlComp(comp);
      const gain = (compVal.get(comp.id) ?? 1) * (comp.controlPolarity ?? 1);
      if (ctrl) {
        const cNodes = netlist.compNodes[ctrl.id] ?? [];
        const uCtrl = cSub(nodePotentials[cNodes[0]], nodePotentials[cNodes[1]]);
        branchCurrents[comp.id] = cMul(c(gain, 0), uCtrl);
      } else {
        branchCurrents[comp.id] = C_ZERO;
      }
    } else if (comp.kind === 'cccs') {
      branchVoltages[comp.id] = cSub(v1, v0);
      const ctrl = resolveControlComp(comp);
      const gain = (compVal.get(comp.id) ?? 1) * (comp.controlPolarity ?? 1);
      if (ctrl && branchVarIdx.has(ctrl.id)) {
        branchCurrents[comp.id] = cMul(c(gain, 0), solved.x[branchVarIdx.get(ctrl.id)!]);
      } else {
        branchCurrents[comp.id] = C_ZERO;
      }
    } else if (comp.kind === 'ammeter') {
      branchVoltages[comp.id] = C_ZERO;
      branchCurrents[comp.id] = solved.x[branchVarIdx.get(comp.id)!];
    } else if (comp.kind === 'voltmeter') {
      branchVoltages[comp.id] = cSub(v1, v0);
      branchCurrents[comp.id] = C_ZERO;
    } else if (comp.kind === 'switch_spst') {
      branchVoltages[comp.id] = cSub(v0, v1);
      branchCurrents[comp.id] = isSpstClosed(comp, phase)
        ? solved.x[branchVarIdx.get(comp.id)!]
        : C_ZERO;
    } else if (comp.kind === 'switch_spdt') {
      const act = getSpdtActivePin(comp, phase);
      branchVoltages[comp.id] = cSub(nodePotentials[cn[0]], nodePotentials[cn[act]]);
      branchCurrents[comp.id] = solved.x[branchVarIdx.get(comp.id)!];
    }
  }

  return {
    ok: true,
    omega,
    netlist,
    nodePotentials,
    branchVoltages,
    branchCurrents,
    branchImpedances,
    testVoltageCurrent: testVoltageVar >= 0 ? solved.x[testVoltageVar] : undefined,
  };
}

/**
 * Full steady-state circuit simulation supporting DC, single-frequency AC,
 * AND multi-frequency AC superposition (e.g. Metoda symboliczna Zad. 4!).
 */
export function simulateCircuitSteadyState(
  circuit: CircuitData,
  env: RealEnv = {},
  netlistOverride?: Netlist
): CircuitSimResult {
  const netlist = netlistOverride ?? buildNetlist(circuit, 'dc_ac');
  const warnings: string[] = [];
  if (!netlist.hasExplicitGround && circuit.components.length > 0) {
    warnings.push(`Brak elementu GND — przyjęto węzeł ${netlist.nodes[0]?.name ?? '0'} jako odniesienie (0 V).`);
  }

  const defaultOmega = evalSimpleExprToReal(circuit.defaultOmegaExpr, env) ?? 1;

  // Discover all active angular frequencies across independent sources
  const freqList: number[] = [];
  const addFreq = (w: number) => {
    const cleanW = Math.abs(w) < 1e-10 ? 0 : Math.abs(w);
    if (!freqList.some((ex) => Math.abs(ex - cleanW) < 1e-6)) {
      freqList.push(cleanW);
    }
  };

  for (const comp of circuit.components) {
    if ((comp.kind === 'voltage_source' || comp.kind === 'current_source') && comp.source) {
      const parsed = evaluateSourceSpec(comp.source, defaultOmega, env);
      if (!cIsZero(parsed.phasor)) {
        addFreq(parsed.omega);
      }
    }
  }

  if (freqList.length === 0) {
    // Passive-only circuit (e.g. Lista 1 resistance / impedance): run at 0 (or defaultOmega if L/C present)
    const hasReactive = circuit.components.some((cItem) => cItem.kind === 'inductor' || cItem.kind === 'capacitor');
    addFreq(hasReactive ? defaultOmega : 0);
  }
  freqList.sort((a, b) => a - b);

  // Solve each frequency component
  const solutions: SingleFreqSolution[] = [];
  for (const w of freqList) {
    const sol = solveCircuitAtOmega(circuit, { omega: w, phase: 'dc_ac', netlist, env });
    if (!sol.ok) {
      return {
        ok: false,
        mode: w === 0 ? 'dc' : 'ac',
        omega: w,
        frequencies: freqList,
        error: sol.error,
        warnings,
        nodes: [],
        branches: {},
        totalActivePower: 0,
        totalReactivePower: 0,
        totalApparentPower: 0,
        powerFactor: 1,
        pinToNode: netlist.pinToNode,
        wireToNode: netlist.wireToNode,
        junctions: netlist.junctions,
      };
    }
    solutions.push(sol);
  }

  const primarySol = solutions[solutions.length - 1];
  const primaryOmega = primarySol.omega;
  const mode: 'dc' | 'ac' | 'multi_freq' =
    freqList.length > 1 ? 'multi_freq' : primaryOmega === 0 ? 'dc' : 'ac';

  const buildCompositeTime = (
    harmonics: Array<{ omega: number; phasor: Complex }>,
    unit: string
  ): { latex: string; expr: string; evalFn: (t: number) => number } => {
    const piecesLatex: string[] = [];
    const piecesExpr: string[] = [];
    const evalComponents: Array<{ omega: number; amp: number; phase: number; dc: number }> = [];

    for (const h of harmonics) {
      if (cIsZero(h.phasor, 1e-9)) continue;
      if (Math.abs(h.omega) < 1e-10) {
        piecesLatex.push(fmtNum(h.phasor.re, 4));
        piecesExpr.push(String(h.phasor.re));
        evalComponents.push({ omega: 0, amp: 0, phase: 0, dc: h.phasor.re });
      } else {
        const fmt = fmtPhasorToTimeLatex(h.phasor, h.omega, '');
        piecesLatex.push(fmt.latex);
        piecesExpr.push(fmt.expr);
        evalComponents.push({ omega: h.omega, amp: fmt.amplitude, phase: fmt.phaseRad, dc: 0 });
      }
    }

    const joinLatex = (arr: string[]): string => {
      if (arr.length === 0) return unit ? `0\\,\\text{${unit}}` : '0';
      let out = '';
      for (const s of arr) {
        if (!out) out = s;
        else if (s.startsWith('-')) out += ` - ${s.slice(1)}`;
        else out += ` + ${s}`;
      }
      return unit ? `${out}\\,\\text{${unit}}` : out;
    };

    return {
      latex: joinLatex(piecesLatex),
      expr: piecesExpr.join(' + ') || '0',
      evalFn: (t: number) => {
        let sum = 0;
        for (const item of evalComponents) {
          if (item.omega === 0) sum += item.dc;
          else sum += item.amp * Math.sin(item.omega * t + item.phase);
        }
        return sum;
      },
    };
  };

  // Assemble NodeResults
  const nodes: NodeResult[] = netlist.nodes.map((n) => {
    const harmonics = solutions.map((s) => ({
      omega: s.omega,
      potential: s.nodePotentials[n.id],
    }));
    const compTime = buildCompositeTime(
      harmonics.map((h) => ({ omega: h.omega, phasor: h.potential })),
      'V'
    );
    return {
      nodeId: n.id,
      name: n.name,
      isGround: n.isGround,
      potential: primarySol.nodePotentials[n.id],
      harmonics,
      timeLatex: compTime.latex,
      evalPotential: compTime.evalFn,
      anchor: n.anchor,
    };
  });

  // Assemble BranchResults & total passive power
  const branches: Record<string, BranchResult> = {};
  let totalP = 0;
  let totalQ = 0;

  for (const comp of circuit.components) {
    if (comp.kind === 'ground' || comp.kind === 'terminal') continue;
    const harmonics: BranchHarmonic[] = solutions.map((s) => {
      const u = s.branchVoltages[comp.id] ?? C_ZERO;
      const i = s.branchCurrents[comp.id] ?? C_ZERO;
      const z = s.branchImpedances[comp.id];
      const S = cMul(u, cConj(i));
      return {
        omega: s.omega,
        voltage: u,
        current: i,
        impedance: z,
        activePower: S.re,
        reactivePower: S.im,
        apparentPower: cAbs(S),
      };
    });

    const pSum = harmonics.reduce((acc, h) => acc + h.activePower, 0);
    const qSum = harmonics.reduce((acc, h) => acc + h.reactivePower, 0);
    const sTot = Math.hypot(pSum, qSum);

    if (['resistor', 'inductor', 'capacitor'].includes(comp.kind)) {
      totalP += pSum;
      totalQ += qSum;
    }

    const uTime = buildCompositeTime(
      harmonics.map((h) => ({ omega: h.omega, phasor: h.voltage })),
      'V'
    );
    const iTime = buildCompositeTime(
      harmonics.map((h) => ({ omega: h.omega, phasor: h.current })),
      'A'
    );

    const prim = harmonics[harmonics.length - 1];
    branches[comp.id] = {
      componentId: comp.id,
      label: comp.label,
      kind: comp.kind,
      voltage: prim.voltage,
      current: prim.current,
      impedance: prim.impedance,
      activePower: pSum,
      reactivePower: qSum,
      apparentPower: sTot,
      harmonics,
      voltageTimeLatex: uTime.latex,
      currentTimeLatex: iTime.latex,
      voltageTimeExpr: uTime.expr,
      currentTimeExpr: iTime.expr,
      evalVoltage: uTime.evalFn,
      evalCurrent: iTime.evalFn,
    };
  }

  const totalApparent = Math.hypot(totalP, totalQ);
  const powerFactor = totalApparent > 1e-12 ? totalP / totalApparent : 1;

  return {
    ok: true,
    mode,
    omega: primaryOmega,
    frequencies: freqList,
    warnings,
    nodes,
    branches,
    totalActivePower: totalP,
    totalReactivePower: totalQ,
    totalApparentPower: totalApparent,
    powerFactor,
    pinToNode: netlist.pinToNode,
    wireToNode: netlist.wireToNode,
    junctions: netlist.junctions,
  };
}
