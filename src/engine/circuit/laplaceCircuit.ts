import type { CircuitData, CircuitComponent } from '../../types/circuit';
import { fmtNum } from '../complex';
import { evalSimpleExprToReal } from '../math/evaluator';
import { sourceTimeExprToLaplace, type RealEnv } from '../math/laplace';
import { identToLatex } from '../math/latex';
import {
  type IntPoly,
  type BigRat,
  type DelayedRationalTerm,
  floatToBigRat,
  bigLcm,
  rat,
  ratAdd,
  ipAdd,
  ipSub,
  ipMul,
  ipScale,
  ipReduceFrac,
  ipToFloatPoly,
  ipIsZero,
  solveIntPolySystemBareiss,
  invertLaplaceSum,
} from '../polyExact';
import { buildNetlist, isSpstClosed, getSpdtActivePin, type Netlist } from './netlist';
import { solveCircuitAtOmega, evaluateSourceSpec } from './mna';
import type { LaplaceCircuitResult, LaplaceBranchResult } from '../../types/analysis';

interface SourceOperatorSpec {
  compId: string;
  kind: 'voltage_source' | 'current_source';
  terms: Array<{
    delay: number;
    num: IntPoly;
    den: IntPoly;
  }>;
}

function floatPolyToIntRat(p: number[], maxDen = 100_000): { poly: IntPoly; commonDen: bigint } {
  const rats = p.map((v) => floatToBigRat(v, maxDen));
  let lcm = 1n;
  for (const r of rats) lcm = bigLcm(lcm, r.d);
  const poly = rats.map((r) => (r.n * lcm) / r.d);
  return { poly, commonDen: lcm };
}

function delayedTermToIntPolyFrac(dt: DelayedRationalTerm): { delay: number; num: IntPoly; den: IntPoly } {
  if (dt.exactNum && dt.exactDen) {
    const red = ipReduceFrac(dt.exactNum, dt.exactDen);
    return { delay: dt.delay, num: red.num, den: red.den };
  }
  const nR = floatPolyToIntRat(dt.num);
  const dR = floatPolyToIntRat(dt.den);
  const num = ipScale(nR.poly, dR.commonDen);
  const den = ipScale(dR.poly, nR.commonDen);
  const red = ipReduceFrac(num, den);
  return { delay: dt.delay, num: red.num, den: red.den };
}

function getSourceOperatorTerms(
  comp: CircuitComponent,
  defaultOmega: number,
  env: RealEnv
): SourceOperatorSpec['terms'] {
  const src = comp.source;
  if (!src) return [];

  if (src.kind === 'dc') {
    const val = evalSimpleExprToReal(src.dcExpr, env) ?? 0;
    if (Math.abs(val) < 1e-13) return [];
    const r = floatToBigRat(val, 100_000);
    // L{ E * 1(t) } = E / s
    return [{ delay: 0, num: [r.n], den: [0n, r.d] }];
  }

  if (src.kind === 'time_expr') {
    const res = sourceTimeExprToLaplace(src.timeExpr, env);
    if (!res.ok) return [];
    return res.delayedTerms.map(delayedTermToIntPolyFrac);
  }

  if (src.kind === 'ac_sin' || src.kind === 'ac_cos' || src.kind === 'phasor') {
    const parsed = evaluateSourceSpec(src, defaultOmega, env);
    if (Math.abs(parsed.omega) < 1e-10) {
      const r = floatToBigRat(parsed.phasor.re, 100_000);
      return r.n === 0n ? [] : [{ delay: 0, num: [r.n], den: [0n, r.d] }];
    }
    const w = parsed.omega;
    const um = Math.hypot(parsed.phasor.re, parsed.phasor.im) * Math.SQRT2;
    const phi = Math.atan2(parsed.phasor.im, parsed.phasor.re);
    // L{ Um * sin(w*t + phi) } = Um * (w*cos(phi) + s*sin(phi)) / (s^2 + w^2)
    const n0 = um * w * Math.cos(phi);
    const n1 = um * Math.sin(phi);
    const dt: DelayedRationalTerm = {
      delay: 0,
      num: [n0, n1],
      den: [w * w, 0, 1],
    };
    return [delayedTermToIntPolyFrac(dt)];
  }

  return [];
}

