import React, { useState, useRef, useEffect } from 'react';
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
  HelpCircle,
} from 'lucide-react';
import type { WorkspaceStore } from '../store/useWorkspaceStore';
import type { ToolMode, WorkspaceDocument } from '../types/canvas';
import { PRESETS } from '../data/presets';

interface TopBarProps {
  store: WorkspaceStore;
  onOpenPresets: () => void;
  onOpenHelp: () => void;
  onOpenDocs: () => void;
  onExportSvg: () => void;
}

/* Crisp 16x16 IEC monochrome schematic icons */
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

export const TopBar: React.FC<TopBarProps> = ({
  store,
  onOpenPresets,
  onOpenHelp,
  onOpenDocs,
  onExportSvg,
}) => {
  const [depOpen, setDepOpen] = useState(false);
  const [fileOpen, setFileOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const fileMenuRef = useRef<HTMLDivElement>(null);
  const depMenuRef = useRef<HTMLDivElement>(null);

  // Close dropdown menus cleanly when clicking outside or pressing Escape
  useEffect(() => {
    if (!fileOpen && !depOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (fileOpen && fileMenuRef.current && target && !fileMenuRef.current.contains(target)) {
        setFileOpen(false);
      }
      if (depOpen && depMenuRef.current && target && !depMenuRef.current.contains(target)) {
        setDepOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setFileOpen(false);
        setDepOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [fileOpen, depOpen]);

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

  const renderToolBtn = (
    mode: ToolMode,
    shortLabel: string,
    title: string,
    desc: string,
    shortcut: string,
    icon: React.ReactNode
  ) => (
    <button
      key={mode}
      type="button"
      className={`tool-btn labeled ${store.tool === mode ? 'active' : ''}`}
      aria-label={`${title}${shortcut ? ` (${shortcut})` : ''}`}
      onClick={() => {
        store.setTool(mode);
        setDepOpen(false);
      }}
    >
      <span className="tool-icon-wrap">{icon}</span>
      <span className="tool-short-label">{shortLabel}</span>
      <span className="tool-popover" role="tooltip">
        <span className="tool-popover-head">
          <strong>{title}</strong>
          {shortcut && <kbd className="kbd-chip">{shortcut}</kbd>}
        </span>
        <span className="tool-popover-desc">{desc}</span>
      </span>
    </button>
  );

  return (
    <>
      {/* TOP LEFT: Brand + Presets + Help + Docs + File + Theme */}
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
        <span
          className="app-wordmark"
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
        <button
          type="button"
          className="text-btn"
          onClick={onOpenPresets}
          title="Rozwiązane przykłady i zadania z list"
        >
          <BookOpen size={13} />
          <span>Przykłady</span>
        </button>

        <button
          type="button"
          className="text-btn"
          onClick={onOpenHelp}
          title="Szybki przewodnik w 30 sekund — jak rysować i gdzie co policzyć"
        >
          <HelpCircle size={13} />
          <span className="help-button-label">Jak zacząć?</span>
        </button>

        <a
          href="#/docs"
          className="text-btn"
          title="Pełna dokumentacja z interaktywnymi demami"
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
        <div ref={fileMenuRef} style={{ position: 'relative' }}>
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
                width: 196,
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
                  store.setInspectorOpen(false);
                  setFileOpen(false);
                }}
              >
                <FilePlus size={13} /> Pusty arkusz (od zera)
              </button>
              <button
                type="button"
                className="text-btn"
                style={{ justifyContent: 'flex-start', width: '100%' }}
                onClick={handleExportJson}
              >
                <Download size={13} /> Zapisz projekt (.json)
              </button>
              <button
                type="button"
                className="text-btn"
                style={{ justifyContent: 'flex-start', width: '100%' }}
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload size={13} /> Wczytaj projekt (.json)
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
          title={store.theme === 'light' ? 'Przełącz na tryb ciemny' : 'Przełącz na tryb jasny'}
          onClick={() => store.setTheme(store.theme === 'light' ? 'dark' : 'light')}
        >
          {store.theme === 'light' ? <Moon size={14} /> : <Sun size={14} />}
        </button>
      </div>

      {/* TOP CENTER: Labeled Circuit + Math Toolbar with Instant Plain-Polish Tooltips */}
      <div
        className="chrome-bar main-tools-bar"
        style={{
          position: 'fixed',
          top: 'var(--tools-top, 12px)',
          left: '50%',
          transform: 'translateX(-50%)',
          minHeight: 42,
          width: 'max-content',
          maxWidth: 'calc(100vw - 16px)',
          flexWrap: 'wrap',
          display: 'flex',
          alignItems: 'center',
          padding: '2px 6px',
          gap: 1,
          zIndex: 30,
        }}
      >
        {renderToolBtn(
          'select',
          'Zaznacz',
          'Zaznacz i przesuwaj',
          'Kliknij element, aby go zaznaczyć, a dwuklikiem otwórz edycję wartości. Przeciąganie zmienia położenie.',
          'V',
          <MousePointer2 size={14} />
        )}
        {renderToolBtn(
          'wire',
          'Przewód',
          'Rysuj przewód',
          'Połącz niebieskie kółka na końcach elementów. Klawisz X zmienia kierunek zakrętu.',
          'W',
          <Spline size={14} />
        )}

        <div className="chrome-divider" />

        {renderToolBtn(
          'resistor',
          'R',
          'Rezystor (opornik R)',
          'Element oporowy w omach [Ω]. Wpisuj np. 100, 4.7k albo zmienną R.',
          'R',
          <IconR />
        )}
        {renderToolBtn(
          'inductor',
          'L',
          'Cewka (indukcyjność L)',
          'Indukcyjność w henrach [H]. Dla AC daje jωL; można ją sprzęgać magnetycznie (M).',
          'L',
          <IconL />
        )}
        {renderToolBtn(
          'capacitor',
          'C',
          'Kondensator (pojemność C)',
          'Pojemność w faradach [F]. Wpisuj np. 10u (mikro), 100n, 0.25.',
          'C',
          <IconC />
        )}

        <div className="chrome-divider" />

        {renderToolBtn(
          'voltage_source',
          'Źródło U',
          'Źródło napięciowe (E)',
          'Wymusza napięcie stałe DC, sinusoidalne AC, wskaz RMS lub funkcję czasu f(t). Strzałka od − do +.',
          'E',
          <IconE />
        )}
        {renderToolBtn(
          'current_source',
          'Źródło I',
          'Źródło prądowe (J)',
          'Wymusza prąd stały DC, zmienny AC lub funkcję f(t) w kierunku strzałki.',
          'J',
          <IconJ />
        )}

        {/* Controlled sources menu */}
        <div ref={depMenuRef} style={{ position: 'relative' }}>
          <button
            type="button"
            className={`tool-btn labeled ${isDepActive || depOpen ? 'active' : ''}`}
            aria-label="Źródła sterowane"
            onClick={() => setDepOpen((v) => !v)}
          >
            <span className="tool-icon-wrap" style={{ display: 'inline-flex', alignItems: 'center' }}>
              <IconDep />
              <ChevronDown size={9} style={{ marginLeft: 1, opacity: 0.75 }} />
            </span>
            <span className="tool-short-label">Sterow.</span>
            {!depOpen && (
              <span className="tool-popover" role="tooltip">
                <span className="tool-popover-head">
                  <strong>Źródła sterowane (zależne)</strong>
                </span>
                <span className="tool-popover-desc">
                  Źródła w kształcie rombu — ich wartość zależy od napięcia lub prądu na innym elemencie obwodu.
                </span>
              </span>
            )}
          </button>
          {depOpen && (
            <div
              className="chrome-bar"
              style={{
                position: 'absolute',
                top: 44,
                left: 0,
                width: 268,
                padding: 5,
                display: 'flex',
                flexDirection: 'column',
                gap: 2,
                zIndex: 45,
              }}
            >
              <div style={{ fontSize: 10.5, color: 'var(--ink-muted)', padding: '3px 8px 5px', borderBottom: '1px solid var(--border)' }}>
                Wybierz typ źródła zależnego (romb):
              </div>
              {(
                [
                  ['ccvs', 'CCVS · ρ·i', 'Źródło napięcia sterowane prądem'],
                  ['cccs', 'CCCS · β·i', 'Źródło prądu sterowane prądem'],
                  ['vccs', 'VCCS · γ·u', 'Źródło prądu sterowane napięciem'],
                  ['vcvs', 'VCVS · α·u', 'Źródło napięcia sterowane napięciem'],
                ] as Array<[ToolMode, string, string]>
              ).map(([m, head, sub]) => (
                <button
                  key={m}
                  type="button"
                  className={`dep-menu-item ${store.tool === m ? 'active' : ''}`}
                  onClick={() => {
                    store.setTool(m);
                    setDepOpen(false);
                  }}
                >
                  <strong>{head}</strong>
                  <span>{sub}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {renderToolBtn(
          'switch_spst',
          'Klucz',
          'Klucz / Wyłącznik (K)',
          'Otwiera lub zamyka gałąź. Może przełączać się w chwili t = 0 (do zadań z Laplace’a).',
          'K',
          <IconSw />
        )}
        {renderToolBtn(
          'switch_spdt',
          'Przeł.',
          'Przełącznik 1 → 2',
          'Przełącza gałąź z pozycji 1 na pozycję 2 (np. w chwili t = 0 dla stanów nieustalonych).',
          'S',
          <IconSpdt />
        )}

        <div className="chrome-divider" />

        {renderToolBtn(
          'ground',
          'Masa',
          'Masa GND (0 V)',
          'Punkt odniesienia 0 V. Postaw jedną masę na dolnym przewodzie obwodu.',
          'G',
          <IconGnd />
        )}
        {renderToolBtn(
          'terminal',
          'A / B',
          'Zacisk pomiarowy A lub B',
          'Wstaw A i B, aby policzyć R/Z zastępcze, Thevenina, Nortona i maksymalną moc P_max.',
          'A',
          <IconTerm />
        )}
        {renderToolBtn(
          'voltmeter',
          'V',
          'Woltomierz idealny',
          'Zaznacz element i kliknij „Zmierz U”, aby automatycznie podłączyć woltomierz równolegle. Możesz też umieścić go ręcznie.',
          '',
          <IconMeter ch="V" />
        )}
        {renderToolBtn(
          'ammeter',
          'A',
          'Amperomierz idealny',
          'Kliknij istniejący przewód, aby automatycznie wstawić miernik szeregowo. Mierzy prąd w gałęzi, ma zerowy opór.',
          '',
          <IconMeter ch="A" />
        )}

        <div className="chrome-divider" />

        {renderToolBtn(
          'math',
          'Wzór',
          'Blok obliczeń (kalkulator)',
          'Licz wzory, liczby zespolone, R1 // R2, solve(...) i ilaplace(...). Szybciej: dwuklik na puste tło!',
          'M',
          <Sigma size={14} />
        )}
        {renderToolBtn(
          'plot',
          'Wykres',
          'Interaktywny wykres',
          'Narysuj przebieg w czasie u(t), i(t), wykres wskazowy AC, rezonans Bode albo zera i bieguny.',
          'P',
          <LineChart size={14} />
        )}
        {renderToolBtn(
          'note',
          'Tekst',
          'Notatka tekstowa',
          'Dodaj własny opis, treść zadania lub komentarz na planszy.',
          'T',
          <Type size={14} />
        )}
      </div>

      {/* TOP RIGHT: Undo/Redo + Measurements Toggle + Inspector */}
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
          title="Cofnij ostatnią zmianę (Ctrl+Z)"
          onClick={store.undo}
        >
          <Undo2 size={14} />
        </button>
        <button
          type="button"
          className="tool-btn"
          style={{ width: 28, height: 28, opacity: store.canRedo ? 1 : 0.35 }}
          disabled={!store.canRedo}
          title="Ponów cofniętą zmianę (Ctrl+Y)"
          onClick={store.redo}
        >
          <Redo2 size={14} />
        </button>
        <div className="chrome-divider" />
        <button
          type="button"
          className={`text-btn ${store.showAnnotations ? 'active' : ''}`}
          title="Pokaż lub ukryj strzałki prądów i napięcia węzłów bezpośrednio na schemacie"
          onClick={() => store.setShowAnnotations((v) => !v)}
        >
          {store.showAnnotations ? <Eye size={13} /> : <EyeOff size={13} />}
          <span className="measures-button-label">Pomiary</span>
        </button>
        <button
          type="button"
          className={`text-btn ${store.inspectorOpen ? 'active' : ''}`}
          onClick={() => store.setInspectorOpen((v) => !v)}
          title="Otwórz/zamknij prawy panel z właściwościami i wynikami obliczeń"
        >
          <PanelRight size={14} />
          <span className="analysis-button-label">Analiza</span>
        </button>
      </div>
    </>
  );
};
