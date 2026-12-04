import React, { useEffect, useMemo, useRef } from 'react';
import {
  type CircuitData,
  getComponentWorldPins,
} from '../../types/circuit';
import type { CircuitSimResult, LaplaceCircuitResult } from '../../types/analysis';
import { buildWireFlowModel, evaluateSegmentCurrent, type AtomicWireSegment } from '../../engine/circuit/wireFlow';
import { buildNetlist } from '../../engine/circuit/netlist';
import { solveCircuitAtOmega } from '../../engine/circuit/mna';
import { computeMultiFreqRms, voltageToColor } from '../../engine/circuit/probe';
import type { LaplacePreData } from './CircuitProbeTooltip';
import type { SimClock } from '../../engine/simClock';
import type { RealEnv } from '../../engine/math/laplace';

interface SimulationOverlayProps {
  circuit: CircuitData;
  simResult: CircuitSimResult;
  laplaceResult: LaplaceCircuitResult | null;
  laplaceActive: boolean;
  simClock: SimClock;
  mathRealEnv: RealEnv;
  showCurrentFlow: boolean;
  showVoltageColor: boolean;
  theme: 'light' | 'dark';
  activeSegments?: AtomicWireSegment[];
  laplacePreData?: LaplacePreData | null;
  vScaleOverride?: number;
}

const DOT_SPACING = 22;

