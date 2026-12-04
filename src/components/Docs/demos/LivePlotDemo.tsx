import React, { useEffect, useMemo, useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { PRESETS, openExample } from '../../../data/presets';
import { SimClock } from '../../../engine/simClock';
import { evaluateWorksheet, extractMathVariables } from '../../../engine/math/evaluator';
import { simulateCircuitSteadyState } from '../../../engine/circuit/mna';
import { solveCircuitLaplace } from '../../../engine/circuit/laplaceCircuit';
import type { PlotBlock } from '../../../types/canvas';
import { PlotBlockView } from '../../Canvas/PlotBlockView';
import { DemoFrame } from '../DocsPrimitives';

type DemoPlotMode = 'time' | 'phasor' | 'bode' | 'polezero';

interface LivePlotDemoProps {
  onOpenPreset?: (presetId: string) => void;
}

const MODE_LABELS: Array<{ id: DemoPlotMode; label: string; presetId: string }> = [
  { id: 'time', label: 'Czasowy (Laplace)', presetId: 'skok-rlc' },
  { id: 'phasor', label: 'Wskazowy (AC)', presetId: 'rlc-sinus' },
  { id: 'bode', label: 'Bode |H(jω)|', presetId: 'rlc-sinus' },
  { id: 'polezero', label: 'Zera i bieguny (s)', presetId: 'skok-rlc' },
];

function createDefaultPlot(mode: DemoPlotMode): PlotBlock {
  if (mode === 'time') {
    return {
      id: 'demo_time',
      x: 0,
      y: 0,
      width: 460,
      height: 245,
      title: 'Odpowiedź przejściowa u_L(t) dla t >= 0',
      kind: 'time',
      xMin: 0,
      xMax: 10,
      showDecomposition: true,
      series: [{ id: 's1', expr: 'laplace_U(L)', label: 'u_L(t)', color: '#1d4ed8' }],
    };
  }
  if (mode === 'phasor') {
    return {
      id: 'demo_phasor',
      x: 0,
      y: 0,
      width: 340,
      height: 255,
      title: 'Wykres wskazowy (rlc-sinus)',
      kind: 'phasor',
      xMin: -10,
      xMax: 10,
      series: [
        { id: 'p1', expr: 'U(R1)', label: 'U_R1', color: '#1d4ed8' },
        { id: 'p2', expr: 'U(L)', label: 'U_L', color: '#0f766e' },
        { id: 'p3', expr: 'U(C)', label: 'U_C', color: '#b45309' },
        { id: 'p4', expr: 'I(L)', label: 'I_L', color: '#b91c1c' },
      ],
    };
  }
  if (mode === 'bode') {
    return {
      id: 'demo_bode',
      x: 0,
      y: 0,
      width: 460,
      height: 245,
      title: 'Charakterystyka |U_C(jω)| (rezonans)',
      kind: 'bode',
      xMin: 0.2,
      xMax: 6,
      logX: false,
      series: [{ id: 'b1', expr: 'U(C)', label: '|U_C|', color: '#1d4ed8' }],
    };
  }
  return {
    id: 'demo_pz',
    x: 0,
    y: 0,
    width: 380,
    height: 245,
    title: 'Zera (o) i bieguny (x) U_L(s)',
    kind: 'polezero',
    xMin: -3,
    xMax: 1,
    series: [{ id: 'pz1', expr: 'laplace_U(L)', label: 'U_L(s)', color: '#1d4ed8' }],
  };
}

export const LivePlotDemo: React.FC<LivePlotDemoProps> = ({ onOpenPreset }) => {
  const [mode, setMode] = useState<DemoPlotMode>('time');
  const [plots, setPlots] = useState<Record<DemoPlotMode, PlotBlock>>(() => ({
    time: createDefaultPlot('time'),
    phasor: createDefaultPlot('phasor'),
    bode: createDefaultPlot('bode'),
    polezero: createDefaultPlot('polezero'),
  }));
  const [playing, setPlaying] = useState(true);
  const simClock = useMemo(() => new SimClock(), []);

  const activeMeta = MODE_LABELS.find((m) => m.id === mode) ?? MODE_LABELS[0];
  const presetDoc = useMemo(() => {
    const p = PRESETS.find((x) => x.id === activeMeta.presetId) ?? PRESETS[0];
    return openExample(p);
  }, [activeMeta.presetId]);

  const mathRealEnv = useMemo(() => extractMathVariables(presetDoc.mathBlocks), [presetDoc.mathBlocks]);
  const simResult = useMemo(
    () => simulateCircuitSteadyState(presetDoc.circuit, mathRealEnv),
    [presetDoc.circuit, mathRealEnv]
  );
  const worksheetResult = useMemo(
    () => evaluateWorksheet(presetDoc.mathBlocks),
    [presetDoc.mathBlocks]
  );
  const laplaceResult = useMemo(() => {
    if (mode !== 'time' && mode !== 'polezero') return null;
    return solveCircuitLaplace(presetDoc.circuit, mathRealEnv);
  }, [mode, presetDoc.circuit, mathRealEnv]);

  useEffect(() => {
    const isLap = mode === 'time' || mode === 'polezero';
    simClock.configure({
      omega: simResult.ok ? simResult.omega : 0,
      laplaceMode: isLap,
      laplaceEndTime: 10,
    });
  }, [simClock, mode, simResult.ok, simResult.omega]);

  useEffect(() => {
    const unsub = simClock.subscribeState(() => setPlaying(simClock.isPlaying()));
    return () => {
      unsub();
      simClock.setPlaying(false);
    };
  }, [simClock]);

  const currentPlot = plots[mode];

  const updateCurrentPlot = (patch: Partial<PlotBlock>) => {
    setPlots((prev) => ({
      ...prev,
      [mode]: { ...prev[mode], ...patch, x: 0, y: 0 },
    }));
  };

  const toolbar = (
    <>
      {(mode === 'time' || mode === 'phasor') && (
        <>
          <button
            type="button"
            className={`docs-demo-btn ${playing ? 'active' : ''}`}
            onClick={() => simClock.toggle()}
            title={playing ? 'Pauza' : 'Odtwórz'}
          >
            {playing ? <Pause size={12} /> : <Play size={12} />}
          </button>
          <button
            type="button"
            className="docs-demo-btn"
            onClick={() => simClock.reset()}
            title="Resetuj czas"
          >
            <RotateCcw size={12} />
          </button>
        </>
      )}
      {mode === 'bode' && (
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5, padding: '0 4px', cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={Boolean(currentPlot.logX)}
            onChange={(e) => updateCurrentPlot({ logX: e.target.checked })}
          />
          <span>Skala log ω</span>
        </label>
      )}
    </>
  );

  return (
    <DemoFrame
      title="Interaktywne wykresy obwody"
      badge={mode}
      toolbar={toolbar}
      onOpenInApp={onOpenPreset ? () => onOpenPreset(activeMeta.presetId) : undefined}
      openInAppLabel={`Otwórz ${activeMeta.presetId}`}
      footerHint="Kliknij wykres czasowy, aby ustawić chwilę t. Ikona koła zębatego otwiera konfigurację serii."
    >
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 4,
          padding: '8px 12px',
          borderBottom: '1px solid var(--border)',
          background: 'var(--bg-canvas)',
        }}
      >
        {MODE_LABELS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`docs-demo-btn ${mode === tab.id ? 'active' : ''}`}
            onClick={() => setMode(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div
        className="docs-demo-canvas"
        style={{
          padding: '18px 14px',
          overflowX: 'auto',
          display: 'flex',
          justifyContent: 'center',
        }}
      >
        <div
          style={{
            position: 'relative',
            width: currentPlot.width,
            height: currentPlot.height,
            flexShrink: 0,
          }}
        >
          <PlotBlockView
            plot={currentPlot}
            selected={false}
            circuit={presetDoc.circuit}
            simResult={simResult}
            laplaceResult={laplaceResult}
            worksheetResult={worksheetResult}
            simClock={simClock}
            onSelect={() => {}}
            onUpdate={(patch) => updateCurrentPlot(patch)}
            onDelete={() => updateCurrentPlot(createDefaultPlot(mode))}
            onDragStart={() => {}}
          />
        </div>
      </div>
    </DemoFrame>
  );
};
