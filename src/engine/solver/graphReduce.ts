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
  cConj,
  cIsZero,
  cIsReal,
  fmtNum,
  fmtComplexRectLatex,
  fmtComplexPolarLatex,
  snapFraction,
} from '../complex';
import { evalSimpleExprToReal } from '../math/evaluator';
import { identToLatex } from '../math/latex';
import type { RealEnv } from '../math/laplace';
import { buildNetlist, isSpstClosed, getSpdtActivePin, type Netlist } from '../circuit/netlist';
import { evaluateSourceSpec } from '../circuit/mna';
import type {
  StepDiagram,
  StepDiagramBranch,
  StepDiagramNode,
  StepBranchKind,
} from './types';

/* ============================================================================
 * Photomath-style Exact Arithmetic Formatting Helpers
 * ========================================================================== */

export function fmtZ(z: Complex, isAC: boolean, unit = '\\Omega'): string {
  const core = !isAC && cIsReal(z, 1e-8) ? fmtNum(z.re, 4) : fmtComplexRectLatex(z, true);
  return unit ? `${core}\\,${unit}` : core;
}

export function fmtZPlain(z: Complex, isAC: boolean, unit = 'Ω'): string {
  const re = Math.abs(z.re) < 1e-9 ? 0 : z.re;
  const im = Math.abs(z.im) < 1e-9 ? 0 : z.im;
  const f = (v: number) => {
    const r = Math.round(v);
    if (Math.abs(v - r) < 1e-7 * Math.max(1, Math.abs(v))) return String(r);
    return Number(v.toPrecision(3)).toString().replace('.', ',');
  };
  let body = '';
  if (!isAC || im === 0) {
    body = f(re);
  } else if (re === 0) {
    body = `${im < 0 ? '−' : ''}j${Math.abs(im - Math.sign(im)) < 1e-8 ? '' : f(Math.abs(im))}`;
  } else {
    const imPart = Math.abs(Math.abs(im) - 1) < 1e-8 ? 'j' : `j${f(Math.abs(im))}`;
    body = `${f(re)} ${im < 0 ? '−' : '+'} ${imPart}`;
  }
  return unit ? `${body} ${unit}` : body;
}

export function wrapIfSum(s: string): string {
  // Wrap in parentheses if it contains top-level + or - (after pos 0)
  const trimmed = s.trim();
  if (/[+-]/.test(trimmed.slice(1))) return `(${trimmed})`;
  return trimmed;
}

/**
 * Show Photomath-style complex division rationalization: (a+jb)/(c+jd) = ...
 */
export function formatComplexDivDetails(
  lhsLatex: string,
  num: Complex,
  den: Complex,
  isAC: boolean,
  unit = ''
): string[] {
  const res = cDiv(num, den);
  const u = unit ? `\\,${unit}` : '';
  if (!isAC || (cIsReal(num, 1e-8) && cIsReal(den, 1e-8))) {
    return [`${lhsLatex} = \\frac{${fmtNum(num.re, 4)}}{${fmtNum(den.re, 4)}} = ${fmtNum(res.re, 4)}${u}`];
  }
  const numTex = fmtComplexRectLatex(num, true);
  const denTex = fmtComplexRectLatex(den, true);
  const resTex = fmtComplexRectLatex(res, true);

  // Pure imaginary denominator: multiply by j / j or -j / -j
  if (Math.abs(den.re) < 1e-9 && Math.abs(den.im) > 1e-9) {
    const numTimesMinusJ = cMul(num, c(0, -1));
    return [
      `${lhsLatex} = \\frac{${numTex}}{${denTex}} = \\frac{${wrapIfSum(numTex)} \\cdot (-j)}{${wrapIfSum(denTex)} \\cdot (-j)} = \\frac{${fmtComplexRectLatex(numTimesMinusJ, true)}}{${fmtNum(den.im, 4)}} = ${resTex}${u}`,
    ];
  }
  // Pure real denominator
  if (Math.abs(den.im) < 1e-9) {
    return [`${lhsLatex} = \\frac{${numTex}}{${fmtNum(den.re, 4)}} = ${resTex}${u}`];
  }
  // General complex denominator: conjugate rationalization
  const conj = cConj(den);
  const conjTex = fmtComplexRectLatex(conj, true);
  const topProd = cMul(num, conj);
  const botReal = den.re * den.re + den.im * den.im;
  return [
    `${lhsLatex} = \\frac{${numTex}}{${denTex}} = \\frac{${wrapIfSum(numTex)}${wrapIfSum(conjTex)}}{${wrapIfSum(denTex)}${wrapIfSum(conjTex)}} = \\frac{${fmtComplexRectLatex(topProd, true)}}{${fmtNum(botReal, 4)}} = ${resTex}${u}`,
  ];
}

export function formatParallelDetails(
  resLabel: string,
  aLabel: string,
  bLabel: string,
  za: Complex,
  zb: Complex,
  isAC: boolean
): string[] {
  const prod = cMul(za, zb);
  const sum = cAdd(za, zb);
  const res = cDiv(prod, sum);
  const zaT = fmtZ(za, isAC, '');
  const zbT = fmtZ(zb, isAC, '');
  const lines: string[] = [
    `${resLabel} = \\frac{${aLabel} \\cdot ${bLabel}}{${aLabel} + ${bLabel}} = \\frac{${wrapIfSum(zaT)} \\cdot ${wrapIfSum(zbT)}}{${zaT} + ${wrapIfSum(zbT)}} = \\frac{${fmtZ(prod, isAC, '')}}{${fmtZ(sum, isAC, '')}}`,
  ];
  if (isAC && !cIsReal(sum, 1e-8)) {
    lines.push(...formatComplexDivDetails(resLabel, prod, sum, true, '\\Omega'));
  } else {
    lines.push(`${resLabel} = ${fmtZ(res, isAC)}`);
  }
  return lines;
}

export function formatComplexMulDetails(
  lhsLatex: string,
  aLabel: string,
  bLabel: string,
  a: Complex,
  b: Complex,
  isAC: boolean,
  unit = ''
): string[] {
  const prod = cMul(a, b);
  const u = unit ? `\\,${unit}` : '';
  const aT = fmtZ(a, isAC, '');
  const bT = fmtZ(b, isAC, '');
  if (!isAC || (cIsReal(a, 1e-8) && cIsReal(b, 1e-8))) {
    return [`${lhsLatex} = ${aLabel} \\cdot ${bLabel} = ${aT} \\cdot ${bT} = ${fmtNum(prod.re, 4)}${u}`];
  }
  return [
    `${lhsLatex} = ${aLabel} \\cdot ${bLabel} = ${wrapIfSum(aT)} \\cdot ${wrapIfSum(bT)} = ${fmtComplexRectLatex(prod, true)}${u}`,
  ];
}

