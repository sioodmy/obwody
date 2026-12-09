import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  X,
  ExternalLink,
  FilePlus,
  Sparkles,
  Check,
  ArrowRight,
  Sliders,
  LineChart,
  Sigma,
} from 'lucide-react';
import { openExample, PRESETS, type PresetCategory, type PresetEntry } from '../../data/presets';
import type { CircuitData } from '../../types/circuit';
import type { WorkspaceStore } from '../../store/useWorkspaceStore';
import type { DocsPageId } from '../Docs/docsRoute';

interface PresetsModalProps {
  store: WorkspaceStore;
  onClose: () => void;
  onOpenDocs?: (pageId?: DocsPageId) => void;
}

type FilterCategoryId = 'all' | PresetCategory;

interface SectionMeta {
  id: PresetCategory;
  label: string;
  shortLabel: string;
  description: string;
  accentClass: string;
}

const SECTIONS: SectionMeta[] = [
  {
    id: 'dc',
    label: 'DC i rezystancja',
    shortLabel: 'DC',
    description: 'Redukcja symboliczna, mostki z kluczem, zamiana źródeł i twierdzenie Millmana',
    accentClass: 'cat-dc',
  },
  {
    id: 'ac',
    label: 'Prąd zmienny AC',
    shortLabel: 'AC',
    description: 'Wskazy RMS, superpozycja harmonicznych, rezonans i sprzężenie magnetyczne M',
    accentClass: 'cat-ac',
  },
  {
    id: 'methods',
    label: 'Metody analizy (MNW / MPO)',
    shortLabel: 'MNW / MPO',
    description: 'Macierze oczkowe i węzłowe, wyznaczniki Cramera, superoczka w AC',
    accentClass: 'cat-methods',
  },
  {
    id: 'twoport',
    label: 'Dwójniki i czwórniki',
    shortLabel: 'Dwójniki / ABCD',
    description: 'Thévenin ze źródłem sterowanym, dopasowanie mocy oraz macierze łańcuchowe ABCD',
    accentClass: 'cat-twoport',
  },
  {
    id: 'laplace',
    label: 'Stany nieustalone – Laplace',
    shortLabel: 'Laplace',
    description: 'Funkcje operatorowe w s, twierdzenia IVT/FVT, bieguny, komutacja i impuls δ(t)',
    accentClass: 'cat-laplace',
  },
];

const SECTION_BY_ID = Object.fromEntries(SECTIONS.map((s) => [s.id, s])) as Record<PresetCategory, SectionMeta>;

const examples = PRESETS.filter((preset) => preset.id !== 'blank');

function normalize(text: string) {
  return text.toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/\p{M}/gu, '');
}

/**
 * Lightweight, crisp SVG schematic thumbnail auto-rendered from a preset's actual circuit geometry.
 * For pure-math presets (no components), renders a clean mathematical diagram glyph.
 */
