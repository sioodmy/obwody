import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Eye, EyeOff, Palette, Pause, Play, RotateCcw, ToggleLeft, Waves } from 'lucide-react';
import type { CircuitData } from '../../../types/circuit';
import type { RealEnv } from '../../../engine/math/laplace';
import { SimClock } from '../../../engine/simClock';
import { simulateCircuitSteadyState, solveCircuitAtOmega } from '../../../engine/circuit/mna';
import { solveCircuitLaplace } from '../../../engine/circuit/laplaceCircuit';
import { buildWireFlowModel } from '../../../engine/circuit/wireFlow';
import { buildNetlist } from '../../../engine/circuit/netlist';
import { computeMultiFreqRms, findCircuitProbeTarget } from '../../../engine/circuit/probe';
import { CircuitSymbol } from '../../Canvas/CircuitSymbol';
import { SimulationOverlay } from '../../Canvas/SimulationOverlay';
import { CircuitProbeTooltip } from '../../Canvas/CircuitProbeTooltip';
import { DemoFrame } from '../DocsPrimitives';

export interface ParamControlConfig {
  name: string;
  label: string;
  unit?: string;
  min: number;
  max: number;
  step: number;
  initial: number;
}

export interface LiveCircuitStageProps {
  circuit: CircuitData;
  mathRealEnv?: RealEnv;
  laplaceMode?: boolean;
  height?: number;
  initialAnnotations?: boolean;
  highlightedCompIds?: Set<string>;
  showSwitchButton?: boolean;
  paramControl?: ParamControlConfig;
  paramVal?: number;
  onParamChange?: (v: number) => void;
  theme: 'light' | 'dark';
  showInlineToolbar?: boolean;
  onCircuitChange?: (next: CircuitData) => void;
  toolbarExtra?: (ctx: {
    playing: boolean;
    togglePlay: () => void;
    resetClock: () => void;
    showFlow: boolean;
    toggleFlow: () => void;
    showVolt: boolean;
    toggleVolt: () => void;
    showAnn: boolean;
    toggleAnn: () => void;
    toggleSwitch: () => void;
    switchLabel: string | null;
    switchStateText: string;
    clockRef: React.RefObject<HTMLSpanElement | null>;
    laplaceActive: boolean;
  }) => void;
}

function formatClock(t: number, laplaceMode: boolean): string {
  const abs = Math.abs(t);
  const sign = t < 0 ? '-' : '';
  const val = abs > 0 && abs < 0.01 ? `${(abs * 1000).toFixed(1)} ms` : `${abs.toFixed(2)} s`;
  if (laplaceMode && t < 0) return `t = ${sign}${val} (t<0)`;
  return `t = ${sign}${val}`;
}

export const LiveCircuitStage: React.FC<
  Omit<LiveCircuitStageProps, 'toolbarExtra'> & {
    controlsRef?: React.MutableRefObject<{
      togglePlay: () => void;
      resetClock: () => void;
      toggleFlow: () => void;
      toggleVolt: () => void;
      toggleAnn: () => void;
      toggleSwitch: () => void;
    } | null>;
    onStatusChange?: (status: {
      playing: boolean;
      showFlow: boolean;
      showVolt: boolean;
      showAnn: boolean;
      laplaceActive: boolean;
      switchLabel: string | null;
      switchStateText: string;
    }) => void;
    externalClockEl?: React.RefObject<HTMLSpanElement | null>;
  }