export function fmtComplexSignedTerm(z: Complex, isAC: boolean, sym: string, first: boolean): string {
  if (cIsZero(z, 1e-10)) return '';
  if (!isAC && cIsReal(z, 1e-8)) {
    const v = z.re;
    const absV = Math.abs(v);
    const coeff = Math.abs(absV - 1) < 1e-8 ? '' : fmtNum(absV, 4);
    if (first) return v < 0 ? `-${coeff}${sym}` : `${coeff}${sym}`;
    return v < 0 ? `- ${coeff}${sym}` : `+ ${coeff}${sym}`;
  }
  const neg = cNeg(z);
  const isPureNeg = (z.re <= 1e-9 && z.im <= 1e-9) && !(Math.abs(z.re) < 1e-9 && Math.abs(z.im) < 1e-9);
  if (isPureNeg) {
    const body = wrapIfSum(fmtComplexRectLatex(neg, true));
    return first ? `-${body}${sym}` : `- ${body}${sym}`;
  }
  const body = wrapIfSum(fmtComplexRectLatex(z, true));
  return first ? `${body}${sym}` : `+ ${body}${sym}`;
}

/* ============================================================================
 * Mutable Working Graph for Step-by-Step Topological Simplifications
 * ========================================================================== */

export type WBranchKind =
  | 'resistor'
  | 'inductor'
  | 'capacitor'
  | 'impedance'
  | 'voltage_source'
  | 'current_source'
  | 'dep_v'
  | 'dep_i';

export interface WNode {
  id: number;
  name: string;
  isGround: boolean;
  isTerminalA?: boolean;
  isTerminalB?: boolean;
  hintX?: number;
  hintY?: number;
}

export interface WBranch {
  id: string;
  /** Original component IDs absorbed into this branch */
  sourceCompIds: string[];
  kind: WBranchKind;
  label: string;
  /** LaTeX label like R_1, Z_{2C}, E_z */
  latexLabel: string;
  /** Pin 0 -> Pin 1 (for voltage_source: - to +; for current_source: tail to head) */
  u: number;
  v: number;
  /** Complex impedance (for passive/impedance branches) */
  z: Complex;
  /** Complex RMS source value (for voltage_source/current_source) */
  sourceVal: Complex;
  /** Original passive value in SI (R, L, C) for DC/AC display */
  rawVal?: number;
  /** Hint coordinates from original schematic */
  hintX?: number;
  hintY?: number;
  /** Optional metadata for dependent sources */
  controlDesc?: string;
}

export interface ReductionRecord {
  kind: 'series' | 'parallel' | 'source_norton_to_thevenin' | 'source_thevenin_to_norton' | 'series_voltage' | 'parallel_current' | 'delta_to_wye';
  newBranchId: string;
  /** Old branches replaced */
  oldBranches: WBranch[];
  /** New branches created */
  newBranches: WBranch[];
  /** Node removed (if series) or added (if Norton->Thevenin / Delta->Wye) */
  auxNodeId?: number;
  badge: string;
  title: string;
  commentary: string;
  tip?: string;
  equations: string[];
  detailsLatex: string[];
  diagram: StepDiagram;
}

export class WorkingGraph {
  nodes = new Map<number, WNode>();
  branches: WBranch[] = [];
  isAC: boolean;
  omega: number;
  nextNodeId = 100;
  nextZIndex = 1;
  nextSrcIndex = 1;

  constructor(isAC: boolean, omega: number) {
    this.isAC = isAC;
    this.omega = omega;
  }

  clone(): WorkingGraph {
    const g = new WorkingGraph(this.isAC, this.omega);
    g.nextNodeId = this.nextNodeId;
    g.nextZIndex = this.nextZIndex;
    g.nextSrcIndex = this.nextSrcIndex;
    for (const [id, n] of this.nodes.entries()) {
      g.nodes.set(id, { ...n });
    }
    g.branches = this.branches.map((b) => ({
      ...b,
      sourceCompIds: [...b.sourceCompIds],
      z: { ...b.z },
      sourceVal: { ...b.sourceVal },
    }));
    return g;
  }