const MiniCircuitThumb: React.FC<{ circuit: CircuitData; presetId: string; large?: boolean }> = React.memo(
  ({ circuit, presetId, large }) => {
    const w = large ? 220 : 126;
    const h = large ? 132 : 82;

    if (circuit.components.length === 0) {
      if (presetId === 'wskazy') {
        return (
          <svg className="example-thumb-svg" viewBox="0 0 126 82" width={w} height={h} aria-hidden="true">
            <line x1="16" y1="62" x2="112" y2="62" stroke="var(--border-strong)" strokeWidth="1" />
            <line x1="34" y1="10" x2="34" y2="72" stroke="var(--border-strong)" strokeWidth="1" />
            <line x1="34" y1="62" x2="88" y2="62" stroke="var(--accent)" strokeWidth="2.2" strokeLinecap="round" />
            <line x1="34" y1="62" x2="34" y2="20" stroke="var(--amber)" strokeWidth="2.2" strokeLinecap="round" />
            <line x1="88" y1="62" x2="88" y2="20" stroke="var(--border-strong)" strokeWidth="1" strokeDasharray="2.5 2.5" />
            <line x1="34" y1="20" x2="88" y2="20" stroke="var(--border-strong)" strokeWidth="1" strokeDasharray="2.5 2.5" />
            <line x1="34" y1="62" x2="87" y2="21" stroke="var(--teal)" strokeWidth="2.5" strokeLinecap="round" />
            <circle cx="88" cy="20" r="2.8" fill="var(--teal)" />
          </svg>
        );
      }
      // Laplace delay response thumbnail
      return (
        <svg className="example-thumb-svg" viewBox="0 0 126 82" width={w} height={h} aria-hidden="true">
          <line x1="14" y1="66" x2="114" y2="66" stroke="var(--border-strong)" strokeWidth="1" />
          <line x1="18" y1="12" x2="18" y2="70" stroke="var(--border-strong)" strokeWidth="1" />
          <path
            d="M 18 66 Q 30 16, 48 34 T 112 64"
            fill="none"
            stroke="var(--teal)"
            strokeWidth="1.9"
            strokeDasharray="3 2.5"
          />
          <path
            d="M 18 66 L 44 66 Q 56 16, 74 34 T 112 60"
            fill="none"
            stroke="var(--accent)"
            strokeWidth="2.3"
          />
        </svg>
      );
    }

    const xs = [
      ...circuit.components.map((c) => c.x),
      ...circuit.wires.flatMap((wr) => wr.points.map((p) => p.x)),
    ];
    const ys = [
      ...circuit.components.map((c) => c.y),
      ...circuit.wires.flatMap((wr) => wr.points.map((p) => p.y)),
    ];
    const minX = Math.min(...xs) - 36;
    const maxX = Math.max(...xs) + 36;
    const minY = Math.min(...ys) - 30;
    const maxY = Math.max(...ys) + 34;
    const vbW = Math.max(120, maxX - minX);
    const vbH = Math.max(90, maxY - minY);
    const strokeW = Math.max(3.2, Math.min(5.2, vbW / 115));

    return (
      <svg
        className="example-thumb-svg"
        viewBox={`${minX} ${minY} ${vbW} ${vbH}`}
        width={w}
        height={h}
        preserveAspectRatio="xMidYMid meet"
        aria-hidden="true"
      >
        {/* Wires */}
        {circuit.wires.map((wire) => (
          <polyline
            key={wire.id}
            points={wire.points.map((p) => `${p.x},${p.y}`).join(' ')}
            fill="none"
            stroke="var(--ink-muted)"
            strokeWidth={strokeW}
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity="0.7"
          />
        ))}

        {/* Mutual coupling arc */}
        {circuit.couplings.map((cp) => {
          const l1 = circuit.components.find((c) => c.id === cp.l1Id);
          const l2 = circuit.components.find((c) => c.id === cp.l2Id);
          if (!l1 || !l2) return null;
          const mx = (l1.x + l2.x) / 2;
          const my = Math.min(l1.y, l2.y) - 32;
          return (
            <path
              key={cp.id}
              d={`M ${l1.x} ${l1.y - 22} Q ${mx} ${my - 18} ${l2.x} ${l2.y - 22}`}
              fill="none"
              stroke="var(--accent)"
              strokeWidth={strokeW}
              strokeDasharray="8 6"
            />
          );
        })}

        {/* Simplified Crisp Component Symbols */}
        {circuit.components.map((comp) => {
          const tf = `translate(${comp.x}, ${comp.y}) rotate(${comp.rotation})`;
          if (comp.kind === 'resistor') {
            return (
              <g key={comp.id} transform={tf}>
                <line x1="-40" y1="0" x2="-22" y2="0" stroke="var(--ink)" strokeWidth={strokeW} />
                <line x1="22" y1="0" x2="40" y2="0" stroke="var(--ink)" strokeWidth={strokeW} />
                <rect
                  x="-22"
                  y="-9"
                  width="44"
                  height="18"
                  rx="2"
                  fill="var(--bg-surface-solid)"
                  stroke="var(--ink)"
                  strokeWidth={strokeW}
                />
              </g>
            );
          }
          if (comp.kind === 'inductor') {
            return (
              <g key={comp.id} transform={tf}>
                <line x1="-40" y1="0" x2="-24" y2="0" stroke="var(--ink)" strokeWidth={strokeW} />
                <line x1="24" y1="0" x2="40" y2="0" stroke="var(--ink)" strokeWidth={strokeW} />
                <path
                  d="M -24 0 A 8 8 0 0 1 -8 0 A 8 8 0 0 1 8 0 A 8 8 0 0 1 24 0"
                  fill="none"
                  stroke="var(--teal)"
                  strokeWidth={strokeW * 1.1}
                />
              </g>
            );
          }
          if (comp.kind === 'capacitor') {
            return (
              <g key={comp.id} transform={tf}>
                <line x1="-40" y1="0" x2="-6" y2="0" stroke="var(--ink)" strokeWidth={strokeW} />
                <line x1="6" y1="0" x2="40" y2="0" stroke="var(--ink)" strokeWidth={strokeW} />
                <line x1="-6" y1="-16" x2="-6" y2="16" stroke="var(--amber)" strokeWidth={strokeW * 1.25} />
                <line x1="6" y1="-16" x2="6" y2="16" stroke="var(--amber)" strokeWidth={strokeW * 1.25} />
              </g>
            );
          }
          if (comp.kind === 'voltage_source' || comp.kind === 'current_source') {
            return (
              <g key={comp.id} transform={tf}>
                <line x1="-40" y1="0" x2="-18" y2="0" stroke="var(--ink)" strokeWidth={strokeW} />
                <line x1="18" y1="0" x2="40" y2="0" stroke="var(--ink)" strokeWidth={strokeW} />
                <circle
                  cx="0"
                  cy="0"
                  r="18"
                  fill="var(--bg-surface-solid)"
                  stroke="var(--accent)"
                  strokeWidth={strokeW * 1.1}
                />
                {comp.kind === 'current_source' ? (
                  <line x1="-8" y1="0" x2="8" y2="0" stroke="var(--accent)" strokeWidth={strokeW} />
                ) : (
                  <circle cx="0" cy="0" r="3" fill="var(--accent)" />
                )}
              </g>
            );
          }
          if (['vcvs', 'vccs', 'ccvs', 'cccs'].includes(comp.kind)) {
            return (
              <g key={comp.id} transform={tf}>
                <line x1="-40" y1="0" x2="-20" y2="0" stroke="var(--ink)" strokeWidth={strokeW} />
                <line x1="20" y1="0" x2="40" y2="0" stroke="var(--ink)" strokeWidth={strokeW} />
                <polygon
                  points="0,-18 20,0 0,18 -20,0"
                  fill="var(--bg-surface-solid)"
                  stroke="var(--danger)"
                  strokeWidth={strokeW * 1.1}
                />
              </g>
            );
          }
          if (comp.kind === 'switch_spst' || comp.kind === 'switch_spdt') {
            return (
              <g key={comp.id} transform={tf}>
                <line x1="-40" y1="0" x2="-18" y2="0" stroke="var(--ink)" strokeWidth={strokeW} />
                <line x1="18" y1="0" x2="40" y2="0" stroke="var(--ink)" strokeWidth={strokeW} />
                <line x1="-16" y1="0" x2="14" y2="-13" stroke="var(--danger)" strokeWidth={strokeW * 1.15} strokeLinecap="round" />
                <circle cx="-16" cy="0" r="4" fill="var(--danger)" />
                <circle cx="16" cy="0" r="4" fill="var(--danger)" />
              </g>
            );
          }
          if (comp.kind === 'ground') {
            return (
              <g key={comp.id} transform={`translate(${comp.x}, ${comp.y})`}>
                <line x1="0" y1="-20" x2="0" y2="0" stroke="var(--ink-muted)" strokeWidth={strokeW} />
                <line x1="-14" y1="0" x2="14" y2="0" stroke="var(--ink-muted)" strokeWidth={strokeW} />
                <line x1="-8" y1="7" x2="8" y2="7" stroke="var(--ink-muted)" strokeWidth={strokeW} />
              </g>
            );
          }
          if (comp.kind === 'terminal') {
            return (
              <g key={comp.id} transform={tf}>
                <line x1="-20" y1="0" x2="-6" y2="0" stroke="var(--ink)" strokeWidth={strokeW} />
                <circle cx="0" cy="0" r="6" fill="var(--bg-surface-solid)" stroke="var(--accent)" strokeWidth={strokeW} />
              </g>
            );
          }
          return null;
        })}
      </svg>
    );
  }
);

