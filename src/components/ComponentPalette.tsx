import React, { useState, useRef, useEffect } from 'react';
import {
  MousePointer2,
  Spline,
  Sigma,
  LineChart,
  Type,
  PanelLeftClose,
  PanelLeftOpen,
  ChevronDown,
  ChevronRight,
  X,
} from 'lucide-react';
import type { WorkspaceStore } from '../store/useWorkspaceStore';
import type { ToolMode } from '../types/canvas';

interface ComponentPaletteProps {
  store: WorkspaceStore;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

/* Crisp 18x18 IEC monochrome schematic icons */
const IconR = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
    <line x1="0.8" y1="9" x2="4" y2="9" />
    <rect x="4" y="5.8" width="10" height="6.4" rx="0.8" />
    <line x1="14" y1="9" x2="17.2" y2="9" />
  </svg>
);

const IconL = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
    <path d="M 0.8 10.5 H 3 A 2 2.7 0 0 1 7 10.5 A 2 2.7 0 0 1 11 10.5 A 2 2.7 0 0 1 15 10.5 H 17.2" />
  </svg>
);

const IconC = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
    <line x1="1.2" y1="9" x2="7" y2="9" />
    <line x1="7" y1="3.4" x2="7" y2="14.6" strokeWidth="1.75" />
    <line x1="11" y1="3.4" x2="11" y2="14.6" strokeWidth="1.75" />
    <line x1="11" y1="9" x2="16.8" y2="9" />
  </svg>
);

const IconE = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="9" cy="9" r="6.4" />
    <line x1="9" y1="12.4" x2="9" y2="5.8" />
    <polyline points="6.6,8.1 9,5.5 11.4,8.1" />
  </svg>
);

const IconJ = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="9" cy="9" r="6.6" />
    <circle cx="9" cy="9" r="4.5" strokeWidth="1.05" />
    <line x1="9" y1="11.8" x2="9" y2="6.4" />
    <polyline points="7.1,8.2 9,6.2 10.9,8.2" />
  </svg>
);

const IconDep = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round">
    <polygon points="9,1.8 16.2,9 9,16.2 1.8,9" />
    <line x1="9" y1="12" x2="9" y2="6.2" />
    <polyline points="6.8,8.2 9,6 11.2,8.2" />
  </svg>
);

const IconSw = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
    <line x1="1" y1="11.2" x2="4.8" y2="11.2" />
    <circle cx="5.4" cy="11.2" r="1.3" fill="currentColor" />
    <line x1="6" y1="10.6" x2="12.8" y2="5.3" />
    <circle cx="12.8" cy="11.2" r="1.3" fill="none" />
    <line x1="14.1" y1="11.2" x2="17" y2="11.2" />
  </svg>
);

const IconSpdt = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
    <line x1="1" y1="9" x2="4.8" y2="9" />
    <circle cx="5.4" cy="9" r="1.2" fill="currentColor" />
    <line x1="6" y1="8.7" x2="12.2" y2="4.8" />
    <circle cx="12.8" cy="4.8" r="1.2" />
    <circle cx="12.8" cy="13.2" r="1.2" />
    <line x1="14" y1="4.8" x2="17" y2="4.8" />
    <line x1="14" y1="13.2" x2="17" y2="13.2" />
  </svg>
);

const IconGnd = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
    <line x1="9" y1="2.2" x2="9" y2="9" />
    <line x1="3.4" y1="9" x2="14.6" y2="9" />
    <line x1="5.6" y1="12.2" x2="12.4" y2="12.2" />
    <line x1="7.6" y1="15.4" x2="10.4" y2="15.4" />
  </svg>
);

const IconTerm = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
    <line x1="1.6" y1="9" x2="6.6" y2="9" />
    <circle cx="9.4" cy="9" r="2.8" />
    <text x="13.4" y="11.8" fontSize="7" fontWeight="600" fontFamily="var(--font-mono)" fill="currentColor" stroke="none">A</text>
  </svg>
);

const IconMeter = ({ ch }: { ch: string }) => (
  <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.4">
    <circle cx="9" cy="9" r="6.4" />
    <text x="9" y="12" textAnchor="middle" fontSize="8.5" fontWeight="600" fontFamily="var(--font-mono)" fill="currentColor" stroke="none">
      {ch}
    </text>
  </svg>
);

interface PaletteItem {
  mode: ToolMode;
  label: string;
  title: string;
  desc: string;
  shortcut?: string;
  icon: React.ReactNode;
}

