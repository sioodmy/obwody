import React, { useState } from 'react';
import {
  BookOpen,
  Eye,
  FileText,
  FolderOpen,
  Grid3x3,
  LineChart,
  Moon,
  MousePointer2,
  PanelRight,
  Play,
  RotateCcw,
  Sigma,
  Spline,
  Type,
  Undo2,
} from 'lucide-react';
import { DemoFrame } from '../DocsPrimitives';

interface UiZone {
  id: string;
  title: string;
  summary: string;
  details: string[];
}

const UI_ZONES: UiZone[] = [
  {
    id: 'top-left',
    title: '1. Pasek pliku, przykładów i motywu',
    summary: 'Dostęp do bazy gotowych zadań, dokumentacji, operacji na plikach oraz motywu jasnego/ciemnego.',
    details: [
      'Przykłady: 14 rozwiązanych zadań z teorii obwodów + ściąga ze składni.',
      'Dokumentacja: otwiera niniejszy przewodnik (także w nowej karcie przez środkowy przycisk).',
      'Plik: Pusty arkusz, Zapisz JSON, Wczytaj JSON oraz Eksport schematu SVG.',
    ],
  },
  {
    id: 'top-center',
    title: '2. Paleta narzędzi schematu i arkusza',
    summary: 'Wszystkie elementy obwodu, przewody oraz bloki obliczeń, wykresów i notatek ze skrótami klawiszowymi.',
    details: [
      'Elementy R, L, C, E, J, źródła sterowane, klucze K/S, masa G, zaciski A/B, mierniki.',
      'Po wstawieniu elementu narzędzie automatycznie wraca do Zaznacz (przytrzymaj Shift, by wstawiać seryjnie).',
      'Blok matematyczny (M), Wykres (P) i Notatka (T). Dwuklik w puste tło od razu tworzy blok matematyczny.',
    ],
  },
  {
    id: 'top-right',
    title: '3. Historia, etykiety na schemacie i inspektor',
    summary: 'Cofanie zmian, widoczność podpisów wartości na schemacie i otwieranie prawego panelu.',
    details: [
      'Cofnij (Ctrl+Z) i Ponów (Ctrl+Y) przechowują do 50 stanów dokumentu.',
      'Ikona oka włącza lub ukrywa wartości elementów, odczyty woltomierzy/amperomierzy i strzałki prądów na schemacie.',
      'Przycisk Analiza otwiera lub chowa prawy panel właściwości oraz obliczeń.',
    ],
  },
  {
    id: 'bottom-left',
    title: '4. Nawigacja widoku i siatka',
    summary: 'Kontrola skali powiększenia canvasu oraz widoczności siatki konstrukcyjnej 20 px.',
    details: [
      'Zakres powiększenia: 30%-300%. Kliknięcie wartości procentowej resetuje widok na 100%.',
      'Przesuwanie canvasu: Spacja + przeciągnięcie, środkowy przycisk myszy lub przeciągnięcie pustego tła.',
      'Kółko myszy przybliża dokładnie w punkcie pod kursorem.',
    ],
  },
  {
    id: 'bottom-center',
    title: '5. Pasek odtwarzania symulacji',
    summary: 'Widoczny po dodaniu pierwszego elementu obwodu. Steruje czasem fizycznym i warstwami wizualnymi.',
    details: [
      'Play/Pauza, Reset (t = 0 lub t < 0 przed komutacją) oraz mnożnik prędkości 0.25x, 0.5x, 1x, 2x.',
      'Prąd: włącza lub ukrywa cząsteczki płynące w przewodach zgodnie z I prawem Kirchhoffa.',
      'Potencjał: koloruje przewody (+V czerwony, 0 V neutralny, -V niebieski).',
    ],
  },
  {
    id: 'bottom-right',
    title: '6. Zakładki analizy i panel boczny',
    summary: 'Cztery tryby analizy otwierane bezpośrednio w prawym panelu inspektora.',
    details: [
      'Symulacja: potencjały węzłów, gałęzie U/I/P, bilans mocy oraz szybkie wstawianie wykresów.',
      'Dwójnik A-B: Thévenin, Norton, symboliczne R_AB(R)/Z_AB(s) oraz dopasowanie mocy P_max.',
      'MNW / MPO i Laplace t >= 0: gotowe układy równań, superpozycja, transformaty F(s) i f(t).',
    ],
  },
];

