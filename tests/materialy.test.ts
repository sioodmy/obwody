import { describe, it, expect } from 'vitest';
import {
  type CircuitData,
  type CircuitComponent,
  type Wire,
  defaultSourceConfig,
} from '../src/types/circuit';
import { simulateCircuitSteadyState } from '../src/engine/circuit/mna';
import { analyzeTwoPort } from '../src/engine/circuit/twoPort';
import { analyzeCircuitMethods } from '../src/engine/circuit/methods';
import { solveCircuitLaplace } from '../src/engine/circuit/laplaceCircuit';
import { evaluateWorksheet } from '../src/engine/math/evaluator';
import { computeForwardLaplace, computeInverseLaplace } from '../src/engine/math/laplace';
import { parseMath } from '../src/engine/math/ast';
import { cAbs, cArgDeg } from '../src/engine/complex';

// Compact circuit builder helper for tests (places elements on distinct grid slots and connects nodes with wires)
class TestCircuitBuilder {
  components: CircuitComponent[] = [];
  wires: Wire[] = [];
  couplings: CircuitData['couplings'] = [];
  private nodeAnchors = new Map<string, { x: number; y: number }>();
  private nextSlot = 0;

  private getNodePt(nodeName: string): { x: number; y: number } {
    let pt = this.nodeAnchors.get(nodeName);
    if (!pt) {
      const idx = this.nodeAnchors.size;
      pt = { x: 1000 + idx * 100, y: 1000 };
      this.nodeAnchors.set(nodeName, pt);
    }
    return pt;
  }

  private addWire(ax: number, ay: number, bx: number, by: number) {
    this.wires.push({
      id: `w_${this.wires.length}`,
      points: [
        { x: ax, y: ay },
        { x: bx, y: by },
      ],
    });
  }

  add2Pin(
    kind: CircuitComponent['kind'],
    label: string,
    node0: string,
    node1: string,
    valueExpr = '1',
    extra: Partial<CircuitComponent> = {}
  ): CircuitComponent {
    const x = 100 + (this.nextSlot % 6) * 200;
    const y = 100 + Math.floor(this.nextSlot / 6) * 160;
    this.nextSlot++;
    const comp: CircuitComponent = {
      id: `c_${label}_${this.components.length}`,
      kind,
      label,
      x,
      y,
      rotation: 0,
      valueExpr,
      ...extra,
    };
    this.components.push(comp);
    // rotation=0 -> pin0 at (x-40, y), pin1 at (x+40, y)
    const p0 = this.getNodePt(node0);
    const p1 = this.getNodePt(node1);
    this.addWire(x - 40, y, p0.x, p0.y);
    this.addWire(x + 40, y, p1.x, p1.y);
    return comp;
  }

  addSpdt(label: string, nodeC: string, node1: string, node2: string, spdtMode: CircuitComponent['spdtMode']) {
    const x = 100 + (this.nextSlot % 6) * 200;
    const y = 100 + Math.floor(this.nextSlot / 6) * 160;
    this.nextSlot++;
    const comp: CircuitComponent = {
      id: `c_${label}_${this.components.length}`,
      kind: 'switch_spdt',
      label,
      x,
      y,
      rotation: 0,
      valueExpr: '',
      spdtMode,
    };
    this.components.push(comp);
    const pC = this.getNodePt(nodeC);
    const p1 = this.getNodePt(node1);
    const p2 = this.getNodePt(node2);
    this.addWire(x - 40, y, pC.x, pC.y);
    this.addWire(x + 40, y - 20, p1.x, p1.y);
    this.addWire(x + 40, y + 20, p2.x, p2.y);
    return comp;
  }

  addGround(nodeName: string) {
    const p = this.getNodePt(nodeName);
    this.components.push({
      id: `gnd_${this.components.length}`,
      kind: 'ground',
      label: 'GND',
      x: p.x,
      y: p.y + 20, // pin at (x, y-20) == (p.x, p.y)
      rotation: 0,
      valueExpr: '',
    });
  }

  addTerminal(label: string, nodeName: string, role: 'A' | 'B' | 'node' = 'node') {
    const p = this.getNodePt(nodeName);
    this.components.push({
      id: `term_${label}_${this.components.length}`,
      kind: 'terminal',
      label,
      x: p.x + 20, // pin at (x-20, y) == (p.x, p.y)
      y: p.y,
      rotation: 0,
      valueExpr: '',
      terminalRole: role,
    });
  }

  build(defaultOmegaExpr = '1', laplaceInitMode: CircuitData['laplaceInitMode'] = 'steady_state'): CircuitData {
    return {
      components: this.components,
      wires: this.wires,
      couplings: this.couplings,
      defaultOmegaExpr,
      laplaceInitMode,
    };
  }
}

