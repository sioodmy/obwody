import React, { useEffect, useRef, useState } from 'react';
import { Search, X, ExternalLink, FilePlus } from 'lucide-react';
import { openExample, PRESETS } from '../../data/presets';
import type { WorkspaceStore } from '../../store/useWorkspaceStore';
import type { DocsPageId } from '../Docs/docsRoute';

interface PresetsModalProps {
  store: WorkspaceStore;
  onClose: () => void;
  onOpenDocs?: (pageId?: DocsPageId) => void;
}

type CategoryId = 'all' | 'dc' | 'ac' | 'twoport' | 'laplace';

interface PresetMeta {
  categories: CategoryId[];
  badge: string;
}

const PRESET_META: Record<string, PresetMeta> = {
  'rlc-sinus': { categories: ['ac'], badge: 'AC · Metoda symboliczna' },
  'siec-rezystorow': { categories: ['dc', 'twoport'], badge: 'DC · Rezystancja R_AB' },
  'mostek': { categories: ['dc', 'twoport'], badge: 'DC · Mostek i klucz' },
  'zamiana-zrodel': { categories: ['dc'], badge: 'DC · Zamiana źródeł' },
  'wskazy': { categories: ['ac'], badge: 'AC · Wskazy i zespolone' },
  'harmoniczne': { categories: ['ac'], badge: 'AC · Wiele częstotliwości' },
  'dopasowanie': { categories: ['ac', 'twoport'], badge: 'AC · Thevenin i P_max' },
  'oczka': { categories: ['dc'], badge: 'DC · Prądy oczkowe (MPO)' },
  'wezly-ac': { categories: ['ac'], badge: 'AC · Napięcia węzłowe (MNW)' },
  'opoznienie': { categories: ['laplace'], badge: 'Laplace · Opóźnienie' },
  'skok-rlc': { categories: ['laplace'], badge: 'Laplace · Stan nieustalony RLC' },
  'komutacja': { categories: ['laplace'], badge: 'Laplace · Przełącznik 1→2' },
  'impuls-cewek': { categories: ['laplace'], badge: 'Laplace · Impuls Diraca δ(t)' },
  'impuls-rc': { categories: ['laplace'], badge: 'Laplace · Impuls prostokątny RC' },
};

const CATEGORIES: Array<{ id: CategoryId; label: string }> = [
  { id: 'all', label: 'Wszystkie' },
  { id: 'dc', label: 'DC i rezystancja' },
  { id: 'ac', label: 'Prąd zmienny AC' },
  { id: 'twoport', label: 'Dwójnik / Thevenin' },
  { id: 'laplace', label: 'Laplace (t ≥ 0)' },
];

const examples = PRESETS.filter((preset) => preset.id !== 'blank');

function normalize(text: string) {
  return text.toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/\p{M}/gu, '');
}

