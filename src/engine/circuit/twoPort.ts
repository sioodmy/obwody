import type { CircuitData } from '../../types/circuit';
import {
  type Complex,
  C_ZERO,
  C_ONE,
  c,
  cSub,
  cDiv,
  cNeg,
  cConj,
  cAbs,
  cIsZero,
  fmtNum,
  fmtPhasorToTimeLatex,
  snapFraction,
} from '../complex';
import { evalSimpleExprToReal } from '../math/evaluator';
import type { RealEnv } from '../math/laplace';
import { buildNetlist, isSpstClosed, getSpdtActivePin, type Netlist } from './netlist';
import { solveCircuitAtOmega, evaluateSourceSpec } from './mna';
import {
  type IntPoly,
  floatToBigRat,
  bigLcm,
  ipAdd,
  ipScale,
  ipToFloatPoly,
  solveIntPolySystemBareiss,
  formatRationalLatex,
} from '../polyExact';
import type { TwoPortResult } from '../../types/analysis';

/**
 * Find Terminal A and Terminal B node IDs (or allow explicit override).
 */
export function findPortTerminals(
  circuit: CircuitData,
  explicitNodeA?: number,
  explicitNodeB?: number,
  netlistOverride?: Netlist
): { ok: boolean; nodeA: number; nodeB: number; labelA: string; labelB: string; error?: string } {
  const netlist = netlistOverride ?? buildNetlist(circuit, 'dc_ac');
  if (explicitNodeA !== undefined && explicitNodeB !== undefined && explicitNodeA !== explicitNodeB) {
    const nA = netlist.nodes.find((n) => n.id === explicitNodeA);
    const nB = netlist.nodes.find((n) => n.id === explicitNodeB);
    if (nA && nB) {
      return { ok: true, nodeA: nA.id, nodeB: nB.id, labelA: nA.name, labelB: nB.name };
    }
  }

  let nodeA: number | undefined;
  let nodeB: number | undefined;
  let labelA = 'A';
  let labelB = 'B';

  const terminals = circuit.components.filter((comp) => comp.kind === 'terminal');
  for (const t of terminals) {
    const nid = netlist.compNodes[t.id]?.[0];
    if (nid === undefined) continue;
    const up = t.label.trim().toUpperCase();
    if (t.terminalRole === 'A' || up === 'A') {
      nodeA = nid;
      labelA = t.label || 'A';
    } else if (t.terminalRole === 'B' || up === 'B') {
      nodeB = nid;
      labelB = t.label || 'B';
    }
  }

  if (nodeA === undefined && terminals.length >= 2) {
    nodeA = netlist.compNodes[terminals[0].id]?.[0];
    labelA = terminals[0].label || 'A';
    nodeB = netlist.compNodes[terminals[1].id]?.[0];
    labelB = terminals[1].label || 'B';
  }

  if (nodeA === undefined || nodeB === undefined || nodeA === nodeB) {
    return {
      ok: false,
      nodeA: 0,
      nodeB: 0,
      labelA: 'A',
      labelB: 'B',
      error: 'Umieść dwa zaciski (A i B) w różnych węzłach, aby wyznaczyć dwójnik zastępczy (Thevenin / Norton / Z_AB).',
    };
  }

  return { ok: true, nodeA, nodeB, labelA, labelB };
}

/**
 * Compute Two-Port equivalent (Thevenin Eg/Zg, Norton Ig/Yg, symbolic R_AB / Z_AB(s) / Z_AB(jω),
 * series/parallel reduction steps, and maximum active power matching).
 */
