import React, { useMemo, useState, useEffect, useRef } from 'react';
import { Settings2, Trash2, Plus, X } from 'lucide-react';
import type { PlotBlock, PlotKind } from '../../types/canvas';
import type { CircuitData } from '../../types/circuit';
import type { CircuitSimResult, LaplaceCircuitResult } from '../../types/analysis';
import type { SimClock } from '../../engine/simClock';
import {
  evalAst,
  type EvalValue,
  type WorksheetEvalResult,
} from '../../engine/math/evaluator';
import { parseMath } from '../../engine/math/ast';
import { symEvalAtComplex, symToUnivariateFloat } from '../../engine/math/symbolic';
import { factorDenominatorRoots, fpDeg, fpTrim } from '../../engine/polyExact';
import { solveCircuitAtOmega } from '../../engine/circuit/mna';
import { type Complex, C_ZERO, cAbs, cArgDeg, fmtNumPlain as fmtNum } from '../../engine/complex';

interface PlotBlockViewProps {
  plot: PlotBlock;
  selected: boolean;
  circuit: CircuitData;
  simResult: CircuitSimResult;
  laplaceResult: LaplaceCircuitResult | null;
  worksheetResult: WorksheetEvalResult;
  simClock: SimClock;
  onSelect: (e: React.PointerEvent) => void;
  onUpdate: (patch: Partial<PlotBlock>, transient?: boolean) => void;
  onDelete: () => void;
  onDragStart: (e: React.PointerEvent) => void;
}

const TRACE_COLORS = ['#1d4ed8', '#b91c1c', '#0f766e', '#b45309', '#6d28d9'];

function resolveTimeFunction(
  expr: string,
  simResult: CircuitSimResult,
  laplaceResult: LaplaceCircuitResult | null,
  worksheetResult: WorksheetEvalResult
): {
  evalFn: (t: number) => number;
  steadyFn?: (t: number) => number;
  transientFn?: (t: number) => number;
} | null {
  const s = expr.trim();
  if (!s) return null;

  // 1. Laplace probes: laplace_U(C), laplace_I(L), laplace_V(A)
  const lapMatch = s.match(/^laplace_([UIV])\s*\(\s*([^)]+)\s*\)$/i);
  if (lapMatch && laplaceResult?.ok) {
    const key = `${lapMatch[1].toUpperCase()}:${lapMatch[2].trim()}`;
    const sig = laplaceResult.signals[key];
    if (sig) {
      return { evalFn: sig.evalTime, steadyFn: sig.evalSteady, transientFn: sig.evalTransient };
    }
  }

  // 2. Steady-state circuit probes: u(C), i(L), V(A), p(R2)
  const probeMatch = s.match(/^([uivpUIVP])\s*\(\s*([^)]+)\s*\)$/);
  if (probeMatch) {
    const kind = probeMatch[1].toLowerCase();
    const label = probeMatch[2].trim();
    if (kind === 'v') {
      const node = simResult.nodes.find((n) => n.name === label);
      if (node) return { evalFn: node.evalPotential };
    } else {
      const br = Object.values(simResult.branches).find((b) => b.label === label);
      if (br) {
        if (kind === 'u') return { evalFn: br.evalVoltage };
        if (kind === 'i') return { evalFn: br.evalCurrent };
        if (kind === 'p') return { evalFn: (t) => br.evalVoltage(t) * br.evalCurrent(t) };
      }
    }
  }

  // 3. Named function or ilaplace result in worksheet: e.g. "f4a" or "f4a(t)"
  const bareName = s.replace(/\(\s*t\s*\)$/, '').trim();
  const envEntry = worksheetResult.env[bareName];
  if (envEntry?.kind === 'laplace' && envEntry.invResult) {
    return {
      evalFn: envEntry.invResult.evalTime,
      steadyFn: envEntry.invResult.evalSteady,
      transientFn: envEntry.invResult.evalTransient,
    };
  }
  if (envEntry?.kind === 'func' && envEntry.evalFn) {
    return { evalFn: envEntry.evalFn };
  }

  // 4. Arbitrary math expression in t!
  try {
    const ast = parseMath(s);
    const baseEnv: Record<string, EvalValue> = { ...worksheetResult.env };
    return {
      evalFn: (t: number) => {
        try {
          const val = evalAst(ast, {
            ...baseEnv,
            t: { kind: 'scalar', val: { re: t, im: 0 }, dim: { v: 0, a: 0, s: 0 } },
          });
          return val.kind === 'scalar' ? val.val.re : NaN;
        } catch {
          return NaN;
        }
      },
    };
  } catch {
    return null;
  }
}

function resolvePhasor(
  expr: string,
  simResult: CircuitSimResult,
  worksheetResult: WorksheetEvalResult
): Complex | null {
  const s = expr.trim();
  if (!s) return null;

  const probeMatch = s.match(/^([uivUIV])\s*\(\s*([^)]+)\s*\)$/);
  if (probeMatch) {
    const kind = probeMatch[1].toLowerCase();
    const label = probeMatch[2].trim();
    if (kind === 'v') {
      const node = simResult.nodes.find((n) => n.name === label);
      if (node) return node.potential;
    } else {
      const br = Object.values(simResult.branches).find((b) => b.label === label);
      if (br) return kind === 'u' ? br.voltage : br.current;
    }
  }

  try {
    const ast = parseMath(s);
    const val = evalAst(ast, worksheetResult.env);
    if (val.kind === 'scalar') return val.val;
  } catch {
    // fallback
  }
  return null;
}