const PASSIVE_ITEMS: PaletteItem[] = [
  {
    mode: 'resistor',
    label: 'Rezystor',
    title: 'Rezystor (opornik R)',
    desc: 'Element oporowy w omach [Ω]. Wpisuj np. 100, 4.7k albo zmienną R.',
    shortcut: 'R',
    icon: <IconR />,
  },
  {
    mode: 'inductor',
    label: 'Cewka',
    title: 'Cewka (indukcyjność L)',
    desc: 'Indukcyjność w henrach [H]. Dla AC daje jωL; można ją sprzęgać magnetycznie (M).',
    shortcut: 'L',
    icon: <IconL />,
  },
  {
    mode: 'capacitor',
    label: 'Kondensator',
    title: 'Kondensator (pojemność C)',
    desc: 'Pojemność w faradach [F]. Wpisuj np. 10u (mikro), 100n, 0.25.',
    shortcut: 'C',
    icon: <IconC />,
  },
];

const SOURCE_ITEMS: PaletteItem[] = [
  {
    mode: 'voltage_source',
    label: 'Źródło U',
    title: 'Źródło napięciowe (E)',
    desc: 'Wymusza napięcie stałe DC, sinusoidalne AC, wskaz RMS lub funkcję czasu f(t). Strzałka od − do +.',
    shortcut: 'E',
    icon: <IconE />,
  },
  {
    mode: 'current_source',
    label: 'Źródło I',
    title: 'Źródło prądowe (J)',
    desc: 'Wymusza prąd stały DC, zmienny AC lub funkcję f(t) w kierunku strzałki.',
    shortcut: 'J',
    icon: <IconJ />,
  },
];

const DEP_ITEMS: Array<{ mode: ToolMode; code: string; formula: string; desc: string }> = [
  { mode: 'ccvs', code: 'CCVS', formula: 'ρ·i', desc: 'Źródło napięcia sterowane prądem' },
  { mode: 'cccs', code: 'CCCS', formula: 'β·i', desc: 'Źródło prądu sterowane prądem' },
  { mode: 'vccs', code: 'VCCS', formula: 'γ·u', desc: 'Źródło prądu sterowane napięciem' },
  { mode: 'vcvs', code: 'VCVS', formula: 'α·u', desc: 'Źródło napięcia sterowane napięciem' },
];

const SWITCH_NODE_ITEMS: PaletteItem[] = [
  {
    mode: 'switch_spst',
    label: 'Klucz',
    title: 'Klucz / Wyłącznik (K)',
    desc: 'Otwiera lub zamyka gałąź. Może przełączać się w chwili t = 0 (do zadań z Laplace’a).',
    shortcut: 'K',
    icon: <IconSw />,
  },
  {
    mode: 'switch_spdt',
    label: 'Przełącznik',
    title: 'Przełącznik 1 → 2 (S)',
    desc: 'Przełącza gałąź z pozycji 1 na pozycję 2 (np. w chwili t = 0 dla stanów nieustalonych).',
    shortcut: 'S',
    icon: <IconSpdt />,
  },
  {
    mode: 'ground',
    label: 'Masa GND',
    title: 'Masa GND (0 V)',
    desc: 'Punkt odniesienia 0 V. Postaw jedną masę na dolnym przewodzie obwodu.',
    shortcut: 'G',
    icon: <IconGnd />,
  },
  {
    mode: 'terminal',
    label: 'Zacisk A/B',
    title: 'Zacisk pomiarowy A lub B',
    desc: 'Wstaw A i B, aby policzyć R/Z zastępcze, Thevenina, Nortona i maksymalną moc P_max.',
    shortcut: 'A',
    icon: <IconTerm />,
  },
];

const METER_ITEMS: PaletteItem[] = [
  {
    mode: 'voltmeter',
    label: 'Woltomierz',
    title: 'Woltomierz idealny (V)',
    desc: 'Zaznacz element i kliknij „Zmierz U”, aby podłączyć równolegle, lub wstaw ręcznie.',
    icon: <IconMeter ch="V" />,
  },
  {
    mode: 'ammeter',
    label: 'Amperomierz',
    title: 'Amperomierz idealny (A)',
    desc: 'Kliknij istniejący przewód, aby automatycznie wstawić miernik szeregowo (0 Ω).',
    icon: <IconMeter ch="A" />,
  },
];

