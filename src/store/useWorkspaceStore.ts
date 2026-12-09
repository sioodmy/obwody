import { useState, useMemo, useCallback, useEffect } from 'react';
import {
  type CircuitComponent,
  type Wire,
  type MutualCoupling,
  type ComponentKind,
  defaultSourceConfig,
  getComponentWorldPins,
  GRID_SIZE,
} from '../types/circuit';
import { SimClock } from '../engine/simClock';
import type {
  WorkspaceDocument,
  MathBlock,
  PlotBlock,
  NoteBlock,
  ToolMode,
  AnalysisTab,
  Viewport,
} from '../types/canvas';
import { openExample, PRESETS } from '../data/presets';
import {
  extractMathVariables,
  evaluateWorksheet,
  evalSimpleExprToReal,
  type CircuitBindings,
  type WorksheetEvalResult,
} from '../engine/math/evaluator';
import { simulateCircuitSteadyState } from '../engine/circuit/mna';
import { analyzeTwoPort } from '../engine/circuit/twoPort';
import { analyzeCircuitMethods } from '../engine/circuit/methods';
import { solveCircuitLaplace } from '../engine/circuit/laplaceCircuit';
import { diagnoseCircuit, type DiagnosticAction } from '../engine/circuit/diagnostics';
import { findWireInsertion, splitWireForInsertion, findParallelVoltmeter } from '../engine/circuit/insertion';
import { DIM_NONE, DIM_OHM, DIM_V, DIM_A, DIM_WATT } from '../engine/units';
import { c } from '../engine/complex';

const STORAGE_KEY = 'obwody_workspace_v1';

export type SelectionTarget =
  | { type: 'component'; id: string }
  | { type: 'wire'; id: string }
  | { type: 'math'; id: string }
  | { type: 'plot'; id: string }
  | { type: 'note'; id: string }
  | null;

function uid(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

export function snapGrid(v: number): number {
  return Math.round(v / GRID_SIZE) * GRID_SIZE;
}

function nextComponentLabel(kind: ComponentKind, existing: CircuitComponent[]): string {
  const prefixMap: Record<ComponentKind, string> = {
    resistor: 'R',
    inductor: 'L',
    capacitor: 'C',
    voltage_source: 'E',
    current_source: 'J',
    vcvs: 'Ed',
    vccs: 'Jd',
    ccvs: 'Ed',
    cccs: 'Jd',
    switch_spst: 'K',
    switch_spdt: 'K',
    ground: 'GND',
    terminal: 'A',
    voltmeter: 'V',
    ammeter: 'A',
  };
  if (kind === 'ground') return 'GND';
  if (kind === 'terminal') {
    const labels = new Set(existing.filter((x) => x.kind === 'terminal').map((x) => x.label));
    if (!labels.has('A')) return 'A';
    if (!labels.has('B')) return 'B';
    let idx = 1;
    while (labels.has(`V${idx}`)) idx++;
    return `V${idx}`;
  }
  const pref = prefixMap[kind];
  const labels = new Set(existing.map((x) => x.label));
  let idx = 1;
  while (labels.has(`${pref}${idx}`)) idx++;
  return `${pref}${idx}`;
}

function loadInitialDocument(): WorkspaceDocument {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as WorkspaceDocument;
      if (parsed && parsed.circuit && Array.isArray(parsed.circuit.components)) {
        return parsed;
      }
    }
  } catch {
    // ignore corrupted storage
  }
  return structuredClone(openExample(PRESETS[0]));
}

