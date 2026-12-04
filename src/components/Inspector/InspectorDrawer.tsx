import React from 'react';
import { X } from 'lucide-react';
import type { WorkspaceStore } from '../../store/useWorkspaceStore';
import { ComponentPropsView } from './ComponentProps';
import { AnalysisPanel } from './AnalysisPanel';
import type { AnalysisTab } from '../../types/canvas';

interface InspectorDrawerProps {
  store: WorkspaceStore;
}

const TAB_TITLES: Record<AnalysisTab, string> = {
  sim: 'Symulacja obwodu',
  twoport: 'Dwójnik A–B',
  methods: 'Metody analizy',
  laplace: 'Laplace (t ≥ 0)',
};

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
          padding: '0 10px 0 14px',
          borderBottom: '1px solid var(--border)',
          flexShrink: 0,
        }}
      >
        <span style={{ fontWeight: 600, fontSize: 12.5 }}>
          {selectedComp ? `Element ${selectedComp.label}` : TAB_TITLES[store.analysisTab]}
        </span>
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

      <div className="inspector-scroll">
        {selectedComp && (
          <div style={{ marginBottom: 16, paddingBottom: 14, borderBottom: '1px solid var(--border)' }}>
            <ComponentPropsView comp={selectedComp} store={store} />
          </div>
        )}
        <AnalysisPanel store={store} />
      </div>
    </aside>
  );
};
