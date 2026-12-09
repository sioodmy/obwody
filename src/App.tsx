import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useWorkspaceStore } from './store/useWorkspaceStore';
import { InfiniteCanvas } from './components/Canvas/InfiniteCanvas';
import { TopBar } from './components/TopBar';
import { BottomBar } from './components/BottomBar';
import { ComponentPalette } from './components/ComponentPalette';
import { InspectorDrawer } from './components/Inspector/InspectorDrawer';
import { PresetsModal } from './components/Inspector/PresetsModal';
import { QuickHelpModal } from './components/Inspector/QuickHelpModal';
import { ConnectAiModal } from './components/Inspector/ConnectAiModal';
import { ProblemGeneratorModal } from './components/Solver/ProblemGeneratorModal';
import type { GeneratedProblem } from './engine/solver/problemGenerator';
import { inferDefaultTarget } from './engine/solver/stepSolver';
import type { SolverMethod, SolverTarget } from './engine/solver/types';
import { CodeSplitPane } from './components/ScriptEditor/CodeSplitPane';
import { AiChatPanel } from './components/Chat/AiChatPanel';
import { DocsLayout } from './components/Docs/DocsLayout';
import {
  buildDocsHash,
  DEFAULT_DOCS_PAGE,
  readCurrentRoute,
  type AppRoute,
  type DocsPageId,
} from './components/Docs/docsRoute';
import { openExample, PRESETS } from './data/presets';
import {
  compileObwodyScript,
  decodeScriptFromHash,
  documentToObwodyScript,
  SCRIPT_TEMPLATES,
} from './engine/script/compiler';
import type { AnalysisTab, ToolMode, WorkspaceDocument } from './types/canvas';

const SHORTCUT_MAP: Record<string, ToolMode> = {
  v: 'select',
  w: 'wire',
  r: 'resistor',
  l: 'inductor',
  c: 'capacitor',
  e: 'voltage_source',
  j: 'current_source',
  k: 'switch_spst',
  s: 'switch_spdt',
  g: 'ground',
  a: 'terminal',
  m: 'math',
  p: 'plot',
  t: 'note',
};

