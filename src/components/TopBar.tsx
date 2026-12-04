import React, { useState, useRef } from 'react';
import {
  MousePointer2,
  Spline,
  Sigma,
  LineChart,
  Type,
  Undo2,
  Redo2,
  Eye,
  EyeOff,
  PanelRight,
  Sun,
  Moon,
  BookOpen,
  FolderOpen,
  Download,
  Upload,
  FilePlus,
  FileText,
  ImageDown,
  ChevronDown,
} from 'lucide-react';
import type { WorkspaceStore } from '../store/useWorkspaceStore';
import type { ToolMode, WorkspaceDocument } from '../types/canvas';
import { PRESETS } from '../data/presets';

interface TopBarProps {
  store: WorkspaceStore;
  onOpenPresets: () => void;
  onOpenDocs: () => void;
  onExportSvg: () => void;
}

/* Crisp 16x16 IEC monochrome schematic icons for the Excalidraw-like toolbar */
const IconR = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
    <line x1="0.5" y1="8" x2="3.5" y2="8" />
    <rect x="3.5" y="5" width="9" height="6" rx="0.6" />
    <line x1="12.5" y1="8" x2="15.5" y2="8" />
  </svg>
);
const IconL = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
    <path d="M 0.5 9.5 H 2.5 A 1.8 2.4 0 0 1 6.1 9.5 A 1.8 2.4 0 0 1 9.7 9.5 A 1.8 2.4 0 0 1 13.3 9.5 H 15.5" />
  </svg>
);
const IconC = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
    <line x1="1" y1="8" x2="6.2" y2="8" />
    <line x1="6.2" y1="3" x2="6.2" y2="13" strokeWidth="1.7" />
    <line x1="9.8" y1="3" x2="9.8" y2="13" strokeWidth="1.7" />
    <line x1="9.8" y1="8" x2="15" y2="8" />
  </svg>
);
const IconE = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
    <circle cx="8" cy="8" r="5.8" />
    <line x1="8" y1="11.2" x2="8" y2="5.2" />
    <polyline points="5.8,7.3 8,4.9 10.2,7.3" />
  </svg>
);
const IconJ = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3">
    <circle cx="8" cy="8" r="6" />
    <circle cx="8" cy="8" r="4.1" strokeWidth="1" />
    <line x1="8" y1="10.5" x2="8" y2="5.8" />
    <polyline points="6.3,7.4 8,5.5 9.7,7.4" />
  </svg>
);
const IconDep = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.35">
    <polygon points="8,1.6 14.4,8 8,14.4 1.6,8" />
    <line x1="8" y1="10.8" x2="8" y2="5.6" />
    <polyline points="6,7.4 8,5.3 10,7.4" />
  </svg>
);
const IconSw = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
    <line x1="1" y1="10" x2="4.5" y2="10" />
    <circle cx="5" cy="10" r="1.2" fill="currentColor" />
    <line x1="5.5" y1="9.5" x2="11.5" y2="4.8" />
    <circle cx="11.5" cy="10" r="1.2" fill="none" />
    <line x1="12.5" y1="10" x2="15" y2="10" />
  </svg>
);
const IconSpdt = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
    <line x1="1" y1="8" x2="4.5" y2="8" />
    <circle cx="5" cy="8" r="1.1" fill="currentColor" />
    <line x1="5.5" y1="7.8" x2="11" y2="4.2" />
    <circle cx="11.5" cy="4.2" r="1.1" />
    <circle cx="11.5" cy="11.8" r="1.1" />
    <line x1="12.6" y1="4.2" x2="15" y2="4.2" />
    <line x1="12.6" y1="11.8" x2="15" y2="11.8" />
  </svg>
);
const IconGnd = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
    <line x1="8" y1="2" x2="8" y2="8" />
    <line x1="3" y1="8" x2="13" y2="8" />
    <line x1="5" y1="11" x2="11" y2="11" />
    <line x1="6.8" y1="14" x2="9.2" y2="14" />
  </svg>
);
const IconTerm = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
    <line x1="1.5" y1="8" x2="6" y2="8" />
    <circle cx="8.5" cy="8" r="2.6" />
    <text x="12.2" y="10.5" fontSize="6.5" fontFamily="var(--font-mono)" fill="currentColor" stroke="none">A</text>
  </svg>
);
const IconMeter = ({ ch }: { ch: string }) => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
    <circle cx="8" cy="8" r="5.8" />
    <text x="8" y="10.8" textAnchor="middle" fontSize="8" fontWeight="600" fontFamily="var(--font-mono)" fill="currentColor" stroke="none">{ch}</text>
  </svg>
);

