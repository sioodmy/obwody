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
  cIsZero,
  cIsReal,
  fmtNum,
  fmtComplexRectLatex,
  fmtComplexPolarLatex,
  solveComplexLinearSystem,
} from '../complex';
import { evalSimpleExprToReal } from '../math/evaluator';
import { identToLatex } from '../math/latex';
import type { RealEnv } from '../math/laplace';
import { buildNetlist, isSpstClosed, getSpdtActivePin, type Netlist } from './netlist';
import { solveCircuitAtOmega, evaluateSourceSpec } from './mna';
import type { MethodsResult } from '../../types/analysis';

/**
 * Generate textbook step-by-step MNW (Metoda Napięć Węzłowych),
 * MPO (Metoda Prądów Oczkowych), and Superposition analyses for any DC or AC circuit!
 */
export function analyzeCircuitMethods(
  circuit: CircuitData,
  env: RealEnv = {},
  netlistOverride?: Netlist
): MethodsResult {
  const netlist = netlistOverride ?? buildNetlist(circuit, 'dc_ac');
  const defaultOmega = evalSimpleExprToReal(circuit.defaultOmegaExpr, env) ?? 1;

  // Determine primary frequency
  let omega = 0;
  for (const comp of circuit.components) {
    if ((comp.kind === 'voltage_source' || comp.kind === 'current_source') && comp.source) {
      const p = evaluateSourceSpec(comp.source, defaultOmega, env);
      if (!cIsZero(p.phasor) && p.omega > 0) {
        omega = p.omega;
        break;
      }
    }
  }
  const isAC = omega > 1e-10;

  const baseSol = solveCircuitAtOmega(circuit, { omega, phase: 'dc_ac', netlist, env });
  if (!baseSol.ok) {
    return {
      ok: false,
      error: baseSol.error,
      omega,
      isAC,
      mnw: { refNode: '0', unknowns: [], equationsLatex: [], matrixLatex: '', solutionsLatex: [] },
      mpo: { meshes: [], equationsLatex: [], branchMappingLatex: [], notes: [] },
      superposition: { sources: [], totals: {} },
    };
  }

  const fmtVal = (z: Complex): string =>
    !isAC && cIsReal(z, 1e-8) ? fmtNum(z.re, 4) : `(${fmtComplexRectLatex(z)})`;

  /* ==========================================================================
   * 1. MNW — Metoda Napięć Węzłowych (Nodal Analysis)
   * ======================================================================== */
  const refNodeName = netlist.nodes[0]?.name ?? '0';
  const nonGndNodes = netlist.nodes.filter((n) => !n.isGround);

  // Merge closed switches & ammeters into effective electrical nodes for textbook MNW readability
  const mnwEquations: string[] = [];
  const mnwUnknowns: string[] = [];
  const mnwSolutions: string[] = [];

  // Identify ideal voltage sources (need branch current or direct potential constraint V_a - V_b = E)
  const vSources = circuit.components.filter((comp) => comp.kind === 'voltage_source');
  const vSourceVarName = new Map<string, string>();
  for (const vs of vSources) {
    vSourceVarName.set(vs.id, `I_{${vs.label}}`);
  }

  for (const n of nonGndNodes) {
    mnwUnknowns.push(identToLatex(n.name));
    const pot = baseSol.nodePotentials[n.id];
    const potTex = isAC
      ? `${fmtComplexRectLatex(pot)}\\,\\text{V} = ${fmtComplexPolarLatex(pot, 'deg')}\\,\\text{V}`
      : `${fmtNum(pot.re, 4)}\\,\\text{V}`;
    mnwSolutions.push(`${identToLatex(n.name)} = ${potTex}`);
  }

  // Build textbook KCL equation at each non-ground node
  const passiveAdmittance = (comp: CircuitComponent): { sym: string; val: Complex } | null => {
    const rawVal = evalSimpleExprToReal(comp.valueExpr, env) ?? 1;
    if (comp.kind === 'resistor') {
      const sym = isAC ? `\\frac{1}{${identToLatex(comp.label)}}` : `G_{${comp.label.replace(/^R/i, '') || comp.label}}`;
      return { sym, val: c(1 / rawVal, 0) };
    }
    if (comp.kind === 'capacitor') {
      if (!isAC) return null;
      return { sym: `j\\omega ${identToLatex(comp.label)}`, val: c(0, omega * rawVal) };
    }
    if (comp.kind === 'inductor') {
      if (!isAC) return null;
      return { sym: `\\frac{1}{j\\omega ${identToLatex(comp.label)}}`, val: c(0, -1 / (omega * rawVal)) };
    }
    return null;
  };

  // Group conductance/admittance terms per node
  const nCount = nonGndNodes.length;
  const Ymat: Complex[][] = Array.from({ length: nCount }, () => new Array<Complex>(nCount).fill(C_ZERO));
  const Ivec: Complex[] = new Array<Complex>(nCount).fill(C_ZERO);

  for (const node of nonGndNodes) {
    const rowIdx = node.id - 1;
    const selfSyms: string[] = [];
    const mutualSyms = new Map<number, string[]>();
    const rhsTerms: string[] = [];
    const extraLhsTerms: string[] = [];

    for (const comp of circuit.components) {
      const cn = netlist.compNodes[comp.id] ?? [];
      if (cn.length < 2) continue;
      const n0 = cn[0], n1 = cn[1];
      if (n0 !== node.id && n1 !== node.id) continue;
      const other = n0 === node.id ? n1 : n0;

      const yInfo = passiveAdmittance(comp);
      if (yInfo) {
        selfSyms.push(yInfo.sym);
        Ymat[rowIdx][rowIdx] = cAdd(Ymat[rowIdx][rowIdx], yInfo.val);
        if (other !== 0) {
          const list = mutualSyms.get(other) ?? [];
          list.push(yInfo.sym);
          mutualSyms.set(other, list);
          Ymat[rowIdx][other - 1] = cSub(Ymat[rowIdx][other - 1], yInfo.val);
        }
        continue;
      }

      if (comp.kind === 'current_source' && comp.source) {
        const parsed = evaluateSourceSpec(comp.source, defaultOmega, env);
        // Arrow n0 -> n1: enters n1 (+ on RHS), leaves n0 (- on RHS)
        const enters = n1 === node.id;
        rhsTerms.push(`${enters ? '+' : '-'}${identToLatex(comp.label)}`);
        Ivec[rowIdx] = enters ? cAdd(Ivec[rowIdx], parsed.phasor) : cSub(Ivec[rowIdx], parsed.phasor);
      } else if (comp.kind === 'voltage_source') {
        const isPos = n1 === node.id;
        extraLhsTerms.push(`${isPos ? '-' : '+'}I_{${comp.label}}`);
      } else if (comp.kind === 'inductor' && !isAC) {
        const leaves = n0 === node.id;
        extraLhsTerms.push(`${leaves ? '+' : '-'}I_{${comp.label}}`);
      }
    }

    const lhsParts: string[] = [];
    if (selfSyms.length > 0) {
      const sumStr = selfSyms.length > 1 ? `\\left(${selfSyms.join(' + ')}\\right)` : selfSyms[0];
      lhsParts.push(`${sumStr}${identToLatex(node.name)}`);
    }
    for (const [otherId, syms] of mutualSyms.entries()) {
      const otherName = netlist.nodes[otherId]?.name ?? `V_${otherId}`;
      const sumStr = syms.length > 1 ? `\\left(${syms.join(' + ')}\\right)` : syms[0];
      lhsParts.push(`- ${sumStr}${identToLatex(otherName)}`);
    }
    for (const ex of extraLhsTerms) lhsParts.push(ex);

    const lhs = lhsParts.join(' ').replace(/^\+\s*/, '') || '0';
    const rhs = rhsTerms.join(' ').replace(/^\+\s*/, '') || '0';
    mnwEquations.push(`\\text{Węzeł } ${identToLatex(node.name)}:\\quad ${lhs} = ${rhs}`);
  }

  // Voltage source constraint equations
  for (const vs of vSources) {
    const cn = netlist.compNodes[vs.id] ?? [];
    const nNeg = cn[0], nPos = cn[1];
    const negTex = nNeg === 0 ? '' : identToLatex(netlist.nodes[nNeg].name);
    const posTex = nPos === 0 ? '' : identToLatex(netlist.nodes[nPos].name);
    const parsed = evaluateSourceSpec(vs.source!, defaultOmega, env);
    let lhs = '';
    if (posTex && negTex) lhs = `${posTex} - ${negTex}`;
    else if (posTex) lhs = posTex;
    else if (negTex) lhs = `-${negTex}`;
    else lhs = '0';
    mnwEquations.push(`\\text{Źródło } ${identToLatex(vs.label)}:\\quad ${lhs} = ${identToLatex(vs.label)} = ${fmtVal(parsed.phasor)}`);
  }

  // Format numeric Y matrix when no ideal voltage sources complicate it
  let matrixLatex = '';
  if (vSources.length === 0 && nCount > 0 && nCount <= 6) {
    const yRows = Ymat.map((row) => row.map((v) => fmtVal(v)).join(' & ')).join(' \\\\ ');
    const vCol = nonGndNodes.map((n) => identToLatex(n.name)).join(' \\\\ ');
    const iCol = Ivec.map((v) => fmtVal(v)).join(' \\\\ ');
    matrixLatex = `\\begin{bmatrix} ${yRows} \\end{bmatrix} \\begin{bmatrix} ${vCol} \\end{bmatrix} = \\begin{bmatrix} ${iCol} \\end{bmatrix}`;
  }

  /* ==========================================================================
   * 2. MPO — Metoda Prądów Oczkowych (Fundamental Cycle Basis / Mesh Analysis)
   * ======================================================================== */
  const mpo = buildMeshAnalysis(circuit, netlist, baseSol, omega, isAC, defaultOmega, env);

  /* ==========================================================================
   * 3. Superpozycja (Superposition Principle)
   * ======================================================================== */
  const indepSources = circuit.components.filter(
    (comp) => (comp.kind === 'voltage_source' || comp.kind === 'current_source') && comp.source
  );
  const superSources: MethodsResult['superposition']['sources'] = [];
  const totalBranchI = new Map<string, Complex>();
  const totalBranchU = new Map<string, Complex>();

  for (const src of indepSources) {
    const parsed = evaluateSourceSpec(src.source!, defaultOmega, env);
    const subSol = solveCircuitAtOmega(circuit, {
      omega: parsed.omega,
      phase: 'dc_ac',
      netlist,
      env,
      onlySourceId: src.id,
    });
    if (!subSol.ok) continue;

    const branchCurrents: Record<string, { label: string; value: Complex; latex: string }> = {};
    const branchVoltages: Record<string, { label: string; value: Complex; latex: string }> = {};

    for (const comp of circuit.components) {
      if (!['resistor', 'inductor', 'capacitor'].includes(comp.kind)) continue;
      const iv = subSol.branchCurrents[comp.id] ?? C_ZERO;
      const uv = subSol.branchVoltages[comp.id] ?? C_ZERO;
      const isSubAc = parsed.omega > 1e-10;
      branchCurrents[comp.id] = {
        label: comp.label,
        value: iv,
        latex: isSubAc ? fmtComplexRectLatex(iv) : fmtNum(iv.re, 4),
      };
      branchVoltages[comp.id] = {
        label: comp.label,
        value: uv,
        latex: isSubAc ? fmtComplexRectLatex(uv) : fmtNum(uv.re, 4),
      };
      if (Math.abs(parsed.omega - omega) < 1e-6) {
        totalBranchI.set(comp.id, cAdd(totalBranchI.get(comp.id) ?? C_ZERO, iv));
        totalBranchU.set(comp.id, cAdd(totalBranchU.get(comp.id) ?? C_ZERO, uv));
      }
    }

    superSources.push({
      sourceId: src.id,
      sourceLabel: src.label,
      omega: parsed.omega,
      branchCurrents,
      branchVoltages,
    });
  }

  const totals: MethodsResult['superposition']['totals'] = {};
  for (const comp of circuit.components) {
    if (!['resistor', 'inductor', 'capacitor'].includes(comp.kind)) continue;
    const sumI = totalBranchI.get(comp.id) ?? baseSol.branchCurrents[comp.id] ?? C_ZERO;
    const sumU = totalBranchU.get(comp.id) ?? baseSol.branchVoltages[comp.id] ?? C_ZERO;
    totals[comp.id] = {
      label: comp.label,
      currentLatex: isAC ? `${fmtComplexRectLatex(sumI)}\\,\\text{A}` : `${fmtNum(sumI.re, 4)}\\,\\text{A}`,
      voltageLatex: isAC ? `${fmtComplexRectLatex(sumU)}\\,\\text{V}` : `${fmtNum(sumU.re, 4)}\\,\\text{V}`,
    };
  }

  return {
    ok: true,
    omega,
    isAC,
    mnw: {
      refNode: refNodeName,
      unknowns: mnwUnknowns,
      equationsLatex: mnwEquations,
      matrixLatex,
      solutionsLatex: mnwSolutions,
    },
    mpo,
    superposition: {
      sources: superSources,
      totals,
    },
  };
}

