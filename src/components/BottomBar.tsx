import React, { useEffect, useRef, useState } from 'react';
import {
  Minus,
  Plus,
  Grid3x3,
  Play,
  Pause,
  RotateCcw,
  Waves,
  Palette,
  Maximize2,
  Eye,
  EyeOff,
} from 'lucide-react';
import type { WorkspaceStore } from '../store/useWorkspaceStore';
import type { ToolMode } from '../types/canvas';

interface BottomBarProps {
  store: WorkspaceStore;
}

const SPEEDS = [0.25, 0.5, 1, 2];

const STATUS_HINTS: Record<ToolMode, string> = {
  select: 'Najedź na element lub przewód, by zmierzyć U i I · Dwuklik na tło dodaje wzór',
  pan: 'Przesuwaj planszę przeciągając myszą · Kółko przybliża widok',
  wire: 'Przewód: kliknij pin lub siatkę, aby połączyć · X zmienia zakręt · Esc kończy',
  resistor: 'Wstawiasz Rezystor R · Tab obraca · Shift = wstaw kilka · Esc anuluje',
  inductor: 'Wstawiasz Cewkę L · Tab obraca · Shift = wstaw kilka · Esc anuluje',
  capacitor: 'Wstawiasz Kondensator C · Tab obraca · Shift = wstaw kilka · Esc anuluje',
  voltage_source: 'Wstawiasz Źródło napięciowe E (strzałka od − do +) · Tab obraca',
  current_source: 'Wstawiasz Źródło prądowe J · Tab obraca · Shift = wstaw kilka',
  vcvs: 'Wstawiasz VCVS (α·u) · element sterujący wybierzesz w panelu Analiza',
  vccs: 'Wstawiasz VCCS (γ·u) · element sterujący wybierzesz w panelu Analiza',
  ccvs: 'Wstawiasz CCVS (ρ·i) · element sterujący wybierzesz w panelu Analiza',
  cccs: 'Wstawiasz CCCS (β·i) · element sterujący wybierzesz w panelu Analiza',
  switch_spst: 'Wstawiasz Klucz K · dwuklik przełącza, tryb t = 0 ustawisz po prawej',
  switch_spdt: 'Wstawiasz Przełącznik 1 → 2 (S) · Tab obraca',
  ground: 'Wstawiasz Masę GND (0 V) · kliknij dolny przewód lub pin',
  terminal: 'Wstawiasz Zacisk A lub B (do Thevenina, Nortona i R_AB)',
  voltmeter: 'Woltomierz: zaznacz element i kliknij „Zmierz U”, albo wstaw ręcznie',
  ammeter: 'Amperomierz: kliknij istniejący przewód, by wstawić go szeregowo',
  math: 'Kliknij dowolne miejsce na planszy, aby dodać blok obliczeń (wzór)',
  plot: 'Kliknij dowolne miejsce na planszy, aby wstawić wykres',
  note: 'Kliknij dowolne miejsce na planszy, aby dodać notatkę tekstową',
};

function formatSimTime(t: number, laplaceMode: boolean): string {
  const abs = Math.abs(t);
  const sign = t < 0 ? '−' : '';
  const valStr = abs > 0 && abs < 0.01 ? `${(abs * 1000).toFixed(2)} ms` : `${abs.toFixed(2)} s`;
  if (laplaceMode) {
    return t < 0 ? `t = ${sign}${valStr} (t<0)` : `t = ${valStr}`;
  }
  return `t = ${valStr}`;
}