describe('Lista 1 — Rezystancja, impedancja, dzielniki, zamiana źródeł', () => {
  it('Zad. 1a: symbolic bridge Rab = 13/5 R', () => {
    const b = new TestCircuitBuilder();
    // A --R-- n1, B --R-- n2, n1--R--n2, n1--R--n3, n2--R--n3 (diag), n2--R--n3 (bottom-right)
    b.addTerminal('A', 'A', 'A');
    b.addTerminal('B', 'B', 'B');
    b.add2Pin('resistor', 'R1', 'A', 'n1', 'R');
    b.add2Pin('resistor', 'R2', 'B', 'n2', 'R');
    b.add2Pin('resistor', 'R3', 'n1', 'n2', 'R');
    b.add2Pin('resistor', 'R4', 'n1', 'n3', 'R');
    b.add2Pin('resistor', 'R5', 'n2', 'n3', 'R');
    b.add2Pin('resistor', 'R6', 'n2', 'n3', 'R');
    const tp = analyzeTwoPort(b.build());
    expect(tp.ok).toBe(true);
    expect(tp.zg.re).toBeCloseTo(13 / 5, 6);
    expect(tp.symbolicRLatex).toBe('\\frac{13}{5}R');
  });

  it('Zad. 1b: symbolic ladder/bridge Rab = 21/8 R', () => {
    const b = new TestCircuitBuilder();
    // From Lista 1 2025.pdf 1b: A--R--n1, n1--R--n2 (vert), n2--n4 (bottom-left wire to B via R)
    // Wait: n1--R--n3 (top-right), n2--R--n3 (mid-horiz), n3--R--n4 (right-vert), n2--R--n4 (bottom-right), B--R--n2
    b.addTerminal('A', 'A', 'A');
    b.addTerminal('B', 'B', 'B');
    b.add2Pin('resistor', 'R1', 'A', 'n1', 'R');
    b.add2Pin('resistor', 'R2', 'n1', 'n2', 'R');
    b.add2Pin('resistor', 'R3', 'n1', 'n3', 'R');
    b.add2Pin('resistor', 'R4', 'n2', 'n3', 'R');
    b.add2Pin('resistor', 'R5', 'n3', 'n4', 'R');
    b.add2Pin('resistor', 'R6', 'n2', 'n4', 'R');
    b.add2Pin('resistor', 'R7', 'B', 'n2', 'R');
    // Wait: check 1b diagram carefully: R6 connects B-side node to n4! Let's check exact resistance:
    // n3-n4 (R) in series with n4-n2 (R) = 2R, parallel with n3-n2 (R) = 2/3 R, in series with n1-n3 (R) = 5/3 R,
    // parallel with n1-n2 (R) = (5/3)/(8/3) = 5/8 R, plus A-n1 (R) + B-n2 (R) = 21/8 R!!
    const tp = analyzeTwoPort(b.build());
    expect(tp.ok).toBe(true);
    expect(tp.zg.re).toBeCloseTo(21 / 8, 6);
    expect(tp.symbolicRLatex).toBe('\\frac{21}{8}R');
  });

  it('Zad. 1c: Wheatstone bridge with switch open & closed -> Rab = 2 Ω in both states', () => {
    const makeBridge = (closed: boolean) => {
      const b = new TestCircuitBuilder();
      b.addTerminal('A', 'A', 'A');
      b.addTerminal('B', 'B', 'B');
      b.add2Pin('resistor', 'R1', 'A', 'L', '1');
      b.add2Pin('resistor', 'R2', 'L', 'B', '2');
      b.add2Pin('resistor', 'R4', 'A', 'R', '2');
      b.add2Pin('resistor', 'R3', 'R', 'B', '4');
      b.add2Pin('switch_spst', 'w', 'L', 'R', '', { switchMode: closed ? 'closed' : 'open' });
      return b.build();
    };
    expect(analyzeTwoPort(makeBridge(false)).zg.re).toBeCloseTo(2, 6);
    expect(analyzeTwoPort(makeBridge(true)).zg.re).toBeCloseTo(2, 6);
  });

  it('Zad. 2 & 3a, 3b: Math canvas solve() finds Rx = 12 Ω and infinite ladders 3R, 2R', () => {
    const ws = evaluateWorksheet([
      { id: '1', x: 0, y: 0, expr: 'solve((6 // Rx) + Rx = 16, Rx)' },
      { id: '2', x: 0, y: 50, expr: 'solve(Rab = R + (6*R // Rab), Rab)' },
      { id: '3', x: 0, y: 100, expr: 'solve(Rab2 = (6*R) // (R + Rab2), Rab2)' },
    ]);
    const r1 = ws.results['1'].value;
    expect(r1?.kind).toBe('solutions');
    if (r1?.kind === 'solutions') {
      expect(r1.entries[0].val.re).toBeCloseTo(12, 6);
    }
    const r2 = ws.results['2'].value;
    if (r2?.kind === 'solutions') {
      expect(r2.entries[0].symbolicLatex).toBe('3R');
    }
    const r3 = ws.results['3'].value;
    if (r3?.kind === 'solutions') {
      expect(r3.entries[0].symbolicLatex).toBe('2R');
    }
  });

  it('Zad. 6 (Lista 1): Source transformation circuit -> I = 1 mA', () => {
    const b = new TestCircuitBuilder();
    b.addGround('gnd');
    b.add2Pin('current_source', 'J', 'gnd', 'n1', '', {
      source: { ...defaultSourceConfig('dc'), dcExpr: '10m' },
    });
    b.add2Pin('resistor', 'R1', 'n1', 'gnd', '2k');
    // 8V arrow points LEFT: tail at n2, head at n1
    b.add2Pin('voltage_source', 'E1', 'n2', 'n1', '', {
      source: { ...defaultSourceConfig('dc'), dcExpr: '8' },
    });
    b.add2Pin('resistor', 'R2', 'n2', 'n3', '4k');
    const rMid = b.add2Pin('resistor', 'R3', 'n3', 'gnd', '6k');
    b.add2Pin('resistor', 'R4', 'n3', 'n4', '3k');
    b.add2Pin('voltage_source', 'E2', 'gnd', 'n4', '', {
      source: { ...defaultSourceConfig('dc'), dcExpr: '6' },
    });
    const sim = simulateCircuitSteadyState(b.build());
    expect(sim.ok).toBe(true);
    expect(sim.branches[rMid.id].current.re).toBeCloseTo(0.001, 6);
  });
});