  static fromCircuit(
    circuit: CircuitData,
    omega: number,
    env: RealEnv = {},
    netlistOverride?: Netlist,
    options?: {
      zeroSources?: boolean;
      onlySourceId?: string;
      removeCompId?: string;
      terminalANode?: number;
      terminalBNode?: number;
      phase?: 'dc_ac' | 't_before' | 't_after';
    }
  ): WorkingGraph {
    const phase = options?.phase ?? 'dc_ac';
    const netlist = netlistOverride ?? buildNetlist(circuit, phase);
    const defaultOmega = evalSimpleExprToReal(circuit.defaultOmegaExpr, env) ?? 1;
    const isAC = omega > 1e-10;
    const g = new WorkingGraph(isAC, omega);

    // Union-find to contract closed switches, ammeters, zeroed voltage sources, and DC inductors
    const parent = new Map<number, number>();
    for (const n of netlist.nodes) parent.set(n.id, n.id);
    const find = (x: number): number => {
      let cur = x;
      while ((parent.get(cur) ?? cur) !== cur) cur = parent.get(cur)!;
      return cur;
    };
    const unite = (a: number, b: number) => {
      const ra = find(a);
      const rb = find(b);
      if (ra === rb) return;
      // Preserve ground (0) and explicit A/B terminals as representative
      if (rb === 0) parent.set(ra, rb);
      else if (ra === 0) parent.set(rb, ra);
      else if (rb === options?.terminalANode || rb === options?.terminalBNode) parent.set(ra, rb);
      else parent.set(rb, ra);
    };

    // First pass: merge zero-impedance shorts (closed switches, ammeters, zeroed V-sources, DC inductors unless target)
    for (const comp of circuit.components) {
      if (comp.id === options?.removeCompId) continue;
      const cn = netlist.compNodes[comp.id] ?? [];
      if (comp.kind === 'ammeter') {
        if (cn.length >= 2) unite(cn[0], cn[1]);
      } else if (comp.kind === 'switch_spst' && isSpstClosed(comp, phase)) {
        if (cn.length >= 2) unite(cn[0], cn[1]);
      } else if (comp.kind === 'switch_spdt') {
        const activePin = getSpdtActivePin(comp, phase);
        if (cn[0] !== undefined && cn[activePin] !== undefined) unite(cn[0], cn[activePin]);
      } else if (comp.kind === 'voltage_source') {
        const isZeroed =
          options?.zeroSources ||
          (options?.onlySourceId && options.onlySourceId !== comp.id);
        if (isZeroed && cn.length >= 2) {
          unite(cn[0], cn[1]);
        }
      }
    }

    // Build contracted nodes
    const repNodes = new Map<number, WNode>();
    for (const n of netlist.nodes) {
      const r = find(n.id);
      if (!repNodes.has(r)) {
        repNodes.set(r, {
          id: r,
          name: r === 0 ? '0' : n.name,
          isGround: r === 0 || n.isGround,
          isTerminalA: n.id === options?.terminalANode || n.terminalLabels.some((t) => t.toUpperCase() === 'A'),
          isTerminalB: n.id === options?.terminalBNode || n.terminalLabels.some((t) => t.toUpperCase() === 'B'),
          hintX: n.anchor.x,
          hintY: n.anchor.y,
        });
      } else {
        const existing = repNodes.get(r)!;
        if (n.isGround) existing.isGround = true;
        if (n.id === options?.terminalANode) existing.isTerminalA = true;
        if (n.id === options?.terminalBNode) existing.isTerminalB = true;
      }
    }
    for (const [id, wn] of repNodes.entries()) {
      g.nodes.set(id, wn);
      if (id >= g.nextNodeId) g.nextNodeId = id + 10;
    }

    // Second pass: add electrical branches
    for (const comp of circuit.components) {
      if (comp.id === options?.removeCompId) continue;
      if (
        comp.kind === 'ground' ||
        comp.kind === 'terminal' ||
        comp.kind === 'voltmeter' ||
        comp.kind === 'ammeter' ||
        comp.kind === 'switch_spst' ||
        comp.kind === 'switch_spdt'
      ) {
        continue;
      }
      const cn = netlist.compNodes[comp.id] ?? [];
      if (cn.length < 2) continue;
      const u = find(cn[0]);
      const v = find(cn[1]);

      if (comp.kind === 'voltage_source' && comp.source) {
        const isZeroed =
          options?.zeroSources ||
          (options?.onlySourceId && options.onlySourceId !== comp.id);
        if (isZeroed) continue;
        const spec = evaluateSourceSpec(comp.source, defaultOmega, env);
        // If multi-frequency and this source has different omega (and we're solving at a specific omega), short it!
        if (options?.onlySourceId === undefined && isAC && spec.omega > 0 && Math.abs(spec.omega - omega) > 1e-6) {
          continue;
        }
        g.branches.push({
          id: comp.id,
          sourceCompIds: [comp.id],
          kind: 'voltage_source',
          label: comp.label,
          latexLabel: isAC ? `\\underline{${identToLatex(comp.label)}}` : identToLatex(comp.label),
          u,
          v,
          z: C_ZERO,
          sourceVal: spec.phasor,
          hintX: comp.x,
          hintY: comp.y,
        });
        continue;
      }

      if (comp.kind === 'current_source' && comp.source) {
        const isZeroed =
          options?.zeroSources ||
          (options?.onlySourceId && options.onlySourceId !== comp.id);
        if (isZeroed) continue; // open circuit -> simply omit
        const spec = evaluateSourceSpec(comp.source, defaultOmega, env);
        if (options?.onlySourceId === undefined && isAC && spec.omega > 0 && Math.abs(spec.omega - omega) > 1e-6) {
          continue;
        }
        g.branches.push({
          id: comp.id,
          sourceCompIds: [comp.id],
          kind: 'current_source',
          label: comp.label,
          latexLabel: isAC ? `\\underline{${identToLatex(comp.label)}}` : identToLatex(comp.label),
          u,
          v,
          z: C_ZERO,
          sourceVal: spec.phasor,
          hintX: comp.x,
          hintY: comp.y,
        });
        continue;
      }

      if (comp.kind === 'resistor') {
        const raw = evalSimpleExprToReal(comp.valueExpr, env) ?? 1;
        g.branches.push({
          id: comp.id,
          sourceCompIds: [comp.id],
          kind: 'resistor',
          label: comp.label,
          latexLabel: identToLatex(comp.label),
          u,
          v,
          z: c(raw, 0),
          sourceVal: C_ZERO,
          rawVal: raw,
          hintX: comp.x,
          hintY: comp.y,
        });
      } else if (comp.kind === 'inductor') {
        const raw = evalSimpleExprToReal(comp.valueExpr, env) ?? 1;
        g.branches.push({
          id: comp.id,
          sourceCompIds: [comp.id],
          kind: 'inductor',
          label: comp.label,
          latexLabel: isAC ? `\\underline{Z}_{${comp.label}}` : identToLatex(comp.label),
          u,
          v,
          z: isAC ? c(0, omega * raw) : C_ZERO,
          sourceVal: C_ZERO,
          rawVal: raw,
          hintX: comp.x,
          hintY: comp.y,
        });
      } else if (comp.kind === 'capacitor') {
        if (!isAC) continue; // open circuit at DC steady state!
        const raw = evalSimpleExprToReal(comp.valueExpr, env) ?? 1;
        g.branches.push({
          id: comp.id,
          sourceCompIds: [comp.id],
          kind: 'capacitor',
          label: comp.label,
          latexLabel: `\\underline{Z}_{${comp.label}}`,
          u,
          v,
          z: c(0, -1 / (omega * raw)),
          sourceVal: C_ZERO,
          rawVal: raw,
          hintX: comp.x,
          hintY: comp.y,
        });
      } else if (comp.kind === 'vcvs' || comp.kind === 'ccvs') {
        const gain = evalSimpleExprToReal(comp.valueExpr, env) ?? 1;
        g.branches.push({
          id: comp.id,
          sourceCompIds: [comp.id],
          kind: 'dep_v',
          label: comp.label,
          latexLabel: identToLatex(comp.label),
          u,
          v,
          z: C_ZERO,
          sourceVal: C_ZERO,
          rawVal: gain,
          controlDesc: `${fmtNum(gain, 3)}·${comp.kind === 'vcvs' ? 'u' : 'i'}(${comp.controlRef || '?'})`,
          hintX: comp.x,
          hintY: comp.y,
        });
      } else if (comp.kind === 'vccs' || comp.kind === 'cccs') {
        const gain = evalSimpleExprToReal(comp.valueExpr, env) ?? 1;
        g.branches.push({
          id: comp.id,
          sourceCompIds: [comp.id],
          kind: 'dep_i',
          label: comp.label,
          latexLabel: identToLatex(comp.label),
          u,
          v,
          z: C_ZERO,
          sourceVal: C_ZERO,
          rawVal: gain,
          controlDesc: `${fmtNum(gain, 3)}·${comp.kind === 'vccs' ? 'u' : 'i'}(${comp.controlRef || '?'})`,
          hintX: comp.x,
          hintY: comp.y,
        });
      }
    }

    // Prune unused nodes (except explicit A/B terminals)
    g.pruneUnusedNodes();
    return g;
  }

  pruneUnusedNodes(): void {
    const used = new Set<number>();
    for (const b of this.branches) {
      used.add(b.u);
      used.add(b.v);
    }
    for (const [id, n] of Array.from(this.nodes.entries())) {
      if (!used.has(id) && !n.isTerminalA && !n.isTerminalB) {
        this.nodes.delete(id);
      }
    }
  }