export const PresetsModal: React.FC<PresetsModalProps> = ({ store, onClose, onOpenDocs }) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<FilterCategoryId>('all');
  const [showSyntax, setShowSyntax] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  const currentDocId = store.doc.id;

  const categoryCounts = useMemo(() => {
    const counts: Record<FilterCategoryId, number> = {
      all: examples.length,
      dc: 0,
      ac: 0,
      methods: 0,
      twoport: 0,
      laplace: 0,
    };
    for (const ex of examples) {
      for (const c of ex.categories) {
        counts[c] += 1;
      }
    }
    return counts;
  }, []);

  const words = normalize(query.trim()).split(/\s+/).filter(Boolean);
  const isFiltered = category !== 'all' || words.length > 0;

  const visible = useMemo(() => {
    return examples.filter((preset) => {
      if (category !== 'all' && !preset.categories.includes(category)) {
        return false;
      }
      if (words.length === 0) return true;
      const mathText = preset.doc.mathBlocks.map((m) => `${m.expr} ${m.comment ?? ''}`).join(' ');
      const text = normalize(
        `${preset.title} ${preset.subtitle} ${preset.badge} ${preset.features.join(' ')} ${mathText}`
      );
      return words.every((word) => text.includes(word));
    });
  }, [category, words]);

  const flagship = examples.find((p) => p.featured) ?? examples[0];

  const handleLoadPreset = (preset: PresetEntry) => {
    store.loadDocument(openExample(preset));
    store.setAnalysisTab(preset.analysisTab ?? 'sim');
    store.setInspectorOpen(false);
    onClose();
  };

  const renderCard = (preset: PresetEntry) => {
    const sec = SECTION_BY_ID[preset.category];
    const isActive = preset.id === currentDocId;
    const sliderCount = preset.doc.mathBlocks.filter((m) => m.slider?.enabled).length;
    const plotCount = preset.doc.plotBlocks.length;
    const mathCount = preset.doc.mathBlocks.length;

    return (
      <button
        key={preset.id}
        type="button"
        className={`example-card ${isActive ? 'active' : ''}`}
        onClick={() => handleLoadPreset(preset)}
      >
        <div className="example-card-thumb">
          <MiniCircuitThumb circuit={preset.doc.circuit} presetId={preset.id} />
        </div>
        <div className="example-card-body">
          <div className="example-card-top">
            <span className={`example-cat-pill ${sec.accentClass}`}>{preset.badge}</span>
            {isActive && (
              <span className="example-active-tag">
                <Check size={11} /> Otwarty
              </span>
            )}
          </div>
          <strong className="example-card-title">{preset.title}</strong>
          <p className="example-card-desc">{preset.subtitle}</p>
          <div className="example-card-footer">
            <div className="example-feature-chips">
              {preset.features.slice(0, 3).map((feat) => (
                <span key={feat} className="example-feat-chip">
                  {feat}
                </span>
              ))}
            </div>
            <div className="example-card-stats" aria-hidden="true">
              <span title="Bloki obliczeniowe">
                <Sigma size={10.5} /> {mathCount}
              </span>
              {sliderCount > 0 && (
                <span title="Interaktywne suwaki">
                  <Sliders size={10.5} /> {sliderCount}
                </span>
              )}
              {plotCount > 0 && (
                <span title="Wykresy">
                  <LineChart size={10.5} /> {plotCount}
                </span>
              )}
            </div>
          </div>
        </div>
      </button>
    );
  };

  return (
    <dialog
      ref={dialog}
      className="examples-dialog"
      aria-label="Przykłady"
      onCancel={onClose}
      onKeyDown={(event) => event.stopPropagation()}
      onClick={(event) => {
        if (event.target === dialog.current) onClose();
      }}
    >
      <div className="modal-card examples-modal-card">
        <header className="examples-header">
          <div className="examples-header-title">
            <h2>{showSyntax ? 'Ściąga ze składni i skrótów' : 'Galeria przykładów i demo możliwości'}</h2>
            {!showSyntax && (
              <span className="examples-header-sub">
                Interaktywne wyprowadzenia symboliczne z przypiętymi komentarzami, suwakami i sondami ze schematu
              </span>
            )}
          </div>
          <button
            type="button"
            className="text-btn"
            style={{ border: '1px solid var(--border)' }}
            onClick={() => {
              const blank = PRESETS.find((p) => p.id === 'blank')!;
              store.loadDocument(blank.doc);
              store.setInspectorOpen(false);
              onClose();
            }}
          >
            <FilePlus size={13} /> Pusty arkusz
          </button>
          <button type="button" className="text-btn" onClick={() => setShowSyntax(!showSyntax)}>
            {showSyntax ? 'Wróć do przykładów' : 'Składnia i skróty'}
          </button>
          <button type="button" className="tool-btn" onClick={onClose} aria-label="Zamknij">
            <X size={15} />
          </button>
        </header>

        {showSyntax ? (
          <div className="inspector-scroll" style={{ padding: '14px 20px', fontSize: 12.5 }}>
            <div className="section-heading">Arkusz obliczeniowy i algebra symboliczna (dwuklik na canvasie)</div>
            <table className="data-table">
              <tbody>
                <tr>
                  <td style={{ fontFamily: 'var(--font-mono)', width: '46%' }}>R1 = 100 Ω, C = 10 uF, L = 10,61 mH</td>
                  <td>Przypisanie (działa = i := oraz przecinek 0,5) z przedrostkami SI (p, n, u, m, k, M, G)</td>
                </tr>
                <tr>
                  <td style={{ fontFamily: 'var(--font-mono)' }}>R1 // R2  lub  parallel(R1, R2, R3)</td>
                  <td>Połączenie równoległe rezystancji / impedancji (liczbowe i symboliczne)</td>
                </tr>
                <tr>
                  <td style={{ fontFamily: 'var(--font-mono)' }}>sym(s, R, L) · formula(R1 + s*L) · subs(H)</td>
                  <td>Zmienne symboliczne, czyste wyprowadzenia ogólne i podstawianie wartości z suwaków</td>
                </tr>
                <tr>
                  <td style={{ fontFamily: 'var(--font-mono)' }}>A := [2, -1; -1, 3] · det(A) · inv(A) · cramer(A, b)</td>
                  <td>Macierze liczbowe, zespolone i symboliczne, wyznaczniki Cramera, A^T, A^H, rref</td>
                </tr>
                <tr>
                  <td style={{ fontFamily: 'var(--font-mono)' }}>abcd_series(Z) · abcd_shunt(Y)</td>
                  <td>Elementarne macierze łańcuchowe ABCD do kaskadowej analizy czwórników</td>
                </tr>
                <tr>
                  <td style={{ fontFamily: 'var(--font-mono)' }}>12∠-105°  lub  2 + 3j  lub  rms_sin(10, pi/4)</td>
                  <td>Liczby zespolone, postać wskazowa (konwencja RMS), rms_cos, toTime(U, w)</td>
                </tr>
                <tr>
                  <td style={{ fontFamily: 'var(--font-mono)' }}>solve((6 // Rx) + Rx = 16, Rx) · linsolve([...], [...])</td>
                  <td>Rozwiązywanie równań 1D i układów liniowych (rzeczywistych, zespolonych i symbolicznych)</td>
                </tr>
                <tr>
                  <td style={{ fontFamily: 'var(--font-mono)' }}>laplace(...) · ilaplace(U_s) · diff(h, t)</td>
                  <td>Transformaty Laplace’a (również z symbolicznych U(s)), ułamki proste, δ(t) i pochodne</td>
                </tr>
                <tr>
                  <td style={{ fontFamily: 'var(--font-mono)' }}>ivt(F_s) · fvt(F_s) · poles(F_s) · zeros(F_s)</td>
                  <td>Twierdzenia o wartości początkowej i końcowej oraz wyznaczanie biegunów i zer</td>
                </tr>
                <tr>
                  <td style={{ fontFamily: 'var(--font-mono)' }}>V(A), U(R2), I(L), Z_AB, E_g, Z_g, P_max, power(U, I)</td>
                  <td>Odczyt na żywo ze schematu narysowanego na canvasie i bilans mocy P, Q, |S|, cos φ</td>
                </tr>
                <tr>
                  <td style={{ fontFamily: 'var(--font-mono)' }}>Komentarz przypięty do bloku (ikona dymku)</td>
                  <td>Przypnij opis tekstowy ze wsparciem inline $LaTeX$ bezpośrednio do dowolnego wzoru</td>
                </tr>
              </tbody>
            </table>

            <div className="section-heading">Skróty na schemacie</div>
            <table className="data-table">
              <tbody>
                <tr>
                  <td style={{ fontFamily: 'var(--font-mono)', width: '46%' }}>V / W / R / L / C / E / J / K / S / G / A</td>
                  <td>Narzędzia: Zaznacz, Przewód, Rezystor, Cewka, Kondensator, Źródła, Klucze, Masa, Zacisk</td>
                </tr>
                <tr>
                  <td style={{ fontFamily: 'var(--font-mono)' }}>M / P / T</td>
                  <td>Blok matematyczny (lub dwuklik na tło), Wykres, Notatka</td>
                </tr>
                <tr>
                  <td style={{ fontFamily: 'var(--font-mono)' }}>Tab / Q (lub PPM) · F · Ctrl+D · Delete</td>
                  <td>Obrót 90° · Odwrócenie 180° · Duplikuj · Usunięcie zaznaczonego</td>
                </tr>
                <tr>
                  <td style={{ fontFamily: 'var(--font-mono)' }}>X (podczas prowadzenia przewodu) · Spacja + przeciąganie</td>
                  <td>Zmiana załamania przewodu · Przesuwanie planszy · Scroll = zoom pod kursorem</td>
                </tr>
              </tbody>
            </table>

            {onOpenDocs && (
              <div
                style={{
                  marginTop: 14,
                  paddingTop: 12,
                  borderTop: '1px solid var(--border)',
                  display: 'flex',
                  justifyContent: 'flex-end',
                }}
              >
                <button
                  type="button"
                  className="text-btn active"
                  onClick={() => {
                    onClose();
                    onOpenDocs('arkusz');
                  }}
                >
                  <ExternalLink size={13} />
                  <span>Otwórz pełną dokumentację</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          <>
            <div className="examples-controls">
              <label className="examples-search-box">
                <Search size={15} aria-hidden="true" />
                <input
                  autoFocus
                  type="search"
                  value={query}
                  aria-label="Szukaj przykładów"
                  placeholder="Szukaj po zagadnieniu lub funkcji: rezonans, Cramer, ABCD, sprzężenie, Laplace, δ(t)…"
                  onChange={(event) => setQuery(event.target.value)}
                />
                {query && (
                  <button
                    type="button"
                    className="examples-search-clear"
                    onClick={() => setQuery('')}
                    aria-label="Wyczyść wyszukiwanie"
                  >
                    <X size={13} />
                  </button>
                )}
              </label>

              <div className="examples-filter-bar" role="tablist" aria-label="Kategorie przykładów">
                <button
                  type="button"
                  role="tab"
                  aria-selected={category === 'all'}
                  className={`filter-pill ${category === 'all' ? 'active' : ''}`}
                  onClick={() => setCategory('all')}
                >
                  Wszystkie <span className="filter-pill-count">{categoryCounts.all}</span>
                </button>
                {SECTIONS.map((sec) => (
                  <button
                    key={sec.id}
                    type="button"
                    role="tab"
                    aria-selected={category === sec.id}
                    className={`filter-pill ${category === sec.id ? 'active' : ''}`}
                    onClick={() => setCategory(sec.id)}
                  >
                    <span className={`cat-dot ${sec.accentClass}`} />
                    {sec.shortLabel} <span className="filter-pill-count">{categoryCounts[sec.id]}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="inspector-scroll examples-gallery-scroll">
              {!isFiltered ? (
                <>
                  {/* Hero Featured Showcase Card */}
                  {flagship && (
                    <button
                      type="button"
                      className={`example-hero-card ${flagship.id === currentDocId ? 'active' : ''}`}
                      onClick={() => handleLoadPreset(flagship)}
                    >
                      <div className="example-hero-thumb">
                        <MiniCircuitThumb circuit={flagship.doc.circuit} presetId={flagship.id} large />
                      </div>
                      <div className="example-hero-body">
                        <div className="example-hero-eyebrow">
                          <span className="example-hero-badge">
                            <Sparkles size={11} /> Pokaz domyślny · Pełne możliwości projektu
                          </span>
                          {flagship.id === currentDocId && (
                            <span className="example-active-tag">
                              <Check size={11} /> Aktualnie otwarty
                            </span>
                          )}
                        </div>
                        <h3 className="example-hero-title">{flagship.title}</h3>
                        <p className="example-hero-desc">{flagship.subtitle}</p>
                        <div className="example-hero-bottom">
                          <div className="example-feature-chips">
                            {flagship.features.map((feat) => (
                              <span key={feat} className="example-feat-chip accent">
                                {feat}
                              </span>
                            ))}
                          </div>
                          <span className="example-hero-cta">
                            Otwórz pokaz <ArrowRight size={13} />
                          </span>
                        </div>
                      </div>
                    </button>
                  )}

                  {/* Grouped Domain Sections */}
                  {SECTIONS.map((sec) => {
                    const items = examples.filter((ex) => !ex.featured && ex.category === sec.id);
                    if (items.length === 0) return null;
                    return (
                      <section key={sec.id} className="examples-section">
                        <div className="examples-section-head">
                          <span className={`cat-dot ${sec.accentClass}`} />
                          <h3>{sec.label}</h3>
                          <span className="examples-section-desc">{sec.description}</span>
                        </div>
                        <div className="examples-card-grid">{items.map(renderCard)}</div>
                      </section>
                    );
                  })}
                </>
              ) : visible.length > 0 ? (
                <div className="examples-card-grid">{visible.map(renderCard)}</div>
              ) : (
                <div className="examples-empty" role="status">
                  <p>Brak przykładów pasujących do wyszukiwania „{query}”.</p>
                  <button
                    type="button"
                    className="text-btn active"
                    onClick={() => {
                      setQuery('');
                      setCategory('all');
                    }}
                  >
                    Pokaż wszystkie przykłady
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </dialog>
  );
};