describe('Lista 2 — Metoda symboliczna, wieloczęstotliwościowość, źródła sterowane, dopasowanie', () => {
  it('Lista 2 Zad. 1 & 2: Complex phasors & time conversion in Math Canvas', () => {
    const ws = evaluateWorksheet([
      { id: '1a', x: 0, y: 0, expr: 'U1a := rms_sin(12*sqrt(2), -7*pi/12)' },
      { id: '1b', x: 0, y: 40, expr: 'I1b := rms_cos(5*sqrt(2), 3*pi/4)' },
      { id: '1c', x: 0, y: 80, expr: 'U1c := rms_sin(10, 2*pi/3) + rms_cos(20, -pi/2)' },
      { id: '1d', x: 0, y: 120, expr: 'U1d := rms_sin(5, 75°) - rms_cos(4, -75°)' },
    ]);
    const u1a = ws.env['U1a'];
    if (u1a.kind === 'scalar') {
      expect(cAbs(u1a.val)).toBeCloseTo(12, 4);
      expect(cArgDeg(u1a.val)).toBeCloseTo(-105, 3);
    }
    const i1b = ws.env['I1b'];
    if (i1b.kind === 'scalar') {
      expect(cAbs(i1b.val)).toBeCloseTo(5, 4);
      expect(cArgDeg(i1b.val)).toBeCloseTo(-135, 3);
    }
    const u1c = ws.env['U1c'];
    if (u1c.kind === 'scalar') {
      expect(cAbs(u1c.val)).toBeCloseTo(12.2474, 3);
      expect(cArgDeg(u1c.val)).toBeCloseTo(30, 2);
    }
    const u1d = ws.env['U1d'];
    if (u1d.kind === 'scalar') {
      expect(cAbs(u1d.val)).toBeCloseTo(3.24, 2);
      expect(cArgDeg(u1d.val)).toBeCloseTo(124.1, 1);
    }
  });

  it('Lista 2 Zad. 4: RC AC circuit exact voltage divider uc(t) = 4√5 sin(1000t + 5π/9 - atan(0.5))', () => {
    const b = new TestCircuitBuilder();
    b.addGround('gnd');
    b.add2Pin('voltage_source', 'e', 'gnd', 'n1', '', {
      source: { ...defaultSourceConfig('ac_sin'), amplitudeExpr: '10', omegaExpr: '1000', phaseExpr: '5*pi/9' },
    });
    b.add2Pin('resistor', 'R', 'n1', 'n2', '50');
    const cComp = b.add2Pin('capacitor', 'C', 'n2', 'gnd', '10u');
    const sim = simulateCircuitSteadyState(b.build('1000'));
    expect(sim.ok).toBe(true);
    const ucPhasor = sim.branches[cComp.id].voltage;
    const amp = cAbs(ucPhasor) * Math.SQRT2;
    const phi = Math.atan2(ucPhasor.im, ucPhasor.re);
    // Exact: Xc = 100 Ohm, R = 50 Ohm => |Uc| = 10 * 100 / sqrt(50^2 + 100^2) = 4*sqrt(5) = 8.94427 V
    expect(amp).toBeCloseTo(4 * Math.sqrt(5), 4);
    expect(phi).toBeCloseTo((5 * Math.PI) / 9 - Math.atan(0.5), 4);
  });

  it('Mutually coupled inductors M: series aiding L_eq = L1 + L2 + 2M and opposing L1 + L2 - 2M', () => {
    const testSeriesCoupled = (dot2: 0 | 1) => {
      const b = new TestCircuitBuilder();
      b.addGround('B');
      b.addTerminal('A', 'A', 'A');
      b.addTerminal('B', 'B', 'B');
      const l1 = b.add2Pin('inductor', 'L1', 'A', 'mid', '2');
      const l2 = b.add2Pin('inductor', 'L2', 'mid', 'B', '3');
      b.couplings.push({ id: 'M1', label: 'M', l1Id: l1.id, l2Id: l2.id, mExpr: '1', dot1: 0, dot2 });
      return analyzeTwoPort(b.build('2'));
    };
    // At omega = 2: aiding => L_eq = 2 + 3 + 2(1) = 7 H => Z = 14j
    expect(testSeriesCoupled(0).zg.im).toBeCloseTo(14, 5);
    // Opposing => L_eq = 2 + 3 - 2(1) = 3 H => Z = 6j
    expect(testSeriesCoupled(1).zg.im).toBeCloseTo(6, 5);
  });

  it('Metoda symboliczna Zad. 4: Multi-frequency superposition (ω=1, 2, 3) -> u(t) = 2√2 sin(t+π/2) + 2√2 sin(2t-π/2)', () => {
    const b = new TestCircuitBuilder();
    b.addGround('gnd');
    // Left branch: e1(t) = 3*sqrt(2)*sin(t) UP (gnd -> nL)
    b.add2Pin('voltage_source', 'e1', 'gnd', 'nL', '', {
      source: { ...defaultSourceConfig('ac_sin'), amplitudeExpr: '3*sqrt(2)', omegaExpr: '1', phaseExpr: '0' },
    });
    // C = 1 between nL and nM
    b.add2Pin('capacitor', 'C', 'nL', 'nM', '1');
    // R = 2/3 between nM and gnd
    const rComp = b.add2Pin('resistor', 'R', 'nM', 'gnd', '2/3');
    // L = 1 between nM and nR
    b.add2Pin('inductor', 'L', 'nM', 'nR', '1');
    // e2(t) = 12*sin(2t + pi/4) UP (gnd -> nR)
    b.add2Pin('voltage_source', 'e2', 'gnd', 'nR', '', {
      source: { ...defaultSourceConfig('ac_sin'), amplitudeExpr: '12', omegaExpr: '2', phaseExpr: 'pi/4' },
    });
    // iz(t) = 5*sqrt(2)*sin(3t) from nL -> nR (Wait: notice nL and nR are both pinned to ideal voltage sources e1, e2, so iz doesn't affect u(t)!)
    b.add2Pin('current_source', 'iz', 'nL', 'nR', '', {
      source: { ...defaultSourceConfig('ac_sin'), amplitudeExpr: '5*sqrt(2)', omegaExpr: '3', phaseExpr: '0' },
    });

    const sim = simulateCircuitSteadyState(b.build());
    expect(sim.ok).toBe(true);
    expect(sim.mode).toBe('multi_freq');
    const br = sim.branches[rComp.id];
    // Verify u(t) at several t values against exact answer: 2*sqrt(2)*sin(t + pi/2) + 2*sqrt(2)*sin(2t - pi/2)
    for (const t of [0, 0.3, 1.1, 2.5, 4.7]) {
      const expected = 2 * Math.SQRT2 * Math.sin(t + Math.PI / 2) + 2 * Math.SQRT2 * Math.sin(2 * t - Math.PI / 2);
      expect(br.evalVoltage(t)).toBeCloseTo(expected, 4);
    }
  });

  it('Metoda symboliczna Zad. 5: CCVS dependent source ρ·i(t) -> u2(t) = 2 sin(2t - 3π/4)', () => {
    const b = new TestCircuitBuilder();
    b.addGround('gnd');
    // Left node n1: C1=1/2, R1=1, iz(t)=12 sin(2t - 3pi/4) UP (gnd->n1) in parallel
    b.add2Pin('capacitor', 'C1', 'n1', 'gnd', '1/2');
    b.add2Pin('resistor', 'R1', 'n1', 'gnd', '1');
    b.add2Pin('current_source', 'iz', 'gnd', 'n1', '', {
      source: { ...defaultSourceConfig('ac_sin'), amplitudeExpr: '12', omegaExpr: '2', phaseExpr: '-3*pi/4' },
    });
    // Between n1 and n2: L=1 in parallel with series (R2=1, C2=1/2)
    b.add2Pin('inductor', 'L', 'n1', 'n2', '1');
    const r2 = b.add2Pin('resistor', 'R2', 'n1', 'nMid', '1');
    b.add2Pin('capacitor', 'C2', 'nMid', 'n2', '1/2');
    // Right branch: CCVS rho*i(t) pointing UP (gnd -> n2), controlled by current through R2 (n1 -> nMid), rho = 1/2
    b.add2Pin('ccvs', 'Ed', 'gnd', 'n2', '1/2', { controlRef: r2.label, controlPolarity: 1 });
    b.addTerminal('A', 'n2', 'A');
    const sim = simulateCircuitSteadyState(b.build('2'));
    expect(sim.ok).toBe(true);
    const nodeA = sim.nodes.find((n) => n.name === 'A')!;
    for (const t of [0, 0.5, 1.7, 3.1]) {
      expect(nodeA.evalPotential(t)).toBeCloseTo(2 * Math.sin(2 * t - (3 * Math.PI) / 4), 4);
    }
  });

  it('Metoda symboliczna Zad. 7: CCCS dependent source β·i(t) + Max Power Transfer -> P_dys = 9/4 W', () => {
    const b = new TestCircuitBuilder();
    b.addGround('gnd');
    // e(t) = 4 sin(2t + pi/4) UP (gnd -> n1), R1=1 (n1->n2), C=1/2 (n2->nA) with i(t) pointing LEFT (nA -> n2)!!
    // Look carefully at Zad 7 diagram: arrow i(t) points LEFT into C (from R2/L node toward R1)!
    b.add2Pin('voltage_source', 'e', 'gnd', 'n1', '', {
      source: { ...defaultSourceConfig('ac_sin'), amplitudeExpr: '4', omegaExpr: '2', phaseExpr: 'pi/4' },
    });
    b.add2Pin('resistor', 'R1', 'n1', 'n2', '1');
    const cComp = b.add2Pin('capacitor', 'C', 'nA', 'n2', '1/2'); // pin0=nA, pin1=n2 so i flows nA->n2 (LEFT)
    b.add2Pin('resistor', 'R2', 'nA', 'gnd', '4');
    b.add2Pin('inductor', 'L', 'nA', 'gnd', '2');
    // CCCS beta*i(t) pointing DOWN (nA -> gnd), beta = 1/2
    b.add2Pin('cccs', 'Jd', 'nA', 'gnd', '1/2', { controlRef: cComp.label, controlPolarity: 1 });
    b.addTerminal('A', 'nA', 'A');
    b.addTerminal('B', 'gnd', 'B');

    const tp = analyzeTwoPort(b.build('2'));
    expect(tp.ok).toBe(true);
    // Exact answers from Zad 7: Eg = (6+12j)/5, Ig = 3j, Zg = (4-2j)/5, Yg = 1 + 0.5j, Pdys = 9/4, parallel R0=1, L0=1
    expect(tp.eg.re).toBeCloseTo(6 / 5, 4);
    expect(tp.eg.im).toBeCloseTo(12 / 5, 4);
    expect(tp.ig.re).toBeCloseTo(0, 4);
    expect(tp.ig.im).toBeCloseTo(3, 4);
    expect(tp.zg.re).toBeCloseTo(4 / 5, 4);
    expect(tp.zg.im).toBeCloseTo(-2 / 5, 4);
    expect(tp.matching?.pMax).toBeCloseTo(9 / 4, 4);
    expect(tp.matching?.parallel.r0).toBeCloseTo(1, 4);
    expect(tp.matching?.parallel.elementKind).toBe('L');
    expect(tp.matching?.parallel.elementValue).toBeCloseTo(1, 4);
  });

  it('Metoda symboliczna Zad. 8: VCCS dependent source γ·u(t) + Max Power Transfer -> P_dys = 25/12 W', () => {
    const b = new TestCircuitBuilder();
    b.addGround('gnd');
    // e(t) = 2 sin(0.5t - pi/4) UP (gnd->n1), R1=1/2 || L=4/5 between n1 and nA; u(t) arrow RIGHT (V(nA) - V(n1) or V(n1)-V(nA)? Wait: in Polish diagrams arrow points toward higher potential or voltage drop — let's check!)
    // Actually in Zad 8 diagram: u(t) arrow points RIGHT from left of R1 to right of R1. Let's check both signs; in Polish convention arrow points from - to + (or potential drop):
    // Wait: Zg = (3+2j)/13 -> Yg = 3 - 2j! Let's check Yg at omega = 1/2:
    // Y_{R2,C} = 1 / (1 + 1/(j*0.5*2)) = 1 / (1 - j) = 0.5 + 0.5j.
    // Y_{R1} = 2, Y_{L} = 1/(j*0.5*4/5) = -2.5j => Y_{R1||L} = 2 - 2.5j.
    // Sum without VCCS = 2.5 - 2j! To get Yg = 3 - 2j, VCCS adds +0.5 (gamma = +1/2) conductance in parallel with A-B!
    // When e=0, n1=gnd, so V(nA) - V(n1) = V(nA). VCCS arrow points DOWN (nA -> gnd) with J = +gamma * V(nA), so u(t) = V(nA) - V(n1)!
    b.add2Pin('voltage_source', 'e', 'gnd', 'n1', '', {
      source: { ...defaultSourceConfig('ac_sin'), amplitudeExpr: '2', omegaExpr: '1/2', phaseExpr: '-pi/4' },
    });
    const r1 = b.add2Pin('resistor', 'R1', 'nA', 'n1', '1/2'); // u = V(nA) - V(n1)
    b.add2Pin('inductor', 'L', 'nA', 'n1', '4/5');
    b.add2Pin('resistor', 'R2', 'nA', 'nMid', '1');
    b.add2Pin('capacitor', 'C', 'nMid', 'gnd', '2');
    b.add2Pin('vccs', 'Jd', 'nA', 'gnd', '1/2', { controlRef: r1.label, controlPolarity: 1 });
    b.addTerminal('A', 'nA', 'A');
    b.addTerminal('B', 'gnd', 'B');

    const tp = analyzeTwoPort(b.build('1/2'));
    expect(tp.ok).toBe(true);
    expect(tp.yg.re).toBeCloseTo(3, 4);
    expect(tp.yg.im).toBeCloseTo(-2, 4);
    expect(tp.zg.re).toBeCloseTo(3 / 13, 4);
    expect(tp.zg.im).toBeCloseTo(2 / 13, 4);
    expect(tp.matching?.pMax).toBeCloseTo(25 / 12, 4);
    expect(tp.matching?.parallel.r0).toBeCloseTo(1 / 3, 4);
    expect(tp.matching?.parallel.elementKind).toBe('C');
    expect(tp.matching?.parallel.elementValue).toBeCloseTo(4, 4);
  });
});

