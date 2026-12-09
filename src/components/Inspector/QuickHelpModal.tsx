import React, { useEffect, useRef, useState } from 'react';
import { X, ExternalLink, MousePointer2, Spline, Zap, Calculator, HelpCircle, AlertTriangle } from 'lucide-react';
import type { WorkspaceStore } from '../../store/useWorkspaceStore';
import type { DocsPageId } from '../Docs/docsRoute';

interface QuickHelpModalProps {
  store: WorkspaceStore;
  onClose: () => void;
  onOpenPresets: () => void;
  onOpenDocs: (pageId?: DocsPageId) => void;
}

type HelpTab = 'basics' | 'tasks' | 'pitfalls';

export const QuickHelpModal: React.FC<QuickHelpModalProps> = ({
  store,
  onClose,
  onOpenPresets,
  onOpenDocs,
}) => {
  const [tab, setTab] = useState<HelpTab>('basics');
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    return () => el?.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      className="examples-dialog"
      aria-label="Szybki przewodnik"
      onCancel={onClose}
      onKeyDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        if (e.target === dialog.current) onClose();
      }}
    >
      <div className="modal-card" style={{ width: 720 }}>
        <header className="examples-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginRight: 'auto' }}>
            <HelpCircle size={17} style={{ color: 'var(--accent)' }} />
            <h2>Jak tu działać? (przewodnik w 30 sekund)</h2>
          </div>
          <button
            type="button"
            className="tool-btn"
            onClick={onClose}
            aria-label="Zamknij pomoc"
          >
            <X size={15} />
          </button>
        </header>

        {/* Sub-tabs */}
        <div
          style={{
            display: 'flex',
            gap: 4,
            padding: '8px 16px',
            borderBottom: '1px solid var(--border)',
            background: 'var(--bg-subtle)',
            flexWrap: 'wrap',
          }}
        >
          {(
            [
              ['basics', '1. Podstawy rysowania'],
              ['tasks', '2. Co i gdzie policzyć?'],
              ['pitfalls', '3. Najczęstsze błędy i skróty'],
            ] as Array<[HelpTab, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`text-btn ${tab === id ? 'active' : ''}`}
              onClick={() => setTab(id)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="inspector-scroll" style={{ padding: '16px 18px', fontSize: 12.5, lineHeight: 1.55 }}>
          {tab === 'basics' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="help-steps-grid">
                <div className="help-step-card">
                  <div className="help-step-num">1</div>
                  <div>
                    <strong>Postaw elementy na planszy</strong>
                    <p>
                      Kliknij element w lewym panelu (np. <strong>Źródło U</strong>, <strong>Rezystor</strong>, <strong>Cewka</strong>, <strong>Kondensator</strong>) i kliknij na kratkę.
                      Przed kliknięciem możesz go obrócić klawiszem <kbd className="kbd-chip">Tab</kbd> lub prawym przyciskiem myszy.
                    </p>
                  </div>
                </div>

                <div className="help-step-card">
                  <div className="help-step-num">2</div>
                  <div>
                    <strong>Połącz kropki przewodami</strong>
                    <p>
                      Kliknij <strong>Przewód</strong> (<kbd className="kbd-chip">W</kbd>) albo po prostu kliknij niebieskie kółko na końcu dowolnego elementu i przeciągnij do drugiego kółka.
                      Klawisz <kbd className="kbd-chip">X</kbd> zmienia kierunek zagięcia przewodu.
                    </p>
                  </div>
                </div>

                <div className="help-step-card">
                  <div className="help-step-num">3</div>
                  <div>
                    <strong>Dodaj Masę (GND) i ustaw wartości</strong>
                    <p>
                      Każdy zamknięty obwód lubi mieć jedną <strong>Masę</strong> (<kbd className="kbd-chip">G</kbd>) — to punkt odniesienia 0 V.
                      Kliknij dwukrotnie dowolny element, aby wpisać jego wartość po prawej (np. <code>100</code>, <code>4.7k</code>, <code>10u</code>).
                    </p>
                  </div>
                </div>

                <div className="help-step-card">
                  <div className="help-step-num">4</div>
                  <div>
                    <strong>Najedź myszką — wszystko liczy się na żywo!</strong>
                    <p>
                      Nie musisz naciskać „Start”. Najedź kursorem na dowolny rezystor, cewkę albo przewód, aby zobaczyć na żywo napięcie, prąd i moc.
                      Kliknij <strong>dwukrotnie puste tło</strong>, żeby napisać własny wzór jak w kalkulatorze.
                    </p>
                  </div>
                </div>
              </div>

              {/* Color legend */}
              <div className="help-callout">
                <div style={{ fontWeight: 600, marginBottom: 6, color: 'var(--ink)' }}>
                  Co oznaczają kolory i kropki na schemacie?
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 18px', fontSize: 12 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <span className="legend-dot" style={{ background: '#dc2626' }} />
                    <strong>Czerwony przewód</strong> = potencjał dodatni (+V)
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <span className="legend-dot" style={{ background: '#57534e' }} />
                    <strong>Szary / czarny</strong> = masa (0 V)
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <span className="legend-dot" style={{ background: '#2563eb' }} />
                    <strong>Niebieski przewód</strong> = potencjał ujemny (−V)
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <span className="legend-dot" style={{ background: '#ea580c' }} />
                    <strong>Płynące kropki</strong> = kierunek i siła prądu
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <span
                      className="legend-dot"
                      style={{ background: 'transparent', border: '2px solid var(--amber)' }}
                    />
                    <strong>Pomarańczowe kółko na końcu</strong> = niepodłączona nóżka!
                  </span>
                </div>
              </div>

              {/* Quick starter triggers */}
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>Chcesz od razu poćwiczyć?</span>
                <button
                  type="button"
                  className="text-btn"
                  style={{ border: '1px solid var(--border)', color: 'var(--ink)' }}
                  onClick={() => {
                    store.addStarterCircuit('dc');
                    onClose();
                  }}
                >
                  <Zap size={13} /> Wstaw prosty obwód DC
                </button>
                <button
                  type="button"
                  className="text-btn"
                  style={{ border: '1px solid var(--border)', color: 'var(--ink)' }}
                  onClick={() => {
                    onClose();
                    onOpenPresets();
                  }}
                >
                  Otwórz rozwiązane zadania z list
                </button>
              </div>
            </div>
          )}

          {tab === 'tasks' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <p style={{ margin: 0, color: 'var(--ink-muted)' }}>
                Masz konkretne zadanie z listy i nie wiesz, gdzie kliknąć? Znajdź swój typ zadania poniżej:
              </p>

              <div className="help-task-list">
                <div className="help-task-row">
                  <div>
                    <strong>„Wyznacz rezystancję / impedancję zastępczą R_AB, Thevenina, Nortona lub maksymalną moc P_max”</strong>
                    <div className="help-task-desc">
                      Postaw na schemacie dwa <strong>Zaciski A i B</strong> (klawisz <kbd className="kbd-chip">A</kbd>) w miejscach, gdzie jest wyjście obwodu, a potem otwórz zakładkę <strong>Dwójnik A–B</strong>.
                    </div>
                  </div>
                  <button
                    type="button"
                    className="text-btn active"
                    style={{ flexShrink: 0 }}
                    onClick={() => {
                      store.setAnalysisTab('twoport');
                      store.setInspectorOpen(true);
                      onClose();
                    }}
                  >
                    Dwójnik A–B
                  </button>
                </div>

                <div className="help-task-row">
                  <div>
                    <strong>„Ułóż równania metodą napięć węzłowych (MNW), prądów oczkowych (MPO) lub superpozycji”</strong>
                    <div className="help-task-desc">
                      Narysuj obwód i otwórz zakładkę <strong>MNW / MPO</strong>. Program sam ułoży równania, macierz i pokaże wynik krok po kroku.
                    </div>
                  </div>
                  <button
                    type="button"
                    className="text-btn active"
                    style={{ flexShrink: 0 }}
                    onClick={() => {
                      store.setAnalysisTab('methods');
                      store.setInspectorOpen(true);
                      onClose();
                    }}
                  >
                    MNW / MPO
                  </button>
                </div>

                <div className="help-task-row">
                  <div>
                    <strong>„Stan nieustalony dla t ≥ 0 (klucz przełączany w t = 0, transformata Laplace’a)”</strong>
                    <div className="help-task-desc">
                      Wstaw <strong>Klucz</strong> (<kbd className="kbd-chip">K</kbd>) i ustaw mu tryb <em>Zwarcie/Rozwarcie w t = 0</em> (albo ustaw źródło na <em>Funkcja czasu f(t)</em>). Otwórz zakładkę <strong>Laplace t ≥ 0</strong>.
                    </div>
                  </div>
                  <button
                    type="button"
                    className="text-btn active"
                    style={{ flexShrink: 0 }}
                    onClick={() => {
                      store.setAnalysisTab('laplace');
                      store.setInspectorOpen(true);
                      onClose();
                    }}
                  >
                    Laplace t ≥ 0
                  </button>
                </div>

                <div className="help-task-row">
                  <div>
                    <strong>„Chcę policzyć liczby zespolone, równanie, R1 // R2, albo transformatę ilaplace(...)”</strong>
                    <div className="help-task-desc">
                      Kliknij <strong>dwukrotnie puste miejsce na planszy</strong> (albo naciśnij <kbd className="kbd-chip">M</kbd>). Wpisz np. <code>R1 = 100 Ω</code>, <code>R1 // 200 Ω</code>, <code>solve(2*x + 4 = 10, x)</code>, <code>ilaplace(6/(s+2))</code>.
                    </div>
                  </div>
                  <button
                    type="button"
                    className="text-btn active"
                    style={{ flexShrink: 0 }}
                    onClick={() => {
                      store.addMathProbe('', true);
                      onClose();
                    }}
                  >
                    <Calculator size={13} /> Nowy wzór
                  </button>
                </div>

                <div className="help-task-row">
                  <div>
                    <strong>„Chcę narysować wykres u(t), wykres wskazowy AC albo rezonans (Bode)”</strong>
                    <div className="help-task-desc">
                      Kliknij dwukrotnie dowolny element na schemacie i naciśnij przycisk <strong>Pokaż wykres u(t), i(t)</strong> w panelu po prawej, albo użyj narzędzia <strong>Wykres</strong> (<kbd className="kbd-chip">P</kbd>).
                    </div>
                  </div>
                  <button
                    type="button"
                    className="text-btn active"
                    style={{ flexShrink: 0 }}
                    onClick={() => {
                      store.setTool('plot');
                      onClose();
                    }}
                  >
                    Wstaw wykres
                  </button>
                </div>
              </div>
            </div>
          )}

          {tab === 'pitfalls' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="help-callout" style={{ borderLeft: '3px solid var(--amber)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600, marginBottom: 6 }}>
                  <AlertTriangle size={14} style={{ color: 'var(--amber)' }} />
                  5 rzeczy, na których wykłada się prawie każdy student:
                </div>
                <ul style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <li>
                    <strong>Prąd wynosi 0 A, choć przewód „wygląda” na podłączony:</strong> sprawdź, czy na końcu elementu nie ma małego pomarańczowego kółka — przewód musi trafić dokładnie w pin na siatce.
                  </li>
                  <li>
                    <strong>Błąd „Układ osobliwy” albo brak wyników:</strong> sprawdź czy jest <strong>Masa (GND)</strong>, czy idealne źródło napięciowe nie jest zwarte drutem i czy źródło prądowe nie wisi w powietrzu.
                  </li>
                  <li>
                    <strong>W zadaniu jest częstotliwość f = 50 Hz, a pole pyta o ω [rad/s]:</strong> pamiętaj, że <code>ω = 2πf</code>! Wpisz w pole pulsacji po prostu <code>2*pi*50</code> (albo kliknij przycisk <code>50 Hz</code> w panelu źródła).
                  </li>
                  <li>
                    <strong>W zadaniu jest 230 V (wartość skuteczna RMS), a w źródle sinus jest „Amplituda Um”:</strong> dla sinusa <code>Um = U_RMS · √2</code>, więc wpisz <code>230*sqrt(2)</code> — albo zmień typ źródła na <strong>Wskaz RMS</strong> i wpisz po prostu <code>230</code>!
                  </li>
                  <li>
                    <strong>Zgubiłeś się na planszy?</strong> Kliknij przycisk dopasowania widoku (ikona ramki w prawym dolnym rogu paska stanu) albo przytrzymaj <kbd className="kbd-chip">Spację</kbd> i przesuń myszą.
                  </li>
                </ul>
              </div>

              <div className="section-heading" style={{ marginTop: 4 }}>Najprzydatniejsze skróty klawiszowe</div>
              <table className="data-table">
                <tbody>
                  <tr>
                    <td style={{ fontFamily: 'var(--font-mono)', width: '44%' }}>V / W / R / L / C / E / J / G</td>
                    <td>Zaznacz / Przewód / Rezystor / Cewka / Kondensator / Źródło U / Źródło I / Masa</td>
                  </tr>
                  <tr>
                    <td style={{ fontFamily: 'var(--font-mono)' }}>Tab lub Q  ·  F  ·  Ctrl+D</td>
                    <td>Obróć element o 90° · Odwróć strzałkę o 180° · Duplikuj zaznaczone</td>
                  </tr>
                  <tr>
                    <td style={{ fontFamily: 'var(--font-mono)' }}>X (podczas rysowania przewodu)</td>
                    <td>Zmień kierunek zakrętu L przewodu</td>
                  </tr>
                  <tr>
                    <td style={{ fontFamily: 'var(--font-mono)' }}>Shift + klik (gdy stawiasz element)</td>
                    <td>Wstaw kilka takich samych elementów pod rząd</td>
                  </tr>
                  <tr>
                    <td style={{ fontFamily: 'var(--font-mono)' }}>Delete / Backspace  ·  Ctrl+Z</td>
                    <td>Usuń zaznaczony element lub przewód · Cofnij</td>
                  </tr>
                  <tr>
                    <td style={{ fontFamily: 'var(--font-mono)' }}>Dwuklik na tło  ·  Dwuklik na element</td>
                    <td>Nowy blok obliczeń · Szybka edycja wartości elementu (lub przełączenie klucza)</td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </div>

        <footer
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '10px 16px',
            borderTop: '1px solid var(--border)',
            background: 'var(--bg-subtle)',
            gap: 8,
            flexWrap: 'wrap',
          }}
        >
          <span style={{ fontSize: 11.5, color: 'var(--ink-muted)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <MousePointer2 size={12} /> <Spline size={12} /> Wskazówka: prawy przycisk myszy na elemencie otwiera szybkie menu akcji.
          </span>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className="text-btn"
              style={{ border: '1px solid var(--border)' }}
              onClick={() => {
                onClose();
                onOpenDocs('szybki-start');
              }}
            >
              <ExternalLink size={13} /> Pełna dokumentacja
            </button>
            <button
              type="button"
              className="text-btn active"
              onClick={onClose}
            >
              Rozumiem, zaczynam!
            </button>
          </div>
        </footer>
      </div>
    </dialog>
  );
};