export function analyzeTwoPort(
  circuit: CircuitData,
  env: RealEnv = {},
  explicitNodeA?: number,
  explicitNodeB?: number,
  netlistOverride?: Netlist
): TwoPortResult {
  const ports = findPortTerminals(circuit, explicitNodeA, explicitNodeB, netlistOverride);
  if (!ports.ok) {
    return {
      ok: false,
      error: ports.error,
      terminalA: 'A',
      terminalB: 'B',
      omega: 0,
      eg: C_ZERO,
      egTimeLatex: '0',
      ig: C_ZERO,
      igTimeLatex: '0',
      zg: C_ZERO,
      yg: C_ZERO,
      reductionSteps: [],
    };
  }

  const netlist = netlistOverride ?? buildNetlist(circuit, 'dc_ac');
  const defaultOmega = evalSimpleExprToReal(circuit.defaultOmegaExpr, env) ?? 1;

  // Determine analysis omega from active sources (or defaultOmega if reactive elements exist)
  let omega = 0;
  let foundSourceOmega = false;
  for (const comp of circuit.components) {
    if ((comp.kind === 'voltage_source' || comp.kind === 'current_source') && comp.source) {
      const parsed = evaluateSourceSpec(comp.source, defaultOmega, env);
      if (!cIsZero(parsed.phasor)) {
        omega = parsed.omega;
        foundSourceOmega = true;
        if (omega > 0) break;
      }
    }
  }
  const hasReactive = circuit.components.some((cItem) => cItem.kind === 'inductor' || cItem.kind === 'capacitor');
  if (!foundSourceOmega && hasReactive) {
    omega = defaultOmega;
  }

  // Detect symbolic `R` resistor network (like Lista 1 Zad 1a, 1b, 1d where values are "R", "2*R", "8*R")
  const hasIndependentSources = circuit.components.some(
    (cItem) => cItem.kind === 'voltage_source' || cItem.kind === 'current_source'
  );
  const resistors = circuit.components.filter((cItem) => cItem.kind === 'resistor');
  const usesSymbolicR =
    !hasReactive &&
    !hasIndependentSources &&
    resistors.length > 0 &&
    !( 'R' in env ) &&
    resistors.some((r) => /\bR\b/.test(r.valueExpr));

  const solveEnv: RealEnv = usesSymbolicR ? { ...env, R: 1 } : env;

  // 1. Open-circuit Thevenin voltage Eg = V(A) - V(B)
  const ocSol = solveCircuitAtOmega(circuit, { omega, phase: 'dc_ac', netlist, env: solveEnv });
  if (!ocSol.ok) {
    return {
      ok: false,
      error: ocSol.error,
      terminalA: ports.labelA,
      terminalB: ports.labelB,
      omega,
      eg: C_ZERO,
      egTimeLatex: '0',
      ig: C_ZERO,
      igTimeLatex: '0',
      zg: C_ZERO,
      yg: C_ZERO,
      reductionSteps: [],
    };
  }
  const eg = cSub(ocSol.nodePotentials[ports.nodeA], ocSol.nodePotentials[ports.nodeB]);

  // 2. Short-circuit Norton current Ig (flowing from A to B through short)
  const scSol = solveCircuitAtOmega(circuit, {
    omega,
    phase: 'dc_ac',
    netlist,
    env: solveEnv,
    testVoltage: { negNode: ports.nodeB, posNode: ports.nodeA, value: C_ZERO },
  });
  const ig = scSol.ok && scSol.testVoltageCurrent ? cNeg(scSol.testVoltageCurrent) : C_ZERO;

  // 3. Equivalent impedance Zg by zeroing independent sources and injecting 1 A test current (B -> A)
  let zg = C_ZERO;
  let yg = C_ZERO;
  const testISol = solveCircuitAtOmega(circuit, {
    omega,
    phase: 'dc_ac',
    netlist,
    env: solveEnv,
    zeroAllIndependentSources: true,
    testCurrent: { fromNode: ports.nodeB, toNode: ports.nodeA, value: C_ONE },
  });
  if (testISol.ok) {
    zg = cSub(testISol.nodePotentials[ports.nodeA], testISol.nodePotentials[ports.nodeB]);
    yg = cIsZero(zg, 1e-12) ? { re: Infinity, im: 0 } : cDiv(C_ONE, zg);
  } else {
    // Fallback: inject 1 V test voltage between B and A -> Yg = I_into_A
    const testVSol = solveCircuitAtOmega(circuit, {
      omega,
      phase: 'dc_ac',
      netlist,
      env: solveEnv,
      zeroAllIndependentSources: true,
      testVoltage: { negNode: ports.nodeB, posNode: ports.nodeA, value: C_ONE },
    });
    if (testVSol.ok && testVSol.testVoltageCurrent) {
      yg = testVSol.testVoltageCurrent;
      zg = cIsZero(yg, 1e-12) ? { re: Infinity, im: 0 } : cDiv(C_ONE, yg);
    }
  }

  // Exact symbolic R_AB(R) if passive symbolic-R network
  let symbolicRLatex: string | undefined;
  if (usesSymbolicR && Number.isFinite(zg.re)) {
    const frac = snapFraction(zg.re, 200, 1e-7);
    if (frac) {
      if (frac.q === 1) {
        symbolicRLatex = frac.p === 1 ? 'R' : `${frac.p}R`;
      } else {
        symbolicRLatex = `\\frac{${frac.p}}{${frac.q}}R`;
      }
    } else {
      symbolicRLatex = `${fmtNum(zg.re, 4)}R`;
    }
  }

  // Exact symbolic Z_AB(s), Z_AB(jω), Y_AB(jω) for passive RLC two-ports (Lista 1 Zad 4!)
  let symbolicZsLatex: string | undefined;
  let symbolicZjwLatex: string | undefined;
  let symbolicYjwLatex: string | undefined;
  if (hasReactive && !hasIndependentSources) {
    const sRes = computeSymbolicTwoPortZs(circuit, ports.nodeA, ports.nodeB, solveEnv, netlist);
    if (sRes) {
      symbolicZsLatex = sRes.zsLatex;
      symbolicZjwLatex = sRes.zjwLatex;
      symbolicYjwLatex = sRes.yjwLatex;
    }
  }

  // Step-by-step series/parallel reduction for passive resistive networks
  const reductionSteps = !hasIndependentSources && !hasReactive
    ? computeSeriesParallelReductionSteps(circuit, ports.nodeA, ports.nodeB, solveEnv, usesSymbolicR, netlist)
    : [];

  // Maximum Active Power Transfer (Dopasowanie na maksymalną moc czynną)
  let matching: TwoPortResult['matching'];
  if (Number.isFinite(zg.re) && zg.re > 1e-9 && !cIsZero(eg, 1e-10)) {
    const z0 = cConj(zg);
    const y0 = cConj(yg);
    const egMag = cAbs(eg);
    // RMS phasors -> P_max = |Eg|^2 / (4 * Re(Zg))
    const pMax = (egMag * egMag) / (4 * zg.re);

    // Series realization: Z0 = R0 + j*X0
    const r0s = z0.re;
    let sKind: 'L' | 'C' | 'none' = 'none';
    let sVal = 0;
    let sLatex = `R_0 = ${fmtNum(r0s, 4)}\\,\\Omega`;
    if (omega > 1e-10 && Math.abs(z0.im) > 1e-9) {
      if (z0.im > 0) {
        sKind = 'L';
        sVal = z0.im / omega;
        sLatex = `R_0 = ${fmtNum(r0s, 4)}\\,\\Omega,\\; L_0 = ${fmtNum(sVal, 4)}\\,\\text{H}`;
      } else {
        sKind = 'C';
        sVal = -1 / (omega * z0.im);
        sLatex = `R_0 = ${fmtNum(r0s, 4)}\\,\\Omega,\\; C_0 = ${fmtNum(sVal, 4)}\\,\\text{F}`;
      }
    }

    // Parallel realization: Y0 = G0 + j*B0
    const r0p = y0.re > 1e-12 ? 1 / y0.re : Infinity;
    let pKind: 'L' | 'C' | 'none' = 'none';
    let pVal = 0;
    let pLatex = `R_{0p} = ${fmtNum(r0p, 4)}\\,\\Omega`;
    if (omega > 1e-10 && Math.abs(y0.im) > 1e-9) {
      if (y0.im > 0) {
        pKind = 'C';
        pVal = y0.im / omega;
        pLatex = `R_{0p} = ${fmtNum(r0p, 4)}\\,\\Omega,\\; C_{0p} = ${fmtNum(pVal, 4)}\\,\\text{F}`;
      } else {
        pKind = 'L';
        pVal = -1 / (omega * y0.im);
        pLatex = `R_{0p} = ${fmtNum(r0p, 4)}\\,\\Omega,\\; L_{0p} = ${fmtNum(pVal, 4)}\\,\\text{H}`;
      }
    }

    matching = {
      z0,
      y0,
      pMax,
      series: { r0: r0s, elementKind: sKind, elementValue: sVal, latex: sLatex },
      parallel: { r0: r0p, elementKind: pKind, elementValue: pVal, latex: pLatex },
    };
  }

  return {
    ok: true,
    terminalA: ports.labelA,
    terminalB: ports.labelB,
    omega,
    eg,
    egTimeLatex: fmtPhasorToTimeLatex(eg, omega, 'V').latex,
    ig,
    igTimeLatex: fmtPhasorToTimeLatex(ig, omega, 'A').latex,
    zg,
    yg,
    symbolicRLatex,
    symbolicZjwLatex,
    symbolicYjwLatex,
    symbolicZsLatex,
    reductionSteps,
    matching,
  };
}