> = ({
  circuit,
  mathRealEnv = {},
  laplaceMode = false,
  height = 280,
  initialAnnotations = true,
  highlightedCompIds,
  paramControl,
  paramVal,
  onParamChange,
  theme,
  showInlineToolbar = false,
  onCircuitChange,
  controlsRef,
  onStatusChange,
  externalClockEl,
}) => {
  const [liveCircuit, setLiveCircuit] = useState<CircuitData>(() => structuredClone(circuit));
  const [showFlow, setShowFlow] = useState(true);
  const [showVolt, setShowVolt] = useState(true);
  const [showAnn, setShowAnn] = useState(initialAnnotations);
  const [playing, setPlaying] = useState(true);

  const [hoveredCompId, setHoveredCompId] = useState<string | null>(null);
  const [mouseWorld, setMouseWorld] = useState<{ x: number; y: number } | null>(null);
  const [mouseClient, setMouseClient] = useState<{ x: number; y: number } | null>(null);
  const [svgScale, setSvgScale] = useState(1);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const localClockRef = useRef<HTMLSpanElement | null>(null);
  const simClock = useMemo(() => new SimClock(), []);

  useEffect(() => {
    setLiveCircuit(structuredClone(circuit));
  }, [circuit]);

  const simResult = useMemo(
    () => simulateCircuitSteadyState(liveCircuit, mathRealEnv),
    [liveCircuit, mathRealEnv]
  );

  const laplaceResult = useMemo(() => {
    if (!laplaceMode || liveCircuit.components.length === 0) return null;
    return solveCircuitLaplace(liveCircuit, mathRealEnv);
  }, [laplaceMode, liveCircuit, mathRealEnv]);

  const laplaceActive = laplaceMode && Boolean(laplaceResult?.ok);

  const activeSegments = useMemo(
    () => buildWireFlowModel(liveCircuit, laplaceActive ? 't_after' : 'dc_ac').segments,
    [liveCircuit, laplaceActive]
  );

  const laplacePreData = useMemo(() => {
    if (!laplaceActive) return null;
    const netBefore = buildNetlist(liveCircuit, 't_before');
    const flowBefore = buildWireFlowModel(liveCircuit, 't_before', netBefore);
    const preSol =
      liveCircuit.laplaceInitMode === 'steady_state'
        ? solveCircuitAtOmega(liveCircuit, { omega: 0, phase: 't_before', netlist: netBefore, env: mathRealEnv })
        : null;
    return { flowBefore, preSol };
  }, [laplaceActive, liveCircuit, mathRealEnv]);

  const voltageColorScale = useMemo(() => {
    let maxV = 1;
    if (simResult.ok) {
      const mult = simResult.mode === 'dc' ? 1 : Math.SQRT2;
      for (const n of simResult.nodes) {
        const mag = computeMultiFreqRms(n.harmonics.map((h) => h.potential)) * mult;
        if (mag > maxV) maxV = mag;
      }
    }
    if (laplaceActive && laplaceResult?.ok) {
      for (const sig of Object.values(laplaceResult.signals)) {
        if (sig.targetKind === 'current') continue;
        for (const sampleT of [0, 0.2, 0.8, 2, 5]) {
          const val = Math.abs(sig.evalTime(sampleT));
          if (Number.isFinite(val) && val < 1e4 && val > maxV) maxV = val;
        }
      }
    }
    return Math.max(1, maxV);
  }, [simResult, laplaceActive, laplaceResult]);

  useEffect(() => {
    simClock.configure({
      omega: simResult.ok ? simResult.omega : 0,
      laplaceMode: laplaceActive,
      laplaceEndTime: 8,
    });
  }, [simClock, simResult.ok, simResult.omega, laplaceActive]);

  useEffect(() => {
    const unsubState = simClock.subscribeState(() => {
      setPlaying(simClock.isPlaying());
    });
    let lastDraw = 0;
    const unsubFrame = simClock.subscribeFrame((snap) => {
      const now = performance.now();
      if (now - lastDraw < 65 && snap.playing) return;
      lastDraw = now;
      const text = formatClock(snap.t, laplaceActive);
      if (localClockRef.current) localClockRef.current.textContent = text;
      if (externalClockEl?.current) externalClockEl.current.textContent = text;
    });
    return () => {
      unsubState();
      unsubFrame();
      simClock.setPlaying(false);
    };
  }, [simClock, laplaceActive, externalClockEl]);

  const viewBox = useMemo(() => {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    for (const comp of liveCircuit.components) {
      minX = Math.min(minX, comp.x - 48);
      maxX = Math.max(maxX, comp.x + 48);
      minY = Math.min(minY, comp.y - 46);
      maxY = Math.max(maxY, comp.y + 46);
    }
    for (const wire of liveCircuit.wires) {
      for (const pt of wire.points) {
        minX = Math.min(minX, pt.x - 16);
        maxX = Math.max(maxX, pt.x + 16);
        minY = Math.min(minY, pt.y - 16);
        maxY = Math.max(maxY, pt.y + 16);
      }
    }
    if (!Number.isFinite(minX)) return '0 0 420 240';
    const padX = 48;
    const padY = 40;
    return `${Math.round(minX - padX)} ${Math.round(minY - padY)} ${Math.round(
      maxX - minX + padX * 2
    )} ${Math.round(maxY - minY + padY * 2)}`;
  }, [liveCircuit]);

  const inductorDotMap = useMemo(() => {
    const m = new Map<string, 0 | 1>();
    for (const cp of liveCircuit.couplings) {
      m.set(cp.l1Id, cp.dot1);
      m.set(cp.l2Id, cp.dot2);
    }
    return m;
  }, [liveCircuit.couplings]);

  const sensedControlMap = useMemo(() => {
    const m = new Map<string, 'voltage' | 'current'>();
    for (const comp of liveCircuit.components) {
      if (!comp.controlRef) continue;
      const target = liveCircuit.components.find(
        (x) => x.id === comp.controlRef || x.label === comp.controlRef
      );
      if (!target) continue;
      if (comp.kind === 'vcvs' || comp.kind === 'vccs') m.set(target.id, 'voltage');
      if (comp.kind === 'ccvs' || comp.kind === 'cccs') m.set(target.id, 'current');
    }
    return m;
  }, [liveCircuit.components]);

  const probeTarget = useMemo(() => {
    if (!mouseWorld || !mouseClient) return null;
    return findCircuitProbeTarget(
      mouseWorld.x,
      mouseWorld.y,
      svgScale,
      liveCircuit,
      simResult,
      activeSegments
    );
  }, [mouseWorld, mouseClient, svgScale, liveCircuit, simResult, activeSegments]);

  const toggleSwitchComp = (compId?: string) => {
    setLiveCircuit((prev) => {
      const next: CircuitData = {
        ...prev,
        components: prev.components.map((c) => {
          if (compId && c.id !== compId) return c;
          if (!compId && c.kind !== 'switch_spst' && c.kind !== 'switch_spdt') return c;
          if (c.kind === 'switch_spst') {
            return { ...c, switchMode: c.switchMode === 'open' ? 'closed' : 'open' };
          }
          if (c.kind === 'switch_spdt') {
            return { ...c, spdtMode: c.spdtMode === 'pos1' ? 'pos2' : 'pos1' };
          }
          return c;
        }),
      };
      onCircuitChange?.(next);
      return next;
    });
  };

  const firstSwitch = liveCircuit.components.find(
    (c) => c.kind === 'switch_spst' || c.kind === 'switch_spdt'
  );
  const switchStateText = firstSwitch
    ? firstSwitch.kind === 'switch_spst'
      ? firstSwitch.switchMode === 'open'
        ? 'otwarty'
        : 'zamknięty'
      : String(firstSwitch.spdtMode ?? 'pos1')
    : '';

  useEffect(() => {
    if (controlsRef) {
      controlsRef.current = {
        togglePlay: () => simClock.toggle(),
        resetClock: () => simClock.reset(),
        toggleFlow: () => setShowFlow((v) => !v),
        toggleVolt: () => setShowVolt((v) => !v),
        toggleAnn: () => setShowAnn((v) => !v),
        toggleSwitch: () => toggleSwitchComp(firstSwitch?.id),
      };
    }
  });

  useEffect(() => {
    onStatusChange?.({
      playing,
      showFlow,
      showVolt,
      showAnn,
      laplaceActive,
      switchLabel: firstSwitch?.label ?? null,
      switchStateText,
    });
  }, [playing, showFlow, showVolt, showAnn, laplaceActive, firstSwitch?.label, switchStateText, onStatusChange]);

  const handleSvgMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg || typeof DOMPoint === 'undefined') return;
    const ctm = svg.getScreenCTM();
    if (!ctm) return;
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
    setSvgScale(Math.max(0.5, Math.abs(ctm.a)));
    setMouseWorld({ x: pt.x, y: pt.y });
    setMouseClient({ x: e.clientX, y: e.clientY });
  };

  const handleSvgMouseLeave = () => {
    setMouseWorld(null);
    setMouseClient(null);
    setHoveredCompId(null);
  };

  return (
    <div className="docs-demo-canvas" style={{ height }}>
      <svg
        ref={svgRef}
        viewBox={viewBox}
        width="100%"
        height="100%"
        style={{ display: 'block' }}
        onMouseMove={handleSvgMouseMove}
        onMouseLeave={handleSvgMouseLeave}
      >
        {liveCircuit.wires.map((wire) => (
          <polyline
            key={wire.id}
            points={wire.points.map((p) => `${p.x},${p.y}`).join(' ')}
            fill="none"
            stroke="var(--ink)"
            strokeWidth={1.75}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}

        {simResult.junctions.map((j, idx) => (
          <circle key={`j_${idx}`} cx={j.x} cy={j.y} r={3.2} fill="var(--ink)" pointerEvents="none" />
        ))}

        {liveCircuit.couplings.map((cp) => {
          const l1 = liveCircuit.components.find((x) => x.id === cp.l1Id);
          const l2 = liveCircuit.components.find((x) => x.id === cp.l2Id);
          if (!l1 || !l2) return null;
          const mx = (l1.x + l2.x) / 2;
          const my = (l1.y + l2.y) / 2 - 26;
          return (
            <g key={cp.id} pointerEvents="none">
              <path
                d={`M ${l1.x} ${l1.y - 16} Q ${mx} ${my} ${l2.x} ${l2.y - 16}`}
                fill="none"
                stroke="var(--teal)"
                strokeWidth={1.3}
                strokeDasharray="4 3"
              />
              <text
                x={mx}
                y={my - 2}
                textAnchor="middle"
                fontSize="10.5"
                fontFamily="var(--font-mono)"
                fill="var(--teal)"
              >
                {showAnn ? `${cp.label} = ${cp.mExpr} H` : cp.label}
              </text>
            </g>
          );
        })}

        {liveCircuit.components.map((comp) => (
          <CircuitSymbol
            key={comp.id}
            comp={comp}
            selected={false}
            hovered={
              hoveredCompId === comp.id ||
              (probeTarget?.kind === 'component' && probeTarget.comp.id === comp.id)
            }
            highlightedMesh={highlightedCompIds?.has(comp.id)}
            showAnnotations={showAnn}
            branchResult={simResult.branches[comp.id]}
            simMode={simResult.mode}
            hasDot={inductorDotMap.get(comp.id) ?? null}
            isSensedControl={sensedControlMap.get(comp.id) ?? null}
            onMouseEnter={() => setHoveredCompId(comp.id)}
            onMouseLeave={() => setHoveredCompId(null)}
            onToggleSwitch={() => toggleSwitchComp(comp.id)}
          />
        ))}

        <SimulationOverlay
          circuit={liveCircuit}
          simResult={simResult}
          laplaceResult={laplaceResult}
          laplaceActive={laplaceActive}
          simClock={simClock}
          mathRealEnv={mathRealEnv}
          showCurrentFlow={showFlow}
          showVoltageColor={showVolt}
          theme={theme}
          activeSegments={activeSegments}
          laplacePreData={laplacePreData}
          vScaleOverride={voltageColorScale}
        />

        {probeTarget && (probeTarget.kind === 'wire' || probeTarget.kind === 'junction') && (
          <g pointerEvents="none">
            <circle
              cx={probeTarget.pointWorld.x}
              cy={probeTarget.pointWorld.y}
              r={7}
              fill="var(--accent-soft)"
              stroke="var(--accent)"
              strokeWidth={1.5}
            />
            <circle
              cx={probeTarget.pointWorld.x}
              cy={probeTarget.pointWorld.y}
              r={2.5}
              fill="var(--accent)"
            />
          </g>
        )}
      </svg>

      {showInlineToolbar && (
        <div
          style={{
            position: 'absolute',
            right: 8,
            bottom: 8,
            display: 'flex',
            alignItems: 'center',
            gap: 3,
            padding: '3px 5px',
            borderRadius: 6,
            background: 'var(--bg-surface)',
            boxShadow: 'var(--shadow-float)',
          }}
        >
          <button
            type="button"
            className={`docs-demo-btn ${playing ? 'active' : ''}`}
            style={{ height: 22, padding: '0 6px' }}
            onClick={() => simClock.toggle()}
            title={playing ? 'Pauza' : 'Odtwórz'}
          >
            {playing ? <Pause size={11} /> : <Play size={11} />}
          </button>
          <button
            type="button"
            className="docs-demo-btn"
            style={{ height: 22, padding: '0 6px' }}
            onClick={() => simClock.reset()}
            title="Resetuj czas"
          >
            <RotateCcw size={11} />
          </button>
          <span
            ref={localClockRef}
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: 10.5,
              color: 'var(--ink-muted)',
              padding: '0 4px',
            }}
          >
            t = 0.00 s
          </span>
        </div>
      )}

      {paramControl && paramVal !== undefined && onParamChange && (
        <div
          style={{
            position: 'absolute',
            left: 10,
            bottom: 10,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '5px 10px',
            borderRadius: 6,
            background: 'var(--bg-surface)',
            boxShadow: 'var(--shadow-float)',
            fontFamily: 'var(--font-mono)',
            fontSize: 11.5,
          }}
        >
          <span style={{ color: 'var(--ink-muted)' }}>{paramControl.label}:</span>
          <input
            type="range"
            className="minimal-slider"
            style={{ width: 100 }}
            min={paramControl.min}
            max={paramControl.max}
            step={paramControl.step}
            value={paramVal}
            onChange={(e) => onParamChange(parseFloat(e.target.value))}
          />
          <span style={{ minWidth: 48, textAlign: 'right', color: 'var(--accent)', fontWeight: 500 }}>
            {paramVal} {paramControl.unit ?? ''}
          </span>
        </div>
      )}

      {probeTarget && mouseClient && (
        <CircuitProbeTooltip
          target={probeTarget}
          clientPos={mouseClient}
          circuit={liveCircuit}
          simResult={simResult}
          laplaceResult={laplaceResult}
          laplaceActive={laplaceActive}
          laplacePreData={laplacePreData}
          simClock={simClock}
          vScale={voltageColorScale}
          theme={theme}
          inspectorOpen={false}
        />
      )}
    </div>
  );
};