const WORKSHEET_ITEMS: PaletteItem[] = [
  {
    mode: 'math',
    label: 'Wzór',
    title: 'Blok obliczeń (kalkulator)',
    desc: 'Licz wzory, liczby zespolone, R1 // R2, solve(...) i ilaplace(...). Szybciej: dwuklik na tło!',
    shortcut: 'M',
    icon: <Sigma size={16} />,
  },
  {
    mode: 'plot',
    label: 'Wykres',
    title: 'Interaktywny wykres',
    desc: 'Narysuj przebieg w czasie u(t), i(t), wykres wskazowy AC, Bode albo zera i bieguny.',
    shortcut: 'P',
    icon: <LineChart size={16} />,
  },
  {
    mode: 'note',
    label: 'Notatka',
    title: 'Notatka tekstowa',
    desc: 'Dodaj własny opis, treść zadania lub komentarz na planszy.',
    shortcut: 'T',
    icon: <Type size={16} />,
  },
];

export const ComponentPalette: React.FC<ComponentPaletteProps> = ({
  store,
  collapsed,
  onToggleCollapsed,
  mobileOpen,
  onCloseMobile,
}) => {
  const isDepActive = ['vcvs', 'vccs', 'ccvs', 'cccs'].includes(store.tool);
  const [depExpanded, setDepExpanded] = useState(isDepActive);
  const [railDepOpen, setRailDepOpen] = useState(false);
  const railDepRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isDepActive) setDepExpanded(true);
  }, [isDepActive]);

  useEffect(() => {
    if (!railDepOpen) return;
    const onDown = (e: PointerEvent) => {
      if (railDepRef.current && !railDepRef.current.contains(e.target as Node)) {
        setRailDepOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setRailDepOpen(false);
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [railDepOpen]);

  const selectTool = (mode: ToolMode) => {
    store.setTool(mode);
    setRailDepOpen(false);
    if (mobileOpen) onCloseMobile();
  };

  // On mobile drawer, always render the spacious expanded grid
  const isRail = collapsed && !mobileOpen;

  const renderTile = (item: PaletteItem) => {
    const active = store.tool === item.mode;
    if (isRail) {
      return (
        <button
          key={item.mode}
          type="button"
          className={`palette-rail-btn ${active ? 'active' : ''}`}
          aria-label={`${item.title}${item.shortcut ? ` (${item.shortcut})` : ''}`}
          title={`${item.title}${item.shortcut ? ` [${item.shortcut}]` : ''} — ${item.desc}`}
          onClick={() => selectTool(item.mode)}
        >
          <span className="palette-rail-icon">{item.icon}</span>
        </button>
      );
    }

    return (
      <button
        key={item.mode}
        type="button"
        className={`palette-tile ${active ? 'active' : ''}`}
        aria-label={`${item.title}${item.shortcut ? ` (${item.shortcut})` : ''}`}
        title={item.desc}
        onClick={() => selectTool(item.mode)}
      >
        <span className="palette-tile-icon">{item.icon}</span>
        <span className="palette-tile-label">{item.label}</span>
        {item.shortcut && <kbd className="palette-tile-kbd">{item.shortcut}</kbd>}
      </button>
    );
  };

  return (
    <>
      {mobileOpen && (
        <div
          className="studio-mobile-backdrop"
          aria-hidden="true"
          onClick={onCloseMobile}
        />
      )}
      <aside
        className={`studio-palette ${isRail ? 'collapsed' : 'expanded'} ${mobileOpen ? 'mobile-open' : ''}`}
        aria-label="Biblioteka elementów i narzędzi"
        onPointerDown={(e) => e.stopPropagation()}
      >
        {/* Palette Header */}
        <div className="palette-header">
          {!isRail && <span className="palette-header-title">Elementy</span>}
          {mobileOpen ? (
            <button
              type="button"
              className="studio-icon-btn"
              title="Zamknij paletę"
              aria-label="Zamknij paletę"
              onClick={onCloseMobile}
            >
              <X size={15} />
            </button>
          ) : (
            <button
              type="button"
              className="studio-icon-btn"
              title={isRail ? 'Rozwiń bibliotekę elementów' : 'Zwiń do paska ikon'}
              aria-label={isRail ? 'Rozwiń bibliotekę elementów' : 'Zwiń do paska ikon'}
              onClick={onToggleCollapsed}
            >
              {isRail ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
            </button>
          )}
        </div>

        {/* Pinned Primary Modes: Select & Wire */}
        <div className={`palette-modes ${isRail ? 'rail' : ''}`}>
          <button
            type="button"
            className={`palette-mode-btn ${store.tool === 'select' ? 'active' : ''}`}
            title="Zaznacz i przesuwaj (V) — dwuklik otwiera edycję wartości"
            aria-label="Zaznacz (V)"
            onClick={() => selectTool('select')}
          >
            <MousePointer2 size={15} />
            {!isRail && <span>Zaznacz</span>}
            {!isRail && <kbd className="palette-mode-kbd">V</kbd>}
          </button>
          <button
            type="button"
            className={`palette-mode-btn ${store.tool === 'wire' ? 'active' : ''}`}
            title="Rysuj przewód (W) — łącz piny elementów; X zmienia zakręt"
            aria-label="Przewód (W)"
            onClick={() => selectTool('wire')}
          >
            <Spline size={15} />
            {!isRail && <span>Przewód</span>}
            {!isRail && <kbd className="palette-mode-kbd">W</kbd>}
          </button>
        </div>

        {/* Scrollable Categorized Library */}
        <div className="palette-scroll">
          {/* Passive */}
          <div className="palette-section">
            {!isRail && <div className="palette-section-title">Pasywne</div>}
            <div className={isRail ? 'palette-rail-group' : 'palette-grid'}>
              {PASSIVE_ITEMS.map(renderTile)}
            </div>
          </div>

          {isRail && <div className="palette-rail-sep" />}

          {/* Sources */}
          <div className="palette-section">
            {!isRail && <div className="palette-section-title">Źródła</div>}
            <div className={isRail ? 'palette-rail-group' : 'palette-grid'}>
              {SOURCE_ITEMS.map(renderTile)}
              {isRail && (
                <div ref={railDepRef} style={{ position: 'relative' }}>
                  <button
                    type="button"
                    className={`palette-rail-btn ${isDepActive || railDepOpen ? 'active' : ''}`}
                    title="Źródła sterowane (zależne): VCVS, VCCS, CCVS, CCCS"
                    aria-label="Źródła sterowane"
                    onClick={() => setRailDepOpen((v) => !v)}
                  >
                    <span className="palette-rail-icon">
                      <IconDep />
                    </span>
                  </button>
                  {railDepOpen && (
                    <div className="studio-flyout" style={{ left: 'calc(100% + 8px)', top: 0, width: 244 }}>
                      <div className="studio-flyout-head">Źródła sterowane (romb)</div>
                      {DEP_ITEMS.map((d) => (
                        <button
                          key={d.mode}
                          type="button"
                          className={`dep-menu-item ${store.tool === d.mode ? 'active' : ''}`}
                          onClick={() => selectTool(d.mode)}
                        >
                          <strong>
                            {d.code} · {d.formula}
                          </strong>
                          <span>{d.desc}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {!isRail && (
              <div className="palette-dep-accordion">
                <button
                  type="button"
                  className={`palette-dep-toggle ${isDepActive ? 'active' : ''}`}
                  aria-expanded={depExpanded}
                  onClick={() => setDepExpanded((v) => !v)}
                >
                  <span className="palette-dep-toggle-left">
                    <IconDep />
                    <span>Źródła sterowane</span>
                  </span>
                  {depExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                </button>
                {depExpanded && (
                  <div className="palette-dep-grid">
                    {DEP_ITEMS.map((d) => (
                      <button
                        key={d.mode}
                        type="button"
                        className={`palette-dep-chip ${store.tool === d.mode ? 'active' : ''}`}
                        title={d.desc}
                        onClick={() => selectTool(d.mode)}
                      >
                        <strong>{d.code}</strong>
                        <span>{d.formula}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {isRail && <div className="palette-rail-sep" />}

          {/* Switches & Nodes */}
          <div className="palette-section">
            {!isRail && <div className="palette-section-title">Łączniki i węzły</div>}
            <div className={isRail ? 'palette-rail-group' : 'palette-grid'}>
              {SWITCH_NODE_ITEMS.map(renderTile)}
            </div>
          </div>

          {isRail && <div className="palette-rail-sep" />}

          {/* Meters */}
          <div className="palette-section">
            {!isRail && <div className="palette-section-title">Mierniki</div>}
            <div className={isRail ? 'palette-rail-group' : 'palette-grid'}>
              {METER_ITEMS.map(renderTile)}
            </div>
          </div>

          {isRail && <div className="palette-rail-sep" />}

          {/* Worksheet */}
          <div className="palette-section">
            {!isRail && <div className="palette-section-title">Arkusz i wykresy</div>}
            <div className={isRail ? 'palette-rail-group' : 'palette-grid'}>
              {WORKSHEET_ITEMS.map(renderTile)}
            </div>
          </div>
        </div>

        {/* Subtle Keyboard Legend Footer (expanded only) */}
        {!isRail && (
          <div className="palette-footer">
            <span>
              <kbd className="kbd-chip">Tab</kbd> obraca
            </span>
            <span>
              <kbd className="kbd-chip">Shift</kbd> seryjnie
            </span>
          </div>
        )}
      </aside>
    </>
  );
};