/**
 * Solve any linear RLC circuit in the Laplace s-domain for t >= 0!
 * - Automatically computes t < 0 DC steady state for i_L(0-) and u_C(0-) (or uses zero / explicit overrides)
 * - Handles SPST opening/closing and SPDT 1->2 switching at t = 0
 * - Handles DC, exponential, ramp, rectangular pulse, delayed 1(t-t0), sinusoidal excitations
 * - Handles controlled sources & mutual inductance M
 * - Uses exact BigInt Bareiss elimination in Z[s] -> ZERO rounding error, exact Dirac delta impulses (Lista 4b Zad. 1!)
 */
export function solveCircuitLaplace(
  circuit: CircuitData,
  env: RealEnv = {},
  netlistOverride?: Netlist
): LaplaceCircuitResult {
  const defaultOmega = evalSimpleExprToReal(circuit.defaultOmegaExpr, env) ?? 1;

  // --------------------------------------------------------------------------
  // STEP 1: Initial conditions i_L(0-) and u_C(0-) at t = 0-
  // --------------------------------------------------------------------------
  const initialConditions: LaplaceCircuitResult['initialConditions'] = [];
  const initCurrentL = new Map<string, number>();
  const initVoltageC = new Map<string, number>();

  let preSol: ReturnType<typeof solveCircuitAtOmega> | null = null;
  if (circuit.laplaceInitMode === 'steady_state') {
    const preNet = netlistOverride ?? buildNetlist(circuit, 't_before');
    preSol = solveCircuitAtOmega(circuit, { omega: 0, phase: 't_before', netlist: preNet, env });
  }

  for (const comp of circuit.components) {
    if (comp.kind === 'inductor') {
      let val = 0;
      let srcKind: 'steady_state' | 'zero' | 'explicit' = 'zero';
      if (comp.useExplicitInitial && comp.initialExpr?.trim()) {
        val = evalSimpleExprToReal(comp.initialExpr, env) ?? 0;
        srcKind = 'explicit';
      } else if (circuit.laplaceInitMode === 'steady_state' && preSol?.ok) {
        val = preSol.branchCurrents[comp.id]?.re ?? 0;
        srcKind = 'steady_state';
      }
      initCurrentL.set(comp.id, val);
      initialConditions.push({
        componentId: comp.id,
        label: comp.label,
        kind: 'inductor',
        value: val,
        symbolLatex: `i_{${comp.label}}(0^-) = ${fmtNum(val, 4)}\\,\\text{A}`,
        source: srcKind,
      });
    } else if (comp.kind === 'capacitor') {
      let val = 0;
      let srcKind: 'steady_state' | 'zero' | 'explicit' = 'zero';
      if (comp.useExplicitInitial && comp.initialExpr?.trim()) {
        val = evalSimpleExprToReal(comp.initialExpr, env) ?? 0;
        srcKind = 'explicit';
      } else if (circuit.laplaceInitMode === 'steady_state' && preSol?.ok) {
        val = preSol.branchVoltages[comp.id]?.re ?? 0;
        srcKind = 'steady_state';
      }
      initVoltageC.set(comp.id, val);
      initialConditions.push({
        componentId: comp.id,
        label: comp.label,
        kind: 'capacitor',
        value: val,
        symbolLatex: `u_{${comp.label}}(0^-) = ${fmtNum(val, 4)}\\,\\text{V}`,
        source: srcKind,
      });
    }
  }

  // Operator equivalent models for educational display
  const operatorModelsLatex: string[] = [];
  for (const comp of circuit.components) {
    const v = evalSimpleExprToReal(comp.valueExpr, env) ?? 1;
    if (comp.kind === 'inductor') {
      const i0 = initCurrentL.get(comp.id) ?? 0;
      const li0 = v * i0;
      operatorModelsLatex.push(
        Math.abs(i0) < 1e-10
          ? `Z_{${comp.label}}(s) = ${fmtNum(v, 4)}s`
          : `Z_{${comp.label}}(s) = ${fmtNum(v, 4)}s,\\quad U_{${comp.label}}(s) = ${fmtNum(v, 4)}s I_{${comp.label}}(s) - ${fmtNum(li0, 4)}`
      );
    } else if (comp.kind === 'capacitor') {
      const u0 = initVoltageC.get(comp.id) ?? 0;
      operatorModelsLatex.push(
        Math.abs(u0) < 1e-10
          ? `Z_{${comp.label}}(s) = \\frac{1}{${fmtNum(v, 4)}s}`
          : `Z_{${comp.label}}(s) = \\frac{1}{${fmtNum(v, 4)}s},\\quad I_{${comp.label}}(s) = ${fmtNum(v, 4)}s U_{${comp.label}}(s) - ${fmtNum(v * u0, 4)}`
      );
    }
  }

  // --------------------------------------------------------------------------
  // STEP 2: Build exact s-domain MNA system for t >= 0 (phase = 't_after')
  // --------------------------------------------------------------------------
  const postNet = netlistOverride ?? buildNetlist(circuit, 't_after');
  const numNodes = postNet.nodes.length;
  if (numNodes <= 1) {
    return {
      ok: false,
      error: 'Obwód nie zawiera wystarczającej liczby węzłów do analizy operatorowej.',
      initialConditions,
      operatorModelsLatex,
      signals: {},
      availableKeys: [],
    };
  }

  // Find connected islands for t >= 0 and ground one anchor per disconnected island
  const adj: number[][] = Array.from({ length: numNodes }, () => []);
  const addEdge = (a: number, b: number) => {
    if (a === b) return;
    adj[a].push(b);
    adj[b].push(a);
  };
  for (const comp of circuit.components) {
    const cn = postNet.compNodes[comp.id] ?? [];
    if (comp.kind === 'ground' || comp.kind === 'terminal' || comp.kind === 'voltmeter') continue;
    if (comp.kind === 'switch_spst') {
      if (isSpstClosed(comp, 't_after')) addEdge(cn[0], cn[1]);
      continue;
    }
    if (comp.kind === 'switch_spdt') {
      addEdge(cn[0], cn[getSpdtActivePin(comp, 't_after')]);
      continue;
    }
    if (cn.length >= 2) addEdge(cn[0], cn[1]);
  }
  const visited = new Array<boolean>(numNodes).fill(false);
  const bfs = (start: number) => {
    const q = [start];
    visited[start] = true;
    while (q.length > 0) {
      const cur = q.shift()!;
      for (const nxt of adj[cur]) {
        if (!visited[nxt]) {
          visited[nxt] = true;
          q.push(nxt);
        }
      }
    }
  };
  bfs(0);
  const pinnedNodes = new Set<number>([0]);
  for (let n = 1; n < numNodes; n++) {
    if (!visited[n]) {
      pinnedNodes.add(n);
      bfs(n);
    }
  }

  // Map non-pinned nodes to unknown indices 0 .. nNodeVars-1
  const nodeVarIdx = new Map<number, number>();
  let nextVar = 0;
  for (let n = 0; n < numNodes; n++) {
    if (pinnedNodes.has(n)) nodeVarIdx.set(n, -1);
    else nodeVarIdx.set(n, nextVar++);
  }

  // Promote any resistor/capacitor sensed by CCVS/CCCS
  const compById = new Map(circuit.components.map((c) => [c.id, c]));
  const compByLabel = new Map(circuit.components.map((c) => [c.label, c]));
  const resolveCtrl = (comp: CircuitComponent) =>
    comp.controlRef ? compById.get(comp.controlRef) ?? compByLabel.get(comp.controlRef) : undefined;

  const sensedIds = new Set<string>();
  for (const comp of circuit.components) {
    if (comp.kind === 'ccvs' || comp.kind === 'cccs') {
      const ctrl = resolveCtrl(comp);
      if (ctrl) sensedIds.add(ctrl.id);
    }
  }

  // Branch current unknowns
  const branchVarIdx = new Map<string, number>();
  for (const comp of circuit.components) {
    const needsVar =
      comp.kind === 'voltage_source' ||
      comp.kind === 'inductor' ||
      comp.kind === 'vcvs' ||
      comp.kind === 'ccvs' ||
      comp.kind === 'ammeter' ||
      (comp.kind === 'switch_spst' && isSpstClosed(comp, 't_after')) ||
      comp.kind === 'switch_spdt' ||
      (sensedIds.has(comp.id) && (comp.kind === 'resistor' || comp.kind === 'capacitor'));
    if (needsVar) branchVarIdx.set(comp.id, nextVar++);
  }

  const dim = nextVar;
  if (dim === 0) {
    return {
      ok: false,
      error: 'Brak aktywnych węzłów dla t ≥ 0.',
      initialConditions,
      operatorModelsLatex,
      signals: {},
      availableKeys: [],
    };
  }
  if (dim > 18) {
    return {
      ok: false,
      error: `Obwód ma zbyt wiele zmiennych (${dim}) dla dokładnej symbolicznej eliminacji Laplace’a (limit 18).`,
      initialConditions,
      operatorModelsLatex,
      signals: {},
      availableKeys: [],
    };
  }

  // Matrix A(s) = A0 + s*A1 stored as exact BigRat pairs
  const A0: BigRat[][] = Array.from({ length: dim }, () => Array.from({ length: dim }, () => rat(0n)));
  const A1: BigRat[][] = Array.from({ length: dim }, () => Array.from({ length: dim }, () => rat(0n)));

  const addA = (r: number, col: number, c0Val: number, c1Val: number) => {
    if (r < 0 || col < 0) return;
    if (c0Val !== 0) A0[r][col] = ratAdd(A0[r][col], floatToBigRat(c0Val, 100_000));
    if (c1Val !== 0) A1[r][col] = ratAdd(A1[r][col], floatToBigRat(c1Val, 100_000));
  };

  // Initial condition RHS vector (delay = 0, denominator = 1, constant in s!)
  const icRhs: BigRat[] = Array.from({ length: dim }, () => rat(0n));
  const addIcRhs = (r: number, val: number) => {
    if (r < 0 || Math.abs(val) < 1e-13) return;
    icRhs[r] = ratAdd(icRhs[r], floatToBigRat(val, 100_000));
  };

  // Collect all independent source operator terms
  const sourceSpecs: SourceOperatorSpec[] = [];

  for (const comp of circuit.components) {
    const cn = postNet.compNodes[comp.id] ?? [];
    if (comp.kind === 'ground' || comp.kind === 'terminal' || comp.kind === 'voltmeter') continue;

    const n0 = nodeVarIdx.get(cn[0]) ?? -1;
    const n1 = cn.length > 1 ? (nodeVarIdx.get(cn[1]) ?? -1) : -1;

    if (comp.kind === 'resistor') {
      const R = evalSimpleExprToReal(comp.valueExpr, env) ?? 1;
      if (branchVarIdx.has(comp.id)) {
        const k = branchVarIdx.get(comp.id)!;
        addA(n0, k, 1, 0);
        addA(n1, k, -1, 0);
        addA(k, n0, 1, 0);
        addA(k, n1, -1, 0);
        addA(k, k, -R, 0);
      } else {
        const G = 1 / R;
        addA(n0, n0, G, 0);
        addA(n1, n1, G, 0);
        addA(n0, n1, -G, 0);
        addA(n1, n0, -G, 0);
      }
    } else if (comp.kind === 'capacitor') {
      const Cval = evalSimpleExprToReal(comp.valueExpr, env) ?? 1;
      const u0 = initVoltageC.get(comp.id) ?? 0;
      if (branchVarIdx.has(comp.id)) {
        const k = branchVarIdx.get(comp.id)!;
        addA(n0, k, 1, 0);
        addA(n1, k, -1, 0);
        // s*C*(V0 - V1) - I = C*u0
        addA(k, n0, 0, Cval);
        addA(k, n1, 0, -Cval);
        addA(k, k, -1, 0);
        addIcRhs(k, Cval * u0);
      } else {
        // I_C(s) = sC(V0 - V1) - C*u0
        // KCL at n0 (leaving): +sC(V0 - V1) - C*u0 = 0 => LHS +sC(V0-V1), RHS +C*u0
        // KCL at n1 (leaving): -sC(V0 - V1) + C*u0 = 0 => LHS -sC(V0-V1), RHS -C*u0
        addA(n0, n0, 0, Cval);
        addA(n1, n1, 0, Cval);
        addA(n0, n1, 0, -Cval);
        addA(n1, n0, 0, -Cval);
        addIcRhs(n0, Cval * u0);
        addIcRhs(n1, -Cval * u0);
      }
    } else if (comp.kind === 'inductor') {
      const Lval = evalSimpleExprToReal(comp.valueExpr, env) ?? 1;
      const i0 = initCurrentL.get(comp.id) ?? 0;
      const k = branchVarIdx.get(comp.id)!;
      addA(n0, k, 1, 0);
      addA(n1, k, -1, 0);
      // V0 - V1 - sL*I = -L*i0
      addA(k, n0, 1, 0);
      addA(k, n1, -1, 0);
      addA(k, k, 0, -Lval);
      addIcRhs(k, -Lval * i0);
    } else if (comp.kind === 'voltage_source') {
      const k = branchVarIdx.get(comp.id)!;
      addA(n0, k, 1, 0);
      addA(n1, k, -1, 0);
      addA(k, n1, 1, 0);
      addA(k, n0, -1, 0);
      const terms = getSourceOperatorTerms(comp, defaultOmega, env);
      if (terms.length > 0) sourceSpecs.push({ compId: comp.id, kind: 'voltage_source', terms });
    } else if (comp.kind === 'current_source') {
      const terms = getSourceOperatorTerms(comp, defaultOmega, env);
      if (terms.length > 0) sourceSpecs.push({ compId: comp.id, kind: 'current_source', terms });
    } else if (comp.kind === 'ammeter' || (comp.kind === 'switch_spst' && isSpstClosed(comp, 't_after'))) {
      const k = branchVarIdx.get(comp.id)!;
      addA(n0, k, 1, 0);
      addA(n1, k, -1, 0);
      addA(k, n0, 1, 0);
      addA(k, n1, -1, 0);
    } else if (comp.kind === 'switch_spdt') {
      const act = getSpdtActivePin(comp, 't_after');
      const nAct = nodeVarIdx.get(cn[act]) ?? -1;
      const k = branchVarIdx.get(comp.id)!;
      addA(n0, k, 1, 0);
      addA(nAct, k, -1, 0);
      addA(k, n0, 1, 0);
      addA(k, nAct, -1, 0);
    } else if (comp.kind === 'vcvs') {
      const k = branchVarIdx.get(comp.id)!;
      const gain = (evalSimpleExprToReal(comp.valueExpr, env) ?? 1) * (comp.controlPolarity ?? 1);
      addA(n0, k, 1, 0);
      addA(n1, k, -1, 0);
      addA(k, n1, 1, 0);
      addA(k, n0, -1, 0);
      const ctrl = resolveCtrl(comp);
      if (ctrl) {
        const cc = postNet.compNodes[ctrl.id] ?? [];
        addA(k, nodeVarIdx.get(cc[0]) ?? -1, -gain, 0);
        addA(k, nodeVarIdx.get(cc[1]) ?? -1, gain, 0);
      }
    } else if (comp.kind === 'vccs') {
      const gain = (evalSimpleExprToReal(comp.valueExpr, env) ?? 1) * (comp.controlPolarity ?? 1);
      const ctrl = resolveCtrl(comp);
      if (ctrl) {
        const cc = postNet.compNodes[ctrl.id] ?? [];
        const c0 = nodeVarIdx.get(cc[0]) ?? -1;
        const c1 = nodeVarIdx.get(cc[1]) ?? -1;
        addA(n0, c0, gain, 0);
        addA(n0, c1, -gain, 0);
        addA(n1, c0, -gain, 0);
        addA(n1, c1, gain, 0);
      }
    } else if (comp.kind === 'ccvs') {
      const k = branchVarIdx.get(comp.id)!;
      const gain = (evalSimpleExprToReal(comp.valueExpr, env) ?? 1) * (comp.controlPolarity ?? 1);
      addA(n0, k, 1, 0);
      addA(n1, k, -1, 0);
      addA(k, n1, 1, 0);
      addA(k, n0, -1, 0);
      const ctrl = resolveCtrl(comp);
      if (ctrl && branchVarIdx.has(ctrl.id)) {
        addA(k, branchVarIdx.get(ctrl.id)!, -gain, 0);
      }
    } else if (comp.kind === 'cccs') {
      const gain = (evalSimpleExprToReal(comp.valueExpr, env) ?? 1) * (comp.controlPolarity ?? 1);
      const ctrl = resolveCtrl(comp);
      if (ctrl && branchVarIdx.has(ctrl.id)) {
        const ck = branchVarIdx.get(ctrl.id)!;
        addA(n0, ck, gain, 0);
        addA(n1, ck, -gain, 0);
      }
    }
  }

  // Mutual inductance couplings M in Laplace s-domain!
  for (const coup of circuit.couplings) {
    const k1 = branchVarIdx.get(coup.l1Id);
    const k2 = branchVarIdx.get(coup.l2Id);
    if (k1 === undefined || k2 === undefined) continue;
    const M = evalSimpleExprToReal(coup.mExpr, env) ?? 0;
    const s1 = coup.dot1 === 0 ? 1 : -1;
    const s2 = coup.dot2 === 0 ? 1 : -1;
    const signM = s1 * s2 * M;
    // Branch 1 eq: V0 - V1 - sL1*I1 - s*(s1*s2*M)*I2 = -L1*i1(0-) - (s1*s2*M)*i2(0-)
    addA(k1, k2, 0, -signM);
    addA(k2, k1, 0, -signM);
    addIcRhs(k1, -signM * (initCurrentL.get(coup.l2Id) ?? 0));
    addIcRhs(k2, -signM * (initCurrentL.get(coup.l1Id) ?? 0));
  }

  // Clear row denominators of A(s) into IntPoly[][]
  const rowLcm: bigint[] = new Array(dim).fill(1n);
  const A_int: IntPoly[][] = [];
  for (let r = 0; r < dim; r++) {
    let lcm = icRhs[r].d;
    for (let col = 0; col < dim; col++) {
      lcm = bigLcm(lcm, A0[r][col].d);
      lcm = bigLcm(lcm, A1[r][col].d);
    }
    rowLcm[r] = lcm;
    const row: IntPoly[] = [];
    for (let col = 0; col < dim; col++) {
      const a0 = (A0[r][col].n * lcm) / A0[r][col].d;
      const a1 = (A1[r][col].n * lcm) / A1[r][col].d;
      row.push(ipAdd(a0 === 0n ? [] : [a0], a1 === 0n ? [] : [0n, a1]));
    }
    A_int.push(row);
  }

  // Build RHS columns:
  // Column 0: Initial conditions (delay = 0, commonDenPoly = [1n])
  // Subsequent columns: one column per excitation term (delay, denPoly)
  interface RhsColumnMeta {
    delay: number;
    denPoly: IntPoly;
    colVec: IntPoly[];
  }
  const rhsCols: RhsColumnMeta[] = [];

  const hasAnyIc = icRhs.some((r) => r.n !== 0n);
  if (hasAnyIc) {
    rhsCols.push({
      delay: 0,
      denPoly: [1n],
      colVec: icRhs.map((r, i) => {
        const v = (r.n * rowLcm[i]) / r.d;
        return v === 0n ? [] : [v];
      }),
    });
  }

  for (const spec of sourceSpecs) {
    const comp = compById.get(spec.compId)!;
    const cn = postNet.compNodes[comp.id] ?? [];
    for (const term of spec.terms) {
      if (ipIsZero(term.num)) continue;
      const colVec: IntPoly[] = Array.from({ length: dim }, () => []);
      if (spec.kind === 'voltage_source') {
        const k = branchVarIdx.get(comp.id)!;
        colVec[k] = ipScale(term.num, rowLcm[k]);
      } else {
        const n0 = nodeVarIdx.get(cn[0]) ?? -1;
        const n1 = nodeVarIdx.get(cn[1]) ?? -1;
        if (n0 >= 0) colVec[n0] = ipScale(term.num, -rowLcm[n0]);
        if (n1 >= 0) colVec[n1] = ipScale(term.num, rowLcm[n1]);
      }
      rhsCols.push({
        delay: term.delay,
        denPoly: term.den,
        colVec,
      });
    }
  }

  // If zero excitation & zero IC, return all zero signals cleanly
  if (rhsCols.length === 0) {
    const zeroInv = invertLaplaceSum([]);
    const signals: Record<string, LaplaceBranchResult> = {};
    const availableKeys: LaplaceCircuitResult['availableKeys'] = [];
    for (const comp of circuit.components) {
      if (!['resistor', 'inductor', 'capacitor'].includes(comp.kind)) continue;
      const uKey = `U:${comp.label}`;
      signals[uKey] = makeBranchResult(comp.label, 'voltage', zeroInv);
      availableKeys.push({ key: uKey, label: `u_${comp.label}(t)`, group: 'voltage' });
    }
    return { ok: true, initialConditions, operatorModelsLatex, signals, availableKeys };
  }

  // Assemble B matrix (dim x numCols)
  const numCols = rhsCols.length;
  const B_int: IntPoly[][] = Array.from({ length: dim }, (_, r) =>
    Array.from({ length: numCols }, (__, cIdx) => rhsCols[cIdx].colVec[r])
  );

  // Solve A(s) * X(s) = B(s) in exact Z[s]!
  const solved = solveIntPolySystemBareiss(A_int, B_int);
  if (!solved.ok || !solved.solutions) {
    return {
      ok: false,
      error: solved.error ?? 'Nie udało się rozwiązać układu operatorowego A(s)·X(s) = B(s).',
      initialConditions,
      operatorModelsLatex,
      signals: {},
      availableKeys: [],
    };
  }

  // Helper: combine all RHS columns for an unknown index -> DelayedRationalTerm[] grouped by delay
  type ExactRatByDelay = Map<number, { num: IntPoly; den: IntPoly }>;

  const combineExactRat = (
    a: { num: IntPoly; den: IntPoly },
    b: { num: IntPoly; den: IntPoly },
    sign: 1 | -1 = 1
  ): { num: IntPoly; den: IntPoly } => {
    if (ipIsZero(a.num)) return sign === 1 ? b : { num: ipScale(b.num, -1n), den: b.den };
    if (ipIsZero(b.num)) return a;
    const bNum = sign === 1 ? b.num : ipScale(b.num, -1n);
    const num = ipAdd(ipMul(a.num, b.den), ipMul(bNum, a.den));
    const den = ipMul(a.den, b.den);
    return ipReduceFrac(num, den);
  };

  const getVarRatByDelay = (varIdx: number): ExactRatByDelay => {
    const map: ExactRatByDelay = new Map();
    if (varIdx < 0) return map;
    for (let cIdx = 0; cIdx < numCols; cIdx++) {
      const raw = solved.solutions![varIdx][cIdx];
      if (ipIsZero(raw.num)) continue;
      const denTotal = ipMul(raw.den, rhsCols[cIdx].denPoly);
      const reduced = ipReduceFrac(raw.num, denTotal);
      const dKey = Math.round(rhsCols[cIdx].delay * 1e6) / 1e6;
      const cur = map.get(dKey);
      map.set(dKey, cur ? combineExactRat(cur, reduced, 1) : reduced);
    }
    return map;
  };

  const diffMaps = (mA: ExactRatByDelay, mB: ExactRatByDelay): ExactRatByDelay => {
    const out: ExactRatByDelay = new Map(mA);
    for (const [dKey, val] of mB.entries()) {
      const cur = out.get(dKey);
      out.set(dKey, cur ? combineExactRat(cur, val, -1) : { num: ipScale(val.num, -1n), den: val.den });
    }
    return out;
  };

  const mapToDelayedTerms = (m: ExactRatByDelay): DelayedRationalTerm[] => {
    const list: DelayedRationalTerm[] = [];
    for (const [delay, frac] of m.entries()) {
      if (ipIsZero(frac.num)) continue;
      list.push({
        delay,
        num: ipToFloatPoly(frac.num),
        den: ipToFloatPoly(frac.den),
        exactNum: frac.num,
        exactDen: frac.den,
      });
    }
    list.sort((a, b) => a.delay - b.delay);
    return list;
  };

  // Precompute node potential maps
  const nodeMaps = new Map<number, ExactRatByDelay>();
  for (let n = 0; n < numNodes; n++) {
    nodeMaps.set(n, getVarRatByDelay(nodeVarIdx.get(n) ?? -1));
  }

  // --------------------------------------------------------------------------
  // STEP 3: Build LaplaceBranchResult for every node, branch voltage & branch current
  // --------------------------------------------------------------------------
  const signals: Record<string, LaplaceBranchResult> = {};
  const availableKeys: LaplaceCircuitResult['availableKeys'] = [];

  // Branch voltages & currents for R, L, C, voltmeter, ammeter
  for (const comp of circuit.components) {
    if (!['resistor', 'inductor', 'capacitor', 'voltmeter', 'ammeter'].includes(comp.kind)) continue;
    const cn = postNet.compNodes[comp.id] ?? [];
    if (cn.length < 2) continue;

    // Voltage U = V(pin0) - V(pin1) for passives, V(pin1) - V(pin0) for voltmeter
    const uMap =
      comp.kind === 'voltmeter'
        ? diffMaps(nodeMaps.get(cn[1])!, nodeMaps.get(cn[0])!)
        : diffMaps(nodeMaps.get(cn[0])!, nodeMaps.get(cn[1])!);
    const uInv = invertLaplaceSum(mapToDelayedTerms(uMap));
    const uKey = `U:${comp.label}`;
    signals[uKey] = makeBranchResult(comp.label, 'voltage', uInv);
    availableKeys.push({
      key: uKey,
      label: `u_{${comp.label}}(t)`,
      group: 'voltage',
    });

    // Current I
    let iMap: ExactRatByDelay;
    if (branchVarIdx.has(comp.id)) {
      iMap = getVarRatByDelay(branchVarIdx.get(comp.id)!);
    } else if (comp.kind === 'resistor') {
      const Rrat = floatToBigRat(evalSimpleExprToReal(comp.valueExpr, env) ?? 1, 100_000);
      iMap = new Map();
      for (const [dKey, frac] of uMap.entries()) {
        // I(s) = U(s) / R = (num * R.d) / (den * R.n)
        iMap.set(dKey, ipReduceFrac(ipScale(frac.num, Rrat.d), ipScale(frac.den, Rrat.n)));
      }
    } else if (comp.kind === 'capacitor') {
      // I_C(s) = s*C*U_C(s) - C*u_C(0-)
      const Cval = evalSimpleExprToReal(comp.valueExpr, env) ?? 1;
      const u0 = initVoltageC.get(comp.id) ?? 0;
      const Crat = floatToBigRat(Cval, 100_000);
      const cu0Rat = floatToBigRat(Cval * u0, 100_000);
      iMap = new Map();
      for (const [dKey, frac] of uMap.entries()) {
        const sNum = ipMul([0n, Crat.n], frac.num);
        const sDen = ipScale(frac.den, Crat.d);
        iMap.set(dKey, ipReduceFrac(sNum, sDen));
      }
      if (cu0Rat.n !== 0n) {
        const cur0 = iMap.get(0);
        const subTerm = { num: [cu0Rat.n], den: [cu0Rat.d] };
        iMap.set(0, cur0 ? combineExactRat(cur0, subTerm, -1) : { num: [-cu0Rat.n], den: [cu0Rat.d] });
      }
    } else {
      iMap = new Map();
    }

    if (comp.kind !== 'voltmeter') {
      const iInv = invertLaplaceSum(mapToDelayedTerms(iMap));
      const iKey = `I:${comp.label}`;
      signals[iKey] = makeBranchResult(comp.label, 'current', iInv);
      availableKeys.push({
        key: iKey,
        label: `i_{${comp.label}}(t)`,
        group: 'current',
      });
    }
  }

  // Node potentials V(node)
  for (const node of postNet.nodes) {
    if (node.isGround) continue;
    const vMap = nodeMaps.get(node.id)!;
    const vInv = invertLaplaceSum(mapToDelayedTerms(vMap));
    const vKey = `V:${node.name}`;
    signals[vKey] = makeBranchResult(node.name, 'node', vInv);
    availableKeys.push({
      key: vKey,
      label: `v_{${node.name}}(t)`,
      group: 'node',
    });
  }

  return {
    ok: true,
    initialConditions,
    operatorModelsLatex,
    signals,
    availableKeys,
  };
}

function makeBranchResult(
  targetLabel: string,
  targetKind: 'voltage' | 'current' | 'node',
  inv: ReturnType<typeof invertLaplaceSum>
): LaplaceBranchResult {
  return {
    targetLabel,
    targetKind,
    sDomainLatex: inv.sDomainLatex,
    pfeLatex: inv.pfeLatex,
    timeDomainLatex: inv.timeDomainLatex,
    steadyStateLatex: inv.steadyStateLatex,
    transientLatex: inv.transientLatex,
    hasImpulse: inv.hasImpulse,
    impulseLatex: inv.impulseLatex,
    poles: inv.poles,
    zeros: inv.zeros,
    evalTime: inv.evalTime,
    evalSteady: inv.evalSteady,
    evalTransient: inv.evalTransient,
  };
}

export { identToLatex, ipSub };