export const App: React.FC = () => {
  const store = useWorkspaceStore();
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [presetsOpen, setPresetsOpen] = useState(false);
  const [generatorOpen, setGeneratorOpen] = useState(false);
  const [solverExpanded, setSolverExpanded] = useState(true);
  const [solverTarget, setSolverTarget] = useState<SolverTarget>(() => inferDefaultTarget(store.doc.circuit));
  const [solverMethod, setSolverMethod] = useState<SolverMethod>('auto');
  const [pickingTarget, setPickingTarget] = useState(false);
  const [solverQuickEditId, setSolverQuickEditId] = useState<string | null>(null);
  const [activeGeneratedProblem, setActiveGeneratedProblem] = useState<GeneratedProblem | null>(null);
  const [trainingHidden, setTrainingHidden] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [connectAiOpen, setConnectAiOpen] = useState(false);
  const [paletteCollapsed, setPaletteCollapsed] = useState<boolean>(() => {
    try {
      const saved = typeof window !== 'undefined' ? localStorage.getItem('obwody_palette_collapsed_v1') : null;
      if (saved === '1') return true;
      if (saved === '0') return false;
      return typeof window !== 'undefined' ? window.innerWidth < 1060 : false;
    } catch {
      return false;
    }
  });
  const [mobilePaletteOpen, setMobilePaletteOpen] = useState(false);
  const [codeOpen, setCodeOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatExpanded, setChatExpanded] = useState(false);
  const [chatWidth, setChatWidth] = useState(() =>
    typeof window !== 'undefined' ? Math.max(380, Math.min(500, Math.round(window.innerWidth * 0.34))) : 430
  );
  const [codeWidth, setCodeWidth] = useState(() =>
    typeof window !== 'undefined' ? Math.max(360, Math.min(540, Math.round(window.innerWidth * 0.4))) : 460
  );
  const [codeText, setCodeText] = useState<string>(() => SCRIPT_TEMPLATES[0].code);
  const [route, setRoute] = useState<AppRoute>(() => readCurrentRoute());
  const lastLoadedPayloadRef = useRef<string | null>(null);
  const pendingFitRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onHashChange = () => setRoute(readCurrentRoute());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Load #/script=<encoded> URLs automatically (from share links or ./scripts/obwody-open)
  useEffect(() => {
    if (route.view !== 'app' || !route.scriptPayload) return;
    if (lastLoadedPayloadRef.current === route.scriptPayload) return;
    lastLoadedPayloadRef.current = route.scriptPayload;

    const decoded = decodeScriptFromHash(route.scriptPayload);
    if (!decoded) return;

    setCodeText(decoded);
    setCodeOpen(route.openSplit ?? true);
    const compiled = compileObwodyScript(decoded);
    if (compiled.ok && compiled.doc) {
      store.loadDocument(compiled.doc);
      if (compiled.analysisTab) store.setAnalysisTab(compiled.analysisTab);
      pendingFitRef.current = true;
    }
  }, [route, store]);

  // Fit viewport smoothly right after loading a script or clicking Kompiluj
  useEffect(() => {
    if (!pendingFitRef.current) return;
    pendingFitRef.current = false;
    const raf = window.requestAnimationFrame(() => {
      store.fitToContent();
    });
    return () => window.cancelAnimationFrame(raf);
  }, [store.doc, codeOpen, store]);

  const handleTogglePaletteCollapsed = useCallback(() => {
    setPaletteCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('obwody_palette_collapsed_v1', next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const handleToggleCode = useCallback(() => {
    setCodeOpen((wasOpen) => {
      if (!wasOpen) {
        const isEmpty =
          store.doc.circuit.components.length === 0 &&
          store.doc.mathBlocks.length === 0 &&
          store.doc.noteBlocks.length === 0;
        if (!isEmpty) {
          setCodeText(documentToObwodyScript(store.doc, store.analysisTab));
        }
      }
      return !wasOpen;
    });
  }, [store.doc, store.analysisTab]);

  const handleApplyCompiled = useCallback(
    (doc: WorkspaceDocument, tab?: AnalysisTab, fit = false) => {
      store.loadDocument(doc);
      if (tab) store.setAnalysisTab(tab);
      if (fit) pendingFitRef.current = true;
    },
    [store]
  );

  const handleImportObw = useCallback(
    (source: string) => {
      setCodeText(source);
      setCodeOpen(true);
      const compiled = compileObwodyScript(source);
      if (compiled.ok && compiled.doc) {
        store.loadDocument(compiled.doc);
        if (compiled.analysisTab) store.setAnalysisTab(compiled.analysisTab);
        pendingFitRef.current = true;
      }
    },
    [store]
  );

  const handleLoadObwFromChat = useCallback(
    (source: string) => {
      setCodeText(source);
      const compiled = compileObwodyScript(source);
      if (compiled.ok && compiled.doc) {
        store.loadDocument(compiled.doc);
        if (compiled.analysisTab) store.setAnalysisTab(compiled.analysisTab);
        pendingFitRef.current = true;
      }
    },
    [store]
  );

  const handleLoadDocFromChat = useCallback(
    (doc: WorkspaceDocument, scriptSource?: string) => {
      store.loadDocument(doc);
      if (scriptSource) setCodeText(scriptSource);
      pendingFitRef.current = true;
    },
    [store]
  );

  const handlePullFromCanvas = useCallback(() => {
    setCodeText(documentToObwodyScript(store.doc, store.analysisTab));
  }, [store.doc, store.analysisTab]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.title =
      route.view === 'docs'
        ? 'obwody - dokumentacja'
        : 'obwody - symulator i arkusz obliczeniowy';
  }, [route.view]);

  const navigateToApp = useCallback(() => {
    if (typeof window !== 'undefined' && window.location.hash !== '#/' && window.location.hash !== '') {
      window.location.hash = '#/';
    }
    setRoute({ view: 'app' });
  }, []);

  const navigateToDocs = useCallback(
    (pageId: DocsPageId = DEFAULT_DOCS_PAGE, sectionId: string | null = null) => {
      const nextHash = buildDocsHash(pageId, sectionId);
      if (typeof window !== 'undefined' && window.location.hash !== nextHash) {
        window.location.hash = nextHash;
      }
      setPresetsOpen(false);
      setHelpOpen(false);
      setRoute({ view: 'docs', pageId, sectionId });
    },
    []
  );

  // Keep solverTarget valid when circuit components change (e.g. preset loaded or element deleted)
  useEffect(() => {
    const comps = store.doc.circuit.components;
    if (solverTarget.kind === 'branch_current' || solverTarget.kind === 'branch_voltage') {
      if (!comps.some((c) => c.id === solverTarget.componentId)) {
        setSolverTarget(inferDefaultTarget(store.doc.circuit));
      }
    } else if (solverTarget.kind === 'power' && solverTarget.componentId) {
      if (!comps.some((c) => c.id === solverTarget.componentId)) {
        setSolverTarget(inferDefaultTarget(store.doc.circuit));
      }
    } else if ((solverTarget.kind === 'equivalent_z' || solverTarget.kind === 'thevenin') && comps.filter((c) => c.kind === 'terminal').length < 2) {
      if (comps.length > 0) setSolverTarget(inferDefaultTarget(store.doc.circuit));
    }
  }, [store.doc.circuit, solverTarget]);

  // Cancel picking mode if user leaves solver tab or closes inspector
  useEffect(() => {
    if (!store.inspectorOpen || store.analysisTab !== 'solver') {
      setPickingTarget(false);
    }
  }, [store.inspectorOpen, store.analysisTab]);

  const handleOpenSolver = useCallback(() => {
    if (store.inspectorOpen && store.analysisTab === 'solver') {
      store.setInspectorOpen(false);
      setPickingTarget(false);
    } else {
      store.setAnalysisTab('solver');
      store.setInspectorOpen(true);
    }
  }, [store]);

  const handleGenerateProblem = useCallback(
    (problem: GeneratedProblem, hideSolution: boolean) => {
      store.loadDocument(problem.doc);
      setActiveGeneratedProblem(problem);
      setTrainingHidden(hideSolution);
      setSolverTarget(problem.recommendedTarget);
      setSolverMethod(problem.recommendedMethod);
      setPickingTarget(false);
      setSolverQuickEditId(null);
      store.setAnalysisTab('solver');
      store.setInspectorOpen(true);
      pendingFitRef.current = true;
    },
    [store]
  );

  const handlePickCanvasComponent = useCallback(
    (compId: string, explicitPick: boolean) => {
      const comp = store.doc.circuit.components.find((c) => c.id === compId);
      if (!comp) return;

      if (comp.kind === 'resistor' || comp.kind === 'inductor' || comp.kind === 'capacitor') {
        setSolverTarget((prev) => {
          // If clicking the SAME component while already targeting it in pick mode, toggle I <-> U!
          if (explicitPick && prev.kind === 'branch_current' && prev.componentId === comp.id) {
            return { kind: 'branch_voltage', componentId: comp.id, polarity: 1 };
          }
          if (explicitPick && prev.kind === 'branch_voltage' && prev.componentId === comp.id) {
            return { kind: 'branch_current', componentId: comp.id, direction: 1 };
          }
          // Preserve current vs voltage preference if user was already inspecting another element
          if (prev.kind === 'branch_voltage') {
            return { kind: 'branch_voltage', componentId: comp.id, polarity: 1 };
          }
          if (prev.kind === 'branch_current') {
            return { kind: 'branch_current', componentId: comp.id, direction: 1 };
          }
          return comp.kind === 'capacitor'
            ? { kind: 'branch_voltage', componentId: comp.id, polarity: 1 }
            : { kind: 'branch_current', componentId: comp.id, direction: 1 };
        });
        setSolverQuickEditId(null);
        setPickingTarget(false);
        return;
      }

      if (comp.kind === 'terminal') {
        const hasSources = store.doc.circuit.components.some(
          (c) => c.kind === 'voltage_source' || c.kind === 'current_source'
        );
        setSolverTarget({ kind: hasSources ? 'thevenin' : 'equivalent_z' });
        setSolverQuickEditId(null);
        setPickingTarget(false);
        return;
      }

      // Clicking a voltage/current source opens its compact inline value editor in Solver!
      if (comp.kind === 'voltage_source' || comp.kind === 'current_source') {
        setSolverQuickEditId(comp.id);
        setPickingTarget(false);
      }
    },
    [store.doc.circuit.components]
  );

  const handlePickCanvasWire = useCallback(
    (wireId: string) => {
      const nodeId = store.simResult.wireToNode[wireId];
      if (nodeId === undefined) return;
      const node = store.simResult.nodes.find((n) => n.nodeId === nodeId);
      if (!node || node.isGround) return;
      setSolverTarget({ kind: 'node_voltage', nodeId: node.nodeId, nodeName: node.name });
      setPickingTarget(false);
    },
    [store.simResult]
  );

  const handleFlipSolverDirection = useCallback(() => {
    setSolverTarget((prev) => {
      if (prev.kind === 'branch_current') {
        return { ...prev, direction: prev.direction === 1 ? -1 : 1 };
      }
      if (prev.kind === 'branch_voltage') {
        return { ...prev, polarity: prev.polarity === 1 ? -1 : 1 };
      }
      return prev;
    });
  }, []);

  const handleOpenPresetFromDocs = useCallback(
    (presetId: string, openInspector = false) => {
      const preset = PRESETS.find((p) => p.id === presetId);
      if (preset) {
        store.loadDocument(openExample(preset));
        store.setAnalysisTab(preset.analysisTab ?? 'sim');
        store.setInspectorOpen(openInspector);
      }
      navigateToApp();
    },
    [store, navigateToApp]
  );

  // Global keyboard shortcuts (disabled in docs view and while typing inside inputs/textareas/selects)
  useEffect(() => {
    if (route.view === 'docs') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        target?.isContentEditable
      ) {
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) store.redo();
        else store.undo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        store.redo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'e') {
        e.preventDefault();
        handleToggleCode();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'i') {
        e.preventDefault();
        setChatOpen((v) => !v);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        if (store.selection) {
          e.preventDefault();
          store.duplicateSelection();
        }
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === 'Escape' && pickingTarget) {
        e.preventDefault();
        setPickingTarget(false);
        return;
      }

      if (e.key === '?') {
        e.preventDefault();
        setHelpOpen((v) => !v);
        return;
      }

      const key = e.key.toLowerCase();

      if (key === 'delete' || key === 'backspace') {
        if (store.selection) {
          e.preventDefault();
          store.deleteSelection();
        }
        return;
      }

      if (key === 'q' || e.key === 'Tab') {
        e.preventDefault();
        store.rotateSelectedOrPlacement();
        return;
      }

      if (key === 'f' && store.selection?.type === 'component') {
        e.preventDefault();
        store.flipSelectedComponent();
        return;
      }

      if (key in SHORTCUT_MAP) {
        e.preventDefault();
        store.setTool(SHORTCUT_MAP[key]);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [store, route.view, handleToggleCode, pickingTarget]);

  const handleExportSvg = () => {
    const svg = svgRef.current;
    if (!svg) return;
    const clone = svg.cloneNode(true) as SVGSVGElement;
    // Inline computed CSS variables so exported SVG opens cleanly in any viewer
    const styles = getComputedStyle(document.documentElement);
    const bg = styles.getPropertyValue('--bg-canvas').trim() || '#fafaf8';
    const ink = styles.getPropertyValue('--ink').trim() || '#1a1917';
    const muted = styles.getPropertyValue('--ink-muted').trim() || '#6c6860';
    const accent = styles.getPropertyValue('--accent').trim() || '#1d4ed8';
    const danger = styles.getPropertyValue('--danger').trim() || '#b91c1c';
    const teal = styles.getPropertyValue('--teal').trim() || '#0f766e';

    let raw = new XMLSerializer().serializeToString(clone);
    raw = raw
      .replace(/var\(--bg-canvas\)/g, bg)
      .replace(/var\(--ink\)/g, ink)
      .replace(/var\(--ink-muted\)/g, muted)
      .replace(/var\(--accent\)/g, accent)
      .replace(/var\(--danger\)/g, danger)
      .replace(/var\(--teal\)/g, teal)
      .replace(/var\(--font-sans\)/g, 'sans-serif')
      .replace(/var\(--font-mono\)/g, 'monospace');

    const blob = new Blob([raw], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${store.doc.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'schemat'}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (route.view === 'docs') {
    return (
      <DocsLayout
        pageId={route.pageId}
        sectionId={route.sectionId}
        theme={store.theme}
        onToggleTheme={() => store.setTheme(store.theme === 'light' ? 'dark' : 'light')}
        onNavigateDocs={navigateToDocs}
        onBackToApp={navigateToApp}
        onOpenPreset={handleOpenPresetFromDocs}
      />
    );
  }

  return (
    <div className="studio-shell">
      <TopBar
        store={store}
        codeOpen={codeOpen}
        onToggleCode={handleToggleCode}
        chatOpen={chatOpen}
        onToggleChat={() => setChatOpen((v) => !v)}
        onToggleMobilePalette={() => setMobilePaletteOpen((v) => !v)}
        onOpenConnectAi={() => setConnectAiOpen(true)}
        onOpenPresets={() => setPresetsOpen(true)}
        onOpenGenerator={() => setGeneratorOpen(true)}
        onOpenSolver={handleOpenSolver}
        onOpenHelp={() => setHelpOpen(true)}
        onOpenDocs={() => navigateToDocs(DEFAULT_DOCS_PAGE)}
        onExportSvg={handleExportSvg}
        onImportObw={handleImportObw}
      />

      <div className="studio-body">
        <ComponentPalette
          store={store}
          collapsed={paletteCollapsed}
          onToggleCollapsed={handleTogglePaletteCollapsed}
          mobileOpen={mobilePaletteOpen}
          onCloseMobile={() => setMobilePaletteOpen(false)}
        />

        {codeOpen && (
          <CodeSplitPane
            code={codeText}
            width={codeWidth}
            onChangeCode={setCodeText}
            onResizeWidth={setCodeWidth}
            onApplyCompiled={handleApplyCompiled}
            onPullFromCanvas={handlePullFromCanvas}
            onClose={() => setCodeOpen(false)}
          />
        )}

        <main className={`app-canvas-pane ${codeOpen ? 'split-open' : ''}`}>
          <InfiniteCanvas
            store={store}
            svgRef={svgRef}
            onOpenPresets={() => setPresetsOpen(true)}
            onOpenHelp={() => setHelpOpen(true)}
            solverActive={store.inspectorOpen && store.analysisTab === 'solver'}
            solverTarget={solverTarget}
            pickingTarget={pickingTarget}
            onCancelPickingTarget={() => setPickingTarget(false)}
            onPickCanvasComponent={handlePickCanvasComponent}
            onPickCanvasWire={handlePickCanvasWire}
            onFlipTargetDirection={handleFlipSolverDirection}
            onQuickEditSolverComp={(id) => setSolverQuickEditId(id)}
          />
        </main>

        <InspectorDrawer
          store={store}
          solverExpanded={solverExpanded}
          onToggleSolverExpanded={() => setSolverExpanded((v) => !v)}
          onOpenGenerator={() => setGeneratorOpen(true)}
          solverTarget={solverTarget}
          onChangeSolverTarget={setSolverTarget}
          solverMethod={solverMethod}
          onChangeSolverMethod={setSolverMethod}
          pickingTarget={pickingTarget}
          onTogglePickingTarget={() => {
            store.setTool('select');
            setPickingTarget((v) => !v);
          }}
          solverQuickEditId={solverQuickEditId}
          onChangeSolverQuickEditId={setSolverQuickEditId}
          activeGeneratedProblem={activeGeneratedProblem}
          trainingHidden={trainingHidden}
          onSetTrainingHidden={setTrainingHidden}
          onClearGeneratedProblem={() => {
            setActiveGeneratedProblem(null);
            setTrainingHidden(false);
          }}
        />

        {chatOpen && (
          <AiChatPanel
            store={store}
            width={chatWidth}
            expanded={chatExpanded}
            onResizeWidth={setChatWidth}
            onToggleExpanded={() => setChatExpanded((v) => !v)}
            onClose={() => {
              setChatOpen(false);
              setChatExpanded(false);
            }}
            onLoadObwToCanvas={handleLoadObwFromChat}
            onOpenObwInEditor={handleImportObw}
            onLoadDocument={handleLoadDocFromChat}
            onOpenDocs={(pageId, sectionId) => navigateToDocs(pageId, sectionId ?? null)}
          />
        )}
      </div>

      <BottomBar store={store} />

      {presetsOpen && (
        <PresetsModal
          store={store}
          onClose={() => setPresetsOpen(false)}
          onOpenDocs={(pageId) => navigateToDocs(pageId ?? DEFAULT_DOCS_PAGE)}
        />
      )}
      {generatorOpen && (
        <ProblemGeneratorModal
          onClose={() => setGeneratorOpen(false)}
          onGenerate={handleGenerateProblem}
        />
      )}
      {helpOpen && (
        <QuickHelpModal
          store={store}
          onClose={() => setHelpOpen(false)}
          onOpenPresets={() => {
            setHelpOpen(false);
            setPresetsOpen(true);
          }}
          onOpenDocs={(pageId) => navigateToDocs(pageId ?? DEFAULT_DOCS_PAGE)}
        />
      )}
      {connectAiOpen && (
        <ConnectAiModal
          onClose={() => setConnectAiOpen(false)}
          onOpenCodeEditor={() => {
            setCodeOpen(true);
          }}
        />
      )}
    </div>
  );
};
export default App;
