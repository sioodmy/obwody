import React, { useEffect, useState } from 'react';
import {
  Activity,
  GitFork,
  Sigma,
  Waves,
  PanelRightClose,
  Sparkles,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import type { WorkspaceStore } from '../../store/useWorkspaceStore';
import { ComponentPropsView } from './ComponentProps';
import { AnalysisPanel } from './AnalysisPanel';
import { SolverPanel } from '../Solver/SolverPanel';
import type { AnalysisTab } from '../../types/canvas';
import type { GeneratedProblem } from '../../engine/solver/problemGenerator';
import type { SolverMethod, SolverTarget } from '../../engine/solver/types';

interface InspectorDrawerProps {
  store: WorkspaceStore;
  solverExpanded: boolean;
  onToggleSolverExpanded: () => void;
  onOpenGenerator: () => void;
  solverTarget: SolverTarget;
  onChangeSolverTarget: (target: SolverTarget) => void;
  solverMethod: SolverMethod;
  onChangeSolverMethod: (method: SolverMethod) => void;
  pickingTarget: boolean;
  onTogglePickingTarget: () => void;
  solverQuickEditId: string | null;
  onChangeSolverQuickEditId: (id: string | null) => void;
  activeGeneratedProblem: GeneratedProblem | null;
  trainingHidden: boolean;
  onSetTrainingHidden: (hidden: boolean) => void;
  onClearGeneratedProblem: () => void;
}

const DRAWER_TABS: Array<{
  id: AnalysisTab;
  label: string;
  fullLabel: string;
  title: string;
  icon: React.ReactNode;
}> = [
  {
    id: 'solver',
    label: 'Rozwiąż',
    fullLabel: 'Rozwiązywacz krok po kroku',
    title: 'Rozwiązywanie krok po kroku (Photomath) z uproszczonymi schematami i komentarzem',
    icon: <Sparkles size={15} />,
  },
  {
    id: 'sim',
    label: 'Wyniki',
    fullLabel: 'Symulacja i wyniki',
    title: 'Symulacja obwodu: napięcia, prądy, potencjały i moce',
    icon: <Activity size={15} />,
  },
  {
    id: 'twoport',
    label: 'Dwójnik',
    fullLabel: 'Dwójnik A–B',
    title: 'Dwójnik A–B: R/Z zastępcze, Thevenin, Norton, P_max',
    icon: <GitFork size={15} />,
  },
  {
    id: 'methods',
    label: 'MNW/MPO',
    fullLabel: 'MNW / MPO',
    title: 'Równania metodą napięć węzłowych, oczkową i superpozycją',
    icon: <Sigma size={15} />,
  },
  {
    id: 'laplace',
    label: 'Laplace',
    fullLabel: 'Laplace t ≥ 0',
    title: 'Stany nieustalone dla t ≥ 0 (transformata Laplace’a)',
    icon: <Waves size={15} />,
  },
];

export const InspectorDrawer: React.FC<InspectorDrawerProps> = ({
  store,
  solverExpanded,
  onToggleSolverExpanded,
  onOpenGenerator,
  solverTarget,
  onChangeSolverTarget,
  solverMethod,
  onChangeSolverMethod,
  pickingTarget,
  onTogglePickingTarget,
  solverQuickEditId,
  onChangeSolverQuickEditId,
  activeGeneratedProblem,
  trainingHidden,
  onSetTrainingHidden,
  onClearGeneratedProblem,
}) => {
  const [width, setWidth] = useState(410);

  useEffect(() => {
    if (store.analysisTab === 'solver' && solverExpanded) {
      setWidth((w) => Math.max(w, 540));
    } else if (!solverExpanded && width > 440) {
      setWidth(410);
    }
  }, [solverExpanded, store.analysisTab]);

  const selectedComp =
    store.selection?.type === 'component'
      ? store.doc.circuit.components.find((c) => c.id === store.selection?.id)
      : undefined;

  const handleResizePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = width;
    const onMove = (ev: PointerEvent) => {
      const maxW = Math.min(720, Math.round(window.innerWidth * 0.62));
      const nextW = Math.max(320, Math.min(maxW, startW - (ev.clientX - startX)));
      setWidth(Math.round(nextW));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Collapsed state: sleek 42px right analysis quick-rail (zero canvas clutter, 1-click access to any mode)
  if (!store.inspectorOpen) {
    return (
      <aside
        className="inspector-rail"
        aria-label="Szybki dostęp do zakładek analizy"
        onPointerDown={(e) => e.stopPropagation()}
      >
        {DRAWER_TABS.map((t) => {
          const showAlertDot = t.id === 'sim' && store.diagnostics.hasActionableIssue;
          const isCurrent = store.analysisTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              className={`inspector-rail-btn ${isCurrent ? 'last-active' : ''}`}
              title={`${t.fullLabel} — ${t.title}`}
              aria-label={t.fullLabel}
              onClick={() => {
                store.setAnalysisTab(t.id);
                store.setInspectorOpen(true);
              }}
            >
              {t.icon}
              <span className="inspector-rail-label">{t.label}</span>
              {showAlertDot && (
                <span
                  className="inspector-rail-dot"
                  style={{
                    background: store.diagnostics.isBroken ? 'var(--danger)' : 'var(--amber)',
                  }}
                />
              )}
            </button>
          );
        })}
      </aside>
    );
  }

  return (
    <aside
      className="inspector-drawer"
      style={{ width }}
      aria-label="Panel właściwości i analizy obwodu"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div
        className="inspector-resizer"
        title="Przeciągnij, aby zmienić szerokość panelu"
        onPointerDown={handleResizePointerDown}
      />

      <div className="inspector-header">
        <span className="inspector-header-title">
          {store.analysisTab === 'solver'
            ? 'Rozwiąż krok po kroku'
            : selectedComp
              ? `Element: ${selectedComp.label}`
              : 'Analiza obwodu'}
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          {store.analysisTab === 'solver' ? (
            <button
              type="button"
              className="studio-icon-btn"
              title={solverExpanded ? 'Zwęź panel' : 'Rozszerz panel'}
              aria-label={solverExpanded ? 'Zwęź panel' : 'Rozszerz panel'}
              onClick={onToggleSolverExpanded}
            >
              {solverExpanded ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
            </button>
          ) : (
            selectedComp && (
              <button
                type="button"
                className="text-btn"
                style={{ height: 24, fontSize: 11, padding: '0 7px' }}
                title="Zakończ edycję tego elementu"
                onClick={() => store.setSelection(null)}
              >
                Odznacz
              </button>
            )
          )}
          <button
            type="button"
            className="studio-icon-btn"
            title="Zwiń panel analizy"
            aria-label="Zwiń panel analizy"
            onClick={() => store.setInspectorOpen(false)}
          >
            <PanelRightClose size={15} />
          </button>
        </div>
      </div>

      {/* Built-in Analysis Tab Strip */}
      <div className="drawer-tabs-bar" role="tablist" aria-label="Zakładki analizy">
        {DRAWER_TABS.map((t) => {
          const active = store.analysisTab === t.id;
          const showAlertDot = t.id === 'sim' && store.diagnostics.hasActionableIssue;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              title={t.title}
              className={`drawer-tab-btn ${active ? 'active' : ''}`}
              onClick={() => store.setAnalysisTab(t.id)}
            >
              <span>{t.label}</span>
              {showAlertDot && (
                <span
                  className="drawer-tab-dot"
                  style={{
                    background: store.diagnostics.isBroken ? 'var(--danger)' : 'var(--amber)',
                  }}
                />
              )}
            </button>
          );
        })}
      </div>

      <div className="inspector-scroll">
        {selectedComp && store.analysisTab !== 'solver' && (
          <div
            style={{
              marginBottom: 16,
              paddingBottom: 14,
              borderBottom: '1px solid var(--border)',
            }}
          >
            <ComponentPropsView comp={selectedComp} store={store} />
          </div>
        )}
        {store.analysisTab === 'solver' ? (
          <SolverPanel
            store={store}
            target={solverTarget}
            onChangeTarget={onChangeSolverTarget}
            method={solverMethod}
            onChangeMethod={onChangeSolverMethod}
            pickingTarget={pickingTarget}
            onTogglePickingTarget={onTogglePickingTarget}
            editingCompId={solverQuickEditId}
            onChangeEditingCompId={onChangeSolverQuickEditId}
            onOpenGenerator={onOpenGenerator}
            activeGeneratedProblem={activeGeneratedProblem}
            trainingHidden={trainingHidden}
            onSetTrainingHidden={onSetTrainingHidden}
            onClearGeneratedProblem={onClearGeneratedProblem}
          />
        ) : (
          <AnalysisPanel store={store} />
        )}
      </div>
    </aside>
  );
};