export const SimulationOverlay: React.FC<SimulationOverlayProps> = React.memo(
  ({
    circuit,
    simResult,
    laplaceResult,
    laplaceActive,
    simClock,
    mathRealEnv,
    showCurrentFlow,
    showVoltageColor,
    theme,
    activeSegments: externalSegments,
    laplacePreData: externalLaplacePre,
    vScaleOverride,
  }) => {
    // Precompute wire flow model for steady state & Laplace t<0 / t>=0 if not supplied by parent
    const internalWireFlowDefault = useMemo(
      () => (externalSegments ? null : buildWireFlowModel(circuit, 'dc_ac')),
      [circuit, externalSegments]
    );

    const internalLaplacePreData = useMemo(() => {
      if (externalLaplacePre !== undefined) return externalLaplacePre;
      if (!laplaceActive) return null;
      const netBefore = buildNetlist(circuit, 't_before');
      const flowBefore = buildWireFlowModel(circuit, 't_before', netBefore);
      const preSol =
        circuit.laplaceInitMode === 'steady_state'
          ? solveCircuitAtOmega(circuit, { omega: 0, phase: 't_before', netlist: netBefore, env: mathRealEnv })
          : null;
      return { flowBefore, preSol };
    }, [externalLaplacePre, laplaceActive, circuit, mathRealEnv]);

    const laplacePreData = externalLaplacePre !== undefined ? externalLaplacePre : internalLaplacePreData;

    const internalWireFlowPost = useMemo(
      () =>
        externalSegments
          ? null
          : laplaceActive
            ? buildWireFlowModel(circuit, 't_after')
            : internalWireFlowDefault,
      [externalSegments, laplaceActive, circuit, internalWireFlowDefault]
    );

    // Combine all unique wire segments for static SVG mounting
    const activeSegments: AtomicWireSegment[] =
      externalSegments ?? (laplaceActive ? internalWireFlowPost!.segments : internalWireFlowDefault!.segments);

    // Also include short internal flow tracks across passive components & sources so dots flow continuously!
    const componentTracks = useMemo(() => {
      return circuit.components
        .filter((c) =>
          [
            'resistor',
            'inductor',
            'capacitor',
            'voltage_source',
            'current_source',
            'ammeter',
            'switch_spst',
          ].includes(c.kind)
        )
        .map((c) => {
          const pins = getComponentWorldPins(c);
          return {
            comp: c,
            ax: pins[0].x,
            ay: pins[0].y,
            bx: pins[1].x,
            by: pins[1].y,
            length: Math.hypot(pins[1].x - pins[0].x, pins[1].y - pins[0].y),
          };
        });
    }, [circuit.components]);

    // Compute reference voltage & current scales so animation speed & color contrast adapt automatically
    // whether circuit is 1 mA (Lista 1 Zad 6) or 10 A (Lista 3 Zad 1)!
    const { vScale, iScale, pScale } = useMemo(() => {
      let maxV = 1;
      let maxI = 0.001;
      let maxP = 0.01;
      if (simResult.ok) {
        const mult = simResult.mode === 'dc' ? 1 : Math.SQRT2;
        for (const n of simResult.nodes) {
          const mag = computeMultiFreqRms(n.harmonics.map((h) => h.potential)) * mult;
          if (mag > maxV) maxV = mag;
        }
        for (const br of Object.values(simResult.branches)) {
          const magI = computeMultiFreqRms(br.harmonics.map((h) => h.current)) * mult;
          if (magI > maxI) maxI = magI;
          if (Math.abs(br.activePower) > maxP) maxP = Math.abs(br.activePower);
        }
      }
      if (laplaceActive && laplaceResult?.ok) {
        for (const sig of Object.values(laplaceResult.signals)) {
          for (const sampleT of [0, 0.2, 0.8, 2, 5]) {
            const val = Math.abs(sig.evalTime(sampleT));
            if (Number.isFinite(val) && val < 1e4) {
              if (sig.targetKind === 'current' && val > maxI) maxI = val;
              else if (sig.targetKind !== 'current' && val > maxV) maxV = val;
            }
          }
        }
      }
      return {
        vScale: vScaleOverride ?? Math.max(1, maxV),
        iScale: Math.max(1e-5, maxI),
        pScale: Math.max(1e-4, maxP),
      };
    }, [simResult, laplaceActive, laplaceResult, vScaleOverride]);

    // Direct DOM refs for 60 FPS zero-re-render animation
    const wireLineRefs = useRef<Array<SVGLineElement | null>>([]);
    const dotGroupRefs = useRef<Array<SVGGElement | null>>([]);
    const compDotGroupRefs = useRef<Array<SVGGElement | null>>([]);
    const capGlowRefs = useRef<Record<string, { pos: SVGRectElement | null; neg: SVGRectElement | null; signPos: SVGTextElement | null; signNeg: SVGTextElement | null }>>({});
    const indFluxRefs = useRef<Record<string, SVGGElement | null>>({});
    const resGlowRefs = useRef<Record<string, SVGRectElement | null>>({});
    const sparkRefs = useRef<Record<string, SVGGElement | null>>({});

    // Integrated particle phase per wire segment and component track
    const segPhasesRef = useRef<number[]>([]);
    const compPhasesRef = useRef<number[]>([]);
    const prevTRef = useRef<number>(0);
    const sparkAlphaRef = useRef<number>(0);

    // Pre-allocate dot counts per wire segment
    const segmentDotCounts = useMemo(
      () => activeSegments.map((s) => Math.max(1, Math.floor(s.length / DOT_SPACING))),
      [activeSegments]
    );

    useEffect(() => {
      segPhasesRef.current = activeSegments.map(() => 0);
      compPhasesRef.current = componentTracks.map(() => 0);
    }, [activeSegments, componentTracks]);

    // Map component label -> id for Laplace lookup
    const compIdByLabel = useMemo(() => {
      const m = new Map<string, string>();
      for (const c of circuit.components) m.set(c.label, c.id);
      return m;
    }, [circuit.components]);

    // Check if Laplace circuit has any Dirac impulse
    const hasDiracImpulse = useMemo(() => {
      if (!laplaceResult?.ok) return false;
      return Object.values(laplaceResult.signals).some((s) => s.hasImpulse);
    }, [laplaceResult]);

    // 60 FPS animation subscriber
    useEffect(() => {
      const unsubscribe = simClock.subscribeFrame((snap, dtWall) => {
        const t = snap.t;

        // Detect t crossing 0 in Laplace mode -> trigger switch transition pulse!
        if (laplaceActive && prevTRef.current < 0 && t >= 0) {
          sparkAlphaRef.current = 1;
        }
        prevTRef.current = t;
        if (sparkAlphaRef.current > 0) {
          sparkAlphaRef.current = Math.max(0, sparkAlphaRef.current - dtWall * 1.4);
        }

        // 1. Evaluate instantaneous node potentials & branch currents/voltages at time t
        const nodeV: Record<number, number> = { 0: 0 };
        const compI: Record<string, number> = {};
        const compU: Record<string, number> = {};

        if (laplaceActive && laplaceResult?.ok) {
          if (t < 0) {
            // Pre-switching steady state (t < 0)
            const preSol = laplacePreData?.preSol;
            if (preSol?.ok) {
              for (let nid = 0; nid < preSol.nodePotentials.length; nid++) {
                nodeV[nid] = preSol.nodePotentials[nid]?.re ?? 0;
              }
              for (const [cid, cur] of Object.entries(preSol.branchCurrents)) {
                compI[cid] = cur.re;
              }
              for (const [cid, volt] of Object.entries(preSol.branchVoltages)) {
                compU[cid] = volt.re;
              }
            }
          } else {
            // Post-switching exact Laplace analytical response (t >= 0)
            for (const sig of Object.values(laplaceResult.signals)) {
              const val = sig.evalTime(t);
              if (!Number.isFinite(val)) continue;
              if (sig.targetKind === 'node') {
                const nd = simResult.nodes.find((n) => n.name === sig.targetLabel);
                if (nd) nodeV[nd.nodeId] = val;
              } else if (sig.targetKind === 'current') {
                const cid = compIdByLabel.get(sig.targetLabel);
                if (cid) compI[cid] = val;
              } else if (sig.targetKind === 'voltage') {
                const cid = compIdByLabel.get(sig.targetLabel);
                if (cid) compU[cid] = val;
              }
            }
          }
        } else if (simResult.ok) {
          for (const n of simResult.nodes) {
            nodeV[n.nodeId] = n.evalPotential(t);
          }
          for (const [cid, br] of Object.entries(simResult.branches)) {
            compI[cid] = br.evalCurrent(t);
            compU[cid] = br.evalVoltage(t);
          }
        }

        // Helper: map physical current I to smooth educational visual velocity [px/s]
        const currentToSpeed = (iVal: number): number => {
          const absI = Math.abs(iVal);
          if (absI < iScale * 1e-4) return 0;
          const norm = Math.tanh((absI / iScale) * 1.45);
          return Math.sign(iVal) * (12 + 56 * norm);
        };

        // 2. Update every atomic wire segment's voltage color + flowing charge dots
        const preSegMap =
          laplaceActive && t < 0 && laplacePreData
            ? new Map(laplacePreData.flowBefore.segments.map((s) => [`${s.ax},${s.ay}|${s.bx},${s.by}`, s]))
            : null;

        for (let idx = 0; idx < activeSegments.length; idx++) {
          const seg = activeSegments[idx];
          const lineEl = wireLineRefs.current[idx];
          if (lineEl) {
            if (showVoltageColor && (simResult.ok || laplaceResult?.ok)) {
              const v = nodeV[seg.nodeId] ?? 0;
              lineEl.setAttribute('stroke', voltageToColor(v, vScale, theme));
              lineEl.setAttribute('opacity', '1');
            } else {
              lineEl.setAttribute('opacity', '0');
            }
          }

          const dotGroup = dotGroupRefs.current[idx];
          if (dotGroup) {
            if (!showCurrentFlow || (!simResult.ok && !laplaceResult?.ok)) {
              dotGroup.setAttribute('opacity', '0');
            } else {
              // Pick pre-switch or post-switch KCL contributors
              let iSeg = 0;
              if (preSegMap) {
                const preSeg =
                  preSegMap.get(`${seg.ax},${seg.ay}|${seg.bx},${seg.by}`) ??
                  preSegMap.get(`${seg.bx},${seg.by}|${seg.ax},${seg.ay}`);
                if (preSeg) {
                  const raw = evaluateSegmentCurrent(preSeg, compI);
                  const sameDir = preSeg.ax === seg.ax && preSeg.ay === seg.ay;
                  iSeg = sameDir ? raw : -raw;
                }
              } else {
                iSeg = evaluateSegmentCurrent(seg, compI);
              }

              const spd = currentToSpeed(iSeg);
              const absRatio = Math.min(1, Math.abs(iSeg) / (iScale * 0.12));
              if (absRatio < 0.04) {
                dotGroup.setAttribute('opacity', '0');
              } else {
                dotGroup.setAttribute('opacity', String(Math.min(0.95, 0.25 + 0.7 * absRatio)));
                let ph = (segPhasesRef.current[idx] ?? 0) + spd * dtWall;
                ph = ((ph % DOT_SPACING) + DOT_SPACING) % DOT_SPACING;
                segPhasesRef.current[idx] = ph;

                const ux = (seg.bx - seg.ax) / seg.length;
                const uy = (seg.by - seg.ay) / seg.length;
                const count = segmentDotCounts[idx];
                const step = seg.length / count;
                const children = dotGroup.children;
                for (let d = 0; d < children.length; d++) {
                  const dist = ((d * step + ph) % seg.length + seg.length) % seg.length;
                  const cx = seg.ax + ux * dist;
                  const cy = seg.ay + uy * dist;
                  const circle = children[d];
                  circle.setAttribute('cx', cx.toFixed(1));
                  circle.setAttribute('cy', cy.toFixed(1));
                }
              }
            }
          }
        }

        // 3. Update flowing dots through component leads
        for (let idx = 0; idx < componentTracks.length; idx++) {
          const tr = componentTracks[idx];
          const grp = compDotGroupRefs.current[idx];
          if (!grp) continue;
          if (!showCurrentFlow || (!simResult.ok && !laplaceResult?.ok)) {
            grp.setAttribute('opacity', '0');
            continue;
          }
          const iComp = compI[tr.comp.id] ?? 0;
          const spd = currentToSpeed(iComp);
          const absRatio = Math.min(1, Math.abs(iComp) / (iScale * 0.12));
          if (absRatio < 0.04) {
            grp.setAttribute('opacity', '0');
            continue;
          }
          grp.setAttribute('opacity', String(Math.min(0.9, 0.25 + 0.65 * absRatio)));
          let ph = (compPhasesRef.current[idx] ?? 0) + spd * dtWall;
          ph = ((ph % DOT_SPACING) + DOT_SPACING) % DOT_SPACING;
          compPhasesRef.current[idx] = ph;
          const ux = (tr.bx - tr.ax) / tr.length;
          const uy = (tr.by - tr.ay) / tr.length;
          const children = grp.children;
          for (let d = 0; d < children.length; d++) {
            const dist = ((d * (tr.length / 2) + ph) % tr.length + tr.length) % tr.length;
            // Hide dot cleanly while passing over center symbol body (keep visible on leads!)
            const nearCenter = Math.abs(dist - tr.length / 2) < 16;
            const circle = children[d];
            circle.setAttribute('cx', (tr.ax + ux * dist).toFixed(1));
            circle.setAttribute('cy', (tr.ay + uy * dist).toFixed(1));
            circle.setAttribute('opacity', nearCenter ? '0' : '1');
          }
        }

        // 4. Update Capacitor electric charge plates (+ / -)
        for (const [cid, refs] of Object.entries(capGlowRefs.current)) {
          const u = compU[cid] ?? 0;
          const norm = Math.tanh(u / Math.max(0.5, vScale));
          const mag = Math.abs(norm);
          const posColor = theme === 'light' ? '#dc2626' : '#f87171';
          const negColor = theme === 'light' ? '#2563eb' : '#60a5fa';
          if (refs.pos && refs.neg) {
            refs.pos.setAttribute('fill', norm >= 0 ? posColor : negColor);
            refs.neg.setAttribute('fill', norm >= 0 ? negColor : posColor);
            refs.pos.setAttribute('opacity', String((mag * 0.65).toFixed(2)));
            refs.neg.setAttribute('opacity', String((mag * 0.65).toFixed(2)));
          }
          if (refs.signPos && refs.signNeg) {
            refs.signPos.textContent = norm >= 0 ? '+' : '−';
            refs.signNeg.textContent = norm >= 0 ? '−' : '+';
            const op = mag > 0.08 ? String(Math.min(0.95, mag * 1.1).toFixed(2)) : '0';
            refs.signPos.setAttribute('opacity', op);
            refs.signNeg.setAttribute('opacity', op);
            refs.signPos.setAttribute('fill', norm >= 0 ? posColor : negColor);
            refs.signNeg.setAttribute('fill', norm >= 0 ? negColor : posColor);
          }
        }

        // 5. Update Inductor magnetic field flux rings
        for (const [cid, grp] of Object.entries(indFluxRefs.current)) {
          if (!grp) continue;
          const iVal = compI[cid] ?? 0;
          const mag = Math.min(1, Math.abs(iVal) / Math.max(1e-5, iScale));
          grp.setAttribute('opacity', String((mag * 0.72).toFixed(2)));
          const s = 0.82 + 0.25 * mag;
          grp.setAttribute('transform', `scale(${s.toFixed(3)})`);
        }

        // 6. Update Resistor gentle thermal power glow
        for (const [cid, rect] of Object.entries(resGlowRefs.current)) {
          if (!rect) continue;
          const pInst = Math.abs((compU[cid] ?? 0) * (compI[cid] ?? 0));
          const mag = Math.min(1, Math.sqrt(pInst / Math.max(1e-4, pScale)));
          rect.setAttribute('opacity', String((mag * 0.35).toFixed(2)));
        }

        // 7. Update t=0 switching spark / Dirac impulse pulse
        for (const grp of Object.values(sparkRefs.current)) {
          if (!grp) continue;
          const a = sparkAlphaRef.current;
          grp.setAttribute('opacity', a > 0.01 ? a.toFixed(2) : '0');
          const rScale = 0.7 + (1 - a) * 1.3;
          grp.setAttribute('transform', `scale(${rScale.toFixed(2)})`);
        }
      });

      return unsubscribe;
    }, [
      simClock,
      activeSegments,
      segmentDotCounts,
      componentTracks,
      simResult,
      laplaceActive,
      laplaceResult,
      laplacePreData,
      compIdByLabel,
      showCurrentFlow,
      showVoltageColor,
      vScale,
      iScale,
      pScale,
      theme,
    ]);

    const dotFill = theme === 'light' ? '#f59e0b' : '#fbbf24';
    const dotStroke = theme === 'light' ? '#78350f' : '#131417';

    return (
      <g pointerEvents="none">
        {/* 1. Voltage-colored wire strokes overlay */}
        {activeSegments.map((seg, idx) => (
          <line
            key={`vc_${seg.id}`}
            ref={(el) => {
              wireLineRefs.current[idx] = el;
            }}
            x1={seg.ax}
            y1={seg.ay}
            x2={seg.bx}
            y2={seg.by}
            stroke="var(--ink)"
            strokeWidth={2.2}
            strokeLinecap="round"
            opacity={0}
          />
        ))}

        {/* 2. Component physical field indicators (Capacitor plates, Inductor flux, Resistor heat, Switch pulse) */}
        {circuit.components.map((comp) => {
          if (comp.kind === 'capacitor') {
            return (
              <g key={`phy_${comp.id}`} transform={`translate(${comp.x}, ${comp.y}) rotate(${comp.rotation})`}>
                <rect
                  ref={(el) => {
                    capGlowRefs.current[comp.id] = {
                      ...(capGlowRefs.current[comp.id] ?? { pos: null, neg: null, signPos: null, signNeg: null }),
                      pos: el,
                    };
                  }}
                  x={-11}
                  y={-12}
                  width={6}
                  height={24}
                  rx={1.5}
                  opacity={0}
                />
                <rect
                  ref={(el) => {
                    capGlowRefs.current[comp.id] = {
                      ...(capGlowRefs.current[comp.id] ?? { pos: null, neg: null, signPos: null, signNeg: null }),
                      neg: el,
                    };
                  }}
                  x={5}
                  y={-12}
                  width={6}
                  height={24}
                  rx={1.5}
                  opacity={0}
                />
                <text
                  ref={(el) => {
                    capGlowRefs.current[comp.id] = {
                      ...(capGlowRefs.current[comp.id] ?? { pos: null, neg: null, signPos: null, signNeg: null }),
                      signPos: el,
                    };
                  }}
                  x={-14}
                  y={-9}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                  opacity={0}
                >
                  +
                </text>
                <text
                  ref={(el) => {
                    capGlowRefs.current[comp.id] = {
                      ...(capGlowRefs.current[comp.id] ?? { pos: null, neg: null, signPos: null, signNeg: null }),
                      signNeg: el,
                    };
                  }}
                  x={14}
                  y={-9}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                  opacity={0}
                >
                  −
                </text>
              </g>
            );
          }

          if (comp.kind === 'inductor') {
            return (
              <g key={`phy_${comp.id}`} transform={`translate(${comp.x}, ${comp.y}) rotate(${comp.rotation})`}>
                <g
                  ref={(el) => {
                    indFluxRefs.current[comp.id] = el;
                  }}
                  opacity={0}
                >
                  <ellipse
                    cx={0}
                    cy={-2}
                    rx={26}
                    ry={13}
                    fill="none"
                    stroke="var(--teal)"
                    strokeWidth={1.1}
                    strokeDasharray="4 3"
                  />
                  <ellipse
                    cx={0}
                    cy={-2}
                    rx={31}
                    ry={18}
                    fill="none"
                    stroke="var(--teal)"
                    strokeWidth={0.85}
                    strokeDasharray="3 4"
                    opacity={0.7}
                  />
                </g>
              </g>
            );
          }

          if (comp.kind === 'resistor') {
            return (
              <g key={`phy_${comp.id}`} transform={`translate(${comp.x}, ${comp.y}) rotate(${comp.rotation})`}>
                <rect
                  ref={(el) => {
                    resGlowRefs.current[comp.id] = el;
                  }}
                  x={-17}
                  y={-6}
                  width={34}
                  height={12}
                  rx={1}
                  fill="#ea580c"
                  opacity={0}
                />
              </g>
            );
          }

          if (comp.kind === 'switch_spst' || comp.kind === 'switch_spdt') {
            return (
              <g key={`phy_${comp.id}`} transform={`translate(${comp.x}, ${comp.y})`}>
                <g
                  ref={(el) => {
                    sparkRefs.current[comp.id] = el;
                  }}
                  opacity={0}
                >
                  <circle
                    cx={0}
                    cy={0}
                    r={20}
                    fill="none"
                    stroke={hasDiracImpulse ? 'var(--danger)' : 'var(--accent)'}
                    strokeWidth={2}
                  />
                  {hasDiracImpulse && (
                    <text
                      x={0}
                      y={-24}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="600"
                      fontFamily="var(--font-mono)"
                      fill="var(--danger)"
                    >
                      δ(t)
                    </text>
                  )}
                </g>
              </g>
            );
          }

          return null;
        })}

        {/* 3. Flowing Charge Particles on Wire Segments */}
        {activeSegments.map((seg, idx) => (
          <g
            key={`dots_${seg.id}`}
            ref={(el) => {
              dotGroupRefs.current[idx] = el;
            }}
            opacity={0}
          >
            {Array.from({ length: segmentDotCounts[idx] }, (_, d) => (
              <circle
                key={d}
                cx={seg.ax}
                cy={seg.ay}
                r={2.8}
                fill={dotFill}
                stroke={dotStroke}
                strokeWidth={0.85}
              />
            ))}
          </g>
        ))}

        {/* 4. Flowing Charge Particles along Component Leads */}
        {componentTracks.map((tr, idx) => (
          <g
            key={`cdots_${tr.comp.id}`}
            ref={(el) => {
              compDotGroupRefs.current[idx] = el;
            }}
            opacity={0}
          >
            <circle cx={tr.ax} cy={tr.ay} r={2.6} fill={dotFill} stroke={dotStroke} strokeWidth={0.8} />
            <circle cx={tr.bx} cy={tr.by} r={2.6} fill={dotFill} stroke={dotStroke} strokeWidth={0.8} />
          </g>
        ))}
      </g>
    );
  }
);