describe('Lista 3 — Thevenin, Superpozycja, MPO, MNW, układy równań', () => {
  it('Lista 3 Zad. 2: AC Thevenin exact Zg = 26/15 + 49/120 j, Eg = (48-6j)/45', () => {
    const b = new TestCircuitBuilder();
    b.addGround('b');
    b.add2Pin('inductor', 'L', 'n1', 'b', '3');
    b.add2Pin('resistor', 'R1', 'n1', 'n2', '1');
    b.add2Pin('current_source', 'Iz', 'n1', 'n2', '', {
      source: { ...defaultSourceConfig('phasor'), phasorExpr: '2 + 3j', omegaExpr: '2' },
    });
    b.add2Pin('resistor', 'R2', 'n2', 'b', '2');
    b.add2Pin('capacitor', 'C', 'n2', 'a', '4');
    b.addTerminal('A', 'a', 'A');
    b.addTerminal('B', 'b', 'B');
    const tp = analyzeTwoPort(b.build('2'));
    expect(tp.ok).toBe(true);
    // Exact analytical Zg = (2 || (1 + 6j)) - j/8 = 26/15 + (8/15 - 1/8)j = 1.7333 + 0.4083j
    expect(tp.zg.re).toBeCloseTo(26 / 15, 4);
    expect(tp.zg.im).toBeCloseTo(8 / 15 - 1 / 8, 4);
    // Exact Eg = (2+3j)*1 * 2 / (3+6j) = (48 - 6j)/45
    expect(tp.eg.re).toBeCloseTo(48 / 45, 4);
    expect(tp.eg.im).toBeCloseTo(-6 / 45, 4);
  });

  it('Lista 3 Zad. 3: Max power transfer Pmax = 1.78 W', () => {
    const b = new TestCircuitBuilder();
    b.addGround('B');
    b.add2Pin('current_source', 'iz', 'B', 'n1', '', {
      source: { ...defaultSourceConfig('ac_sin'), amplitudeExpr: '2*sqrt(2)', omegaExpr: '2', phaseExpr: 'pi/2' },
    });
    b.add2Pin('capacitor', 'C', 'n1', 'B', '0.25');
    b.add2Pin('resistor', 'R1', 'n1', 'B', '4');
    b.add2Pin('inductor', 'L', 'n1', 'n2', '0.75');
    b.add2Pin('resistor', 'R2', 'n2', 'A', '1');
    b.addTerminal('A', 'A', 'A');
    b.addTerminal('B', 'B', 'B');
    const tp = analyzeTwoPort(b.build('2'));
    expect(tp.ok).toBe(true);
    expect(tp.matching?.pMax).toBeCloseTo(1.78, 2);
  });

  it('Lista 3 Zad. 5 & 6: MPO & MNW exact answers (I1=3A, I2=4A, I3=-1A; V2=0, V3=0)', () => {
    // Zad 5
    const b5 = new TestCircuitBuilder();
    b5.addGround('gnd');
    b5.add2Pin('voltage_source', 'E1', 'gnd', 'n1', '', { source: { ...defaultSourceConfig('dc'), dcExpr: '10' } });
    const r1 = b5.add2Pin('resistor', 'R1', 'n1', 'nTop', '2');
    const r2 = b5.add2Pin('resistor', 'R2', 'nTop', 'gnd', '1');
    const r3 = b5.add2Pin('resistor', 'R3', 'nTop', 'n3', '1');
    b5.add2Pin('voltage_source', 'E3', 'gnd', 'n3', '', { source: { ...defaultSourceConfig('dc'), dcExpr: '5' } });
    const sim5 = simulateCircuitSteadyState(b5.build());
    expect(sim5.branches[r1.id].current.re).toBeCloseTo(3, 5);
    expect(sim5.branches[r2.id].current.re).toBeCloseTo(4, 5);
    expect(sim5.branches[r3.id].current.re).toBeCloseTo(-1, 5);

    const methods5 = analyzeCircuitMethods(b5.build());
    expect(methods5.ok).toBe(true);
    expect(methods5.mpo.meshes.length).toBe(2);
    expect(methods5.superposition.sources.length).toBe(2);

    // Zad 6: V2 = 0, V3 = 0
    const b6 = new TestCircuitBuilder();
    b6.addGround('V0');
    b6.addTerminal('V2', 'V2', 'node');
    b6.addTerminal('V3', 'V3', 'node');
    // Top branch: R1=5/4 + E1=15V pointing LEFT (head at V2 side, tail at V3 side)
    b6.add2Pin('resistor', 'R1', 'V2', 'nTopMid', '5/4');
    b6.add2Pin('voltage_source', 'E1', 'V3', 'nTopMid', '', { source: { ...defaultSourceConfig('dc'), dcExpr: '15' } });
    // Middle: V2 -- R(5) -- V1 -- R(5) -- V3
    b6.add2Pin('resistor', 'Ra', 'V2', 'V1', '5');
    b6.add2Pin('resistor', 'Rb', 'V1', 'V3', '5');
    // V0 -> V1: E4 = 5V UP
    b6.add2Pin('voltage_source', 'E4', 'V0', 'V1', '', { source: { ...defaultSourceConfig('dc'), dcExpr: '5' } });
    // Left bottom: V2 -- R2(1) -- nBL -- E2(13V pointing RIGHT: nBL -> V0)
    b6.add2Pin('resistor', 'R2', 'V2', 'nBL', '1');
    b6.add2Pin('voltage_source', 'E2', 'nBL', 'V0', '', { source: { ...defaultSourceConfig('dc'), dcExpr: '13' } });
    // Right bottom: V0 -- R3(80) -- nBR -- J3(11A UP: nBR -> V3)
    b6.add2Pin('resistor', 'R3', 'V0', 'nBR', '80');
    b6.add2Pin('current_source', 'J3', 'nBR', 'V3', '', { source: { ...defaultSourceConfig('dc'), dcExpr: '11' } });

    const sim6 = simulateCircuitSteadyState(b6.build());
    expect(sim6.ok).toBe(true);
    expect(sim6.nodes.find((n) => n.name === 'V2')?.potential.re).toBeCloseTo(0, 5);
    expect(sim6.nodes.find((n) => n.name === 'V3')?.potential.re).toBeCloseTo(0, 5);
  });

  it('Przykładowe układy DC Zad. 1: Math Canvas linsolve() matches I1=0.0088, I2=0.0057, I3=0.0145', () => {
    const ws = evaluateWorksheet([
      { id: '1', x: 0, y: 0, expr: 'U1 := 12' },
      { id: '2', x: 0, y: 30, expr: 'U2 := 6' },
      { id: '3', x: 0, y: 60, expr: 'R1 := 600' },
      { id: '4', x: 0, y: 90, expr: 'R2 := 100' },
      { id: '5', x: 0, y: 120, expr: 'R3 := 600' },
      { id: '6', x: 0, y: 150, expr: 'R4 := 800' },
      {
        id: '7',
        x: 0,
        y: 180,
        expr: 'linsolve([I1*(R1+R3) + I3*R2 = U1, I2*R4 + I3*R2 = U2, I1 + I2 - I3 = 0], [I1, I2, I3])',
      },
    ]);
    expect(ws.results['7'].error).toBeUndefined();
    expect(ws.realEnv['I1']).toBeCloseTo(0.0088, 3);
    expect(ws.realEnv['I2']).toBeCloseTo(0.0057, 3);
    expect(ws.realEnv['I3']).toBeCloseTo(0.0145, 3);
  });
});

