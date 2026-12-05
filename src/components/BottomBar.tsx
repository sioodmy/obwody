import React, { useEffect, useRef, useState } from 'react';
import { Minus, Plus, Grid3x3, Play, Pause, RotateCcw, Waves, Palette, Maximize2 } from 'lucide-react';
import type { WorkspaceStore } from '../store/useWorkspaceStore';
import type { AnalysisTab } from '../types/canvas';

interface BottomBarProps {
  store: WorkspaceStore;
}

const TABS: Array<{ id: AnalysisTab; label: string; tip: string }> = [
  {
    id: 'sim',
    label: 'Symulacja',
    tip: 'Napięcia, prądy, potencjały węzłów i bilans mocy w całym obwodzie',
  },
  {
    id: 'twoport',
    label: 'Dwójnik A–B',
    tip: 'Rezystancja/impedancja zastępcza, Thevenin, Norton i maksymalna moc (wymaga zacisków A i B)',
  },
  {
    id: 'methods',
    label: 'MNW / MPO',
    tip: 'Gotowe równania metody napięć węzłowych, prądów oczkowych i superpozycji',
  },
  {
    id: 'laplace',
    label: 'Laplace t ≥ 0',
    tip: 'Stany nieustalone po przełączeniu klucza w t = 0 (transformata, ułamki proste, odpowiedź w czasie)',
  },
];

const SPEEDS = [0.25, 0.5, 1, 2];

function formatSimTime(t: number, laplaceMode: boolean): string {
  const abs = Math.abs(t);
  const sign = t < 0 ? '−' : '';
  let valStr = '';
  if (abs > 0 && abs < 0.01) {
    valStr = `${(abs * 1000).toFixed(2)} ms`;
  } else {
    valStr = `${abs.toFixed(2)} s`;
  }
  if (laplaceMode) {
    return t < 0 ? `t = ${sign}${valStr} (t<0)` : `t = ${valStr}`;
  }
  return `t = ${valStr}`;
}

