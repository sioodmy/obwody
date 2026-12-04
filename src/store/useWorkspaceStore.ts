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
    (kind: ComponentKind, x: number, y: number, rotation?: 0 | 90 | 180 | 270) => {
      const gx = snapGrid(x);
      const gy = snapGrid(y);
      const rot = rotation ?? (kind === 'voltage_source' || kind === 'current_source' ? 270 : placementRotation);
      let newId = '';
      commitDoc((prev) => {
        const label = nextComponentLabel(kind, prev.circuit.components);
        newId = uid('c');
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
          x: gx,
          y: gy,
          rotation: kind === 'ground' ? 0 : rot,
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
          },
        };
      });
      setSelection({ type: 'component', id: newId });
      setInspectorOpen(true);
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
    if (selection?.type === 'component') {
      const comp = doc.circuit.components.find((x) => x.id === selection.id);
      if (comp && comp.kind !== 'ground') {
        const nextRot = ((comp.rotation + 90) % 360) as 0 | 90 | 180 | 270;
        updateComponent(comp.id, { rotation: nextRot });
      }
    } else {
      setPlacementRotation((r) => ((r + 90) % 360) as 0 | 90 | 180 | 270);
    }
  }, [selection, doc.circuit.components, updateComponent]);

  const flipSelectedComponent = useCallback(() => {
    if (selection?.type === 'component') {
      const comp = doc.circuit.components.find((x) => x.id === selection.id);
      if (comp && comp.kind !== 'ground') {
        const nextRot = ((comp.rotation + 180) % 360) as 0 | 90 | 180 | 270;
        updateComponent(comp.id, { rotation: nextRot });
      }
    }
  }, [selection, doc.circuit.components, updateComponent]);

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
    theme,
    setTheme,

    mathRealEnv,
    simResult,
    twoPortResult,
    methodsResult,
    laplaceResult,
    worksheetResult,

    setViewport,
    addComponent,
    updateComponent,
    moveComponentWithWires,
    addWire,
    addCoupling,
    updateCoupling,
    removeCoupling,
    updateCircuitSettings,
    addMathBlock,
    updateMathBlock,
    addPlotBlock,
    updatePlotBlock,
    addNoteBlock,
    updateNoteBlock,
    deleteSelection,
    loadDocument,
    rotateSelectedOrPlacement,
    flipSelectedComponent,
  };
}

export type WorkspaceStore = ReturnType<typeof useWorkspaceStore>;