interface GraphEdge {
  edgeIdx: number;
  comp: CircuitComponent;
  u: number; // pin 0 node
  v: number; // pin 1 node
  isCurrentSource: boolean;
  isVoltageSource: boolean;
  impedance: Complex;
  symZ: string;
  emf: Complex; // V(v) - V(u) for voltage source
}

function buildMeshAnalysis(
  circuit: CircuitData,
  netlist: ReturnType<typeof buildNetlist>,
  baseSol: ReturnType<typeof solveCircuitAtOmega>,
  omega: number,
  isAC: boolean,
  defaultOmega: number,
  env: RealEnv
): MethodsResult['mpo'] {
  const edges: GraphEdge[] = [];

  for (const comp of circuit.components) {
    const cn = netlist.compNodes[comp.id] ?? [];
    if (comp.kind === 'ground' || comp.kind === 'terminal' || comp.kind === 'voltmeter') continue;
    if (comp.kind === 'switch_spst' && !isSpstClosed(comp, 'dc_ac')) continue;
    if (comp.kind === 'capacitor' && !isAC) continue; // open at DC

    const u = cn[0];
    const v = comp.kind === 'switch_spdt' ? cn[getSpdtActivePin(comp, 'dc_ac')] : cn[1];
    if (u === undefined || v === undefined || u === v) continue;

    const rawVal = evalSimpleExprToReal(comp.valueExpr, env) ?? 1;
    let impedance = C_ZERO;
    let symZ = '';
    let emf = C_ZERO;
    let isCurrentSource = false;
    let isVoltageSource = false;

    if (comp.kind === 'resistor') {
      impedance = c(rawVal, 0);
      symZ = identToLatex(comp.label);
    } else if (comp.kind === 'inductor') {
      impedance = c(0, omega * rawVal);
      symZ = isAC ? `j\\omega ${identToLatex(comp.label)}` : '0';
    } else if (comp.kind === 'capacitor') {
      impedance = c(0, -1 / (omega * rawVal));
      symZ = `\\frac{1}{j\\omega ${identToLatex(comp.label)}}`;
    } else if (comp.kind === 'voltage_source' && comp.source) {
      isVoltageSource = true;
      emf = evaluateSourceSpec(comp.source, defaultOmega, env).phasor;
    } else if (comp.kind === 'current_source') {
      isCurrentSource = true;
    }

    edges.push({
      edgeIdx: edges.length,
      comp,
      u,
      v,
      isCurrentSource,
      isVoltageSource,
      impedance,
      symZ,
      emf,
    });
  }

  // Build spanning tree preferring voltage sources & low-impedance branches,
  // and keeping CURRENT SOURCES in the CO-TREE so each current source belongs to exactly one mesh!
  const treePriority = (e: GraphEdge): number => {
    if (e.isCurrentSource) return 100; // keep in co-tree!
    if (e.isVoltageSource) return 1;
    return 10;
  };
  const sortedEdges = [...edges].sort((a, b) => treePriority(a) - treePriority(b));

  const parent = new Map<number, number>();
  const find = (x: number): number => {
    let cur = x;
    while ((parent.get(cur) ?? cur) !== cur) cur = parent.get(cur)!;
    return cur;
  };

  const treeEdges: GraphEdge[] = [];
  const cotreeEdges: GraphEdge[] = [];
  for (const e of sortedEdges) {
    const ru = find(e.u), rv = find(e.v);
    if (ru !== rv) {
      parent.set(rv, ru);
      treeEdges.push(e);
    } else {
      cotreeEdges.push(e);
    }
  }

  // Build tree adjacency
  const treeAdj = new Map<number, Array<{ to: number; edge: GraphEdge; dir: 1 | -1 }>>();
  for (const e of treeEdges) {
    treeAdj.set(e.u, [...(treeAdj.get(e.u) ?? []), { to: e.v, edge: e, dir: 1 }]);
    treeAdj.set(e.v, [...(treeAdj.get(e.v) ?? []), { to: e.u, edge: e, dir: -1 }]);
  }

  // For each co-tree chord, find unique path in tree between its endpoints -> fundamental cycle!
  interface MeshCycle {
    id: string;
    name: string;
    steps: Array<{ edge: GraphEdge; dir: 1 | -1 }>; // dir=+1 means loop traverses u -> v
    knownCurrentSource?: GraphEdge;
    knownCurrentDir?: 1 | -1;
    orientation: 'cw' | 'ccw';
  }

  const cycles: MeshCycle[] = [];
  const notes: string[] = [];

  for (let ci = 0; ci < cotreeEdges.length; ci++) {
    const chord = cotreeEdges[ci];
    // BFS in tree from chord.v to chord.u
    const prev = new Map<number, { from: number; edge: GraphEdge; dir: 1 | -1 }>();
    const queue = [chord.v];
    const seen = new Set<number>([chord.v]);
    while (queue.length > 0 && !seen.has(chord.u)) {
      const cur = queue.shift()!;
      for (const nxt of treeAdj.get(cur) ?? []) {
        if (!seen.has(nxt.to)) {
          seen.add(nxt.to);
          prev.set(nxt.to, { from: cur, edge: nxt.edge, dir: nxt.dir });
          queue.push(nxt.to);
        }
      }
    }
    if (!seen.has(chord.u)) continue;

    // Reconstruct cycle: chord (u -> v) followed by tree path (v -> ... -> u)
    const pathBack: Array<{ edge: GraphEdge; dir: 1 | -1 }> = [];
    let cur = chord.u;
    while (cur !== chord.v) {
      const p = prev.get(cur)!;
      pathBack.push({ edge: p.edge, dir: p.dir });
      cur = p.from;
    }
    pathBack.reverse();
    let steps: Array<{ edge: GraphEdge; dir: 1 | -1 }> = [{ edge: chord, dir: 1 }, ...pathBack];

    // Check geometric orientation via shoelace area on component centers -> orient clockwise (positive in screen y-down)
    let area2 = 0;
    for (let i = 0; i < steps.length; i++) {
      const a = steps[i].edge.comp;
      const b = steps[(i + 1) % steps.length].edge.comp;
      area2 += a.x * b.y - b.x * a.y;
    }
    let orientation: 'cw' | 'ccw' = area2 >= 0 ? 'cw' : 'ccw';
    if (area2 < 0 && !chord.isCurrentSource) {
      steps = steps.reverse().map((s) => ({ edge: s.edge, dir: (s.dir === 1 ? -1 : 1) as 1 | -1 }));
      orientation = 'cw';
    }

    const cycle: MeshCycle = {
      id: `m${ci + 1}`,
      name: `I_{m${ci + 1}}`,
      steps,
      orientation,
    };

    if (chord.isCurrentSource) {
      cycle.knownCurrentSource = chord;
      cycle.knownCurrentDir = steps.find((s) => s.edge.edgeIdx === chord.edgeIdx)?.dir ?? 1;
      notes.push(
        `Źródło prądowe ${chord.comp.label} umieszczono w dopełnieniu drzewa (tylko jedno oczko ${cycle.name}), więc ${cycle.name} = ${cycle.knownCurrentDir === 1 ? '' : '-'}${chord.comp.label}.`
      );
    }

    cycles.push(cycle);
  }

  // Compute mesh impedance matrix Z_m and EMF vector E_m, and extract exact mesh currents from baseSol via chord branch currents!
  const numMeshes = cycles.length;
  const Zmat: Complex[][] = Array.from({ length: numMeshes }, () => new Array<Complex>(numMeshes).fill(C_ZERO));
  const Evec: Complex[] = new Array<Complex>(numMeshes).fill(C_ZERO);
  const equationsLatex: string[] = [];

  // Map edgeIdx -> list of (meshIdx, dir)
  const edgeMeshes = new Map<number, Array<{ meshIdx: number; dir: 1 | -1 }>>();
  cycles.forEach((cy, mi) => {
    for (const s of cy.steps) {
      edgeMeshes.set(s.edge.edgeIdx, [...(edgeMeshes.get(s.edge.edgeIdx) ?? []), { meshIdx: mi, dir: s.dir }]);
    }
  });

  // Compute exact mesh currents from chord currents in baseSol (since each chord belongs to ONLY its own cycle!)
  const meshCurrents: Complex[] = cycles.map((cy) => {
    const chordStep = cy.steps[0];
    const brI = baseSol.branchCurrents[chordStep.edge.comp.id] ?? C_ZERO;
    return chordStep.dir === 1 ? brI : cNeg(brI);
  });

  for (let i = 0; i < numMeshes; i++) {
    const cy = cycles[i];
    if (cy.knownCurrentSource) {
      const Jval = evaluateSourceSpec(cy.knownCurrentSource.comp.source!, defaultOmega, env).phasor;
      const sign = cy.knownCurrentDir === 1 ? '' : '-';
      equationsLatex.push(
        `${cy.name} = ${sign}${identToLatex(cy.knownCurrentSource.comp.label)} = ${sign}${isAC ? fmtComplexRectLatex(Jval) : fmtNum(Jval.re, 4)}\\,\\text{A}`
      );
      continue;
    }

    const selfSyms: string[] = [];
    const mutualSyms = new Map<number, { sign: 1 | -1; syms: string[] }>();
    const emfSyms: string[] = [];

    for (const step of cy.steps) {
      const e = step.edge;
      if (e.symZ && e.symZ !== '0') {
        selfSyms.push(e.symZ);
        Zmat[i][i] = cAdd(Zmat[i][i], e.impedance);

        // Shared with other meshes?
        for (const other of edgeMeshes.get(e.edgeIdx) ?? []) {
          if (other.meshIdx === i) continue;
          const relSign = (step.dir * other.dir) as 1 | -1;
          const zAdd = relSign === 1 ? e.impedance : cNeg(e.impedance);
          Zmat[i][other.meshIdx] = cAdd(Zmat[i][other.meshIdx], zAdd);
          const rec = mutualSyms.get(other.meshIdx) ?? { sign: relSign, syms: [] };
          rec.syms.push(relSign === rec.sign ? e.symZ : `-${e.symZ}`);
          mutualSyms.set(other.meshIdx, rec);
        }
      }
      if (e.isVoltageSource) {
        // Source arrow u -> v: if loop traverses u -> v (dir=+1), EMF aids loop (+E on RHS)!
        const sign = step.dir === 1 ? '+' : '-';
        emfSyms.push(`${sign}${identToLatex(e.comp.label)}`);
        Evec[i] = step.dir === 1 ? cAdd(Evec[i], e.emf) : cSub(Evec[i], e.emf);
      }
    }

    // Add mutual inductance M terms between coupled inductors in MPO!
    if (isAC) {
      for (const coup of circuit.couplings) {
        const s1Step = cy.steps.find((st) => st.edge.comp.id === coup.l1Id);
        const s2Step = cy.steps.find((st) => st.edge.comp.id === coup.l2Id);
        const mVal = evalSimpleExprToReal(coup.mExpr, env) ?? 0;
        const dotSign1 = coup.dot1 === 0 ? 1 : -1;
        const dotSign2 = coup.dot2 === 0 ? 1 : -1;
        // Self-mesh coupling if both L1 and L2 are in mesh i
        if (s1Step && s2Step) {
          const sign = s1Step.dir * dotSign1 * s2Step.dir * dotSign2;
          selfSyms.push(`${sign > 0 ? '+' : '-'}2j\\omega ${identToLatex(coup.label || 'M')}`);
          Zmat[i][i] = cAdd(Zmat[i][i], c(0, 2 * sign * omega * mVal));
        }
      }
    }

    const lhsParts: string[] = [];
    if (selfSyms.length > 0) {
      const inner = selfSyms.join(' + ').replace(/\+ -/g, '- ');
      lhsParts.push(`${selfSyms.length > 1 ? `\\left(${inner}\\right)` : inner}${cy.name}`);
    }
    for (const [j, info] of mutualSyms.entries()) {
      const inner = info.syms.join(' + ').replace(/\+ -/g, '- ');
      const op = info.sign === 1 ? '+' : '-';
      lhsParts.push(`${op} ${info.syms.length > 1 ? `\\left(${inner}\\right)` : inner}${cycles[j].name}`);
    }

    const lhs = lhsParts.join(' ') || '0';
    const rhs = emfSyms.join(' ').replace(/^\+\s*/, '') || '0';
    equationsLatex.push(`${lhs} = ${rhs}`);
  }

  // Branch current mapping from mesh currents
  const branchMappingLatex: string[] = [];
  for (const e of edges) {
    if (!['resistor', 'inductor', 'capacitor'].includes(e.comp.kind)) continue;
    const contributors = edgeMeshes.get(e.edgeIdx) ?? [];
    if (contributors.length === 0) continue;
    const expr = contributors
      .map((cItem, idx) => {
        const nm = cycles[cItem.meshIdx].name;
        if (idx === 0) return cItem.dir === 1 ? nm : `-${nm}`;
        return cItem.dir === 1 ? `+ ${nm}` : `- ${nm}`;
      })
      .join(' ');
    const brI = baseSol.branchCurrents[e.comp.id] ?? C_ZERO;
    const valTex = isAC ? `${fmtComplexRectLatex(brI)}\\,\\text{A}` : `${fmtNum(brI.re, 4)}\\,\\text{A}`;
    branchMappingLatex.push(`I_{${e.comp.label}} = ${expr} = ${valTex}`);
  }

  return {
    meshes: cycles.map((cy, idx) => ({
      id: cy.id,
      name: cy.name,
      orientation: cy.orientation,
      componentIds: cy.steps.map((s) => s.edge.comp.id),
      nodeIds: Array.from(new Set(cy.steps.flatMap((s) => [s.edge.u, s.edge.v]))),
      current: meshCurrents[idx],
      currentLatex: isAC
        ? `${fmtComplexRectLatex(meshCurrents[idx])}\\,\\text{A} = ${fmtComplexPolarLatex(meshCurrents[idx], 'deg')}\\,\\text{A}`
        : `${fmtNum(meshCurrents[idx].re, 4)}\\,\\text{A}`,
    })),
    equationsLatex,
    branchMappingLatex,
    notes,
  };
}

export { solveComplexLinearSystem };