export const TopBar: React.FC<TopBarProps> = ({ store, onOpenPresets, onOpenDocs, onExportSvg }) => {
  const [depOpen, setDepOpen] = useState(false);
  const [fileOpen, setFileOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isDepActive = ['vcvs', 'vccs', 'ccvs', 'cccs'].includes(store.tool);

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(store.doc, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${store.doc.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'obwod'}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setFileOpen(false);
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as WorkspaceDocument;
        if (parsed?.circuit?.components) {
          store.loadDocument(parsed);
        }
      } catch {
        alert('Nieprawidłowy plik arkusza JSON.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
    setFileOpen(false);
  };

  const renderToolBtn = (mode: ToolMode, label: string, shortcut: string, icon: React.ReactNode) => (
    <button
      key={mode}
      type="button"
      className={`tool-btn ${store.tool === mode ? 'active' : ''}`}
      title={`${label}${shortcut ? ` (${shortcut})` : ''}`}
      onClick={() => {
        store.setTool(mode);
        setDepOpen(false);
      }}
    >
      {icon}
      {shortcut && <span className="kbd-hint">{shortcut}</span>}
    </button>
  );

  return (
    <>
      {/* TOP LEFT: Brand + Presets + File + Theme */}
      <div
        className="chrome-bar"
        style={{
          position: 'fixed',
          top: 12,
          left: 12,
          height: 36,
          display: 'flex',
          alignItems: 'center',
          padding: '0 6px',
          gap: 2,
          zIndex: 30,
        }}
      >
        <span className="app-wordmark"
          style={{
            fontFamily: 'var(--font-mono)',
            fontWeight: 600,
            fontSize: 12.5,
            letterSpacing: '-0.02em',
            padding: '0 8px 0 6px',
            color: 'var(--ink)',
            userSelect: 'none',
          }}
        >
          obwody
        </span>
        <div className="chrome-divider" />
        <button type="button" className="text-btn" onClick={onOpenPresets} title="Rozwiązane przykłady">
          <BookOpen size={13} />
          <span>Przykłady</span>
        </button>

        <a
          href="#/docs"
          className="text-btn"
          title="Dokumentacja"
          aria-label="Dokumentacja"
          onClick={(e) => {
            if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
              e.preventDefault();
              onOpenDocs();
            }
          }}
        >
          <FileText size={13} />
          <span className="docs-button-label">Dokumentacja</span>
        </a>

        {/* File dropdown */}
        <div style={{ position: 'relative' }}>
          <button
            type="button"
            className={`text-btn ${fileOpen ? 'active' : ''}`}
            aria-label="Plik"
            onClick={() => setFileOpen((v) => !v)}
          >
            <FolderOpen size={13} />
            <span className="file-button-label">Plik</span>
          </button>
          {fileOpen && (
            <div
              className="chrome-bar"
              style={{
                position: 'absolute',
                top: 34,
                left: 0,
                width: 180,
                padding: 4,
                display: 'flex',
                flexDirection: 'column',
                gap: 2,
                zIndex: 40,
              }}
            >
              <button
                type="button"
                className="text-btn"
                style={{ justifyContent: 'flex-start', width: '100%' }}
                onClick={() => {
                  const blank = PRESETS.find((p) => p.id === 'blank')!;
                  store.loadDocument(blank.doc);
                  setFileOpen(false);
                }}
              >
                <FilePlus size={13} /> Pusty arkusz
              </button>
              <button
                type="button"
                className="text-btn"
                style={{ justifyContent: 'flex-start', width: '100%' }}
                onClick={handleExportJson}
              >
                <Download size={13} /> Zapisz JSON
              </button>
              <button
                type="button"
                className="text-btn"
                style={{ justifyContent: 'flex-start', width: '100%' }}
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload size={13} /> Wczytaj JSON
              </button>
              <button
                type="button"
                className="text-btn"
                style={{ justifyContent: 'flex-start', width: '100%' }}
                onClick={() => {
                  onExportSvg();
                  setFileOpen(false);
                }}
              >
                <ImageDown size={13} /> Eksport schematu SVG
              </button>
            </div>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            style={{ display: 'none' }}
            onChange={handleImportJson}
          />
        </div>

        <button
          type="button"
          className="tool-btn"
          style={{ width: 28, height: 28 }}
          title={store.theme === 'light' ? 'Tryb ciemny' : 'Tryb jasny'}
          onClick={() => store.setTheme(store.theme === 'light' ? 'dark' : 'light')}
        >
          {store.theme === 'light' ? <Moon size={14} /> : <Sun size={14} />}
        </button>
      </div>

      {/* TOP CENTER: Excalidraw-style Circuit + Math Toolbar */}
      <div
        className="chrome-bar"
        style={{
          position: 'fixed',
          top: 'var(--tools-top, 12px)',
          left: '50%',
          transform: 'translateX(-50%)',
          minHeight: 38,
          width: 'max-content',
          maxWidth: 'calc(100vw - 16px)',
          flexWrap: 'wrap',
          display: 'flex',
          alignItems: 'center',
          padding: '0 5px',
          gap: 1,
          zIndex: 30,
        }}
      >
        {renderToolBtn('select', 'Zaznacz / Przesuń', 'V', <MousePointer2 size={15} />)}
        {renderToolBtn('wire', 'Przewód (kliknij też dowolny pin)', 'W', <Spline size={15} />)}

        <div className="chrome-divider" />

        {renderToolBtn('resistor', 'Rezystor R', 'R', <IconR />)}
        {renderToolBtn('inductor', 'Cewka L', 'L', <IconL />)}
        {renderToolBtn('capacitor', 'Kondensator C', 'C', <IconC />)}

        <div className="chrome-divider" />

        {renderToolBtn('voltage_source', 'Źródło napięciowe E', 'E', <IconE />)}
        {renderToolBtn('current_source', 'Źródło prądowe J', 'J', <IconJ />)}

        {/* Controlled sources minimal menu */}
        <div style={{ position: 'relative' }}>
          <button
            type="button"
            className={`tool-btn ${isDepActive ? 'active' : ''}`}
            style={{ width: 38 }}
            title="Źródła sterowane (VCVS, VCCS, CCVS, CCCS)"
            onClick={() => setDepOpen((v) => !v)}
          >
            <IconDep />
            <ChevronDown size={10} style={{ marginLeft: 1, opacity: 0.7 }} />
          </button>
          {depOpen && (
            <div
              className="chrome-bar"
              style={{
                position: 'absolute',
                top: 36,
                left: 0,
                width: 215,
                padding: 4,
                display: 'flex',
                flexDirection: 'column',
                gap: 2,
                zIndex: 40,
              }}
            >
              {(
                [
                  ['ccvs', 'CCVS  ρ·i(t) — nap. ster. prądem'],
                  ['cccs', 'CCCS  β·i(t) — prąd. ster. prądem'],
                  ['vccs', 'VCCS  γ·u(t) — prąd. ster. napięciem'],
                  ['vcvs', 'VCVS  α·u(t) — nap. ster. napięciem'],
                ] as Array<[ToolMode, string]>
              ).map(([m, label]) => (
                <button
                  key={m}
                  type="button"
                  className={`text-btn ${store.tool === m ? 'active' : ''}`}
                  style={{ justifyContent: 'flex-start', width: '100%', fontSize: 11.5 }}
                  onClick={() => {
                    store.setTool(m);
                    setDepOpen(false);
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>

        {renderToolBtn('switch_spst', 'Klucz SPST (t=0 / przełącznik)', 'K', <IconSw />)}
        {renderToolBtn('switch_spdt', 'Przełącznik SPDT 1→2', 'S', <IconSpdt />)}

        <div className="chrome-divider" />

        {renderToolBtn('ground', 'Masa GND', 'G', <IconGnd />)}
        {renderToolBtn('terminal', 'Zacisk A / B (dwójnik)', 'A', <IconTerm />)}
        {renderToolBtn('voltmeter', 'Woltomierz idealny', '', <IconMeter ch="V" />)}
        {renderToolBtn('ammeter', 'Amperomierz idealny', '', <IconMeter ch="A" />)}

        <div className="chrome-divider" />

        {renderToolBtn('math', 'Blok obliczeń (lub dwuklik na canvas)', 'M', <Sigma size={15} />)}
        {renderToolBtn('plot', 'Wykres (czas / wskazowy / Bode / zera-bieguny)', 'P', <LineChart size={15} />)}
        {renderToolBtn('note', 'Notatka tekstowa', 'T', <Type size={15} />)}
      </div>

      {/* TOP RIGHT: Undo/Redo + Annotations + Inspector */}
      <div
        className="chrome-bar"
        style={{
          position: 'fixed',
          top: 12,
          right: 12,
          height: 36,
          display: 'flex',
          alignItems: 'center',
          padding: '0 5px',
          gap: 2,
          zIndex: 30,
        }}
      >
        <button
          type="button"
          className="tool-btn"
          style={{ width: 28, height: 28, opacity: store.canUndo ? 1 : 0.35 }}
          disabled={!store.canUndo}
          title="Cofnij (Ctrl+Z)"
          onClick={store.undo}
        >
          <Undo2 size={14} />
        </button>
        <button
          type="button"
          className="tool-btn"
          style={{ width: 28, height: 28, opacity: store.canRedo ? 1 : 0.35 }}
          disabled={!store.canRedo}
          title="Ponów (Ctrl+Y)"
          onClick={store.redo}
        >
          <Redo2 size={14} />
        </button>
        <div className="chrome-divider" />
        <button
          type="button"
          className={`tool-btn ${store.showAnnotations ? 'active' : ''}`}
          style={{ width: 28, height: 28 }}
          title="Pokaż/ukryj etykiety wartości i pomiarów na schemacie"
          onClick={() => store.setShowAnnotations((v) => !v)}
        >
          {store.showAnnotations ? <Eye size={14} /> : <EyeOff size={14} />}
        </button>
        <button
          type="button"
          className={`text-btn ${store.inspectorOpen ? 'active' : ''}`}
          onClick={() => store.setInspectorOpen((v) => !v)}
          title="Panel analizy i właściwości"
        >
          <PanelRight size={14} />
          <span className="analysis-button-label">Analiza</span>
        </button>
      </div>
    </>
  );
};