export const BottomBar: React.FC<BottomBarProps> = ({ store }) => {
  const zoomPct = Math.round(store.doc.viewport.zoom * 100);
  const { simClock, laplaceAnimActive, doc } = store;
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

  return (
    <>
      {/* BOTTOM LEFT: Zoom, Fit to Content & Grid */}
      <div
        className="chrome-bar bottom-zoom-bar"
        style={{
          position: 'fixed',
          left: 12,
          bottom: 12,
          height: 32,
          display: 'flex',
          alignItems: 'center',
          padding: '0 4px',
          gap: 2,
          zIndex: 25,
        }}
      >
        <button
          type="button"
          className="tool-btn"
          style={{ width: 26, height: 26 }}
          title="Pomniejsz widok"
          onClick={() => stepZoom(-1)}
        >
          <Minus size={13} />
        </button>
        <button
          type="button"
          className="text-btn"
          style={{ height: 26, padding: '0 6px', fontFamily: 'var(--font-mono)', fontSize: 11.5 }}
          title="Kliknij, aby wyśrodkować i dopasować wszystko na ekranie"
          onClick={store.fitToContent}
        >
          {zoomPct}%
        </button>
        <button
          type="button"
          className="tool-btn"
          style={{ width: 26, height: 26 }}
          title="Powiększ widok"
          onClick={() => stepZoom(1)}
        >
          <Plus size={13} />
        </button>
        <div className="chrome-divider" />
        <button
          type="button"
          className="tool-btn"
          style={{ width: 26, height: 26 }}
          title="Dopasuj widok do całego schematu i obliczeń (gdy zgubisz się na planszy)"
          onClick={store.fitToContent}
        >
          <Maximize2 size={12.5} />
        </button>
        <button
          type="button"
          className={`tool-btn ${store.showGrid ? 'active' : ''}`}
          style={{ width: 26, height: 26 }}
          title="Pokaż / ukryj siatkę kropek"
          onClick={() => store.setShowGrid((v) => !v)}
        >
          <Grid3x3 size={13} />
        </button>
      </div>

      {/* BOTTOM CENTER: Simulation Playback Transport (only when circuit exists) */}
      {hasCircuit && (
        <div
          className="chrome-bar bottom-transport-bar"
          style={{
            position: 'fixed',
            left: '50%',
            bottom: 12,
            transform: 'translateX(-50%)',
            height: 32,
            display: 'flex',
            alignItems: 'center',
            padding: '0 6px',
            gap: 2,
            zIndex: 25,
          }}
        >
          <button
            type="button"
            className={`tool-btn ${playing ? 'active' : ''}`}
            style={{ width: 26, height: 26 }}
            title={playing ? 'Zatrzymaj animację czasu i przepływu prądu' : 'Uruchom animację przepływu prądu'}
            onClick={() => simClock.toggle()}
          >
            {playing ? <Pause size={13} /> : <Play size={13} />}
          </button>
          <button
            type="button"
            className="tool-btn"
            style={{ width: 26, height: 26 }}
            title={laplaceAnimActive ? 'Odtwórz przełączenie klucza jeszcze raz od t < 0' : 'Wyzeruj zegar symulacji (t = 0)'}
            onClick={() => simClock.reset()}
          >
            <RotateCcw size={12.5} />
          </button>
          <button
            type="button"
            className="text-btn"
            style={{ height: 24, padding: '0 6px', fontFamily: 'var(--font-mono)', fontSize: 11 }}
            title="Prędkość animacji (kliknij, aby zwolnić lub przyspieszyć)"
            onClick={cycleSpeed}
          >
            {speed}×
          </button>
          <span
            ref={clockTextRef}
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: 11,
              color: 'var(--ink-muted)',
              padding: '0 6px',
              minWidth: laplaceAnimActive ? 105 : 64,
              textAlign: 'center',
              userSelect: 'none',
            }}
          >
            t = 0.00 s
          </span>
          <div className="chrome-divider" />
          <button
            type="button"
            className={`text-btn ${store.showCurrentFlow ? 'active' : ''}`}
            style={{ height: 24, padding: '0 7px', fontSize: 11 }}
            title="Płynące kropki w przewodach pokazują kierunek i wielkość prądu"
            onClick={() => store.setShowCurrentFlow((v) => !v)}
          >
            <Waves size={12} />
            <span>Prąd</span>
          </button>
          <button
            type="button"
            className={`text-btn ${store.showVoltageColor ? 'active' : ''}`}
            style={{ height: 24, padding: '0 7px', fontSize: 11 }}
            title="Kolorowanie potencjałów na przewodach: czerwony = +V, czarny = 0 V, niebieski = −V"
            onClick={() => store.setShowVoltageColor((v) => !v)}
          >
            <Palette size={12} />
            <span>Potencjał</span>
          </button>
        </div>
      )}

      {/* BOTTOM RIGHT: Analysis Mode Tabs */}
      <div
        className="chrome-bar bottom-tabs-bar"
        style={{
          position: 'fixed',
          right: 12,
          bottom: 12,
          height: 32,
          display: 'flex',
          alignItems: 'center',
          padding: '0 4px',
          zIndex: 25,
        }}
      >
        {TABS.map((t) => {
          const isActive = store.inspectorOpen && store.analysisTab === t.id;
          const showDot = t.id === 'sim' && store.diagnostics.hasActionableIssue;
          return (
            <button
              key={t.id}
              type="button"
              title={t.tip}
              className={`mode-tab ${isActive ? 'active' : ''}`}
              onClick={() => {
                if (store.inspectorOpen && store.analysisTab === t.id) {
                  store.setInspectorOpen(false);
                } else {
                  store.setAnalysisTab(t.id);
                  store.setInspectorOpen(true);
                }
              }}
            >
              <span>{t.label}</span>
              {showDot && (
                <span
                  className="drawer-tab-dot"
                  style={{
                    marginLeft: 4,
                    background: store.diagnostics.isBroken ? 'var(--danger)' : 'var(--amber)',
                  }}
                />
              )}
            </button>
          );
        })}
      </div>
    </>
  );
};