/**
 * Exact symbolic Z_AB(s) and Z_AB(jω) using BigInt Bareiss elimination in Z[s]!
 */
function computeSymbolicTwoPortZs(
  circuit: CircuitData,
  nodeA: number,
  nodeB: number,
  env: RealEnv,
  netlist: Netlist
): { zsLatex: string; zjwLatex: string; yjwLatex: string } | null {
  const numNodes = netlist.nodes.length;
  if (numNodes <= 1 || numNodes > 14) return null;

  // Use nodeB as reference (0V) so Z_AB(s) = V_A(s) directly!
  const nodeMap = new Map<number, number>();
  let idx = 0;
  for (const n of netlist.nodes) {
    if (n.id === nodeB) nodeMap.set(n.id, -1);
    else nodeMap.set(n.id, idx++);
  }
  const nVarsNodes = idx;
  const branchIdx = new Map<string, number>();
  let totalVars = nVarsNodes;

  for (const comp of circuit.components) {
    if (
      comp.kind === 'inductor' ||
      comp.kind === 'ammeter' ||
      (comp.kind === 'switch_spst' && isSpstClosed(comp, 'dc_ac')) ||
      comp.kind === 'switch_spdt'
    ) {
      branchIdx.set(comp.id, totalVars++);
    }
  }

  // Represent matrix with exact BigRat coefficients [c0, c1] for c0 + c1*s
  const rowsNum: Array<Array<{ c0: { n: bigint; d: bigint }; c1: { n: bigint; d: bigint } }>> = Array.from(
    { length: totalVars },
    () =>
      Array.from({ length: totalVars }, () => ({
        c0: { n: 0n, d: 1n },
        c1: { n: 0n, d: 1n },
      }))
  );
  const rhsNum: Array<{ n: bigint; d: bigint }> = Array.from({ length: totalVars }, () => ({ n: 0n, d: 1n }));

  const addEntry = (r: number, col: number, c0Val: number, c1Val: number) => {
    if (r < 0 || col < 0) return;
    const cell = rowsNum[r][col];
    if (c0Val !== 0) {
      const f = floatToBigRat(c0Val, 100_000);
      cell.c0 = { n: cell.c0.n * f.d + f.n * cell.c0.d, d: cell.c0.d * f.d };
    }
    if (c1Val !== 0) {
      const f = floatToBigRat(c1Val, 100_000);
      cell.c1 = { n: cell.c1.n * f.d + f.n * cell.c1.d, d: cell.c1.d * f.d };
    }
  };

  for (const comp of circuit.components) {
    const cn = netlist.compNodes[comp.id] ?? [];
    if (cn.length < 2) continue;
    const n0 = nodeMap.get(cn[0]) ?? -1;
    const n1 = nodeMap.get(cn[1]) ?? -1;

    if (comp.kind === 'resistor') {
      const R = evalSimpleExprToReal(comp.valueExpr, env) ?? 1;
      const G = 1 / R;
      addEntry(n0, n0, G, 0);
      addEntry(n1, n1, G, 0);
      addEntry(n0, n1, -G, 0);
      addEntry(n1, n0, -G, 0);
    } else if (comp.kind === 'capacitor') {
      const Cval = evalSimpleExprToReal(comp.valueExpr, env) ?? 1;
      addEntry(n0, n0, 0, Cval);
      addEntry(n1, n1, 0, Cval);
      addEntry(n0, n1, 0, -Cval);
      addEntry(n1, n0, 0, -Cval);
    } else if (comp.kind === 'inductor') {
      const Lval = evalSimpleExprToReal(comp.valueExpr, env) ?? 1;
      const k = branchIdx.get(comp.id)!;
      addEntry(n0, k, 1, 0);
      addEntry(n1, k, -1, 0);
      addEntry(k, n0, 1, 0);
      addEntry(k, n1, -1, 0);
      addEntry(k, k, 0, -Lval);
    } else if (comp.kind === 'switch_spst' && isSpstClosed(comp, 'dc_ac')) {
      const k = branchIdx.get(comp.id)!;
      addEntry(n0, k, 1, 0);
      addEntry(n1, k, -1, 0);
      addEntry(k, n0, 1, 0);
      addEntry(k, n1, -1, 0);
    } else if (comp.kind === 'switch_spdt') {
      const act = getSpdtActivePin(comp, 'dc_ac');
      const nAct = nodeMap.get(cn[act]) ?? -1;
      const k = branchIdx.get(comp.id)!;
      addEntry(n0, k, 1, 0);
      addEntry(nAct, k, -1, 0);
      addEntry(k, n0, 1, 0);
      addEntry(k, nAct, -1, 0);
    }
  }

  // Test current 1 A injected into nodeA
  const idxA = nodeMap.get(nodeA) ?? -1;
  if (idxA < 0) return null;
  rhsNum[idxA] = { n: 1n, d: 1n };

  // Clear denominators per row into exact IntPoly[][]
  const A: IntPoly[][] = [];
  const B: IntPoly[][] = [];
  for (let r = 0; r < totalVars; r++) {
    let lcm = rhsNum[r].d;
    for (let col = 0; col < totalVars; col++) {
      lcm = bigLcm(lcm, rowsNum[r][col].c0.d);
      lcm = bigLcm(lcm, rowsNum[r][col].c1.d);
    }
    const rowA: IntPoly[] = [];
    for (let col = 0; col < totalVars; col++) {
      const a0 = (rowsNum[r][col].c0.n * lcm) / rowsNum[r][col].c0.d;
      const a1 = (rowsNum[r][col].c1.n * lcm) / rowsNum[r][col].c1.d;
      rowA.push(ipAdd(a0 === 0n ? [] : [a0], a1 === 0n ? [] : [0n, a1]));
    }
    const b0 = (rhsNum[r].n * lcm) / rhsNum[r].d;
    A.push(rowA);
    B.push([b0 === 0n ? [] : [b0]]);
  }

  const res = solveIntPolySystemBareiss(A, B);
  if (!res.ok || !res.solutions) return null;
  const zFrac = res.solutions[idxA][0];
  const nF = ipToFloatPoly(zFrac.num);
  const dF = ipToFloatPoly(zFrac.den);
  const zsLatex = formatRationalLatex(nF, dF, 's');
  const zjwLatex = formatRationalLatex(nF, dF, 'j\\omega');
  const yjwLatex = formatRationalLatex(dF, nF, 'j\\omega');
  return { zsLatex, zjwLatex, yjwLatex };
}