describe('Lista 4a & 4b — Transformata Laplace’a i stany nieustalone (t ≥ 0)', () => {
  it('Lista 4a Zad. 1 & 2: Forward Laplace transforms', () => {
    // 1c: e^(-2t)*1(t-1) -> e^(-2)*e^(-s)/(s+2)
    const r1c = computeForwardLaplace(parseMath('exp(-2*t)*1(t-1)'));
    expect(r1c.ok).toBe(true);
    expect(r1c.delayedTerms.length).toBe(1);
    expect(r1c.delayedTerms[0].delay).toBeCloseTo(1, 6);
    expect(r1c.delayedTerms[0].num[0] / r1c.delayedTerms[0].den[1]).toBeCloseTo(Math.exp(-2), 5);

    // 2d: (t+2)^2 * 1(t-1) -> e^(-s) * (2 + 6s + 9s^2) / s^3
    const r2d = computeForwardLaplace(parseMath('(t+2)^2 * 1(t-1)'));
    expect(r2d.ok).toBe(true);
    expect(r2d.delayedTerms[0].delay).toBeCloseTo(1, 6);
    // Check value at s = 1: (2 + 6 + 9)/1 = 17
    const dt2d = r2d.delayedTerms[0];
    const valAt1 =
      dt2d.num.reduce((acc, c, k) => acc + c * Math.pow(1, k), 0) /
      dt2d.den.reduce((acc, c, k) => acc + c * Math.pow(1, k), 0);
    expect(valAt1).toBeCloseTo(17, 5);

    // 2f: t * e^(-3t) * sin(2t) * 1(t) -> 4(s+3) / ((s+3)^2 + 4)^2
    const r2f = computeForwardLaplace(parseMath('t*exp(-3*t)*sin(2*t)*1(t)'));
    expect(r2f.ok).toBe(true);
    // Check at s = 1: 4*4 / (16 + 4)^2 = 16 / 400 = 0.04
    const dt2f = r2f.delayedTerms[0];
    const v2f =
      dt2f.num.reduce((acc, c, k) => acc + c * Math.pow(1, k), 0) /
      dt2f.den.reduce((acc, c, k) => acc + c * Math.pow(1, k), 0);
    expect(v2f).toBeCloseTo(0.04, 6);
  });

  it('Lista 4a Zad. 4a–m: Inverse Laplace transforms (complex, repeated, improper delta, delays)', () => {
    // 4c: s^3 / (s^2 + 1)^2 -> cos(t) - 0.5*t*sin(t)
    const inv4c = computeInverseLaplace(parseMath('s^3 / (s^2 + 1)^2'));
    for (const t of [0, 0.7, 1.5, 3.2]) {
      expect(inv4c.evalTime(t)).toBeCloseTo(Math.cos(t) - 0.5 * t * Math.sin(t), 5);
    }

    // 4e: (s+1)^2 / (s+2)^3 -> e^(-2t)*(1 - 2t + 0.5*t^2)
    const inv4e = computeInverseLaplace(parseMath('(s+1)^2 / (s+2)^3'));
    for (const t of [0, 0.5, 1.2, 2.5]) {
      expect(inv4e.evalTime(t)).toBeCloseTo(Math.exp(-2 * t) * (1 - 2 * t + 0.5 * t * t), 5);
    }

    // 4g: (e^(-s) + e^(-2*s)) / ((s+1)*(s+2)^2)
    const inv4g = computeInverseLaplace(parseMath('(e^(-s) + e^(-2*s)) / ((s+1)*(s+2)^2)'));
    const g = (tau: number) => (tau < 0 ? 0 : Math.exp(-tau) - Math.exp(-2 * tau) * (1 + tau));
    for (const t of [0.5, 1.5, 2.5, 4.0]) {
      expect(inv4g.evalTime(t)).toBeCloseTo(g(t - 1) + g(t - 2), 5);
    }

    // 4h: (s+2) / (s^4 + 5s^3 + 7s^2 + 3s) = (s+2)/(s*(s+1)^2*(s+3))
    const inv4h = computeInverseLaplace(parseMath('(s+2)/(s^4 + 5*s^3 + 7*s^2 + 3*s)'));
    // Exact: 2/3 - (3/4)*e^(-t) - (1/2)*t*e^(-t) + (1/12)*e^(-3t)
    for (const t of [0, 0.5, 1.5, 3.0]) {
      const exact = 2 / 3 - 0.75 * Math.exp(-t) - 0.5 * t * Math.exp(-t) + (1 / 12) * Math.exp(-3 * t);
      expect(inv4h.evalTime(t)).toBeCloseTo(exact, 5);
    }

    // 4l: (s^2 - s + 1)/(s^2 + 2s + 4) -> delta(t) + e^(-t)*(-3*cos(sqrt(3)*t))
    const inv4l = computeInverseLaplace(parseMath('(s^2 - s + 1)/(s^2 + 2*s + 4)'));
    expect(inv4l.hasImpulse).toBe(true);
    for (const t of [0.1, 0.8, 2.0]) {
      expect(inv4l.evalTime(t)).toBeCloseTo(-3 * Math.exp(-t) * Math.cos(Math.sqrt(3) * t), 5);
    }
  });

  it('Lista 4a Zad. 5: Zero-IC RLC transient after closing switch K -> exact steady & transient split', () => {
    const b = new TestCircuitBuilder();
    b.addGround('gnd');
    b.add2Pin('voltage_source', 'E', 'gnd', 'n1', '', { source: { ...defaultSourceConfig('dc'), dcExpr: '2' } });
    b.add2Pin('resistor', 'R1', 'n1', 'n2', '1');
    b.add2Pin('switch_spst', 'K', 'n2', 'nA', '', { switchMode: 'close_at_t0' });
    b.add2Pin('resistor', 'R2', 'nA', 'nC', '1');
    b.add2Pin('capacitor', 'C', 'nC', 'gnd', '1');
    b.add2Pin('inductor', 'L', 'nA', 'gnd', '1');

    const res = solveCircuitLaplace(b.build('1', 'zero'));
    expect(res.ok).toBe(true);
    const uL = res.signals['U:L'];
    expect(uL).toBeDefined();
    // Analytic check: Z_right(s) = s || (1 + 1/s) = s(s+1)/(s^2+s+1).
    // U(s) = (2/s) * Z_right / (1 + Z_right) = (2/s) * s(s+1) / (2s^2 + 2s + 1) = (s+1)/(s^2 + s + 0.5)
    // = (s+0.5)/((s+0.5)^2 + 0.25) + 0.5/((s+0.5)^2 + 0.25)
    // => u(t) = e^(-0.5t) * (cos(0.5t) + sin(0.5t))! Steady state = 0!
    expect(uL.evalSteady(10)).toBeCloseTo(0, 5);
    for (const t of [0, 0.5, 1.5, 3.0]) {
      const exact = Math.exp(-0.5 * t) * (Math.cos(0.5 * t) + Math.sin(0.5 * t));
      expect(uL.evalTime(t)).toBeCloseTo(exact, 5);
    }
  });

  it('Lista 4a Zad. 7: SPDT changeover switch (pos 1 -> pos 2 at t=0) with e(t)=5e^{-t}1(t)', () => {
    const b = new TestCircuitBuilder();
    b.addGround('gnd');
    b.add2Pin('resistor', 'R1', 'nTop', 'gnd', '1');
    b.add2Pin('capacitor', 'C', 'nTop', 'gnd', '1/3');
    b.add2Pin('resistor', 'R2', 'nTop', 'nMid', '2/3');
    b.add2Pin('inductor', 'L', 'nMid', 'nSwC', '1');
    b.addSpdt('K', 'nSwC', 'nPos1', 'nPos2', '1_to_2_at_t0');
    b.add2Pin('voltage_source', 'E', 'gnd', 'nPos1', '', { source: { ...defaultSourceConfig('dc'), dcExpr: '4' } });
    b.add2Pin('voltage_source', 'e', 'gnd', 'nPos2', '', {
      source: { ...defaultSourceConfig('time_expr'), timeExpr: '5*exp(-t)*1(t)' },
    });

    const res = solveCircuitLaplace(b.build('1', 'steady_state'));
    expect(res.ok).toBe(true);
    // Check t<0 initial conditions: E=4V feeds R2=2/3 in series with R1=1 => total R = 5/3, i_L(0-) = -4/(5/3) = -12/5 = -2.4 A (since L pin0=nMid, pin1=nSwC)
    // u_C(0-) = 4 * (1 / (5/3)) = 2.4 V!
    const icC = res.initialConditions.find((ic) => ic.label === 'C');
    const icL = res.initialConditions.find((ic) => ic.label === 'L');
    expect(icC?.value).toBeCloseTo(2.4, 4);
    expect(Math.abs(icL?.value ?? 0)).toBeCloseTo(2.4, 4);
    // Continuity at t=0+: u_C(0+) MUST equal u_C(0-) = 2.4 V!
    expect(res.signals['U:C'].evalTime(0)).toBeCloseTo(2.4, 4);
    // As t -> infinity, e(t) -> 0 so u_C(t) -> 0!
    expect(res.signals['U:C'].evalTime(30)).toBeCloseTo(0, 4);
  });

  it('Lista 4b Zad. 1: Opening switch with 2 inductors -> automatic Dirac impulse u(t) = -4 δ(t)!', () => {
    const b = new TestCircuitBuilder();
    b.addGround('gnd');
    b.add2Pin('voltage_source', 'e', 'gnd', 'nSrc', '', { source: { ...defaultSourceConfig('dc'), dcExpr: '12' } });
    b.add2Pin('switch_spst', 'K', 'nSrc', 'nA', '', { switchMode: 'open_at_t0' });
    b.add2Pin('inductor', 'L1', 'nA', 'n1', '1');
    b.add2Pin('resistor', 'R1', 'n1', 'gnd', '3');
    b.add2Pin('inductor', 'L2', 'nA', 'n2', '2');
    b.add2Pin('resistor', 'R2', 'n2', 'gnd', '6');
    b.addTerminal('A', 'nA', 'A');

    const res = solveCircuitLaplace(b.build('1', 'steady_state'));
    expect(res.ok).toBe(true);
    const vA = res.signals['V:A'];
    expect(vA).toBeDefined();
    expect(vA.hasImpulse).toBe(true);
    expect(vA.impulseLatex).toContain('-4');
    expect(vA.impulseLatex).toContain('\\delta');
    // For t > 0, fluxes annihilate -> V_A(t) = 0!
    expect(vA.evalTime(0.5)).toBeCloseTo(0, 5);
  });

  it('Lista 4b Zad. 2: Rectangular pulse + explicit initial condition u(0-) = U0', () => {
    const b = new TestCircuitBuilder();
    b.addGround('gnd');
    b.add2Pin('voltage_source', 'e', 'gnd', 'n1', '', {
      source: { ...defaultSourceConfig('time_expr'), timeExpr: 'E*(1(t) - 1(t - T))' },
    });
    b.add2Pin('resistor', 'R', 'n1', 'n2', 'R');
    b.add2Pin('capacitor', 'C', 'n2', 'gnd', 'C', { useExplicitInitial: true, initialExpr: 'U0' });

    const env = { E: 10, T: 2, R: 1, C: 1, U0: 4 };
    const res = solveCircuitLaplace(b.build('1', 'zero'), env);
    expect(res.ok).toBe(true);
    const uC = res.signals['U:C'];
    // Exact RC response:
    // For 0 <= t < T: u(t) = 10 + (4 - 10)*e^(-t) = 10 - 6*e^(-t)
    // For t >= T: u(t) = (10 - 6*e^(-t)) - 10*(1 - e^(-(t-2)))
    expect(uC.evalTime(0)).toBeCloseTo(4, 5);
    expect(uC.evalTime(1)).toBeCloseTo(10 - 6 * Math.exp(-1), 5);
    expect(uC.evalTime(3)).toBeCloseTo(10 - 6 * Math.exp(-3) - 10 * (1 - Math.exp(-1)), 5);
  });

  it('Lista 4b Zad. 3: Delayed ramp (t-1)1(t-1) + exponential e^(-t)1(t) sources in RLC circuit', () => {
    const b = new TestCircuitBuilder();
    b.addGround('gnd');
    b.add2Pin('resistor', 'R1', 'n1', 'gnd', '3');
    b.add2Pin('current_source', 'iz1', 'n1', 'n2', '', {
      source: { ...defaultSourceConfig('time_expr'), timeExpr: 'exp(-t)*1(t)' },
    });
    b.add2Pin('resistor', 'R2', 'n2', 'gnd', '1');
    b.add2Pin('capacitor', 'C2', 'n2', 'gnd', '3');
    b.add2Pin('inductor', 'L1', 'n1', 'n3', '2');
    b.add2Pin('current_source', 'iz2', 'n2', 'n3', '', {
      source: { ...defaultSourceConfig('time_expr'), timeExpr: '(t - 1)*1(t - 1)' },
    });
    b.add2Pin('capacitor', 'C1', 'n3', 'gnd', '1');

    const res = solveCircuitLaplace(b.build('1', 'zero'));
    expect(res.ok).toBe(true);
    const iC2 = res.signals['I:C2'];
    expect(iC2).toBeDefined();
    // At t=0+, iz1(0+)=1 enters n2; capacitor C2 (initially 0V) acts as short -> all 1A goes into C2!
    expect(iC2.evalTime(0)).toBeCloseTo(1, 4);
    expect(Number.isFinite(iC2.evalTime(2.5))).toBe(true);
  });
});