  isPassive(b: WBranch): boolean {
    return b.kind === 'resistor' || b.kind === 'inductor' || b.kind === 'capacitor' || b.kind === 'impedance';
  }

  branchesAtNode(nodeId: number): WBranch[] {
    return this.branches.filter((b) => b.u === nodeId || b.v === nodeId);
  }

  /**
   * Convert the current WorkingGraph into a clean StepDiagram ready for SVG rendering!
   */
  toDiagram(
    title: string,
    opts?: {
      changedIds?: Set<string>;
      targetCompId?: string;
      targetArrow?: { label: string; dir: 1 | -1 };
      activeSourceId?: string;
      nodeBadges?: Map<number, string>;
      meshes?: StepDiagram['meshes'];
      caption?: string;
      extraBranches?: StepDiagramBranch[];
    }
  ): StepDiagram {
    const mode = this.isAC ? 'phasor' : 'dc';
    const nodes: StepDiagramNode[] = Array.from(this.nodes.values()).map((n) => ({
      id: n.id,
      label: n.isGround ? '0' : n.name,
      isGround: n.isGround,
      isTerminalA: n.isTerminalA,
      isTerminalB: n.isTerminalB,
      potentialBadge: opts?.nodeBadges?.get(n.id),
      hintX: n.hintX,
      hintY: n.hintY,
    }));

    const branches: StepDiagramBranch[] = this.branches.map((b) => {
      let highlight: StepDiagramBranch['highlight'] = 'none';
      if (opts?.changedIds?.has(b.id)) highlight = 'changed';
      else if (opts?.targetCompId && b.sourceCompIds.includes(opts.targetCompId)) highlight = 'target';
      else if (opts?.activeSourceId && b.id === opts.activeSourceId) highlight = 'active_source';

      let sublabel = '';
      if (this.isPassive(b)) {
        sublabel = fmtZPlain(b.z, this.isAC, 'Ω');
      } else if (b.kind === 'voltage_source') {
        sublabel = fmtZPlain(b.sourceVal, this.isAC, 'V');
      } else if (b.kind === 'current_source') {
        sublabel = fmtZPlain(b.sourceVal, this.isAC, 'A');
      } else if (b.controlDesc) {
        sublabel = b.controlDesc;
      }

      const isTarget = Boolean(opts?.targetCompId && b.sourceCompIds.includes(opts.targetCompId));
      return {
        id: b.id,
        kind: b.kind as StepBranchKind,
        label: b.label,
        sublabel,
        fromNode: b.u,
        toNode: b.v,
        highlight,
        currentArrow: isTarget && opts?.targetArrow ? opts.targetArrow : undefined,
        hintX: b.hintX,
        hintY: b.hintY,
      };
    });

    if (opts?.extraBranches) {
      branches.push(...opts.extraBranches);
    }

    return {
      title,
      mode,
      nodes,
      branches,
      meshes: opts?.meshes,
      caption: opts?.caption,
    };
  }

  /**
   * Perform a single Parallel Passive Merge (Z_a || Z_b -> Z_p), avoiding protected component IDs.
   */
  tryParallelPassiveMerge(protectedCompIds: Set<string>, targetArrow?: { compId: string; label: string; dir: 1 | -1 }): ReductionRecord | null {
    // Group passive branches by unordered node pair {min(u,v), max(u,v)}
    const groups = new Map<string, WBranch[]>();
    for (const b of this.branches) {
      if (!this.isPassive(b)) continue;
      if (b.sourceCompIds.some((id) => protectedCompIds.has(id))) continue;
      if (b.u === b.v) continue;
      const key = `${Math.min(b.u, b.v)}:${Math.max(b.u, b.v)}`;
      const list = groups.get(key) ?? [];
      list.push(b);
      groups.set(key, list);
    }

    for (const [, list] of groups.entries()) {
      if (list.length < 2) continue;
      const a = list[0];
      const b = list[1];
      const sum = cAdd(a.z, b.z);
      if (cAbs(sum) < 1e-12) continue; // parallel resonance infinity — don't divide by zero!
      const zp = cDiv(cMul(a.z, b.z), sum);

      const newLabel = this.isAC ? `Z${this.nextZIndex}` : `R${this.nextZIndex}z`;
      const newLatex = this.isAC ? `\\underline{Z}_{${this.nextZIndex}}` : `R_{z${this.nextZIndex}}`;
      this.nextZIndex++;

      const merged: WBranch = {
        id: `red_p_${this.nextZIndex}`,
        sourceCompIds: [...a.sourceCompIds, ...b.sourceCompIds],
        kind: this.isAC ? 'impedance' : 'resistor',
        label: newLabel,
        latexLabel: newLatex,
        u: a.u,
        v: a.v,
        z: zp,
        sourceVal: C_ZERO,
        hintX: a.hintX !== undefined && b.hintX !== undefined ? (a.hintX + b.hintX) / 2 : a.hintX,
        hintY: a.hintY !== undefined && b.hintY !== undefined ? (a.hintY + b.hintY) / 2 : a.hintY,
      };

      const idxA = this.branches.indexOf(a);
      this.branches = this.branches.filter((br) => br !== a && br !== b);
      this.branches.splice(Math.min(idxA, this.branches.length), 0, merged);

      const diagram = this.toDiagram(`Uproszczenie: ${a.label} ∥ ${b.label} → ${newLabel}`, {
        changedIds: new Set([merged.id]),
        targetCompId: targetArrow?.compId,
        targetArrow: targetArrow ? { label: targetArrow.label, dir: targetArrow.dir } : undefined,
        caption: `Połączono równolegle ${a.label} i ${b.label} w jeden element ${newLabel} = ${fmtZPlain(zp, this.isAC)}`,
      });

      return {
        kind: 'parallel',
        newBranchId: merged.id,
        oldBranches: [a, b],
        newBranches: [merged],
        badge: 'Redukcja równoległa',
        title: `Połączenie równoległe $${a.latexLabel} \\parallel ${b.latexLabel}$`,
        commentary: `Elementy $${a.latexLabel}$ i $${b.latexLabel}$ są wpięte między te same dwa węzły, więc tworzą połączenie równoległe. Zastępujemy je jedną ${this.isAC ? 'impedancją zastępczą' : 'rezystancją zastępczą'} $${newLatex}$.`,
        equations: [
          `${newLatex} = ${a.latexLabel} \\parallel ${b.latexLabel} = \\frac{${a.latexLabel} \\cdot ${b.latexLabel}}{${a.latexLabel} + ${b.latexLabel}} = ${fmtZ(zp, this.isAC)}`,
        ],
        detailsLatex: formatParallelDetails(newLatex, a.latexLabel, b.latexLabel, a.z, b.z, this.isAC),
        diagram,
      };
    }
    return null;
  }