export const PresetsModal: React.FC<PresetsModalProps> = ({ store, onClose, onOpenDocs }) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<CategoryId>('all');
  const [showSyntax, setShowSyntax] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  const words = normalize(query.trim()).split(/\s+/).filter(Boolean);
  const visible = examples.filter((preset) => {
    const meta = PRESET_META[preset.id];
    if (category !== 'all' && !(meta?.categories.includes(category))) {
      return false;
    }
    if (words.length === 0) return true;
    const text = normalize(
      `${preset.title} ${preset.subtitle} ${meta?.badge ?? ''} ${preset.doc.noteBlocks[0]?.text ?? ''}`
    );
    return words.every((word) => text.includes(word));
  });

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
      <div className="modal-card">
        <header className="examples-header">
          <h2>{showSyntax ? 'Ściąga ze składni i skrótów' : 'Rozwiązane zadania i przykłady'}</h2>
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
          <div className="inspector-scroll" style={{ padding: '14px 18px', fontSize: 12.5 }}>
            <div className="section-heading">Arkusz obliczeniowy (dwuklik w dowolnym miejscu na canvasie)</div>
            <table className="data-table">
              <tbody>
                <tr>
                  <td style={{ fontFamily: 'var(--font-mono)', width: '46%' }}>R1 = 100 Ω, C = 10 uF, L = 10,61 mH</td>
                  <td>Przypisanie (działa = i := oraz przecinek 0,5) z przedrostkami SI (p, n, u, m, k, M, G)</td>
                </tr>
                <tr>
                  <td style={{ fontFamily: 'var(--font-mono)' }}>R1 // R2  lub  parallel(R1, R2, R3)</td>
                  <td>Połączenie równoległe rezystancji / impedancji zespolonych</td>
                </tr>
                <tr>
                  <td style={{ fontFamily: 'var(--font-mono)' }}>12∠-105°  lub  2 + 3j  lub  rms_sin(10, pi/4)</td>
                  <td>Liczby zespolone, postać wskazowa (konwencja RMS), rms_cos, toTime(U, w)</td>
                </tr>
                <tr>
                  <td style={{ fontFamily: 'var(--font-mono)' }}>solve((6 // Rx) + Rx = 16, Rx)</td>
                  <td>Rozwiązywanie równań 1D (również symbolicznych w R, np. drabinki nieskończone)</td>
                </tr>
                <tr>
                  <td style={{ fontFamily: 'var(--font-mono)' }}>linsolve([eq1, eq2], [I1, I2])</td>
                  <td>Układy równań liniowych (rzeczywiste i zespolone), przypisuje zmienne</td>
                </tr>
                <tr>
                  <td style={{ fontFamily: 'var(--font-mono)' }}>laplace(t*exp(-3*t)*sin(2*t)*1(t))</td>
                  <td>Transformata Laplace’a (przesunięcia 1(t-t0), periodic(f, T), delta(t))</td>
                </tr>
                <tr>
                  <td style={{ fontFamily: 'var(--font-mono)' }}>ilaplace((2*s+3)/(s^2+s+2))</td>
                  <td>Odwrotna transformata, ułamki proste, δ(t), opóźnienia e^(-as) — gotowa do wykresu!</td>
                </tr>
                <tr>
                  <td style={{ fontFamily: 'var(--font-mono)' }}>V(A), U(R2), I(L), Z_AB, E_g, Z_g, P_max</td>
                  <td>Odczyt na żywo ze schematu narysowanego na canvasie</td>
                </tr>
                <tr>
                  <td style={{ fontFamily: 'var(--font-mono)' }}>power(U, I), compensate(P, U, c1, c2, f)</td>
                  <td>Moc czynna/bierna/pozorna P, Q, |S|, cos φ oraz dobór kondensatora kompensacyjnego</td>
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
                  <td style={{ fontFamily: 'var(--font-mono)' }}>X (podczas prowadzenia przewodu)</td>
                  <td>Zmiana kierunku załamania L przewodu</td>
                </tr>
                <tr>
                  <td style={{ fontFamily: 'var(--font-mono)' }}>Spacja + przeciąganie · Scroll</td>
                  <td>Przesuwanie planszy · Powiększanie pod kursorem</td>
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
            <label className="examples-search">
              <Search size={16} aria-hidden="true" />
              <input
                autoFocus
                type="search"
                value={query}
                aria-label="Szukaj przykładów"
                placeholder="Szukaj po temacie, np. Thevenin, oczka, Laplace, mostek, RLC…"
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
            <div className="examples-filter-bar">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  className={`filter-pill ${category === cat.id ? 'active' : ''}`}
                  onClick={() => setCategory(cat.id)}
                >
                  {cat.label}
                </button>
              ))}
            </div>
            <div className="inspector-scroll examples-list">
              {visible.map((preset) => {
                const meta = PRESET_META[preset.id];
                return (
                  <button
                    key={preset.id}
                    type="button"
                    className="example-row"
                    onClick={() => {
                      store.loadDocument(openExample(preset));
                      store.setAnalysisTab(preset.analysisTab ?? 'sim');
                      store.setInspectorOpen(false);
                      onClose();
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <strong>{preset.title}</strong>
                      {meta && <span className="example-badge">{meta.badge}</span>}
                    </div>
                    <span>{preset.subtitle}</span>
                  </button>
                );
              })}
              {visible.length === 0 && (
                <p role="status" style={{ color: 'var(--ink-muted)', padding: '12px 8px' }}>
                  Brak przykładów pasujących do wyszukiwania. Spróbuj wybrać kategorię „Wszystkie”.
                </p>
              )}
            </div>
          </>
        )}
      </div>
    </dialog>
  );
};
