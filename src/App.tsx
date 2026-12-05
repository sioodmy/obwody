import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useWorkspaceStore } from './store/useWorkspaceStore';
import { InfiniteCanvas } from './components/Canvas/InfiniteCanvas';
import { TopBar } from './components/TopBar';
import { BottomBar } from './components/BottomBar';
import { InspectorDrawer } from './components/Inspector/InspectorDrawer';
import { PresetsModal } from './components/Inspector/PresetsModal';
import { QuickHelpModal } from './components/Inspector/QuickHelpModal';
import { DocsLayout } from './components/Docs/DocsLayout';
import {
  buildDocsHash,
  DEFAULT_DOCS_PAGE,
  readCurrentRoute,
  type AppRoute,
  type DocsPageId,
} from './components/Docs/docsRoute';
import { openExample, PRESETS } from './data/presets';
import type { ToolMode } from './types/canvas';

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
  const [helpOpen, setHelpOpen] = useState(false);
  const [route, setRoute] = useState<AppRoute>(() => readCurrentRoute());

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onHashChange = () => setRoute(readCurrentRoute());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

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
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        if (store.selection) {
          e.preventDefault();
          store.duplicateSelection();
        }
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) return;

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
  }, [store, route.view]);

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
    <div style={{ width: '100vw', height: '100vh', position: 'relative' }}>
      <InfiniteCanvas
        store={store}
        svgRef={svgRef}
        onOpenPresets={() => setPresetsOpen(true)}
        onOpenHelp={() => setHelpOpen(true)}
      />
      <TopBar
        store={store}
        onOpenPresets={() => setPresetsOpen(true)}
        onOpenHelp={() => setHelpOpen(true)}
        onOpenDocs={() => navigateToDocs(DEFAULT_DOCS_PAGE)}
        onExportSvg={handleExportSvg}
      />
      <BottomBar store={store} />
      <InspectorDrawer store={store} />
      {presetsOpen && (
        <PresetsModal
          store={store}
          onClose={() => setPresetsOpen(false)}
          onOpenDocs={(pageId) => navigateToDocs(pageId ?? DEFAULT_DOCS_PAGE)}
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
    </div>
  );
};
export default App;
