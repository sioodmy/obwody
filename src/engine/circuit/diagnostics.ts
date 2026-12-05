import {
  type CircuitComponent,
  type CircuitData,
  getComponentWorldPins,
} from '../../types/circuit';
import type { CircuitSimResult, TwoPortResult } from '../../types/analysis';
import { evalSimpleExprToComplex } from '../math/evaluator';
import type { RealEnv } from '../math/laplace';
import { buildNetlist } from './netlist';

export type DiagnosticSeverity = 'error' | 'warning' | 'info';

export type DiagnosticAction =
  | { kind: 'select_tool'; tool: 'ground' | 'wire' | 'terminal' | 'voltage_source'; label: string }
  | { kind: 'select_component'; componentId: string; label: string }
  | { kind: 'open_tab'; tab: 'sim' | 'twoport' | 'methods' | 'laplace'; label: string }
  | { kind: 'define_var'; varName: string; defaultValue: string; label: string };

export interface CircuitDiagnosticItem {
  id: string;
  severity: DiagnosticSeverity;
  title: string;
  detail: string;
  componentIds?: string[];
  action?: DiagnosticAction;
}

export interface FloatingPinInfo {
  compId: string;
  compLabel: string;
  pinIndex: number;
  x: number;
  y: number;
}

export interface CircuitDiagnostics {
  items: CircuitDiagnosticItem[];
  floatingPins: FloatingPinInfo[];
  /** Keys "compId:pinIdx" for pins that are not connected to any wire or other pin */
  openPinKeys: Set<string>;
  /** True when there is at least one error or warning worth surfacing in the canvas banner */
  hasActionableIssue: boolean;
  /** True when simulation itself failed */
  isBroken: boolean;
  /** Simple helper info for Two-Port checklist */
  hasTerminalA: boolean;
  hasTerminalB: boolean;
  hasExplicitGround: boolean;
  hasIndependentSource: boolean;
}

function pointOnSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): boolean {
  const minX = Math.min(ax, bx) - 1;
  const maxX = Math.max(ax, bx) + 1;
  const minY = Math.min(ay, by) - 1;
  const maxY = Math.max(ay, by) + 1;
  if (px < minX || px > maxX || py < minY || py > maxY) return false;
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return Math.hypot(px - ax, py - ay) <= 1;
  const cross = Math.abs((px - ax) * dy - (py - ay) * dx);
  return cross / Math.sqrt(lenSq) <= 1.0;
}

const KNOWN_MATH_IDENTS = new Set([
  'pi',
  'e',
  'j',
  'i',
  't',
  's',
  'sqrt',
  'sin',
  'cos',
  'tan',
  'atan',
  'atan2',
  'exp',
  'ln',
  'log',
  'abs',
  'u',
  'delta',
  'deg',
  'rad',
  'ohm',
  'Ohm',
  'k',
  'm',
  'M',
  'G',
  'n',
  'p',
  'Hz',
  'kHz',
  'MHz',
  'V',
  'mV',
  'kV',
  'A',
  'mA',
  'uA',
  'F',
  'mF',
  'uF',
  'nF',
  'pF',
  'H',
  'mH',
  'uH',
  'W',
  'S',
]);

/** Extract likely undefined variable identifier from a failed expression */
export function extractUndefinedVarName(expr: string, env: RealEnv): string | null {
  const matches = expr.match(/[A-Za-z_][A-Za-z0-9_]*/g);
  if (!matches) return null;
  for (const token of matches) {
    if (KNOWN_MATH_IDENTS.has(token)) continue;
    if (token in env) continue;
    return token;
  }
  return null;
}

/**
 * Find all component pins that don't touch any wire segment or any other component's pin.
 */