interface LiveCircuitDemoProps {
  title: string;
  badge?: string;
  circuit: CircuitData;
  initialMathEnv?: RealEnv;
  laplaceMode?: boolean;
  height?: number;
  initialAnnotations?: boolean;
  highlightedCompIds?: Set<string>;
  showSwitchButton?: boolean;
  paramControl?: ParamControlConfig;
  onOpenInApp?: () => void;
  openInAppLabel?: string;
  theme: 'light' | 'dark';
  footerHint?: string;
}

export const LiveCircuitDemo: React.FC<LiveCircuitDemoProps> = ({
  title,
  badge,
  circuit,
  initialMathEnv = {},
  laplaceMode = false,
  height = 280,
  initialAnnotations = true,
  highlightedCompIds,
  showSwitchButton = false,
  paramControl,
  onOpenInApp,
  openInAppLabel,
  theme,
  footerHint,
}) => {
  const [paramVal, setParamVal] = useState<number>(paramControl?.initial ?? 0);
  const [status, setStatus] = useState({
    playing: true,
    showFlow: true,
    showVolt: true,
    showAnn: initialAnnotations,
    laplaceActive: laplaceMode,
    switchLabel: null as string | null,
    switchStateText: '',
  });
  const controlsRef = useRef<{
    togglePlay: () => void;
    resetClock: () => void;
    toggleFlow: () => void;
    toggleVolt: () => void;
    toggleAnn: () => void;
    toggleSwitch: () => void;
  } | null>(null);
  const clockRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    if (paramControl) setParamVal(paramControl.initial);
  }, [paramControl?.name, paramControl?.initial]);

  const mathRealEnv = useMemo<RealEnv>(() => {
    if (!paramControl) return initialMathEnv;
    return { ...initialMathEnv, [paramControl.name]: paramVal };
  }, [initialMathEnv, paramControl, paramVal]);

  const toolbar = (
    <>
      {showSwitchButton && status.switchLabel && (
        <button
          type="button"
          className="docs-demo-btn active"
          onClick={() => controlsRef.current?.toggleSwitch()}
          title="Przełącz stan klucza na schemacie"
        >
          <ToggleLeft size={13} />
          <span>
            Przełącz {status.switchLabel} ({status.switchStateText})
          </span>
        </button>
      )}
      <button
        type="button"
        className={`docs-demo-btn ${status.playing ? 'active' : ''}`}
        onClick={() => controlsRef.current?.togglePlay()}
        title={status.playing ? 'Pauza' : 'Odtwórz'}
      >
        {status.playing ? <Pause size={12} /> : <Play size={12} />}
      </button>
      <button
        type="button"
        className="docs-demo-btn"
        onClick={() => controlsRef.current?.resetClock()}
        title="Resetuj czas"
      >
        <RotateCcw size={12} />
      </button>
      <span
        ref={clockRef}
        style={{
          fontFamily: 'var(--font-mono)',
          fontSize: 11,
          color: 'var(--ink-muted)',
          padding: '0 4px',
          minWidth: status.laplaceActive ? 92 : 58,
          textAlign: 'center',
        }}
      >
        t = 0.00 s
      </span>
      <button
        type="button"
        className={`docs-demo-btn ${status.showFlow ? 'active' : ''}`}
        onClick={() => controlsRef.current?.toggleFlow()}
        title="Pokaż przepływ prądu"
      >
        <Waves size={12} />
        <span>Prąd</span>
      </button>
      <button
        type="button"
        className={`docs-demo-btn ${status.showVolt ? 'active' : ''}`}
        onClick={() => controlsRef.current?.toggleVolt()}
        title="Kolorowanie potencjałów"
      >
        <Palette size={12} />
        <span>Potencjał</span>
      </button>
      <button
        type="button"
        className={`docs-demo-btn ${status.showAnn ? 'active' : ''}`}
        onClick={() => controlsRef.current?.toggleAnn()}
        title="Etykiety wartości i prądów"
      >
        {status.showAnn ? <Eye size={12} /> : <EyeOff size={12} />}
      </button>
    </>
  );

  return (
    <DemoFrame
      title={title}
      badge={badge}
      toolbar={toolbar}
      onOpenInApp={onOpenInApp}
      openInAppLabel={openInAppLabel}
      footerHint={footerHint}
    >
      <LiveCircuitStage
        circuit={circuit}
        mathRealEnv={mathRealEnv}
        laplaceMode={laplaceMode}
        height={height}
        initialAnnotations={initialAnnotations}
        highlightedCompIds={highlightedCompIds}
        paramControl={paramControl}
        paramVal={paramVal}
        onParamChange={setParamVal}
        theme={theme}
        controlsRef={controlsRef}
        onStatusChange={setStatus}
        externalClockEl={clockRef}
      />
    </DemoFrame>
  );
};