export const LiveUiTour: React.FC = () => {
  const [activeId, setActiveId] = useState<string>('top-center');
  const active = UI_ZONES.find((z) => z.id === activeId) ?? UI_ZONES[0];

  return (
    <DemoFrame
      title="Mapa interfejsu aplikacji obwody"
      badge="Interaktywna mapa"
      footerHint="Kliknij dowolny pasek na schemacie poniżej, aby zobaczyć opis jego funkcji."
    >
      <div className="docs-tour-stage">
        {/* Top-left */}
        <button
          type="button"
          className={`docs-tour-zone ${activeId === 'top-left' ? 'active' : ''}`}
          style={{ top: 10, left: 10 }}
          onClick={() => setActiveId('top-left')}
        >
          <span>obwody</span>
          <BookOpen size={11} />
          <FileText size={11} />
          <FolderOpen size={11} />
          <Moon size={11} />
        </button>

        {/* Top-center */}
        <button
          type="button"
          className={`docs-tour-zone ${activeId === 'top-center' ? 'active' : ''}`}
          style={{ top: 10, left: '50%', transform: 'translateX(-50%)' }}
          onClick={() => setActiveId('top-center')}
        >
          <MousePointer2 size={11} />
          <Spline size={11} />
          <span>R L C E J K</span>
          <Sigma size={11} />
          <LineChart size={11} />
          <Type size={11} />
        </button>

        {/* Top-right */}
        <button
          type="button"
          className={`docs-tour-zone ${activeId === 'top-right' ? 'active' : ''}`}
          style={{ top: 10, right: 10 }}
          onClick={() => setActiveId('top-right')}
        >
          <Undo2 size={11} />
          <Eye size={11} />
          <PanelRight size={11} />
          <span>Analiza</span>
        </button>

        {/* Center subtle hint & inspector ghost */}
        <div
          style={{
            position: 'absolute',
            left: '50%',
            top: '50%',
            transform: 'translate(-50%, -50%)',
            fontFamily: 'var(--font-mono)',
            fontSize: 11,
            color: 'var(--ink-faint)',
            textAlign: 'center',
            pointerEvents: 'none',
          }}
        >
          nieskończony canvas (siatka 20 px)
        </div>

        <button
          type="button"
          className={`docs-tour-zone ${activeId === 'bottom-right' ? 'active' : ''}`}
          style={{
            top: 52,
            right: 10,
            bottom: 50,
            width: 118,
            flexDirection: 'column',
            alignItems: 'flex-start',
            justifyContent: 'flex-start',
            padding: 8,
            fontSize: 10,
          }}
          onClick={() => setActiveId('bottom-right')}
        >
          <strong>Panel boczny</strong>
          <span style={{ color: 'var(--ink-muted)' }}>Właściwości elementu + wyniki analizy</span>
        </button>

        {/* Bottom-left */}
        <button
          type="button"
          className={`docs-tour-zone ${activeId === 'bottom-left' ? 'active' : ''}`}
          style={{ bottom: 10, left: 10 }}
          onClick={() => setActiveId('bottom-left')}
        >
          <span>100%</span>
          <Grid3x3 size={11} />
        </button>

        {/* Bottom-center */}
        <button
          type="button"
          className={`docs-tour-zone ${activeId === 'bottom-center' ? 'active' : ''}`}
          style={{ bottom: 10, left: '50%', transform: 'translateX(-50%)' }}
          onClick={() => setActiveId('bottom-center')}
        >
          <Play size={11} />
          <RotateCcw size={11} />
          <span>1x · t = 0.00 s · Prąd · Potencjał</span>
        </button>

        {/* Bottom-right */}
        <button
          type="button"
          className={`docs-tour-zone ${activeId === 'bottom-right' ? 'active' : ''}`}
          style={{ bottom: 10, right: 10 }}
          onClick={() => setActiveId('bottom-right')}
        >
          <span>Symulacja · Dwójnik · MNW/MPO · Laplace</span>
        </button>
      </div>

      <div
        style={{
          padding: '10px 14px 12px',
          borderTop: '1px solid var(--border)',
          background: 'var(--bg-surface-solid)',
        }}
      >
        <div style={{ fontWeight: 600, fontSize: 13.5, marginBottom: 4 }}>{active.title}</div>
        <div style={{ fontSize: 13, color: 'var(--ink-muted)', marginBottom: 6 }}>{active.summary}</div>
        <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5 }}>
          {active.details.map((d, i) => (
            <li key={i} style={{ marginBottom: 3 }}>
              {d}
            </li>
          ))}
        </ul>
      </div>
    </DemoFrame>
  );
};
