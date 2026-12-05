import React from 'react';
import { X } from 'lucide-react';
import type { WorkspaceStore } from '../../store/useWorkspaceStore';
import { ComponentPropsView } from './ComponentProps';
import { AnalysisPanel } from './AnalysisPanel';
import type { AnalysisTab } from '../../types/canvas';

interface InspectorDrawerProps {
  store: WorkspaceStore;
}

const DRAWER_TABS: Array<{ id: AnalysisTab; label: string; title: string }> = [
  { id: 'sim', label: 'Wyniki', title: 'Symulacja obwodu: napięcia, prądy, potencjały i moce' },
  { id: 'twoport', label: 'Dwójnik', title: 'Dwójnik A–B: R/Z zastępcze, Thevenin, Norton, P_max' },
  { id: 'methods', label: 'MNW/MPO', title: 'Równania metodą napięć węzłowych, oczkową i superpozycją' },
  { id: 'laplace', label: 'Laplace', title: 'Stany nieustalone dla t ≥ 0 (transformata Laplace’a)' },
];

export const InspectorDrawer: React.FC<InspectorDrawerProps> = ({ store }) => {
  if (!store.inspectorOpen) return null;

  const selectedComp =
    store.selection?.type === 'component'
      ? store.doc.circuit.components.find((c) => c.id === store.selection?.id)
      : undefined;

  return (
    <aside className="inspector-drawer" onPointerDown={(e) => e.stopPropagation()}>
      <div
        style={{
          height: 36,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 8px 0 14px',
          borderBottom: '1px solid var(--border)',
          flexShrink: 0,
        }}
      >
        <span style={{ fontWeight: 600, fontSize: 12.5 }}>
          {selectedComp ? `Edycja elementu: ${selectedComp.label}` : 'Panel analizy obwodu'}
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          {selectedComp && (
            <button
              type="button"
              className="text-btn"
              style={{ height: 24, fontSize: 11, padding: '0 7px' }}
              title="Zakończ edycję tego elementu"
              onClick={() => store.setSelection(null)}
            >
              Odznacz
            </button>
          )}
          <button
            type="button"
            className="tool-btn"
            style={{ width: 26, height: 26 }}
            title="Zamknij panel"
            onClick={() => store.setInspectorOpen(false)}
          >
            <X size={14} />
          </button>
        </div>
      </div>

      {/* Built-in Analysis Tab Strip so students never have to hunt at bottom-right */}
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
        {selectedComp && (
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
        <AnalysisPanel store={store} />
      </div>
    </aside>
  );
};