export function findFloatingPins(circuit: CircuitData): FloatingPinInfo[] {
  if (circuit.components.length === 0) return [];

  const allPins: Array<{ comp: CircuitComponent; pinIndex: number; x: number; y: number }> = [];
  const pinCountAtCoord = new Map<string, number>();

  for (const comp of circuit.components) {
    for (const p of getComponentWorldPins(comp)) {
      allPins.push({ comp, pinIndex: p.index, x: p.x, y: p.y });
      const key = `${p.x},${p.y}`;
      pinCountAtCoord.set(key, (pinCountAtCoord.get(key) ?? 0) + 1);
    }
  }

  const touchesWire = (x: number, y: number): boolean => {
    for (const wire of circuit.wires) {
      for (let i = 0; i < wire.points.length - 1; i++) {
        const a = wire.points[i];
        const b = wire.points[i + 1];
        if (pointOnSegment(x, y, a.x, a.y, b.x, b.y)) return true;
      }
    }
    return false;
  };

  const floating: FloatingPinInfo[] = [];

  for (const comp of circuit.components) {
    const pins = getComponentWorldPins(comp);
    if (comp.kind === 'switch_spdt') {
      // For SPDT, common pin 0 must be connected, and at least one of throws 1/2 must be connected
      const conn = pins.map(
        (p) => (pinCountAtCoord.get(`${p.x},${p.y}`) ?? 0) > 1 || touchesWire(p.x, p.y)
      );
      if (!conn[0]) {
        floating.push({ compId: comp.id, compLabel: comp.label, pinIndex: 0, x: pins[0].x, y: pins[0].y });
      }
      if (!conn[1] && !conn[2]) {
        floating.push({ compId: comp.id, compLabel: comp.label, pinIndex: 1, x: pins[1].x, y: pins[1].y });
      }
      continue;
    }

    for (const p of pins) {
      const touchesOtherPin = (pinCountAtCoord.get(`${p.x},${p.y}`) ?? 0) > 1;
      if (!touchesOtherPin && !touchesWire(p.x, p.y)) {
        floating.push({
          compId: comp.id,
          compLabel: comp.label,
          pinIndex: p.index,
          x: p.x,
          y: p.y,
        });
      }
    }
  }

  return floating;
}

/**
 * Inspect circuit topology, component expressions, and simulation results
 * to produce plain-Polish, student-friendly diagnostics and 1-click fixes.
 */