  /**
   * Perform a single Series Passive Merge (Z_a + Z_b -> Z_s) at any unprotected degree-2 node.
   */
  trySeriesPassiveMerge(
    protectedCompIds: Set<string>,
    protectedNodeIds: Set<number>,
    targetArrow?: { compId: string; label: string; dir: 1 | -1 }
  ): ReductionRecord | null {
    for (const [nodeId, node] of Array.from(this.nodes.entries())) {
      if (protectedNodeIds.has(nodeId) || node.isTerminalA || node.isTerminalB) continue;
      const incident = this.branchesAtNode(nodeId);
      if (incident.length !== 2) continue;
      const [a, b] = incident;
      if (!this.isPassive(a) || !this.isPassive(b)) continue;
      if (a.sourceCompIds.some((id) => protectedCompIds.has(id))) continue;
      if (b.sourceCompIds.some((id) => protectedCompIds.has(id))) continue;

      const endA = a.u === nodeId ? a.v : a.u;
      const endB = b.u === nodeId ? b.v : b.u;
      if (endA === endB) continue; // self-loop!

      const zs = cAdd(a.z, b.z);
      const newLabel = this.isAC ? `Z${this.nextZIndex}` : `R${this.nextZIndex}z`;
      const newLatex = this.isAC ? `\\underline{Z}_{${this.nextZIndex}}` : `R_{z${this.nextZIndex}}`;
      this.nextZIndex++;

      const merged: WBranch = {
        id: `red_s_${this.nextZIndex}`,
        sourceCompIds: [...a.sourceCompIds, ...b.sourceCompIds],
        kind: this.isAC ? 'impedance' : 'resistor',
        label: newLabel,
        latexLabel: newLatex,
        u: endA,
        v: endB,
        z: zs,
        sourceVal: C_ZERO,
        hintX: a.hintX !== undefined && b.hintX !== undefined ? (a.hintX + b.hintX) / 2 : a.hintX,
        hintY: a.hintY !== undefined && b.hintY !== undefined ? (a.hintY + b.hintY) / 2 : a.hintY,
      };

      this.branches = this.branches.filter((br) => br !== a && br !== b);
      this.branches.push(merged);
      if (!node.isGround) {
        this.nodes.delete(nodeId);
      } else {
        // Keep ground label on endA if we eliminated the ground node (don't eliminate ground!)
        this.nodes.delete(nodeId);
        const targetN = this.nodes.get(endA);
        if (targetN) targetN.isGround = true;
      }

      const diagram = this.toDiagram(`Uproszczenie: ${a.label} + ${b.label} → ${newLabel}`, {
        changedIds: new Set([merged.id]),
        targetCompId: targetArrow?.compId,
        targetArrow: targetArrow ? { label: targetArrow.label, dir: targetArrow.dir } : undefined,
        caption: `Połączono szeregowo ${a.label} i ${b.label} w ${newLabel} = ${fmtZPlain(zs, this.isAC)}`,
      });

      return {
        kind: 'series',
        newBranchId: merged.id,
        oldBranches: [a, b],
        newBranches: [merged],
        auxNodeId: nodeId,
        badge: 'Redukcja szeregowa',
        title: `Połączenie szeregowe $${a.latexLabel} + ${b.latexLabel}$`,
        commentary: `Przez $${a.latexLabel}$ i $${b.latexLabel}$ płynie ten sam prąd (łączy je węzeł bez rozgałęzień), więc ich ${this.isAC ? 'impedancje' : 'rezystancje'} po prostu się dodają.`,
        equations: [
          `${newLatex} = ${a.latexLabel} + ${b.latexLabel} = ${fmtZ(a.z, this.isAC, '')} + ${wrapIfSum(fmtZ(b.z, this.isAC, ''))} = ${fmtZ(zs, this.isAC)}`,
        ],
        detailsLatex: [],
        diagram,
      };
    }
    return null;
  }