export function useWorkspaceStore() {
  const [doc, setDocRaw] = useState<WorkspaceDocument>(loadInitialDocument);
  const [past, setPast] = useState<WorkspaceDocument[]>([]);
  const [future, setFuture] = useState<WorkspaceDocument[]>([]);

  const [tool, setTool] = useState<ToolMode>('select');
  const [placementRotation, setPlacementRotation] = useState<0 | 90 | 180 | 270>(0);
  const [selection, setSelection] = useState<SelectionTarget>(null);
  const [editingMathId, setEditingMathId] = useState<string | null>(null);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);

  const [showGrid, setShowGrid] = useState(true);
  const [showAnnotations, setShowAnnotations] = useState(false);
  const [showCurrentFlow, setShowCurrentFlow] = useState(true);
  const [showVoltageColor, setShowVoltageColor] = useState(true);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [analysisTab, setAnalysisTab] = useState<AnalysisTab>('sim');
  const [highlightedMeshId, setHighlightedMeshId] = useState<string | null>(null);
  const [focusValueTick, setFocusValueTick] = useState(0);
  const simClock = useMemo(() => new SimClock(), []);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      return (localStorage.getItem('obwody_theme') as 'light' | 'dark') || 'light';
    } catch {
      return 'light';
    }
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem('obwody_theme', theme);
    } catch {
      // ignore
    }
  }, [theme]);

  // Debounced autosave
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(doc));
      } catch {
        // ignore quota errors
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [doc]);

  const commitDoc = useCallback((updater: (prev: WorkspaceDocument) => WorkspaceDocument) => {
    setDocRaw((prev) => {
      const next = updater(prev);
      if (next === prev) return prev;
      setPast((p) => [...p.slice(-49), prev]);
      setFuture([]);
      return next;
    });
  }, []);

  /** Lightweight update without polluting undo history (for smooth dragging, panning, slider scrubbing) */
  const updateDocTransient = useCallback((updater: (prev: WorkspaceDocument) => WorkspaceDocument) => {
    setDocRaw(updater);
  }, []);

  const pushUndoSnapshot = useCallback(() => {
    setDocRaw((cur) => {
      setPast((p) => [...p.slice(-49), cur]);
      setFuture([]);
      return cur;
    });
  }, []);

  const undo = useCallback(() => {
    setPast((p) => {
      if (p.length === 0) return p;
      const previous = p[p.length - 1];
      setDocRaw((cur) => {
        setFuture((f) => [cur, ...f.slice(0, 49)]);
        return previous;
      });
      return p.slice(0, -1);
    });
  }, []);

  const redo = useCallback(() => {
    setFuture((f) => {
      if (f.length === 0) return f;
      const next = f[0];
      setDocRaw((cur) => {
        setPast((p) => [...p.slice(-49), cur]);
        return next;
      });
      return f.slice(1);
    });
  }, []);

  /* ==========================================================================
   * Reactive Simulation & Math Worksheet Evaluation Pipeline
   * ======================================================================== */

  // Pass 1: extract pure math variables so circuit values can reference them
  const mathRealEnv = useMemo(() => extractMathVariables(doc.mathBlocks), [doc.mathBlocks]);

  // Pass 2: Steady-state DC / AC / Multi-frequency MNA simulation
  const simResult = useMemo(
    () => simulateCircuitSteadyState(doc.circuit, mathRealEnv),
    [doc.circuit, mathRealEnv]
  );

  // Pass 3: Two-Port / Thevenin / Norton / Max Power (fast)
  const twoPortResult = useMemo(
    () => analyzeTwoPort(doc.circuit, mathRealEnv),
    [doc.circuit, mathRealEnv]
  );

  // Pass 4: MNW / MPO / Superposition (computed when tab active)
  const methodsResult = useMemo(() => {
    if (!inspectorOpen || analysisTab !== 'methods') return null;
    return analyzeCircuitMethods(doc.circuit, mathRealEnv);
  }, [doc.circuit, mathRealEnv, inspectorOpen, analysisTab]);

  // Detect whether Laplace transient animation should drive the visual simulation
  const hasTransientElements = useMemo(() => {
    return doc.circuit.components.some(
      (c) =>
        c.switchMode === 'open_at_t0' ||
        c.switchMode === 'close_at_t0' ||
        c.spdtMode === '1_to_2_at_t0' ||
        c.spdtMode === '2_to_1_at_t0' ||
        c.source?.kind === 'time_expr'
    );
  }, [doc.circuit.components]);

  const laplaceAnimActive = useMemo(
    () => hasTransientElements || (inspectorOpen && analysisTab === 'laplace'),
    [hasTransientElements, inspectorOpen, analysisTab]
  );

  // Pass 5: Exact Laplace s-domain circuit analysis (computed when tab active, transient elements present, OR any plot uses laplace_)
  const needsLaplace = useMemo(() => {
    if (laplaceAnimActive) return true;
    return doc.plotBlocks.some(
      (p) => p.kind === 'polezero' || p.series.some((s) => s.expr.includes('laplace_'))
    );
  }, [laplaceAnimActive, doc.plotBlocks]);

  const laplaceResult = useMemo(() => {
    if (!needsLaplace || doc.circuit.components.length === 0) return null;
    return solveCircuitLaplace(doc.circuit, mathRealEnv);
  }, [needsLaplace, doc.circuit, mathRealEnv]);

  // Keep simulation clock synchronized with circuit frequency / Laplace transient mode
  useEffect(() => {
    const plotMaxT = doc.plotBlocks.reduce(
      (m, p) => (p.kind === 'time' ? Math.max(m, p.xMax) : m),
      8
    );
    simClock.configure({
      omega: simResult.ok ? simResult.omega : 0,
      laplaceMode: laplaceAnimActive && Boolean(laplaceResult?.ok),
      laplaceEndTime: Math.min(20, Math.max(5, plotMaxT)),
    });
  }, [simClock, simResult.ok, simResult.omega, laplaceAnimActive, laplaceResult?.ok, doc.plotBlocks]);

  // Pass 6: Full Math Worksheet evaluation with LIVE circuit bindings!
  const worksheetResult: WorksheetEvalResult = useMemo(() => {
    const componentValues: Record<string, number> = {};
    for (const comp of doc.circuit.components) {
      if (['resistor', 'inductor', 'capacitor'].includes(comp.kind) && comp.label) {
        const v = evalSimpleExprToReal(comp.valueExpr, mathRealEnv);
        if (v !== null && !(comp.label in mathRealEnv)) {
          componentValues[comp.label] = v;
        }
      }
    }

    const findBranchByLabel = (lbl: string) => {
      const comp = doc.circuit.components.find((x) => x.label === lbl);
      return comp ? simResult.branches[comp.id] : undefined;
    };

    const specials: CircuitBindings['specials'] = {};
    if (twoPortResult.ok) {
      specials['Z_AB'] = { val: twoPortResult.zg, dim: DIM_OHM };
      specials['R_AB'] = { val: twoPortResult.zg, dim: DIM_OHM };
      specials['Y_AB'] = { val: twoPortResult.yg, dim: DIM_NONE };
      specials['Z_g'] = { val: twoPortResult.zg, dim: DIM_OHM };
      specials['Y_g'] = { val: twoPortResult.yg, dim: DIM_NONE };
      specials['E_g'] = { val: twoPortResult.eg, dim: DIM_V };
      specials['I_g'] = { val: twoPortResult.ig, dim: DIM_A };
      if (twoPortResult.matching) {
        specials['P_max'] = { val: c(twoPortResult.matching.pMax, 0), dim: DIM_WATT };
        specials['P_dys'] = { val: c(twoPortResult.matching.pMax, 0), dim: DIM_WATT };
        specials['Z_0'] = { val: twoPortResult.matching.z0, dim: DIM_OHM };
      }
    }

    const bindings: CircuitBindings = {
      componentValues,
      specials,
      probeNode: (lbl) => {
        const n = simResult.nodes.find((nd) => nd.name === lbl);
        return n ? n.potential : null;
      },
      probeVoltage: (lbl) => findBranchByLabel(lbl)?.voltage ?? null,
      probeCurrent: (lbl) => findBranchByLabel(lbl)?.current ?? null,
      probeImpedance: (lbl) => findBranchByLabel(lbl)?.impedance ?? null,
      probePower: (lbl) => findBranchByLabel(lbl)?.activePower ?? null,
    };

    return evaluateWorksheet(doc.mathBlocks, bindings);
  }, [doc.mathBlocks, doc.circuit.components, mathRealEnv, simResult, twoPortResult]);

  // Pass 7: Student-friendly Circuit Doctor diagnostics (floating pins, missing GND, undefined vars, shorts)
  const diagnostics = useMemo(
    () => diagnoseCircuit(doc.circuit, simResult, twoPortResult, mathRealEnv),
    [doc.circuit, simResult, twoPortResult, mathRealEnv]
  );

  /* ==========================================================================
   * Mutations
   * ======================================================================== */

  const setViewport = useCallback(
    (vp: Viewport | ((prev: Viewport) => Viewport)) => {
      updateDocTransient((prev) => ({
        ...prev,
        viewport: typeof vp === 'function' ? vp(prev.viewport) : vp,
      }));
    },
    [updateDocTransient]
  );

  const addComponent = useCallback(
    (kind: ComponentKind, x: number, y: number, rotation?: 0 | 90 | 180 | 270, wireId?: string) => {
      const gx = snapGrid(x);
      const gy = snapGrid(y);
      const rot = rotation ?? (kind === 'voltage_source' || kind === 'current_source' ? 270 : placementRotation);
      const newId = uid('c');
      commitDoc((prev) => {
        const insertion = wireId ? findWireInsertion(prev.circuit, kind, { x: gx, y: gy }, rot, 1, wireId) : null;
        if (wireId && (!insertion || insertion.blockedReason)) return prev;
        const label = nextComponentLabel(kind, prev.circuit.components);
        const defaultVals: Partial<Record<ComponentKind, string>> = {
          resistor: '100',
          inductor: '1',
          capacitor: '1',
          vcvs: '2',
          vccs: '0.5',
          ccvs: '0.5',
          cccs: '0.5',
        };
        const comp: CircuitComponent = {
          id: newId,
          kind,
          label,
          x: insertion?.x ?? gx,
          y: insertion?.y ?? gy,
          rotation: kind === 'ground' ? 0 : insertion?.rotation ?? rot,
          valueExpr: defaultVals[kind] ?? '',
          source:
            kind === 'voltage_source'
              ? defaultSourceConfig('dc')
              : kind === 'current_source'
                ? { ...defaultSourceConfig('dc'), dcExpr: '1' }
                : undefined,
          switchMode: kind === 'switch_spst' ? 'closed' : undefined,
          spdtMode: kind === 'switch_spdt' ? '1_to_2_at_t0' : undefined,
          terminalRole: kind === 'terminal' ? (label === 'A' ? 'A' : label === 'B' ? 'B' : 'node') : undefined,
          controlPolarity: ['vcvs', 'vccs', 'ccvs', 'cccs'].includes(kind) ? 1 : undefined,
        };
        return {
          ...prev,
          circuit: {
            ...prev.circuit,
            components: [...prev.circuit.components, comp],
            wires: insertion ? splitWireForInsertion(prev.circuit.wires, insertion, newId) : prev.circuit.wires,
          },
        };
      });
      setSelection({ type: 'component', id: newId });
      return newId;
    },
    [commitDoc, placementRotation]
  );

  const updateComponent = useCallback(
    (id: string, patch: Partial<CircuitComponent>, transient = false) => {
      const fn = transient ? updateDocTransient : commitDoc;
      fn((prev) => ({
        ...prev,
        circuit: {
          ...prev.circuit,
          components: prev.circuit.components.map((comp) => (comp.id === id ? { ...comp, ...patch } : comp)),
        },
      }));
    },
    [commitDoc, updateDocTransient]
  );

  const addVoltmeterAcross = useCallback((componentId: string) => {
    const id = uid('c');
    commitDoc(prev => {
      const placement = findParallelVoltmeter(prev.circuit, componentId);
      if (!placement) return prev;
      const meter: CircuitComponent = {
        id, kind: 'voltmeter', label: nextComponentLabel('voltmeter', prev.circuit.components),
        x: placement.x, y: placement.y, rotation: placement.rotation, valueExpr: '',
      };
      return {
        ...prev,
        circuit: {
          ...prev.circuit,
          components: [...prev.circuit.components, meter],
          wires: [...prev.circuit.wires, ...placement.wires.map(points => ({ id: uid('w'), points }))],
        },
      };
    });
    setSelection({ type: 'component', id });
  }, [commitDoc]);

  /** Drag component AND rubber-band any wire endpoints connected to its pins so wiring stays intact! */
  const moveComponentWithWires = useCallback(
    (id: string, nextX: number, nextY: number) => {
      updateDocTransient((prev) => {
        const comp = prev.circuit.components.find((cItem) => cItem.id === id);
        if (!comp) return prev;
        const dx = nextX - comp.x;
        const dy = nextY - comp.y;
        if (dx === 0 && dy === 0) return prev;

        const oldPins = getComponentWorldPins(comp);
        const pinSet = new Set(oldPins.map((p) => `${p.x},${p.y}`));

        const nextWires = prev.circuit.wires.map((wire) => {
          let changed = false;
          const pts = wire.points.map((pt, idx) => {
            // Move only endpoints (first or last vertex) that touch one of the component's pins
            if (
              (idx === 0 || idx === wire.points.length - 1) &&
              pinSet.has(`${Math.round(pt.x)},${Math.round(pt.y)}`)
            ) {
              changed = true;
              return { x: Math.round(pt.x + dx), y: Math.round(pt.y + dy) };
            }
            return pt;
          });
          return changed ? { ...wire, points: pts } : wire;
        });

        return {
          ...prev,
          circuit: {
            ...prev.circuit,
            components: prev.circuit.components.map((cItem) =>
              cItem.id === id ? { ...cItem, x: nextX, y: nextY } : cItem
            ),
            wires: nextWires,
          },
        };
      });
    },
    [updateDocTransient]
  );

  const addWire = useCallback(
    (points: Array<{ x: number; y: number }>) => {
      if (points.length < 2) return;
      // Remove redundant collinear/duplicate points
      const clean = [points[0]];
      for (let i = 1; i < points.length; i++) {
        const last = clean[clean.length - 1];
        if (Math.hypot(points[i].x - last.x, points[i].y - last.y) >= 1) {
          clean.push({ x: snapGrid(points[i].x), y: snapGrid(points[i].y) });
        }
      }
      if (clean.length < 2) return;
      const id = uid('w');
      commitDoc((prev) => ({
        ...prev,
        circuit: {
          ...prev.circuit,
          wires: [...prev.circuit.wires, { id, points: clean }],
        },
      }));
    },
    [commitDoc]
  );

  const addCoupling = useCallback(
    (l1Id: string, l2Id: string, mExpr = '0.5') => {
      commitDoc((prev) => {
        const idx = prev.circuit.couplings.length + 1;
        const cObj: MutualCoupling = {
          id: uid('m'),
          label: idx === 1 ? 'M' : `M${idx}`,
          l1Id,
          l2Id,
          mExpr,
          dot1: 0,
          dot2: 0,
        };
        return {
          ...prev,
          circuit: { ...prev.circuit, couplings: [...prev.circuit.couplings, cObj] },
        };
      });
    },
    [commitDoc]
  );

  const updateCoupling = useCallback(
    (id: string, patch: Partial<MutualCoupling>) => {
      commitDoc((prev) => ({
        ...prev,
        circuit: {
          ...prev.circuit,
          couplings: prev.circuit.couplings.map((cp) => (cp.id === id ? { ...cp, ...patch } : cp)),
        },
      }));
    },
    [commitDoc]
  );

  const removeCoupling = useCallback(
    (id: string) => {
      commitDoc((prev) => ({
        ...prev,
        circuit: {
          ...prev.circuit,
          couplings: prev.circuit.couplings.filter((cp) => cp.id !== id),
        },
      }));
    },
    [commitDoc]
  );

  const updateCircuitSettings = useCallback(
    (patch: Partial<Pick<WorkspaceDocument['circuit'], 'defaultOmegaExpr' | 'laplaceInitMode'>>) => {
      commitDoc((prev) => ({
        ...prev,
        circuit: { ...prev.circuit, ...patch },
      }));
    },
    [commitDoc]
  );

  const addMathBlock = useCallback(
    (x: number, y: number, expr = '') => {
      const id = uid('math');
      commitDoc((prev) => ({
        ...prev,
        mathBlocks: [...prev.mathBlocks, { id, x: Math.round(x), y: Math.round(y), expr }],
      }));
      setSelection({ type: 'math', id });
      setEditingMathId(id);
      return id;
    },
    [commitDoc]
  );

  const updateMathBlock = useCallback(
    (id: string, patch: Partial<MathBlock>, transient = false) => {
      const fn = transient ? updateDocTransient : commitDoc;
      fn((prev) => ({
        ...prev,
        mathBlocks: prev.mathBlocks.map((b) => (b.id === id ? { ...b, ...patch } : b)),
      }));
    },
    [commitDoc, updateDocTransient]
  );

  const addPlotBlock = useCallback(
    (x: number, y: number, partial?: Partial<PlotBlock>) => {
      const id = uid('plot');
      const firstBranch = doc.circuit.components.find((cp) => ['resistor', 'capacitor', 'inductor'].includes(cp.kind));
      const defaultSeries = firstBranch
        ? [{ id: uid('s'), expr: `u(${firstBranch.label})`, label: `u_${firstBranch.label}(t)`, color: '#1d4ed8' }]
        : [{ id: uid('s'), expr: 'sin(2*t)', label: 'sin(2t)', color: '#1d4ed8' }];

      const plot: PlotBlock = {
        id,
        x: Math.round(x),
        y: Math.round(y),
        width: 380,
        height: 220,
        title: partial?.title ?? 'Wykres',
        kind: partial?.kind ?? 'time',
        xMin: partial?.xMin ?? 0,
        xMax: partial?.xMax ?? 10,
        series: partial?.series ?? defaultSeries,
        logX: partial?.logX,
        showDecomposition: partial?.showDecomposition,
      };
      commitDoc((prev) => ({
        ...prev,
        plotBlocks: [...prev.plotBlocks, plot],
      }));
      setSelection({ type: 'plot', id });
      return id;
    },
    [commitDoc, doc.circuit.components]
  );

  const updatePlotBlock = useCallback(
    (id: string, patch: Partial<PlotBlock>, transient = false) => {
      const fn = transient ? updateDocTransient : commitDoc;
      fn((prev) => ({
        ...prev,
        plotBlocks: prev.plotBlocks.map((p) => (p.id === id ? { ...p, ...patch } : p)),
      }));
    },
    [commitDoc, updateDocTransient]
  );

  const addNoteBlock = useCallback(
    (x: number, y: number, text = '') => {
      const id = uid('note');
      commitDoc((prev) => ({
        ...prev,
        noteBlocks: [...prev.noteBlocks, { id, x: Math.round(x), y: Math.round(y), width: 260, text, fontSize: 'sm' }],
      }));
      setSelection({ type: 'note', id });
      setEditingNoteId(id);
      return id;
    },
    [commitDoc]
  );

  const updateNoteBlock = useCallback(
    (id: string, patch: Partial<NoteBlock>, transient = false) => {
      const fn = transient ? updateDocTransient : commitDoc;
      fn((prev) => ({
        ...prev,
        noteBlocks: prev.noteBlocks.map((n) => (n.id === id ? { ...n, ...patch } : n)),
      }));
    },
    [commitDoc, updateDocTransient]
  );

  const deleteSelection = useCallback(() => {
    if (!selection) return;
    commitDoc((prev) => {
      if (selection.type === 'component') {
        return {
          ...prev,
          circuit: {
            ...prev.circuit,
            components: prev.circuit.components.filter((x) => x.id !== selection.id),
            couplings: prev.circuit.couplings.filter((cp) => cp.l1Id !== selection.id && cp.l2Id !== selection.id),
          },
        };
      }
      if (selection.type === 'wire') {
        return {
          ...prev,
          circuit: {
            ...prev.circuit,
            wires: prev.circuit.wires.filter((x) => x.id !== selection.id),
          },
        };
      }
      if (selection.type === 'math') {
        return { ...prev, mathBlocks: prev.mathBlocks.filter((x) => x.id !== selection.id) };
      }
      if (selection.type === 'plot') {
        return { ...prev, plotBlocks: prev.plotBlocks.filter((x) => x.id !== selection.id) };
      }
      if (selection.type === 'note') {
        return { ...prev, noteBlocks: prev.noteBlocks.filter((x) => x.id !== selection.id) };
      }
      return prev;
    });
    setSelection(null);
    setEditingMathId(null);
    setEditingNoteId(null);
  }, [selection, commitDoc]);

  const loadDocument = useCallback((nextDoc: WorkspaceDocument) => {
    setPast([]);
    setFuture([]);
    setSelection(null);
    setEditingMathId(null);
    setEditingNoteId(null);
    setHighlightedMeshId(null);
    setDocRaw(structuredClone(nextDoc));
  }, []);

  const rotateSelectedOrPlacement = useCallback(() => {
    if (tool === 'select' && selection?.type === 'component') {
      const comp = doc.circuit.components.find((x) => x.id === selection.id);
      if (comp && comp.kind !== 'ground') {
        const nextRot = ((comp.rotation + 90) % 360) as 0 | 90 | 180 | 270;
        updateComponent(comp.id, { rotation: nextRot });
      }
    } else {
      setPlacementRotation((r) => ((r + 90) % 360) as 0 | 90 | 180 | 270);
    }
  }, [tool, selection, doc.circuit.components, updateComponent]);

  const flipSelectedComponent = useCallback(() => {
    if (selection?.type === 'component') {
      const comp = doc.circuit.components.find((x) => x.id === selection.id);
      if (comp && comp.kind !== 'ground') {
        const nextRot = ((comp.rotation + 180) % 360) as 0 | 90 | 180 | 270;
        updateComponent(comp.id, { rotation: nextRot });
      }
    }
  }, [selection, doc.circuit.components, updateComponent]);

  const requestFocusValue = useCallback(() => {
    setInspectorOpen(true);
    setFocusValueTick((t) => t + 1);
  }, []);

  const duplicateSelection = useCallback(() => {
    if (!selection) return;
    if (selection.type === 'component') {
      const comp = doc.circuit.components.find((x) => x.id === selection.id);
      if (!comp) return;
      const newId = uid('c');
      commitDoc((prev) => {
        const label = nextComponentLabel(comp.kind, prev.circuit.components);
        const clone: CircuitComponent = {
          ...structuredClone(comp),
          id: newId,
          label,
          x: snapGrid(comp.x + 40),
          y: snapGrid(comp.y + 40),
        };
        return {
          ...prev,
          circuit: { ...prev.circuit, components: [...prev.circuit.components, clone] },
        };
      });
      setSelection({ type: 'component', id: newId });
    } else if (selection.type === 'math') {
      const mb = doc.mathBlocks.find((b) => b.id === selection.id);
      if (!mb) return;
      const newId = uid('math');
      commitDoc((prev) => ({
        ...prev,
        mathBlocks: [...prev.mathBlocks, { ...structuredClone(mb), id: newId, x: mb.x + 16, y: mb.y + 46 }],
      }));
      setSelection({ type: 'math', id: newId });
    } else if (selection.type === 'plot') {
      const pb = doc.plotBlocks.find((p) => p.id === selection.id);
      if (!pb) return;
      const newId = uid('plot');
      commitDoc((prev) => ({
        ...prev,
        plotBlocks: [...prev.plotBlocks, { ...structuredClone(pb), id: newId, x: pb.x + 30, y: pb.y + 30 }],
      }));
      setSelection({ type: 'plot', id: newId });
    } else if (selection.type === 'note') {
      const nb = doc.noteBlocks.find((n) => n.id === selection.id);
      if (!nb) return;
      const newId = uid('note');
      commitDoc((prev) => ({
        ...prev,
        noteBlocks: [...prev.noteBlocks, { ...structuredClone(nb), id: newId, x: nb.x + 20, y: nb.y + 36 }],
      }));
      setSelection({ type: 'note', id: newId });
    }
  }, [selection, doc, commitDoc]);

  const fitToContent = useCallback(() => {
    if (typeof window === 'undefined') return;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    const expand = (x1: number, y1: number, x2: number, y2: number) => {
      if (x1 < minX) minX = x1;
      if (y1 < minY) minY = y1;
      if (x2 > maxX) maxX = x2;
      if (y2 > maxY) maxY = y2;
    };

    for (const cItem of doc.circuit.components) {
      expand(cItem.x - 50, cItem.y - 45, cItem.x + 50, cItem.y + 45);
    }
    for (const wItem of doc.circuit.wires) {
      for (const pt of wItem.points) expand(pt.x - 20, pt.y - 20, pt.x + 20, pt.y + 20);
    }
    for (const mItem of doc.mathBlocks) {
      const estH = (mItem.comment ? 32 : 0) + (mItem.slider?.enabled ? 30 : 0) + 56;
      expand(mItem.x, mItem.y, mItem.x + 360, mItem.y + estH);
    }
    for (const pItem of doc.plotBlocks) {
      expand(pItem.x, pItem.y, pItem.x + pItem.width, pItem.y + pItem.height);
    }
    for (const nItem of doc.noteBlocks) {
      const estH = Math.max(80, Math.min(540, nItem.text.split('\n').length * 26 + 40));
      expand(nItem.x, nItem.y, nItem.x + nItem.width, nItem.y + estH);
    }

    if (!Number.isFinite(minX)) {
      setViewport({ x: 40, y: 40, zoom: 1 });
      return;
    }

    const paneEl = typeof document !== 'undefined' ? document.querySelector('.app-canvas-pane') : null;
    const paneRect = paneEl?.getBoundingClientRect();
    const viewW = paneRect && paneRect.width > 100 ? paneRect.width : window.innerWidth;
    const viewH = paneRect && paneRect.height > 100 ? paneRect.height : window.innerHeight;

    const availW = Math.max(240, viewW - 64);
    const availH = Math.max(200, viewH - 64);
    const contentW = Math.max(120, maxX - minX);
    const contentH = Math.max(120, maxY - minY);
    const zoom = Math.min(1.25, Math.max(0.35, Math.min(availW / contentW, availH / contentH)));
    const centerX = (minX + maxX) / 2;
    const centerY = (minY + maxY) / 2;
    const screenCenterX = viewW / 2;
    const screenCenterY = viewH / 2;

    setViewport({
      zoom: Number(zoom.toFixed(3)),
      x: Math.round(screenCenterX - centerX * zoom),
      y: Math.round(screenCenterY - centerY * zoom),
    });
  }, [doc, setViewport]);

  const setDocumentTitle = useCallback(
    (title: string) => {
      const cleaned = title.trim();
      commitDoc((prev) => ({
        ...prev,
        title: cleaned || 'Nowy arkusz',
      }));
    },
    [commitDoc]
  );

  const addMathProbe = useCallback(
    (expr: string, openEditor = false) => {
      const id = uid('math');
      let targetX = 80;
      let targetY = 380;
      if (doc.mathBlocks.length > 0) {
        const last = doc.mathBlocks[doc.mathBlocks.length - 1];
        targetX = last.x;
        targetY = last.y + 54;
      } else if (doc.circuit.components.length > 0) {
        const minX = doc.circuit.components.reduce((m, cp) => Math.min(m, cp.x), 80);
        const maxY = doc.circuit.components.reduce((m, cp) => Math.max(m, cp.y), 240);
        targetX = Math.max(40, minX - 20);
        targetY = maxY + 95;
      }
      commitDoc((prev) => ({
        ...prev,
        mathBlocks: [...prev.mathBlocks, { id, x: Math.round(targetX), y: Math.round(targetY), expr }],
      }));
      setSelection({ type: 'math', id });
      if (openEditor) setEditingMathId(id);
      return id;
    },
    [doc.mathBlocks, doc.circuit.components, commitDoc]
  );

  const addStarterCircuit = useCallback(
    (kind: 'dc' | 'ac' | 'twoport' | 'laplace') => {
      const mkWire = (id: string, pts: Array<[number, number]>): Wire => ({
        id,
        points: pts.map(([x, y]) => ({ x, y })),
      });

      let nextDoc: WorkspaceDocument;
      if (kind === 'dc') {
        nextDoc = {
          id: 'starter-dc',
          title: 'Prosty obwód DC',
          viewport: { x: 100, y: 40, zoom: 1 },
          circuit: {
            defaultOmegaExpr: '0',
            laplaceInitMode: 'steady_state',
            couplings: [],
            components: [
              { id: 'e1', kind: 'voltage_source', label: 'E', x: 140, y: 220, rotation: 270, valueExpr: '', source: { ...defaultSourceConfig('dc'), dcExpr: '12' } },
              { id: 'r1', kind: 'resistor', label: 'R1', x: 220, y: 140, rotation: 0, valueExpr: '100' },
              { id: 'r2', kind: 'resistor', label: 'R2', x: 320, y: 220, rotation: 90, valueExpr: '200' },
              { id: 'r3', kind: 'resistor', label: 'R3', x: 420, y: 220, rotation: 90, valueExpr: '200' },
              { id: 'g1', kind: 'ground', label: 'GND', x: 140, y: 320, rotation: 0, valueExpr: '' },
            ],
            wires: [
              mkWire('w1', [[140, 180], [140, 140], [180, 140]]),
              mkWire('w2', [[260, 140], [320, 140], [420, 140], [420, 180]]),
              mkWire('w3', [[320, 140], [320, 180]]),
              mkWire('w4', [[140, 260], [140, 300], [320, 300], [420, 300], [420, 260]]),
              mkWire('w5', [[320, 260], [320, 300]]),
            ],
          },
          mathBlocks: [
            { id: 'm1', x: 100, y: 380, expr: 'I_R1 = I(R1)' },
            { id: 'm2', x: 100, y: 430, expr: 'U_R2 = U(R2)' },
          ],
          plotBlocks: [],
          noteBlocks: [],
        };
        setAnalysisTab('sim');
      } else if (kind === 'ac') {
        nextDoc = {
          id: 'starter-ac',
          title: 'Prosty obwód AC (RLC)',
          viewport: { x: 80, y: 20, zoom: 1 },
          circuit: {
            defaultOmegaExpr: '2',
            laplaceInitMode: 'steady_state',
            couplings: [],
            components: [
              { id: 'e1', kind: 'voltage_source', label: 'e', x: 140, y: 220, rotation: 270, valueExpr: '', source: { ...defaultSourceConfig('ac_sin'), amplitudeExpr: '10*sqrt(2)', omegaExpr: '2', phaseExpr: '0' } },
              { id: 'r1', kind: 'resistor', label: 'R1', x: 220, y: 140, rotation: 0, valueExpr: '4' },
              { id: 'l1', kind: 'inductor', label: 'L', x: 320, y: 140, rotation: 0, valueExpr: '2' },
              { id: 'c1', kind: 'capacitor', label: 'C', x: 420, y: 220, rotation: 90, valueExpr: '0.25' },
              { id: 'g1', kind: 'ground', label: 'GND', x: 140, y: 320, rotation: 0, valueExpr: '' },
            ],
            wires: [
              mkWire('w1', [[140, 180], [140, 140], [180, 140]]),
              mkWire('w2', [[260, 140], [280, 140]]),
              mkWire('w3', [[360, 140], [420, 140], [420, 180]]),
              mkWire('w4', [[140, 260], [140, 300], [420, 300], [420, 260]]),
            ],
          },
          mathBlocks: [
            { id: 'm1', x: 100, y: 380, expr: 'U_C = U(C)' },
            { id: 'm2', x: 100, y: 432, expr: 'I_obw = I(R1)' },
          ],
          plotBlocks: [
            {
              id: 'p1',
              x: 500,
              y: 120,
              width: 380,
              height: 220,
              title: 'Przebiegi u_C(t) i i(t)',
              kind: 'time',
              xMin: 0,
              xMax: 6.28,
              series: [
                { id: 's1', expr: 'u(C)', label: 'u_C(t)', color: '#1d4ed8' },
                { id: 's2', expr: 'i(R1)', label: 'i(t)', color: '#b91c1c' },
              ],
            },
          ],
          noteBlocks: [],
        };
        setAnalysisTab('sim');
      } else if (kind === 'twoport') {
        nextDoc = {
          id: 'starter-twoport',
          title: 'Dwójnik A–B (R zastępcze)',
          viewport: { x: 100, y: 40, zoom: 1 },
          circuit: {
            defaultOmegaExpr: '0',
            laplaceInitMode: 'steady_state',
            couplings: [],
            components: [
              { id: 'tA', kind: 'terminal', label: 'A', x: 120, y: 140, rotation: 180, valueExpr: '', terminalRole: 'A' },
              { id: 'tB', kind: 'terminal', label: 'B', x: 120, y: 300, rotation: 180, valueExpr: '', terminalRole: 'B' },
              { id: 'r1', kind: 'resistor', label: 'R1', x: 200, y: 140, rotation: 0, valueExpr: '10' },
              { id: 'r2', kind: 'resistor', label: 'R2', x: 300, y: 220, rotation: 90, valueExpr: '20' },
              { id: 'r3', kind: 'resistor', label: 'R3', x: 400, y: 220, rotation: 90, valueExpr: '20' },
            ],
            wires: [
              mkWire('w1', [[140, 140], [160, 140]]),
              mkWire('w2', [[240, 140], [300, 140], [400, 140], [400, 180]]),
              mkWire('w3', [[300, 140], [300, 180]]),
              mkWire('w4', [[140, 300], [300, 300], [400, 300], [400, 260]]),
              mkWire('w5', [[300, 260], [300, 300]]),
            ],
          },
          mathBlocks: [{ id: 'm1', x: 100, y: 370, expr: 'R_AB' }],
          plotBlocks: [],
          noteBlocks: [],
        };
        setAnalysisTab('twoport');
        setInspectorOpen(true);
      } else {
        nextDoc = {
          id: 'starter-laplace',
          title: 'Ładowanie RC (Laplace t ≥ 0)',
          viewport: { x: 80, y: 20, zoom: 1 },
          circuit: {
            defaultOmegaExpr: '0',
            laplaceInitMode: 'zero',
            couplings: [],
            components: [
              { id: 'e1', kind: 'voltage_source', label: 'E', x: 140, y: 220, rotation: 270, valueExpr: '', source: { ...defaultSourceConfig('dc'), dcExpr: '12' } },
              { id: 'k1', kind: 'switch_spst', label: 'K', x: 220, y: 140, rotation: 0, valueExpr: '', switchMode: 'close_at_t0' },
              { id: 'r1', kind: 'resistor', label: 'R', x: 320, y: 140, rotation: 0, valueExpr: '2' },
              { id: 'c1', kind: 'capacitor', label: 'C', x: 420, y: 220, rotation: 90, valueExpr: '1' },
              { id: 'g1', kind: 'ground', label: 'GND', x: 140, y: 320, rotation: 0, valueExpr: '' },
            ],
            wires: [
              mkWire('w1', [[140, 180], [140, 140], [180, 140]]),
              mkWire('w2', [[260, 140], [280, 140]]),
              mkWire('w3', [[360, 140], [420, 140], [420, 180]]),
              mkWire('w4', [[140, 260], [140, 300], [420, 300], [420, 260]]),
            ],
          },
          mathBlocks: [],
          plotBlocks: [
            {
              id: 'p1',
              x: 500,
              y: 120,
              width: 390,
              height: 220,
              title: 'Ładowanie kondensatora u_C(t)',
              kind: 'time',
              xMin: 0,
              xMax: 10,
              showDecomposition: true,
              series: [{ id: 's1', expr: 'laplace_U(C)', label: 'u_C(t)', color: '#1d4ed8' }],
            },
          ],
          noteBlocks: [],
        };
        setAnalysisTab('laplace');
        setInspectorOpen(true);
      }

      loadDocument(nextDoc);
      setTool('select');
    },
    [loadDocument]
  );

  const executeDiagnosticAction = useCallback(
    (action: DiagnosticAction) => {
      if (action.kind === 'select_tool') {
        setTool(action.tool);
      } else if (action.kind === 'select_component') {
        setTool('select');
        setSelection({ type: 'component', id: action.componentId });
        setInspectorOpen(true);
      } else if (action.kind === 'open_tab') {
        setAnalysisTab(action.tab);
        setInspectorOpen(true);
      } else if (action.kind === 'define_var') {
        addMathProbe(`${action.varName} = ${action.defaultValue}`, false);
      }
    },
    [addMathProbe]
  );

  return {
    doc,
    canUndo: past.length > 0,
    canRedo: future.length > 0,
    undo,
    redo,
    pushUndoSnapshot,

    tool,
    setTool,
    placementRotation,
    setPlacementRotation,
    selection,
    setSelection,
    editingMathId,
    setEditingMathId,
    editingNoteId,
    setEditingNoteId,

    showGrid,
    setShowGrid,
    showAnnotations,
    setShowAnnotations,
    showCurrentFlow,
    setShowCurrentFlow,
    showVoltageColor,
    setShowVoltageColor,
    simClock,
    laplaceAnimActive,
    inspectorOpen,
    setInspectorOpen,
    analysisTab,
    setAnalysisTab,
    highlightedMeshId,
    setHighlightedMeshId,
    focusValueTick,
    requestFocusValue,
    theme,
    setTheme,

    mathRealEnv,
    simResult,
    twoPortResult,
    methodsResult,
    laplaceResult,
    worksheetResult,
    diagnostics,

    setViewport,
    fitToContent,
    setDocumentTitle,
    addComponent,
    addVoltmeterAcross,
    updateComponent,
    moveComponentWithWires,
    addWire,
    addCoupling,
    updateCoupling,
    removeCoupling,
    updateCircuitSettings,
    addMathBlock,
    addMathProbe,
    updateMathBlock,
    addPlotBlock,
    updatePlotBlock,
    addNoteBlock,
    updateNoteBlock,
    deleteSelection,
    duplicateSelection,
    loadDocument,
    addStarterCircuit,
    executeDiagnosticAction,
    rotateSelectedOrPlacement,
    flipSelectedComponent,
  };
}

export type WorkspaceStore = ReturnType<typeof useWorkspaceStore>;