export const PlotBlockView: React.FC<PlotBlockViewProps> = React.memo(
  ({
    plot,
    selected,
    circuit,
    simResult,
    laplaceResult,
    worksheetResult,
    simClock,
    onSelect,
    onUpdate,
    onDelete,
    onDragStart,
  }) => {
    const [configOpen, setConfigOpen] = useState(false);
    const [hoverX, setHoverX] = useState<number | null>(null);
    const playheadLineRef = useRef<SVGLineElement | null>(null);
    const playheadDotRefs = useRef<Array<SVGCircleElement | null>>([]);
    const phasorRotGroupRef = useRef<SVGGElement | null>(null);

    const padL = 42;
    const padR = 14;
    const padT = 10;
    const padB = 24;
    const headerH = 28;
    const svgW = plot.width;
    const svgH = Math.max(120, plot.height - headerH);
    const plotW = Math.max(40, svgW - padL - padR);
    const plotH = Math.max(40, svgH - padT - padB);

    /* ---------- TIME PLOT DATA ---------- */
    const timeData = useMemo(() => {
      if (plot.kind !== 'time') return null;
      const samples = 220;
      const xMin = plot.xMin;
      const xMax = Math.max(plot.xMin + 1e-4, plot.xMax);
      let yMin = Infinity;
      let yMax = -Infinity;

      const traces = plot.series.map((ser) => {
        const resolved = resolveTimeFunction(ser.expr, simResult, laplaceResult, worksheetResult);
        const pts: Array<{ x: number; y: number }> = [];
        const steadyPts: Array<{ x: number; y: number }> = [];
        const transPts: Array<{ x: number; y: number }> = [];

        if (resolved) {
          for (let i = 0; i <= samples; i++) {
            const x = xMin + (i / samples) * (xMax - xMin);
            const y = resolved.evalFn(x);
            if (Number.isFinite(y) && Math.abs(y) < 1e6) {
              pts.push({ x, y });
              if (y < yMin) yMin = y;
              if (y > yMax) yMax = y;
            }
            if (plot.showDecomposition && resolved.steadyFn && resolved.transientFn) {
              const ys = resolved.steadyFn(x);
              const yt = resolved.transientFn(x);
              if (Number.isFinite(ys) && Math.abs(ys) < 1e6) steadyPts.push({ x, y: ys });
              if (Number.isFinite(yt) && Math.abs(yt) < 1e6) transPts.push({ x, y: yt });
            }
          }
        }
        return { ser, pts, steadyPts, transPts, resolved };
      });

      if (!Number.isFinite(yMin) || !Number.isFinite(yMax)) {
        yMin = -1;
        yMax = 1;
      }
      if (Math.abs(yMax - yMin) < 1e-6) {
        yMin -= 1;
        yMax += 1;
      }
      const margin = (yMax - yMin) * 0.1;
      return { xMin, xMax, yMin: yMin - margin, yMax: yMax + margin, traces };
    }, [plot, simResult, laplaceResult, worksheetResult]);

    /* ---------- PHASOR DIAGRAM DATA ---------- */
    const phasorData = useMemo(() => {
      if (plot.kind !== 'phasor') return null;
      const items = plot.series
        .map((ser) => ({
          ser,
          z: resolvePhasor(ser.expr, simResult, worksheetResult) ?? C_ZERO,
        }));
      const maxR = Math.max(1e-3, ...items.map((it) => cAbs(it.z))) * 1.18;
      return { items, maxR };
    }, [plot, simResult, worksheetResult]);

    /* ---------- BODE / FREQUENCY SWEEP DATA ---------- */
    const bodeData = useMemo(() => {
      if (plot.kind !== 'bode') return null;
      const wMin = Math.max(0.01, plot.xMin);
      const wMax = Math.max(wMin * 1.5, plot.xMax);
      const steps = 85;
      const targetExpr = plot.series[0]?.expr?.trim() ?? '';
      const probeMatch = targetExpr.match(/^([uivzUIVZ])\s*\(\s*([^)]+)\s*\)$/);

      const magPts: Array<{ w: number; val: number; phase: number }> = [];
      let peakW = wMin;
      let peakVal = -Infinity;

      for (let i = 0; i <= steps; i++) {
        const frac = i / steps;
        const w = plot.logX
          ? wMin * Math.pow(wMax / wMin, frac)
          : wMin + frac * (wMax - wMin);

        let zVal: Complex = C_ZERO;
        if (probeMatch && circuit.components.length > 0) {
          const kind = probeMatch[1].toLowerCase();
          const label = probeMatch[2].trim();
          const comp = circuit.components.find((c) => c.label === label);
          const sol = solveCircuitAtOmega(circuit, { omega: w, phase: 'dc_ac', env: worksheetResult.realEnv });
          if (sol.ok) {
            if (kind === 'v') {
              const nd = sol.netlist.nodes.find((n) => n.name === label);
              if (nd) zVal = sol.nodePotentials[nd.id];
            } else if (comp) {
              if (kind === 'u') zVal = sol.branchVoltages[comp.id] ?? C_ZERO;
              if (kind === 'i') zVal = sol.branchCurrents[comp.id] ?? C_ZERO;
              if (kind === 'z') zVal = sol.branchImpedances[comp.id] ?? C_ZERO;
            }
          }
        } else if (targetExpr) {
          try {
            const ast = parseMath(targetExpr);
            const ev = evalAst(ast, {
              ...worksheetResult.env,
              w: { kind: 'scalar', val: { re: w, im: 0 }, dim: { v: 0, a: 0, s: 0 } },
              omega: { kind: 'scalar', val: { re: w, im: 0 }, dim: { v: 0, a: 0, s: 0 } },
            });
            if (ev.kind === 'scalar') {
              zVal = ev.val;
            } else if (ev.kind === 'symbolic') {
              zVal = symEvalAtComplex(ev.rat, 's', { re: 0, im: w }) ?? C_ZERO;
            }
          } catch {
            // ignore
          }
        }

        const mag = cAbs(zVal);
        const ph = cArgDeg(zVal);
        if (Number.isFinite(mag)) {
          magPts.push({ w, val: mag, phase: ph });
          if (mag > peakVal) {
            peakVal = mag;
            peakW = w;
          }
        }
      }

      const maxMag = Math.max(1e-4, ...magPts.map((p) => p.val)) * 1.12;
      return { wMin, wMax, maxMag, magPts, peakW, peakVal };
    }, [plot, circuit, worksheetResult]);

    /* ---------- POLE-ZERO MAP DATA ---------- */
    const pzData = useMemo(() => {
      if (plot.kind !== 'polezero') return null;
      const targetExpr = plot.series[0]?.expr?.trim() ?? '';
      let poles: Array<{ re: number; im: number; multiplicity: number }> = [];
      let zeros: Array<{ re: number; im: number; multiplicity: number }> = [];

      const groupsToPoints = (poly: number[]) => {
        const trimmed = fpTrim(poly);
        if (fpDeg(trimmed) < 1) return [];
        const pts: Array<{ re: number; im: number; multiplicity: number }> = [];
        for (const g of factorDenominatorRoots(trimmed)) {
          if (!g.isComplex) {
            pts.push({ re: g.alpha, im: 0, multiplicity: g.multiplicity });
          } else {
            pts.push({ re: g.alpha, im: g.beta, multiplicity: g.multiplicity });
            pts.push({ re: g.alpha, im: -g.beta, multiplicity: g.multiplicity });
          }
        }
        return pts;
      };

      const lapMatch = targetExpr.match(/^laplace_([UIV])\s*\(\s*([^)]+)\s*\)$/i);
      if (lapMatch && laplaceResult?.ok) {
        const key = `${lapMatch[1].toUpperCase()}:${lapMatch[2].trim()}`;
        const sig = laplaceResult.signals[key];
        if (sig) {
          poles = sig.poles;
          zeros = sig.zeros;
        }
      } else if (targetExpr) {
        // Support symbolic s-domain rational expressions directly (e.g. H_s, U_L_s, (s+1)/(s^2+2*s+5))!
        let resolvedSym = false;
        try {
          const ast = parseMath(targetExpr);
          const ev = evalAst(ast, worksheetResult.env, undefined, true);
          if (ev.kind === 'symbolic') {
            const uni = symToUnivariateFloat(ev.rat, 's');
            if (uni) {
              poles = groupsToPoints(uni.den);
              zeros = groupsToPoints(uni.num);
              resolvedSym = true;
            }
          }
        } catch {
          // ignore
        }
        if (!resolvedSym && laplaceResult?.ok && laplaceResult.availableKeys.length > 0) {
          const first = laplaceResult.signals[laplaceResult.availableKeys[0].key];
          if (first) {
            poles = first.poles;
            zeros = first.zeros;
          }
        }
      } else if (laplaceResult?.ok && laplaceResult.availableKeys.length > 0) {
        const first = laplaceResult.signals[laplaceResult.availableKeys[0].key];
        if (first) {
          poles = first.poles;
          zeros = first.zeros;
        }
      }

      const all = [...poles, ...zeros];
      const maxExtent = Math.max(
        1.5,
        ...all.map((p) => Math.max(Math.abs(p.re), Math.abs(p.im)))
      ) * 1.3;
      return { poles, zeros, maxExtent };
    }, [plot, laplaceResult, worksheetResult.env]);

    const toPath = (
      pts: Array<{ x: number; y: number }>,
      xMin: number,
      xMax: number,
      yMin: number,
      yMax: number
    ) => {
      if (pts.length < 2) return '';
      return pts
        .map((p, i) => {
          const sx = padL + ((p.x - xMin) / (xMax - xMin)) * plotW;
          const sy = padT + (1 - (p.y - yMin) / (yMax - yMin)) * plotH;
          return `${i === 0 ? 'M' : 'L'}${sx.toFixed(1)},${sy.toFixed(1)}`;
        })
        .join(' ');
    };

    // Synchronized 60 FPS playhead on time plots & rotating phasors on phasor plots!
    useEffect(() => {
      if (configOpen) return;
      if (plot.kind !== 'time' && plot.kind !== 'phasor') return;

      return simClock.subscribeFrame((snap) => {
        if (plot.kind === 'time' && timeData) {
          const { xMin, xMax, yMin, yMax, traces } = timeData;
          const span = xMax - xMin;
          if (span <= 0) return;

          // Wrap AC periodic time cleanly inside [xMin, xMax]; clamp Laplace time cleanly
          const isLaplacePlot = plot.series.some((s) => s.expr.includes('laplace_'));
          const tPlot = isLaplacePlot
            ? snap.t
            : xMin + (((snap.t - xMin) % span) + span) % span;

          const inRange = tPlot >= xMin && tPlot <= xMax;
          const px = padL + ((tPlot - xMin) / span) * plotW;

          if (playheadLineRef.current) {
            if (inRange) {
              playheadLineRef.current.setAttribute('x1', px.toFixed(1));
              playheadLineRef.current.setAttribute('x2', px.toFixed(1));
              playheadLineRef.current.setAttribute('opacity', '0.55');
            } else {
              playheadLineRef.current.setAttribute('opacity', '0');
            }
          }

          for (let i = 0; i < traces.length; i++) {
            const dot = playheadDotRefs.current[i];
            if (!dot) continue;
            if (!inRange || !traces[i].resolved) {
              dot.setAttribute('opacity', '0');
              continue;
            }
            const yv = traces[i].resolved!.evalFn(tPlot);
            if (!Number.isFinite(yv)) {
              dot.setAttribute('opacity', '0');
              continue;
            }
            const py = padT + (1 - (yv - yMin) / (yMax - yMin)) * plotH;
            dot.setAttribute('cx', px.toFixed(1));
            dot.setAttribute('cy', py.toFixed(1));
            dot.setAttribute('opacity', '1');
          }
        } else if (plot.kind === 'phasor' && phasorRotGroupRef.current) {
          // Rotate phasors smoothly CCW by omega*t in AC mode!
          const w = simResult.omega > 0 ? simResult.omega : 0;
          const deg = w > 0 ? -((w * snap.t * 180) / Math.PI) % 360 : 0;
          const cx = svgW / 2;
          const cy = svgH / 2;
          phasorRotGroupRef.current.setAttribute('transform', `rotate(${deg.toFixed(2)} ${cx} ${cy})`);
        }
      });
    }, [simClock, configOpen, plot.kind, plot.series, timeData, simResult.omega, padL, padT, plotW, plotH, svgW, svgH]);

    const handleResizePointerDown = (e: React.PointerEvent) => {
      e.stopPropagation();
      const startX = e.clientX;
      const startY = e.clientY;
      const startW = plot.width;
      const startH = plot.height;
      const onMove = (ev: PointerEvent) => {
        onUpdate(
          {
            width: Math.max(240, Math.round(startW + (ev.clientX - startX))),
            height: Math.max(170, Math.round(startH + (ev.clientY - startY))),
          },
          true
        );
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    };

    return (
      <div
        className={`plot-block ${selected ? 'selected' : ''}`}
        style={{ left: plot.x, top: plot.y, width: plot.width, height: plot.height }}
        onPointerDown={(e) => {
          e.stopPropagation();
          onSelect(e);
        }}
      >
        {/* Minimal Title / Drag Header */}
        <div
          style={{
            height: headerH,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '0 8px 0 10px',
            borderBottom: '1px solid var(--border)',
            cursor: 'move',
            background: 'var(--bg-subtle)',
          }}
          onPointerDown={(e) => {
            onSelect(e);
            onDragStart(e);
          }}
        >
          <span
            style={{
              fontSize: 11.5,
              fontWeight: 500,
              color: 'var(--ink)',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {plot.title}
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 2 }} onPointerDown={(e) => e.stopPropagation()}>
            <button
              type="button"
              title="Ustawienia wykresu"
              onClick={() => setConfigOpen((v) => !v)}
              style={{
                width: 22,
                height: 22,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: configOpen ? 'var(--accent)' : 'var(--ink-muted)',
              }}
            >
              <Settings2 size={13} />
            </button>
            <button
              type="button"
              title="Usuń wykres"
              onClick={onDelete}
              style={{
                width: 22,
                height: 22,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--ink-muted)',
              }}
            >
              <Trash2 size={13} />
            </button>
          </div>
        </div>

        {/* Inline Config Overlay */}
        {configOpen ? (
          <div
            style={{ flex: 1, overflowY: 'auto', padding: 10, display: 'flex', flexDirection: 'column', gap: 8 }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
              <div>
                <label className="field-label">Tytuł wykresu</label>
                <input
                  className="field-input"
                  value={plot.title}
                  onChange={(e) => onUpdate({ title: e.target.value })}
                />
              </div>
              <div>
                <label className="field-label">Typ wykresu</label>
                <select
                  className="field-select"
                  value={plot.kind}
                  onChange={(e) => onUpdate({ kind: e.target.value as PlotKind })}
                >
                  <option value="time">Przebieg w czasie u(t), i(t)</option>
                  <option value="phasor">Wykres wskazowy (AC)</option>
                  <option value="bode">Rezonans / Bode |H(jω)|</option>
                  <option value="polezero">Zera i bieguny (Laplace s)</option>
                </select>
              </div>
            </div>

            {(plot.kind === 'time' || plot.kind === 'bode') && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: 6, alignItems: 'end' }}>
                <div>
                  <label className="field-label">{plot.kind === 'bode' ? 'ω min [rad/s]' : 't min [s]'}</label>
                  <input
                    className="field-input"
                    type="number"
                    step="any"
                    value={plot.xMin}
                    onChange={(e) => onUpdate({ xMin: parseFloat(e.target.value) || 0 })}
                  />
                </div>
                <div>
                  <label className="field-label">{plot.kind === 'bode' ? 'ω max [rad/s]' : 't max [s]'}</label>
                  <input
                    className="field-input"
                    type="number"
                    step="any"
                    value={plot.xMax}
                    onChange={(e) => onUpdate({ xMax: parseFloat(e.target.value) || 10 })}
                  />
                </div>
                {plot.kind === 'bode' && (
                  <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, height: 28 }}>
                    <input
                      type="checkbox"
                      checked={!!plot.logX}
                      onChange={(e) => onUpdate({ logX: e.target.checked })}
                    />
                    log ω
                  </label>
                )}
              </div>
            )}

            {plot.kind === 'time' && (
              <label style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: 'var(--ink-muted)', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={!!plot.showDecomposition}
                  onChange={(e) => onUpdate({ showDecomposition: e.target.checked })}
                />
                Pokaż rozkład na składową ustaloną i przejściową (dla Laplace’a)
              </label>
            )}

            {/* 1-click quick-add signal picker from current circuit & worksheet */}
            {(() => {
              const suggestions: Array<{ expr: string; label: string }> = [];
              const passives = circuit.components.filter((cp) =>
                ['resistor', 'inductor', 'capacitor', 'voltage_source', 'current_source'].includes(cp.kind)
              );
              if (plot.kind === 'time') {
                if (laplaceResult?.ok) {
                  for (const k of laplaceResult.availableKeys.slice(0, 6)) {
                    const [pref, tgt] = k.key.split(':');
                    suggestions.push({
                      expr: `laplace_${pref}(${tgt})`,
                      label: `${pref.toLowerCase()}_${tgt}(t) [Laplace]`,
                    });
                  }
                }
                for (const cp of passives.slice(0, 4)) {
                  suggestions.push({ expr: `u(${cp.label})`, label: `u(${cp.label})` });
                  suggestions.push({ expr: `i(${cp.label})`, label: `i(${cp.label})` });
                }
                for (const [name, entry] of Object.entries(worksheetResult.env)) {
                  if (entry.kind === 'func' || entry.kind === 'laplace') {
                    suggestions.push({ expr: `${name}(t)`, label: `${name}(t)` });
                  }
                }
              } else if (plot.kind === 'phasor') {
                for (const cp of passives.slice(0, 5)) {
                  suggestions.push({ expr: `U(${cp.label})`, label: `U(${cp.label})` });
                  suggestions.push({ expr: `I(${cp.label})`, label: `I(${cp.label})` });
                }
              } else if (plot.kind === 'bode') {
                for (const [name, entry] of Object.entries(worksheetResult.env)) {
                  if (entry.kind === 'symbolic' && symToUnivariateFloat(entry.rat, 's')) {
                    suggestions.push({ expr: name, label: `|${name}(jω)|` });
                  }
                }
                for (const cp of passives.slice(0, 5)) {
                  suggestions.push({ expr: `U(${cp.label})`, label: `|U(${cp.label})|` });
                  suggestions.push({ expr: `I(${cp.label})`, label: `|I(${cp.label})|` });
                }
              } else if (plot.kind === 'polezero') {
                for (const [name, entry] of Object.entries(worksheetResult.env)) {
                  if (entry.kind === 'symbolic' && symToUnivariateFloat(entry.rat, 's')) {
                    suggestions.push({ expr: name, label: `${name}(s)` });
                  }
                }
                if (laplaceResult?.ok) {
                  for (const k of laplaceResult.availableKeys.slice(0, 6)) {
                    const [pref, tgt] = k.key.split(':');
                    suggestions.push({ expr: `laplace_${pref}(${tgt})`, label: `${pref}(${tgt})` });
                  }
                }
              }

              const unique = suggestions.filter(
                (s, i, arr) => arr.findIndex((x) => x.expr === s.expr) === i
              );
              if (unique.length === 0) return null;

              return (
                <div>
                  <span className="field-label">Kliknij, aby dodać wielkość ze schematu:</span>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3 }}>
                    {unique.slice(0, 10).map((sg) => {
                      const already = plot.series.some((ser) => ser.expr.trim() === sg.expr);
                      return (
                        <button
                          key={sg.expr}
                          type="button"
                          className={`mini-chip-btn ${already ? 'accent' : ''}`}
                          onClick={() => {
                            if (already) {
                              onUpdate({ series: plot.series.filter((ser) => ser.expr.trim() !== sg.expr) });
                            } else {
                              const nextSeries =
                                plot.kind === 'bode' || plot.kind === 'polezero'
                                  ? [{ id: `s_${Date.now()}`, expr: sg.expr, label: sg.label, color: TRACE_COLORS[0] }]
                                  : [
                                      ...plot.series,
                                      {
                                        id: `s_${Date.now()}`,
                                        expr: sg.expr,
                                        label: sg.label,
                                        color: TRACE_COLORS[plot.series.length % TRACE_COLORS.length],
                                      },
                                    ];
                              onUpdate({ series: nextSeries });
                            }
                          }}
                        >
                          {already ? '✓ ' : '+ '}
                          {sg.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                <span className="field-label" style={{ marginBottom: 0 }}>
                  Rysowane krzywe (możesz też wpisać wzór w t)
                </span>
                <button
                  type="button"
                  className="text-btn"
                  style={{ height: 22, padding: '0 6px', fontSize: 11 }}
                  onClick={() =>
                    onUpdate({
                      series: [
                        ...plot.series,
                        {
                          id: `s_${Date.now()}`,
                          expr: '',
                          label: '',
                          color: TRACE_COLORS[plot.series.length % TRACE_COLORS.length],
                        },
                      ],
                    })
                  }
                >
                  <Plus size={12} /> Własny wzór
                </button>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {plot.series.map((s, idx) => (
                  <div key={s.id} style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                    <span
                      style={{
                        width: 10,
                        height: 10,
                        borderRadius: 2,
                        background: s.color,
                        flexShrink: 0,
                      }}
                    />
                    <input
                      className="field-input"
                      placeholder="np. u(C), i(L), laplace_U(C), sin(2*t)"
                      value={s.expr}
                      onChange={(e) => {
                        const val = e.target.value;
                        const next = plot.series.map((it, i) =>
                          i === idx
                            ? {
                                ...it,
                                expr: val,
                                label: !it.label || it.label === it.expr ? val : it.label,
                              }
                            : it
                        );
                        onUpdate({ series: next });
                      }}
                    />
                    <button
                      type="button"
                      title="Usuń krzywą"
                      onClick={() => onUpdate({ series: plot.series.filter((_, i) => i !== idx) })}
                      style={{ color: 'var(--ink-muted)', padding: 2 }}
                    >
                      <X size={12} />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 2 }}>
              <button
                type="button"
                className="text-btn active"
                style={{ height: 26, fontSize: 11.5 }}
                onClick={() => setConfigOpen(false)}
              >
                Gotowe — pokaż wykres
              </button>
            </div>
          </div>
        ) : (
          /* ---------- SVG PLOT RENDERER ---------- */
          <div style={{ position: 'relative', flex: 1 }}>
            <svg
              width={svgW}
              height={svgH}
              style={{ display: 'block', cursor: plot.kind === 'time' ? 'crosshair' : 'default' }}
              onClick={(e) => {
                if (plot.kind !== 'time' || !timeData) return;
                const rect = e.currentTarget.getBoundingClientRect();
                const lx = e.clientX - rect.left;
                if (lx >= padL && lx <= padL + plotW) {
                  const frac = (lx - padL) / plotW;
                  simClock.setTime(timeData.xMin + frac * (timeData.xMax - timeData.xMin));
                }
              }}
              onMouseMove={(e) => {
                if (plot.kind !== 'time' && plot.kind !== 'bode') return;
                const rect = e.currentTarget.getBoundingClientRect();
                const lx = e.clientX - rect.left;
                if (lx >= padL && lx <= padL + plotW) setHoverX((lx - padL) / plotW);
                else setHoverX(null);
              }}
              onMouseLeave={() => setHoverX(null)}
            >
              {/* TIME PLOT */}
              {plot.kind === 'time' && timeData && (() => {
                const { xMin, xMax, yMin, yMax, traces } = timeData;
                const yZero = padT + (1 - (0 - yMin) / (yMax - yMin)) * plotH;
                const showZeroLine = yMin <= 0 && yMax >= 0;
                const curT = hoverX !== null ? xMin + hoverX * (xMax - xMin) : null;

                return (
                  <g>
                    {/* Subtle horizontal grid */}
                    {[0, 0.25, 0.5, 0.75, 1].map((f) => {
                      const gy = padT + f * plotH;
                      const val = yMax - f * (yMax - yMin);
                      return (
                        <g key={f}>
                          <line x1={padL} y1={gy} x2={padL + plotW} y2={gy} stroke="var(--border)" strokeWidth={0.75} />
                          <text x={padL - 5} y={gy + 3} textAnchor="end" fontSize="9.5" fontFamily="var(--font-mono)" fill="var(--ink-faint)">
                            {fmtNum(val, 3)}
                          </text>
                        </g>
                      );
                    })}
                    {/* Vertical ticks */}
                    {[0, 0.25, 0.5, 0.75, 1].map((f) => {
                      const gx = padL + f * plotW;
                      const tv = xMin + f * (xMax - xMin);
                      return (
                        <g key={f}>
                          <line x1={gx} y1={padT} x2={gx} y2={padT + plotH} stroke="var(--border)" strokeWidth={0.75} />
                          <text x={gx} y={padT + plotH + 14} textAnchor="middle" fontSize="9.5" fontFamily="var(--font-mono)" fill="var(--ink-faint)">
                            {fmtNum(tv, 3)}
                          </text>
                        </g>
                      );
                    })}
                    {showZeroLine && (
                      <line x1={padL} y1={yZero} x2={padL + plotW} y2={yZero} stroke="var(--border-strong)" strokeWidth={1.1} />
                    )}

                    {/* Traces */}
                    {traces.map((tr) => (
                      <g key={tr.ser.id}>
                        {plot.showDecomposition && tr.steadyPts.length > 1 && (
                          <path
                            d={toPath(tr.steadyPts, xMin, xMax, yMin, yMax)}
                            fill="none"
                            stroke="var(--teal)"
                            strokeWidth={1.1}
                            strokeDasharray="4 3"
                          />
                        )}
                        {plot.showDecomposition && tr.transPts.length > 1 && (
                          <path
                            d={toPath(tr.transPts, xMin, xMax, yMin, yMax)}
                            fill="none"
                            stroke="var(--amber)"
                            strokeWidth={1.1}
                            strokeDasharray="2 2"
                          />
                        )}
                        <path
                          d={toPath(tr.pts, xMin, xMax, yMin, yMax)}
                          fill="none"
                          stroke={tr.ser.color}
                          strokeWidth={1.7}
                          strokeLinejoin="round"
                        />
                      </g>
                    ))}

                    {/* Synced live playhead cursor */}
                    <g pointerEvents="none">
                      <line
                        ref={playheadLineRef}
                        x1={padL}
                        y1={padT}
                        x2={padL}
                        y2={padT + plotH}
                        stroke="var(--accent)"
                        strokeWidth={1.2}
                        opacity={0}
                      />
                      {traces.map((tr, i) => (
                        <circle
                          key={`ph_${tr.ser.id}`}
                          ref={(el) => {
                            playheadDotRefs.current[i] = el;
                          }}
                          cx={padL}
                          cy={padT}
                          r={3.6}
                          fill={tr.ser.color}
                          stroke="var(--bg-surface-solid)"
                          strokeWidth={1.4}
                          opacity={0}
                        />
                      ))}
                    </g>

                    {/* Crosshair readout */}
                    {curT !== null && (
                      <g>
                        <line
                          x1={padL + hoverX! * plotW}
                          y1={padT}
                          x2={padL + hoverX! * plotW}
                          y2={padT + plotH}
                          stroke="var(--ink-faint)"
                          strokeWidth={0.9}
                          strokeDasharray="2 2"
                        />
                        {traces.map((tr) => {
                          const yv = tr.resolved?.evalFn(curT);
                          if (yv === undefined || !Number.isFinite(yv)) return null;
                          const cy = padT + (1 - (yv - yMin) / (yMax - yMin)) * plotH;
                          return (
                            <circle
                              key={tr.ser.id}
                              cx={padL + hoverX! * plotW}
                              cy={cy}
                              r={3}
                              fill={tr.ser.color}
                            />
                          );
                        })}
                        <rect
                          x={padL + 6}
                          y={padT + 4}
                          width={Math.min(plotW - 12, 195)}
                          height={16 + traces.length * 13}
                          rx={3}
                          fill="var(--bg-surface)"
                          stroke="var(--border)"
                          strokeWidth={0.8}
                        />
                        <text x={padL + 12} y={padT + 15} fontSize="9.5" fontFamily="var(--font-mono)" fill="var(--ink-muted)">
                          t = {fmtNum(curT, 4)}
                        </text>
                        {traces.map((tr, i) => {
                          const yv = tr.resolved?.evalFn(curT) ?? NaN;
                          return (
                            <text
                              key={tr.ser.id}
                              x={padL + 12}
                              y={padT + 28 + i * 13}
                              fontSize="9.5"
                              fontFamily="var(--font-mono)"
                              fill={tr.ser.color}
                            >
                              {tr.ser.label || tr.ser.expr}: {fmtNum(yv, 4)}
                            </text>
                          );
                        })}
                      </g>
                    )}

                    {/* Clean minimal inline legend */}
                    {curT === null && traces.length > 0 && (
                      <g>
                        {traces.map((tr, i) => (
                          <g key={tr.ser.id} transform={`translate(${padL + 8 + i * 88}, ${padT + 11})`}>
                            <line x1={0} y1={-3} x2={12} y2={-3} stroke={tr.ser.color} strokeWidth={2} />
                            <text x={16} y={0} fontSize="10" fontFamily="var(--font-mono)" fill="var(--ink)">
                              {tr.ser.label || tr.ser.expr}
                            </text>
                          </g>
                        ))}
                      </g>
                    )}
                  </g>
                );
              })()}

              {/* PHASOR DIAGRAM */}
              {plot.kind === 'phasor' && phasorData && (() => {
                const cx = svgW / 2;
                const cy = svgH / 2;
                const rad = Math.min(svgW, svgH) * 0.4;
                const scale = rad / phasorData.maxR;
                return (
                  <g>
                    {/* Reference circles & axes */}
                    <circle cx={cx} cy={cy} r={rad} fill="none" stroke="var(--border)" strokeWidth={0.8} />
                    <circle cx={cx} cy={cy} r={rad * 0.5} fill="none" stroke="var(--border)" strokeWidth={0.7} strokeDasharray="3 3" />
                    <line x1={cx - rad - 10} y1={cy} x2={cx + rad + 10} y2={cy} stroke="var(--border-strong)" strokeWidth={1} />
                    <line x1={cx} y1={cy - rad - 10} x2={cx} y2={cy + rad + 10} stroke="var(--border-strong)" strokeWidth={1} />
                    <text x={cx + rad + 12} y={cy + 3} fontSize="9.5" fontFamily="var(--font-mono)" fill="var(--ink-faint)">Re</text>
                    <text x={cx + 5} y={cy - rad - 4} fontSize="9.5" fontFamily="var(--font-mono)" fill="var(--ink-faint)">jIm</text>

                    <g ref={phasorRotGroupRef}>
                      {phasorData.items.map(({ ser, z }) => {
                        const x2 = cx + z.re * scale;
                        const y2 = cy - z.im * scale;
                        const len = Math.hypot(x2 - cx, y2 - cy);
                        const ang = Math.atan2(y2 - cy, x2 - cx);
                        const ah = 7;
                        const p1x = x2 - ah * Math.cos(ang - 0.35);
                        const p1y = y2 - ah * Math.sin(ang - 0.35);
                        const p2x = x2 - ah * Math.cos(ang + 0.35);
                        const p2y = y2 - ah * Math.sin(ang + 0.35);
                        return (
                          <g key={ser.id}>
                            <line x1={cx} y1={cy} x2={x2} y2={y2} stroke={ser.color} strokeWidth={1.9} />
                            {len > 6 && (
                              <polygon points={`${x2},${y2} ${p1x},${p1y} ${p2x},${p2y}`} fill={ser.color} />
                            )}
                            <text
                              x={x2 + Math.cos(ang) * 11}
                              y={y2 + Math.sin(ang) * 11 + 3}
                              textAnchor="middle"
                              fontSize="10"
                              fontWeight="500"
                              fontFamily="var(--font-mono)"
                              fill={ser.color}
                            >
                              {ser.label || ser.expr}
                            </text>
                          </g>
                        );
                      })}
                    </g>
                  </g>
                );
              })()}

              {/* BODE / FREQUENCY SWEEP */}
              {plot.kind === 'bode' && bodeData && (() => {
                const { wMin, wMax, maxMag, magPts, peakW, peakVal } = bodeData;
                const mapX = (w: number) => {
                  const f = plot.logX
                    ? Math.log(w / wMin) / Math.log(wMax / wMin)
                    : (w - wMin) / (wMax - wMin);
                  return padL + f * plotW;
                };
                const magPath = magPts
                  .map((p, i) => `${i === 0 ? 'M' : 'L'}${mapX(p.w).toFixed(1)},${(padT + (1 - p.val / maxMag) * plotH).toFixed(1)}`)
                  .join(' ');
                const phasePath = magPts
                  .map((p, i) => `${i === 0 ? 'M' : 'L'}${mapX(p.w).toFixed(1)},${(padT + (1 - (p.phase + 180) / 360) * plotH).toFixed(1)}`)
                  .join(' ');
                const peakX = mapX(peakW);
                return (
                  <g>
                    {[0, 0.5, 1].map((f) => {
                      const gy = padT + f * plotH;
                      return (
                        <g key={f}>
                          <line x1={padL} y1={gy} x2={padL + plotW} y2={gy} stroke="var(--border)" strokeWidth={0.75} />
                          <text x={padL - 5} y={gy + 3} textAnchor="end" fontSize="9.5" fontFamily="var(--font-mono)" fill="var(--ink-faint)">
                            {fmtNum((1 - f) * maxMag, 3)}
                          </text>
                        </g>
                      );
                    })}
                    {/* Phase dashed line */}
                    <path d={phasePath} fill="none" stroke="var(--ink-faint)" strokeWidth={1.1} strokeDasharray="3 3" />
                    {/* Magnitude solid line */}
                    <path d={magPath} fill="none" stroke="var(--accent)" strokeWidth={1.8} />
                    {/* Resonance / peak marker */}
                    {peakVal > 0 && peakW > wMin && peakW < wMax && (
                      <g>
                        <line x1={peakX} y1={padT} x2={peakX} y2={padT + plotH} stroke="var(--danger)" strokeWidth={0.9} strokeDasharray="2 2" />
                        <text x={Math.min(padL + plotW - 4, peakX + 4)} y={padT + 12} fontSize="9.5" fontFamily="var(--font-mono)" fill="var(--danger)">
                          ω₀≈{fmtNum(peakW, 3)}
                        </text>
                      </g>
                    )}
                    <text x={padL} y={padT + plotH + 14} fontSize="9.5" fontFamily="var(--font-mono)" fill="var(--ink-faint)">
                      {fmtNum(wMin, 3)}
                    </text>
                    <text x={padL + plotW} y={padT + plotH + 14} textAnchor="end" fontSize="9.5" fontFamily="var(--font-mono)" fill="var(--ink-faint)">
                      ω = {fmtNum(wMax, 3)} rad/s
                    </text>
                  </g>
                );
              })()}

              {/* POLE-ZERO S-PLANE */}
              {plot.kind === 'polezero' && pzData && (() => {
                const cx = svgW * 0.62; // Give more room to LHP (Re(s) < 0)
                const cy = svgH / 2;
                const scale = Math.min(svgW * 0.45, svgH * 0.4) / pzData.maxExtent;
                return (
                  <g>
                    {/* Subtle LHP shading for stability region */}
                    <rect x={0} y={0} width={cx} height={svgH} fill="var(--accent-soft)" opacity={0.35} />
                    <line x1={10} y1={cy} x2={svgW - 10} y2={cy} stroke="var(--border-strong)" strokeWidth={1} />
                    <line x1={cx} y1={10} x2={cx} y2={svgH - 10} stroke="var(--border-strong)" strokeWidth={1} />
                    <text x={svgW - 14} y={cy - 4} textAnchor="end" fontSize="9.5" fontFamily="var(--font-mono)" fill="var(--ink-faint)">σ = Re(s)</text>
                    <text x={cx + 5} y={16} fontSize="9.5" fontFamily="var(--font-mono)" fill="var(--ink-faint)">jω</text>

                    {/* Zeros ○ */}
                    {pzData.zeros.map((z, idx) => {
                      const px = cx + z.re * scale;
                      const py = cy - z.im * scale;
                      return (
                        <g key={`z_${idx}`}>
                          <circle cx={px} cy={py} r={4.5} fill="var(--bg-surface-solid)" stroke="var(--teal)" strokeWidth={1.8} />
                          <text x={px + 7} y={py - 4} fontSize="9" fontFamily="var(--font-mono)" fill="var(--teal)">
                            ({fmtNum(z.re, 2)}{Math.abs(z.im) > 1e-4 ? `${z.im > 0 ? '+' : ''}${fmtNum(z.im, 2)}j` : ''})
                          </text>
                        </g>
                      );
                    })}

                    {/* Poles × */}
                    {pzData.poles.map((p, idx) => {
                      const px = cx + p.re * scale;
                      const py = cy - p.im * scale;
                      return (
                        <g key={`p_${idx}`}>
                          <line x1={px - 4.5} y1={py - 4.5} x2={px + 4.5} y2={py + 4.5} stroke="var(--danger)" strokeWidth={1.9} />
                          <line x1={px - 4.5} y1={py + 4.5} x2={px + 4.5} y2={py - 4.5} stroke="var(--danger)" strokeWidth={1.9} />
                          <text x={px + 7} y={py + 10} fontSize="9" fontFamily="var(--font-mono)" fill="var(--danger)">
                            {fmtNum(p.re, 2)}{Math.abs(p.im) > 1e-4 ? `${p.im > 0 ? '+' : ''}${fmtNum(p.im, 2)}j` : ''}
                          </text>
                        </g>
                      );
                    })}
                  </g>
                );
              })()}
            </svg>

            {/* Minimal resize handle */}
            <div
              onPointerDown={handleResizePointerDown}
              title="Zmień rozmiar"
              style={{
                position: 'absolute',
                right: 0,
                bottom: 0,
                width: 12,
                height: 12,
                cursor: 'nwse-resize',
                borderRight: '2px solid var(--border-strong)',
                borderBottom: '2px solid var(--border-strong)',
                margin: 2,
                opacity: selected ? 0.9 : 0.3,
              }}
            />
          </div>
        )}
      </div>
    );
  }
);