  /**
   * Norton -> Thévenin Source Transformation:
   * Ideal current source J in parallel with passive impedance Z_p between (u, v)
   * becomes voltage source E_z = J * Z_p (directed u -> v, same arrow as J!) in series with Z_p!
   */
  tryNortonToThevenin(
    protectedCompIds: Set<string>,
    targetArrow?: { compId: string; label: string; dir: 1 | -1 }
  ): ReductionRecord | null {
    for (const jBr of this.branches) {
      if (jBr.kind !== 'current_source') continue;
      if (jBr.sourceCompIds.some((id) => protectedCompIds.has(id))) continue;

      // Find a passive branch directly in parallel with jBr (same two nodes {u, v})
      const pBr = this.branches.find(
        (b) =>
          b !== jBr &&
          this.isPassive(b) &&
          !b.sourceCompIds.some((id) => protectedCompIds.has(id)) &&
          ((b.u === jBr.u && b.v === jBr.v) || (b.u === jBr.v && b.v === jBr.u)) &&
          !cIsZero(b.z, 1e-12)
      );
      if (!pBr) continue;

      // Check if there are OTHER passive branches parallel to jBr — merge them first so we transform the combined Norton admittance!
      const otherParallel = this.branches.find(
        (b) =>
          b !== jBr &&
          b !== pBr &&
          this.isPassive(b) &&
          !b.sourceCompIds.some((id) => protectedCompIds.has(id)) &&
          ((b.u === jBr.u && b.v === jBr.v) || (b.u === jBr.v && b.v === jBr.u))
      );
      if (otherParallel) {
        // Caller should run parallel passive merge first
        continue;
      }

      const ez = cMul(jBr.sourceVal, pBr.z);
      const srcIdx = this.nextSrcIndex++;
      const ezLabel = srcIdx === 1 ? 'Ez' : `Ez${srcIdx}`;
      const ezLatex = this.isAC
        ? (srcIdx === 1 ? '\\underline{E}_z' : `\\underline{E}_{z${srcIdx}}`)
        : (srcIdx === 1 ? 'E_z' : `E_{z${srcIdx}}`);

      // Introduce an intermediate internal node w between u and v
      const midId = this.nextNodeId++;
      const uNode = this.nodes.get(jBr.u);
      const vNode = this.nodes.get(jBr.v);
      this.nodes.set(midId, {
        id: midId,
        name: `w_${srcIdx}`,
        isGround: false,
        hintX: pBr.hintX ?? jBr.hintX,
        hintY:
          uNode?.hintY !== undefined && vNode?.hintY !== undefined
            ? (uNode.hintY + vNode.hintY) / 2
            : pBr.hintY,
      });

      // Voltage source u -> midId (so arrow points from u toward v, matching J's arrow u -> v!)
      // Passive impedance midId -> v
      const newV: WBranch = {
        id: `ez_${srcIdx}`,
        sourceCompIds: [...jBr.sourceCompIds],
        kind: 'voltage_source',
        label: ezLabel,
        latexLabel: ezLatex,
        u: jBr.u,
        v: midId,
        z: C_ZERO,
        sourceVal: ez,
        hintX: pBr.hintX ?? jBr.hintX,
        hintY: (pBr.hintY ?? jBr.hintY ?? 200) + 30,
      };
      const newZ: WBranch = {
        ...pBr,
        id: `${pBr.id}_ser`,
        u: midId,
        v: jBr.v,
        hintX: pBr.hintX ?? jBr.hintX,
        hintY: (pBr.hintY ?? jBr.hintY ?? 200) - 30,
      };

      this.branches = this.branches.filter((b) => b !== jBr && b !== pBr);
      this.branches.push(newV, newZ);

      const diagram = this.toDiagram(`Zamiana źródła: ${jBr.label} ∥ ${pBr.label} → ${ezLabel} + ${pBr.label}`, {
        changedIds: new Set([newV.id, newZ.id]),
        targetCompId: targetArrow?.compId,
        targetArrow: targetArrow ? { label: targetArrow.label, dir: targetArrow.dir } : undefined,
        caption: `Równoważne źródło napięciowe ${ezLabel} = ${fmtZPlain(ez, this.isAC, 'V')} szeregowo z ${pBr.label} = ${fmtZPlain(pBr.z, this.isAC)}`,
      });

      return {
        kind: 'source_norton_to_thevenin',
        newBranchId: newV.id,
        oldBranches: [jBr, pBr],
        newBranches: [newV, newZ],
        auxNodeId: midId,
        badge: 'Zamiana źródła (Norton → Thévenin)',
        title: `Zamiana źródła prądowego $${jBr.latexLabel}$ na napięciowe $${ezLatex}$`,
        commentary: `Źródło prądowe $${jBr.latexLabel}$ wpięte równolegle z $${pBr.latexLabel}$ zamieniamy na równoważne źródło napięciowe $${ezLatex} = ${jBr.latexLabel} \\cdot ${pBr.latexLabel}$ połączone **szeregowo** z tą samą ${this.isAC ? 'impedancją' : 'rezystancją'} $${pBr.latexLabel}$. Zwrot strzałki $${ezLatex}$ zostaje taki sam jak zwrot $${jBr.latexLabel}$.`,
        tip: 'Dzięki tej zamianie pozbywamy się gałęzi ze źródłem prądowym, więc układ redukuje się do czystych oczek z samymi źródłami napięciowymi!',
        equations: [
          `${ezLatex} = ${jBr.latexLabel} \\cdot ${pBr.latexLabel} = ${fmtZ(ez, this.isAC, '\\text{V}')}`,
        ],
        detailsLatex: formatComplexMulDetails(ezLatex, jBr.latexLabel, pBr.latexLabel, jBr.sourceVal, pBr.z, this.isAC, '\\text{V}'),
        diagram,
      };
    }
    return null;
  }

  /**
   * Thévenin -> Norton Source Transformation:
   * Voltage source E in series with impedance Z_s (sharing a degree-2 internal node)
   * becomes current source J_z = E / Z_s in parallel with Z_s!
   * Super useful for MNW (reduces node count and turns into pure Millman / nodal equations)!
   */
  tryTheveninToNorton(
    protectedCompIds: Set<string>,
    protectedNodeIds: Set<number>,
    targetArrow?: { compId: string; label: string; dir: 1 | -1 }
  ): ReductionRecord | null {
    for (const [nodeId, node] of Array.from(this.nodes.entries())) {
      if (protectedNodeIds.has(nodeId) || node.isGround || node.isTerminalA || node.isTerminalB) continue;
      const incident = this.branchesAtNode(nodeId);
      if (incident.length !== 2) continue;

      const vBr = incident.find((b) => b.kind === 'voltage_source');
      const zBr = incident.find((b) => this.isPassive(b));
      if (!vBr || !zBr) continue;
      if (vBr.sourceCompIds.some((id) => protectedCompIds.has(id))) continue;
      if (zBr.sourceCompIds.some((id) => protectedCompIds.has(id))) continue;
      if (cIsZero(zBr.z, 1e-12)) continue;

      const outerV = vBr.u === nodeId ? vBr.v : vBr.u;
      const outerZ = zBr.u === nodeId ? zBr.v : zBr.u;
      if (outerV === outerZ) continue;

      // Determine arrow direction of J_z from outerV -> outerZ:
      // If vBr points outerV -> nodeId (vBr.v === nodeId), then E pushes current outerV -> nodeId -> outerZ!
      const jFrom = vBr.v === nodeId ? outerV : outerZ;
      const jTo = vBr.v === nodeId ? outerZ : outerV;
      const jz = cDiv(vBr.sourceVal, zBr.z);

      const srcIdx = this.nextSrcIndex++;
      const jzLabel = srcIdx === 1 ? 'Jz' : `Jz${srcIdx}`;
      const jzLatex = this.isAC
        ? (srcIdx === 1 ? '\\underline{J}_z' : `\\underline{J}_{z${srcIdx}}`)
        : (srcIdx === 1 ? 'J_z' : `J_{z${srcIdx}}`);

      const newJ: WBranch = {
        id: `jz_${srcIdx}`,
        sourceCompIds: [...vBr.sourceCompIds],
        kind: 'current_source',
        label: jzLabel,
        latexLabel: jzLatex,
        u: jFrom,
        v: jTo,
        z: C_ZERO,
        sourceVal: jz,
        hintX: vBr.hintX,
        hintY: vBr.hintY,
      };
      const newZ: WBranch = {
        ...zBr,
        id: `${zBr.id}_par`,
        u: outerV,
        v: outerZ,
      };

      this.branches = this.branches.filter((b) => b !== vBr && b !== zBr);
      this.branches.push(newJ, newZ);
      this.nodes.delete(nodeId);

      const diagram = this.toDiagram(`Zamiana źródła: ${vBr.label} + ${zBr.label} → ${jzLabel} ∥ ${zBr.label}`, {
        changedIds: new Set([newJ.id, newZ.id]),
        targetCompId: targetArrow?.compId,
        targetArrow: targetArrow ? { label: targetArrow.label, dir: targetArrow.dir } : undefined,
        caption: `Równoważne źródło prądowe ${jzLabel} = ${fmtZPlain(jz, this.isAC, 'A')} równolegle z ${zBr.label}`,
      });

      return {
        kind: 'source_thevenin_to_norton',
        newBranchId: newJ.id,
        oldBranches: [vBr, zBr],
        newBranches: [newJ, newZ],
        auxNodeId: nodeId,
        badge: 'Zamiana źródła (Thévenin → Norton)',
        title: `Zamiana źródła napięciowego $${vBr.latexLabel}$ na prądowe $${jzLatex}$`,
        commentary: `Gałąź ze źródłem napięciowym $${vBr.latexLabel}$ połączonym szeregowo z $${zBr.latexLabel}$ zamieniamy na równoważne źródło prądowe $${jzLatex} = \\frac{${vBr.latexLabel}}{${zBr.latexLabel}}$ połączone równolegle z $${zBr.latexLabel}$. Eliminuje to zbędny węzeł wewnętrzny przed ułożeniem równań MNW.`,
        equations: [
          `${jzLatex} = \\frac{${vBr.latexLabel}}{${zBr.latexLabel}} = ${fmtZ(jz, this.isAC, '\\text{A}')}`,
        ],
        detailsLatex: formatComplexDivDetails(jzLatex, vBr.sourceVal, zBr.z, this.isAC, '\\text{A}'),
        diagram,
      };
    }
    return null;
  }