/**
 * Step-by-step series & parallel resistance reduction log for passive resistive circuits (Lista 1!).
 */
function computeSeriesParallelReductionSteps(
  circuit: CircuitData,
  nodeA: number,
  nodeB: number,
  env: RealEnv,
  symbolicR: boolean,
  netlist: Netlist
): string[] {
  // Collapse closed switches/ammeters first via union-find on nodes
  const parent = new Map<number, number>();
  const find = (x: number): number => {
    let cur = x;
    while ((parent.get(cur) ?? cur) !== cur) cur = parent.get(cur)!;
    return cur;
  };
  const unite = (a: number, b: number) => {
    const ra = find(a), rb = find(b);
    if (ra !== rb) parent.set(rb, ra);
  };
  for (const comp of circuit.components) {
    const cn = netlist.compNodes[comp.id] ?? [];
    if (comp.kind === 'ammeter' || (comp.kind === 'switch_spst' && isSpstClosed(comp, 'dc_ac'))) {
      unite(cn[0], cn[1]);
    } else if (comp.kind === 'switch_spdt') {
      unite(cn[0], cn[getSpdtActivePin(comp, 'dc_ac')]);
    }
  }

  interface Edge {
    id: string;
    label: string;
    u: number;
    v: number;
    r: number;
  }

  let edges: Edge[] = [];
  for (const comp of circuit.components) {
    if (comp.kind !== 'resistor') continue;
    const cn = netlist.compNodes[comp.id] ?? [];
    const u = find(cn[0]);
    const v = find(cn[1]);
    if (u === v) continue; // shorted resistor
    const rVal = evalSimpleExprToReal(comp.valueExpr, env) ?? 1;
    edges.push({ id: comp.id, label: comp.label || 'R', u, v, r: rVal });
  }

  const pA = find(nodeA);
  const pB = find(nodeB);
  const steps: string[] = [];
  let eqCounter = 1;

  const fmtR = (val: number): string => {
    if (symbolicR) {
      const f = snapFraction(val, 100, 1e-7);
      if (f) {
        if (f.q === 1) return f.p === 1 ? 'R' : `${f.p}R`;
        return `\\frac{${f.p}}{${f.q}}R`;
      }
      return `${fmtNum(val, 4)}R`;
    }
    return `${fmtNum(val, 4)}\\,\\Omega`;
  };

  for (let guard = 0; guard < 40; guard++) {
    let changed = false;

    // 1. Remove dangling degree-1 non-terminal nodes (open branches)
    const degMap = new Map<number, Edge[]>();
    for (const e of edges) {
      degMap.set(e.u, [...(degMap.get(e.u) ?? []), e]);
      degMap.set(e.v, [...(degMap.get(e.v) ?? []), e]);
    }
    for (const [node, inc] of degMap.entries()) {
      if (node !== pA && node !== pB && inc.length === 1) {
        edges = edges.filter((e) => e.id !== inc[0].id);
        steps.push(`\\text{Gałąź otwarta } ${inc[0].label} \\text{ nie przewodzi prądu (pominięto)}`);
        changed = true;
        break;
      }
    }
    if (changed) continue;

    // 2. Parallel pair (same endpoints {u, v})
    for (let i = 0; i < edges.length && !changed; i++) {
      for (let j = i + 1; j < edges.length; j++) {
        const e1 = edges[i], e2 = edges[j];
        if ((e1.u === e2.u && e1.v === e2.v) || (e1.u === e2.v && e1.v === e2.u)) {
          const rNew = (e1.r * e2.r) / (e1.r + e2.r);
          const lbl = `R_{z${eqCounter++}}`;
          steps.push(
            `${lbl} = ${e1.label} \\parallel ${e2.label} = ${fmtR(e1.r)} \\parallel ${fmtR(e2.r)} = ${fmtR(rNew)}`
          );
          edges = edges.filter((_, idx) => idx !== i && idx !== j);
          edges.push({ id: lbl, label: lbl, u: e1.u, v: e1.v, r: rNew });
          changed = true;
          break;
        }
      }
    }
    if (changed) continue;

    // 3. Series pair (internal degree-2 node != pA, pB)
    for (const [node, inc] of degMap.entries()) {
      if (node !== pA && node !== pB && inc.length === 2) {
        const [e1, e2] = inc;
        const other1 = e1.u === node ? e1.v : e1.u;
        const other2 = e2.u === node ? e2.v : e2.u;
        const rNew = e1.r + e2.r;
        const lbl = `R_{z${eqCounter++}}`;
        steps.push(`${lbl} = ${e1.label} + ${e2.label} = ${fmtR(e1.r)} + ${fmtR(e2.r)} = ${fmtR(rNew)}`);
        edges = edges.filter((e) => e.id !== e1.id && e.id !== e2.id);
        if (other1 !== other2) {
          edges.push({ id: lbl, label: lbl, u: other1, v: other2, r: rNew });
        }
        changed = true;
        break;
      }
    }
    if (!changed) break;
  }

  if (edges.length > 1) {
    steps.push(
      `\\text{Pozostała struktura mostkowa (nieredukowalna szeregowo-równolegle) — wyznaczono dokładnie metodą węzłową (lub } \\Delta\\text{--Y).}`
    );
  }

  return steps;
}

export { ipScale };