export function diagnoseCircuit(
  circuit: CircuitData,
  simResult: CircuitSimResult,
  twoPortResult: TwoPortResult,
  mathRealEnv: RealEnv
): CircuitDiagnostics {
  const comps = circuit.components;
  const hasTerminalA = comps.some((c) => c.kind === 'terminal' && (c.terminalRole === 'A' || c.label === 'A'));
  const hasTerminalB = comps.some((c) => c.kind === 'terminal' && (c.terminalRole === 'B' || c.label === 'B'));
  const hasExplicitGround = comps.some((c) => c.kind === 'ground');
  const hasIndependentSource = comps.some(
    (c) => c.kind === 'voltage_source' || c.kind === 'current_source'
  );

  const items: CircuitDiagnosticItem[] = [];
  const floatingPins = findFloatingPins(circuit);
  const openPinKeys = new Set(floatingPins.map((p) => `${p.compId}:${p.pinIndex}`));

  if (comps.length === 0) {
    return {
      items,
      floatingPins,
      openPinKeys,
      hasActionableIssue: false,
      isBroken: false,
      hasTerminalA,
      hasTerminalB,
      hasExplicitGround,
      hasIndependentSource,
    };
  }

  // Gentle early-building state (user just placed 1 element and hasn't wired yet)
  if (comps.length === 1 && circuit.wires.length === 0) {
    items.push({
      id: 'getting-started',
      severity: 'info',
      title: 'Zaczynamy budować obwód!',
      detail:
        'Postaw kolejne elementy (np. źródło E, rezystor R, masę GND), a potem kliknij niebieskie kółka na ich końcach, aby połączyć je przewodami.',
      action: { kind: 'select_tool', tool: 'wire', label: 'Narzędzie Przewód (W)' },
    });
    return {
      items,
      floatingPins,
      openPinKeys,
      hasActionableIssue: false,
      isBroken: false,
      hasTerminalA,
      hasTerminalB,
      hasExplicitGround,
      hasIndependentSource,
    };
  }

  // 1. Check controlled sources missing controlRef
  for (const comp of comps) {
    if (['vcvs', 'vccs', 'ccvs', 'cccs'].includes(comp.kind)) {
      const target = comp.controlRef
        ? comps.find((x) => x.id === comp.controlRef || x.label === comp.controlRef)
        : undefined;
      if (!target) {
        items.push({
          id: `missing-ctrl-${comp.id}`,
          severity: 'warning',
          title: `Źródło sterowane ${comp.label} nie ma elementu sterującego`,
          detail:
            'Kliknij to źródło i wybierz w panelu po prawej element, którego napięciem lub prądem ma być sterowane.',
          componentIds: [comp.id],
          action: { kind: 'select_component', componentId: comp.id, label: `Ustaw ${comp.label}` },
        });
      }
    }
  }

  // 2. Check component expressions referencing undefined variables or invalid syntax
  const reportedVars = new Set<string>();
  for (const comp of comps) {
    const exprsToCheck: Array<{ field: string; expr: string; defVal: string }> = [];
    if (['resistor', 'inductor', 'capacitor', 'vcvs', 'vccs', 'ccvs', 'cccs'].includes(comp.kind)) {
      exprsToCheck.push({ field: 'wartość', expr: comp.valueExpr, defVal: comp.kind === 'resistor' ? '10' : '1' });
    }
    if ((comp.kind === 'voltage_source' || comp.kind === 'current_source') && comp.source) {
      if (comp.source.kind === 'dc') {
        exprsToCheck.push({ field: 'wartość DC', expr: comp.source.dcExpr, defVal: '10' });
      } else if (comp.source.kind === 'ac_sin' || comp.source.kind === 'ac_cos') {
        exprsToCheck.push({ field: 'amplituda', expr: comp.source.amplitudeExpr, defVal: '10' });
        exprsToCheck.push({ field: 'pulsacja ω', expr: comp.source.omegaExpr, defVal: '2' });
        exprsToCheck.push({ field: 'faza φ', expr: comp.source.phaseExpr, defVal: '0' });
      } else if (comp.source.kind === 'phasor') {
        exprsToCheck.push({ field: 'wskaz RMS', expr: comp.source.phasorExpr, defVal: '10' });
        exprsToCheck.push({ field: 'pulsacja ω', expr: comp.source.omegaExpr, defVal: '2' });
      }
    }

    for (const check of exprsToCheck) {
      if (!check.expr.trim()) continue;
      if (evalSimpleExprToComplex(check.expr, mathRealEnv) === null) {
        const missingVar = extractUndefinedVarName(check.expr, mathRealEnv);
        if (missingVar) {
          if (!reportedVars.has(missingVar)) {
            reportedVars.add(missingVar);
            items.push({
              id: `undef-var-${missingVar}`,
              severity: 'warning',
              title: `Element ${comp.label} używa nieznanej zmiennej „${missingVar}”`,
              detail: `W polu ${check.field} wpisano „${check.expr}”, ale zmienna ${missingVar} nie jest zdefiniowana na planszy. Dodaj blok np. ${missingVar} = ${check.defVal} lub wpisz liczbę.`,
              componentIds: [comp.id],
              action: {
                kind: 'define_var',
                varName: missingVar,
                defaultValue: check.defVal,
                label: `+ Dodaj ${missingVar} = ${check.defVal}`,
              },
            });
          }
        } else {
          items.push({
            id: `bad-expr-${comp.id}-${check.field}`,
            severity: 'warning',
            title: `Błędna ${check.field} w elemencie ${comp.label}`,
            detail: `Nie udało się odczytać wyrażenia „${check.expr}”. Użyj np. 100, 4.7k, 10u albo 2*pi*50.`,
            componentIds: [comp.id],
            action: { kind: 'select_component', componentId: comp.id, label: `Popraw ${comp.label}` },
          });
        }
      }
    }
  }

  // 3. Check floating pins (only show as warning when there are wires or >= 2 components)
  if (floatingPins.length > 0) {
    const affectedLabels = Array.from(new Set(floatingPins.map((p) => p.compLabel)));
    const firstCompId = floatingPins[0].compId;
    const listText =
      affectedLabels.length <= 4
        ? affectedLabels.join(', ')
        : `${affectedLabels.slice(0, 4).join(', ')} i ${affectedLabels.length - 4} inne`;
    items.push({
      id: 'floating-pins',
      severity: simResult.ok ? 'warning' : 'error',
      title:
        affectedLabels.length === 1
          ? `Element ${affectedLabels[0]} ma niepodłączoną nóżkę`
          : `Niepodłączone nóżki: ${listText}`,
      detail:
        'Pomarańczowe kółka na schemacie pokazują luźne końce. Pociągnij z nich przewód do innego pinu lub przewodu (kropki muszą się zetknąć).',
      componentIds: Array.from(new Set(floatingPins.map((p) => p.compId))),
      action: { kind: 'select_tool', tool: 'wire', label: 'Połącz przewodem (W)' },
    });
    void firstCompId;
  }

  // 4. Inspect specific topological reasons if MNA simulation failed!
  if (!simResult.ok) {
    const netlist = buildNetlist(circuit, 'dc_ac');

    // 4a. Check shorted voltage sources (both pins in same node)
    const shortedVSources = comps.filter((c) => {
      if (c.kind !== 'voltage_source' && c.kind !== 'vcvs' && c.kind !== 'ccvs') return false;
      const nodes = netlist.compNodes[c.id];
      return nodes && nodes.length >= 2 && nodes[0] === nodes[1];
    });
    if (shortedVSources.length > 0) {
      const names = shortedVSources.map((s) => s.label).join(', ');
      items.push({
        id: 'shorted-vsource',
        severity: 'error',
        title: `Zwarcie na źródle napięciowym (${names})`,
        detail:
          'Oba końce idealnego źródła napięciowego są połączone tym samym przewodem (albo przez zamknięty klucz). Usuń zwarcie lub dodaj rezystor w szereg.',
        componentIds: shortedVSources.map((s) => s.id),
        action: { kind: 'select_component', componentId: shortedVSources[0].id, label: `Pokaż ${shortedVSources[0].label}` },
      });
    }

    // 4b. Check two ideal voltage sources directly in parallel between the same pair of nodes
    const vPairs = new Map<string, CircuitComponent[]>();
    for (const c of comps) {
      if (c.kind !== 'voltage_source') continue;
      const nodes = netlist.compNodes[c.id];
      if (!nodes || nodes.length < 2 || nodes[0] === nodes[1]) continue;
      const key = `${Math.min(nodes[0], nodes[1])}:${Math.max(nodes[0], nodes[1])}`;
      const arr = vPairs.get(key) ?? [];
      arr.push(c);
      vPairs.set(key, arr);
    }
    for (const [, group] of vPairs) {
      if (group.length >= 2) {
        items.push({
          id: `parallel-vs-${group.map((g) => g.id).join('-')}`,
          severity: 'error',
          title: `Dwa idealne źródła napięciowe połączone równolegle (${group.map((g) => g.label).join(' i ')})`,
          detail:
            'Idealne źródła napięciowe nie mogą być połączone bezpośrednio równolegle bez rezystancji szeregowej — powstaje sprzeczność napięć.',
          componentIds: group.map((g) => g.id),
        });
      }
    }

    // 4c. Check open current sources (one pin isolated, degree 1 in netlist)
    const nodeUsageCount = new Map<number, number>();
    for (const c of comps) {
      if (c.kind === 'ground' || c.kind === 'terminal') continue;
      const nodes = netlist.compNodes[c.id] ?? [];
      for (const nid of nodes) {
        nodeUsageCount.set(nid, (nodeUsageCount.get(nid) ?? 0) + 1);
      }
    }
    const openCSources = comps.filter((c) => {
      if (c.kind !== 'current_source' && c.kind !== 'vccs' && c.kind !== 'cccs') return false;
      const nodes = netlist.compNodes[c.id] ?? [];
      return nodes.some((nid) => (nodeUsageCount.get(nid) ?? 0) <= 1);
    });
    if (openCSources.length > 0) {
      items.push({
        id: 'open-csource',
        severity: 'error',
        title: `Źródło prądowe (${openCSources.map((s) => s.label).join(', ')}) jest w otwartej gałęzi`,
        detail:
          'Prąd ze źródła prądowego musi mieć zamkniętą pętlę, żeby móc płynąć (nie może kończyć się w powietrzu ani w otwartym kluczu).',
        componentIds: openCSources.map((s) => s.id),
      });
    }

    // 4d. Missing GND during failure
    if (!hasExplicitGround) {
      items.push({
        id: 'missing-gnd-error',
        severity: 'error',
        title: 'Brak masy GND (punktu odniesienia 0 V)',
        detail:
          'Dodaj symbol Masy (klawisz G) i podłącz go do dolnej szyny obwodu, aby symulator wiedział względem czego liczyć napięcia.',
        action: { kind: 'select_tool', tool: 'ground', label: 'Dodaj Masę (G)' },
      });
    }

    // 4e. Generic friendly fallback if none of the specific causes fired
    if (items.filter((it) => it.severity === 'error').length === 0) {
      items.push({
        id: 'generic-sim-error',
        severity: 'error',
        title: 'Obwód nie może zostać rozwiązany w obecnym stanie',
        detail:
          'Sprawdź trzy najczęstsze rzeczy: (1) czy każda osobna część obwodu ma podłączoną Masę GND, (2) czy wszystkie przewody tworzą zamknięte pętle, (3) czy nie ma pętli samych idealnych źródeł napięcia lub odłączonego źródła prądu.',
        action: !hasExplicitGround
          ? { kind: 'select_tool', tool: 'ground', label: 'Dodaj Masę (G)' }
          : undefined,
      });
    }
  } else {
    // Simulation succeeded! Check subtle helpful hints
    if (!hasExplicitGround && hasIndependentSource) {
      items.push({
        id: 'implicit-gnd',
        severity: 'info',
        title: 'Brak symbolu Masy (GND)',
        detail:
          'Symulator sam przyjął jeden z węzłów jako 0 V. Dla pewności warto postawić Masę (G) na dolnej szynie obwodu.',
        action: { kind: 'select_tool', tool: 'ground', label: 'Wstaw Masę (G)' },
      });
    }

    if (!hasIndependentSource) {
      if (twoPortResult.ok) {
        items.push({
          id: 'passive-twoport-ready',
          severity: 'info',
          title: 'Obwód pasywny z zaciskami A–B',
          detail:
            'Ten układ nie ma źródeł — jego rezystancję/impedancję zastępczą krok po kroku znajdziesz w zakładce Dwójnik A–B.',
          action: { kind: 'open_tab', tab: 'twoport', label: 'Otwórz Dwójnik A–B' },
        });
      } else if (comps.length >= 2 && floatingPins.length === 0) {
        items.push({
          id: 'passive-no-source',
          severity: 'info',
          title: 'Brak źródła zasilania w obwodzie',
          detail:
            'Wszystkie napięcia i prądy wynoszą 0. Dodaj źródło napięcia (E) lub prądu (J) — albo postaw zaciski A i B, żeby policzyć rezystancję zastępczą.',
          action: { kind: 'select_tool', tool: 'voltage_source', label: 'Dodaj źródło E' },
        });
      }
    }
  }

  const hasActionableIssue = items.some((it) => it.severity === 'error' || it.severity === 'warning');

  return {
    items,
    floatingPins,
    openPinKeys,
    hasActionableIssue,
    isBroken: !simResult.ok,
    hasTerminalA,
    hasTerminalB,
    hasExplicitGround,
    hasIndependentSource,
  };
}