  /**
   * Delta -> Wye (Trójkąt -> Gwiazda) transformation for non-series-parallel bridges!
   */
  tryDeltaToWye(
    protectedCompIds: Set<string>,
    terminalNodeIds: Set<number>
  ): ReductionRecord | null {
    // Find 3 passive branches forming a triangle (a, b, c) where at least one node is NOT a terminal
    const passives = this.branches.filter(
      (b) => this.isPassive(b) && !b.sourceCompIds.some((id) => protectedCompIds.has(id)) && b.u !== b.v
    );
    if (passives.length < 3) return null;

    // Build adjacency lookup
    const findEdge = (x: number, y: number): WBranch | undefined =>
      passives.find((b) => (b.u === x && b.v === y) || (b.u === y && b.v === x));

    const nodeIds = Array.from(this.nodes.keys());
    for (let i = 0; i < nodeIds.length; i++) {
      for (let j = i + 1; j < nodeIds.length; j++) {
        const e12 = findEdge(nodeIds[i], nodeIds[j]);
        if (!e12) continue;
        for (let k = j + 1; k < nodeIds.length; k++) {
          const e23 = findEdge(nodeIds[j], nodeIds[k]);
          const e31 = findEdge(nodeIds[k], nodeIds[i]);
          if (!e23 || !e31) continue;

          // Found triangle on nodes (n1, n2, n3) with edges e12, e23, e31!
          const n1 = nodeIds[i], n2 = nodeIds[j], n3 = nodeIds[k];
          // Prefer triangles with fewer terminal nodes
          const sum = cAdd(cAdd(e12.z, e23.z), e31.z);
          if (cAbs(sum) < 1e-12) continue;

          // Z_a (at n1) = e12 * e31 / sum
          // Z_b (at n2) = e12 * e23 / sum
          // Z_c (at n3) = e23 * e31 / sum
          const za = cDiv(cMul(e12.z, e31.z), sum);
          const zb = cDiv(cMul(e12.z, e23.z), sum);
          const zc = cDiv(cMul(e23.z, e31.z), sum);

          const starId = this.nextNodeId++;
          const nn1 = this.nodes.get(n1);
          const nn2 = this.nodes.get(n2);
          const nn3 = this.nodes.get(n3);
          this.nodes.set(starId, {
            id: starId,
            name: `Y`,
            isGround: false,
            hintX: ((nn1?.hintX ?? 0) + (nn2?.hintX ?? 0) + (nn3?.hintX ?? 0)) / 3,
            hintY: ((nn1?.hintY ?? 0) + (nn2?.hintY ?? 0) + (nn3?.hintY ?? 0)) / 3,
          });

          const pref = this.isAC ? 'Z' : 'R';
          const idx = this.nextZIndex++;
          const mkStar = (suffix: string, toNode: number, val: Complex): WBranch => ({
            id: `wye_${idx}_${suffix}`,
            sourceCompIds: [...e12.sourceCompIds, ...e23.sourceCompIds, ...e31.sourceCompIds],
            kind: this.isAC ? 'impedance' : 'resistor',
            label: `${pref}y${suffix}`,
            latexLabel: this.isAC ? `\\underline{Z}_{Y${suffix}}` : `R_{Y${suffix}}`,
            u: starId,
            v: toNode,
            z: val,
            sourceVal: C_ZERO,
          });

          const ba = mkStar('1', n1, za);
          const bb = mkStar('2', n2, zb);
          const bc = mkStar('3', n3, zc);

          this.branches = this.branches.filter((b) => b !== e12 && b !== e23 && b !== e31);
          this.branches.push(ba, bb, bc);

          const diagram = this.toDiagram(`Transfiguracja trójkąt → gwiazda (Δ → Y)`, {
            changedIds: new Set([ba.id, bb.id, bc.id]),
            caption: `Trójkąt (${e12.label}, ${e23.label}, ${e31.label}) zamieniono na gwiazdę (${ba.label}, ${bb.label}, ${bc.label})`,
          });

          return {
            kind: 'delta_to_wye',
            newBranchId: ba.id,
            oldBranches: [e12, e23, e31],
            newBranches: [ba, bb, bc],
            auxNodeId: starId,
            badge: 'Transfiguracja Δ → Y',
            title: `Zamiana trójkąta ($${e12.latexLabel}, ${e23.latexLabel}, ${e31.latexLabel}$) na gwiazdę`,
            commentary: `Układ ma strukturę mostkową — nie da się go dalej uprościć zwykłymi połączeniami szeregowymi ani równoległymi. Stosujemy transfigurację **trójkąt → gwiazda (Δ → Y)**, która rozbija mostek na połączenia szeregowo-równoległe.`,
            equations: [
              `\\Sigma = ${e12.latexLabel} + ${e23.latexLabel} + ${e31.latexLabel} = ${fmtZ(sum, this.isAC)}`,
              `${ba.latexLabel} = \\frac{${e12.latexLabel} \\cdot ${e31.latexLabel}}{\\Sigma} = ${fmtZ(za, this.isAC)},\\quad ${bb.latexLabel} = \\frac{${e12.latexLabel} \\cdot ${e23.latexLabel}}{\\Sigma} = ${fmtZ(zb, this.isAC)},\\quad ${bc.latexLabel} = \\frac{${e23.latexLabel} \\cdot ${e31.latexLabel}}{\\Sigma} = ${fmtZ(zc, this.isAC)}`,
            ],
            detailsLatex: [],
            diagram,
          };
        }
      }
    }
    void terminalNodeIds;
    return null;
  }

  /**
   * Prune dangling branches (incident to a non-terminal degree-1 node -> zero current!)
   */
  pruneDanglingBranches(protectedNodeIds: Set<number>): void {
    let changed = true;
    while (changed) {
      changed = false;
      for (const [nodeId, node] of Array.from(this.nodes.entries())) {
        if (protectedNodeIds.has(nodeId) || node.isTerminalA || node.isTerminalB) continue;
        const inc = this.branchesAtNode(nodeId);
        if (inc.length === 1) {
          this.branches = this.branches.filter((b) => b !== inc[0]);
          this.nodes.delete(nodeId);
          changed = true;
        }
      }
    }
  }
}