export const BottomBar: React.FC<BottomBarProps> = ({ store }) => {
  const zoomPct = Math.round(store.doc.viewport.zoom * 100);
  const { simClock, laplaceAnimActive, doc, simResult } = store;
  const hasCircuit = doc.circuit.components.length > 0;

  const [playing, setPlaying] = useState(() => simClock.isPlaying());
  const [speed, setSpeed] = useState(() => simClock.getSpeed());
  const clockTextRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const unsubState = simClock.subscribeState(() => {
      setPlaying(simClock.isPlaying());
      setSpeed(simClock.getSpeed());
    });
    let lastDraw = 0;
    const unsubFrame = simClock.subscribeFrame((snap) => {
      const now = performance.now();
      if (now - lastDraw < 50 && snap.playing) return;
      lastDraw = now;
      if (clockTextRef.current) {
        clockTextRef.current.textContent = formatSimTime(snap.t, laplaceAnimActive);
      }
    });
    return () => {
      unsubState();
      unsubFrame();
    };
  }, [simClock, laplaceAnimActive]);

  const stepZoom = (dir: 1 | -1) => {
    store.setViewport((prev) => ({
      ...prev,
      zoom: Math.min(3, Math.max(0.3, prev.zoom * (dir === 1 ? 1.15 : 1 / 1.15))),
    }));
  };

  const cycleSpeed = () => {
    const idx = SPEEDS.indexOf(speed);
    const next = SPEEDS[(idx + 1) % SPEEDS.length];
    simClock.setSpeed(next);
  };

  const modeBadge = !hasCircuit
    ? null
    : laplaceAnimActive
      ? 'Laplace t≥0'
      : simResult.ok
        ? simResult.mode === 'dc'
          ? 'DC'
          : simResult.mode === 'ac'
            ? `AC · ω=${Number(simResult.omega.toPrecision(3))}`
            : 'Wieloczęst.'
        : 'Błąd';

  return (
    <footer className="studio-statusbar" onPointerDown={(e) => e.stopPropagation()}>
      {/* LEFT: Circuit Mode Pill + Contextual Status Hint */}
      <div className="statusbar-left">
        {modeBadge && (
          <span
            className={`status-mode-pill ${!simResult.ok && !laplaceAnimActive ? 'is-err' : ''}`}
            title={`Elementy na schemacie: ${doc.circuit.components.length}`}
          >
            {modeBadge}
          </span>
        )}
        <span className="status-hint-text">{STATUS_HINTS[store.tool]}</span>
      </div>

      {/* CENTER: Simulation Playback Transport & Visual Overlays */}
      {hasCircuit && (
        <div className="statusbar-center bottom-transport-bar">
          <button
            type="button"
            className={`status-icon-btn ${playing ? 'active' : ''}`}
            title={playing ? 'Zatrzymaj animację czasu i przepływu prądu' : 'Uruchom animację przepływu prądu'}
            aria-label={playing ? 'Pauza' : 'Odtwórz'}
            onClick={() => simClock.toggle()}
          >
            {playing ? <Pause size={12.5} /> : <Play size={12.5} />}
          </button>
          <button
            type="button"
            className="status-icon-btn"
            title={laplaceAnimActive ? 'Odtwórz przełączenie klucza jeszcze raz od t < 0' : 'Wyzeruj zegar symulacji (t = 0)'}
            aria-label="Reset zegara"
            onClick={() => simClock.reset()}
          >
            <RotateCcw size={12} />
          </button>
          <button
            type="button"
            className="status-pill-btn mono"
            title="Prędkość animacji (kliknij, aby zmienić)"
            onClick={cycleSpeed}
          >
            {speed}×
          </button>
          <span
            ref={clockTextRef}
            className="status-clock"
            style={{ minWidth: laplaceAnimActive ? 104 : 62 }}
          >
            t = 0.00 s
          </span>

          <div className="statusbar-sep" />

          <button
            type="button"
            className={`status-pill-btn ${store.showCurrentFlow ? 'active' : ''}`}
            title="Płynące kropki w przewodach pokazują kierunek i wielkość prądu"
            onClick={() => store.setShowCurrentFlow((v) => !v)}
          >
            <Waves size={12} />
            <span>Prąd</span>
          </button>
          <button
            type="button"
            className={`status-pill-btn ${store.showVoltageColor ? 'active' : ''}`}
            title="Kolorowanie potencjałów na przewodach: czerwony = +V, neutralny = 0 V, niebieski = −V"
            onClick={() => store.setShowVoltageColor((v) => !v)}
          >
            <Palette size={12} />
            <span>Potencjał</span>
          </button>
          <button
            type="button"
            className={`status-pill-btn ${store.showAnnotations ? 'active' : ''}`}
            title="Pokaż lub ukryj etykiety prądów i napięć węzłów bezpośrednio na schemacie"
            onClick={() => store.setShowAnnotations((v) => !v)}
          >
            {store.showAnnotations ? <Eye size={12} /> : <EyeOff size={12} />}
            <span className="measures-button-label">Pomiary</span>
          </button>
        </div>
      )}

      {/* RIGHT: Grid & Viewport Zoom Controls */}
      <div className="statusbar-right">
        <button
          type="button"
          className={`status-icon-btn ${store.showGrid ? 'active' : ''}`}
          title="Pokaż / ukryj siatkę kropek"
          aria-label="Siatka"
          onClick={() => store.setShowGrid((v) => !v)}
        >
          <Grid3x3 size={13} />
        </button>
        <div className="statusbar-sep" />
        <button
          type="button"
          className="status-icon-btn"
          title="Pomniejsz widok"
          aria-label="Pomniejsz"
          onClick={() => stepZoom(-1)}
        >
          <Minus size={12.5} />
        </button>
        <button
          type="button"
          className="status-pill-btn mono"
          title="Kliknij, aby wyśrodkować i dopasować wszystko na ekranie"
          onClick={store.fitToContent}
        >
          {zoomPct}%
        </button>
        <button
          type="button"
          className="status-icon-btn"
          title="Powiększ widok"
          aria-label="Powiększ"
          onClick={() => stepZoom(1)}
        >
          <Plus size={12.5} />
        </button>
        <button
          type="button"
          className="status-icon-btn"
          title="Dopasuj widok do całego schematu i obliczeń"
          aria-label="Dopasuj widok"
          onClick={store.fitToContent}
        >
          <Maximize2 size={12} />
        </button>
      </div>
    </footer>
  );
};