/* ============================================================================
 * Cramer's Rule Formatter (2x2 & 3x3) for Textbook Photomath Solutions
 * ========================================================================== */

function det2(a: Complex, b: Complex, c1: Complex, d: Complex): Complex {
  return cSub(cMul(a, d), cMul(b, c1));
}

function det3(M: Complex[][]): Complex {
  const t1 = cMul(M[0][0], det2(M[1][1], M[1][2], M[2][1], M[2][2]));
  const t2 = cMul(M[0][1], det2(M[1][0], M[1][2], M[2][0], M[2][2]));
  const t3 = cMul(M[0][2], det2(M[1][0], M[1][1], M[2][0], M[2][1]));
  return cAdd(cSub(t1, t2), t3);
}

export function formatLinearSystemSolution(
  A: Complex[][],
  b: Complex[],
  varNames: string[],
  sol: Complex[],
  isAC: boolean,
  unit: string
): { matrixLatex: string; equations: string[]; details: string[] } {
  const n = b.length;
  const f = (z: Complex) => fmtZ(z, isAC, '');
  const u = unit ? `\\,${unit}` : '';

  const matRows = A.map((row) => row.map(f).join(' & ')).join(' \\\\ ');
  const xCol = varNames.join(' \\\\ ');
  const bCol = b.map(f).join(' \\\\ ');
  const matrixLatex = `\\begin{bmatrix} ${matRows} \\end{bmatrix} \\begin{bmatrix} ${xCol} \\end{bmatrix} = \\begin{bmatrix} ${bCol} \\end{bmatrix}`;

  const equations: string[] = [];
  const details: string[] = [];

  if (n === 1) {
    equations.push(`${wrapIfSum(f(A[0][0]))} \\cdot ${varNames[0]} = ${f(b[0])}`);
    equations.push(`${varNames[0]} = \\frac{${f(b[0])}}{${f(A[0][0])}} = ${fmtZ(sol[0], isAC, unit)}`);
    details.push(...formatComplexDivDetails(varNames[0], b[0], A[0][0], isAC, unit));
  } else if (n === 2) {
    const D = det2(A[0][0], A[0][1], A[1][0], A[1][1]);
    const D1 = det2(b[0], A[0][1], b[1], A[1][1]);
    const D2 = det2(A[0][0], b[0], A[1][0], b[1]);

    equations.push(`\\Delta = \\begin{vmatrix} ${f(A[0][0])} & ${f(A[0][1])} \\\\ ${f(A[1][0])} & ${f(A[1][1])} \\end{vmatrix} = ${f(D)}`);
    details.push(
      `\\Delta = ${wrapIfSum(f(A[0][0]))}\\cdot${wrapIfSum(f(A[1][1]))} - ${wrapIfSum(f(A[0][1]))}\\cdot${wrapIfSum(f(A[1][0]))} = ${f(cMul(A[0][0], A[1][1]))} - ${wrapIfSum(f(cMul(A[0][1], A[1][0])))} = ${f(D)}`
    );

    const ds = [D1, D2];
    const detsTex = [
      `\\begin{vmatrix} ${f(b[0])} & ${f(A[0][1])} \\\\ ${f(b[1])} & ${f(A[1][1])} \\end{vmatrix}`,
      `\\begin{vmatrix} ${f(A[0][0])} & ${f(b[0])} \\\\ ${f(A[1][0])} & ${f(b[1])} \\end{vmatrix}`,
    ];
    for (let k = 0; k < 2; k++) {
      const polarNote = isAC && !cIsZero(sol[k], 1e-9) ? ` = ${fmtComplexPolarLatex(sol[k], 'deg')}${u}` : '';
      equations.push(
        `\\Delta_${k + 1} = ${detsTex[k]} = ${f(ds[k])} \\implies ${varNames[k]} = \\frac{\\Delta_${k + 1}}{\\Delta} = ${fmtZ(sol[k], isAC, unit)}${polarNote}`
      );
      details.push(...formatComplexDivDetails(varNames[k], ds[k], D, isAC, unit));
    }
  } else if (n === 3) {
    const D = det3(A);
    equations.push(`\\Delta = \\det(\\mathbf{A}) = ${f(D)}`);
    for (let k = 0; k < 3; k++) {
      const Mk = A.map((row, r) => row.map((v, col) => (col === k ? b[r] : v)));
      const Dk = det3(Mk);
      equations.push(
        `\\Delta_${k + 1} = ${f(Dk)} \\implies ${varNames[k]} = \\frac{\\Delta_${k + 1}}{\\Delta} = ${fmtZ(sol[k], isAC, unit)}`
      );
      details.push(...formatComplexDivDetails(varNames[k], Dk, D, isAC, unit));
    }
  } else {
    for (let k = 0; k < n; k++) {
      const polarNote = isAC && !cIsZero(sol[k], 1e-9) ? ` = ${fmtComplexPolarLatex(sol[k], 'deg')}${u}` : '';
      equations.push(`${varNames[k]} = ${fmtZ(sol[k], isAC, unit)}${polarNote}`);
    }
  }

  return { matrixLatex, equations, details };
}

/**
 * Human-readable directional description of a component's reference direction (pin0 -> pin1 or reversed)
 * based on its canvas rotation! Makes it dead-simple for students ("w dół ↓", "w górę ↑", "w prawo →", "w lewo ←").
 */
export function describeComponentDirection(
  comp: CircuitComponent,
  direction: 1 | -1
): { short: string; arrow: string; full: string } {
  // At rotation=0: pin0=(-40,0) LEFT, pin1=(+40,0) RIGHT => dir=+1 is RIGHT
  // At rotation=90: pin0=(0,-40) TOP, pin1=(0,+40) BOTTOM => dir=+1 is DOWN
  // At rotation=180: pin0=(+40,0) RIGHT, pin1=(-40,0) LEFT => dir=+1 is LEFT
  // At rotation=270: pin0=(0,+40) BOTTOM, pin1=(0,-40) TOP => dir=+1 is UP
  const effRot = ((comp.rotation + (direction === 1 ? 0 : 180)) % 360) as 0 | 90 | 180 | 270;
  switch (effRot) {
    case 0:
      return { short: 'w prawo →', arrow: '→', full: 'w prawo (→)' };
    case 90:
      return { short: 'w dół ↓', arrow: '↓', full: 'w dół (↓)' };
    case 180:
      return { short: 'w lewo ←', arrow: '←', full: 'w lewo (←)' };
    case 270:
      return { short: 'w górę ↑', arrow: '↑', full: 'w górę (↑)' };
  }
}

export { snapFraction };
