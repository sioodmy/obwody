import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CircuitData } from '../../types/circuit';
import type { CircuitSimResult, LaplaceCircuitResult } from '../../types/analysis';
import type { SimClock } from '../../engine/simClock';
import { evaluateSegmentCurrent, type WireFlowModel } from '../../engine/circuit/wireFlow';
import type { SingleFreqSolution } from '../../engine/circuit/mna';
import {
  type ProbeTarget,
  computeMultiFreqRms,
  computeSegmentCurrentSummary,
  currentDirectionArrow,
  formatComponentSpec,
  formatEngValue,
  formatImpedanceCompact,
  formatPhasorCompact,
  formatWithScale,
  pickStableScale,
  voltageToColor,
} from '../../engine/circuit/probe';
import { cAbs } from '../../engine/complex';

export interface LaplacePreData {
  flowBefore: WireFlowModel;
  preSol: SingleFreqSolution | null;
}

interface CircuitProbeTooltipProps {
  target: ProbeTarget;
  clientPos: { x: number; y: number };
  circuit: CircuitData;
  simResult: CircuitSimResult;
  laplaceResult: LaplaceCircuitResult | null;
  laplaceActive: boolean;
  laplacePreData: LaplacePreData | null;
  simClock: SimClock;
  vScale: number;
  theme: 'light' | 'dark';
  inspectorOpen: boolean;
}

export const CircuitProbeTooltip: React.FC<CircuitProbeTooltipProps> = ({
  target,
  clientPos,
  circuit,
  simResult,
  laplaceResult,
  laplaceActive,
  laplacePreData,
  simClock,
  vScale,
  theme,
  inspectorOpen,
}) => {
  const boxRef = useRef<HTMLDivElement>(null);
  const [boxSize, setBoxSize] = useState<{ w: number; h: number }>({ w: 236, h: 112 });

  // Refs updated directly at ~20 Hz by simClock with zero React re-renders
  const vDotRef = useRef<HTMLSpanElement>(null);
  const phaseTagRef = useRef<HTMLSpanElement>(null);
  const liveVRef = useRef<HTMLSpanElement>(null);
  const liveURef = useRef<HTMLSpanElement>(null);
  const liveIRef = useRef<HTMLSpanElement>(null);
  const livePRef = useRef<HTMLSpanElement>(null);

  const isLaplaceLive = laplaceActive && Boolean(laplaceResult?.ok);
  const isDc = !isLaplaceLive && simResult.ok && simResult.mode === 'dc';
  const isAc = !isLaplaceLive && simResult.ok && simResult.mode === 'ac';
  const isMultiFreq = !isLaplaceLive && simResult.ok && simResult.mode === 'multi_freq';
  const hasTwoCols = isAc || isMultiFreq;

  const targetKey =
    target.kind === 'component'
      ? `c:${target.comp.id}`
      : target.kind === 'junction'
        ? `j:${target.nodeId}`
        : `w:${target.segment.id}`;
  const targetSegment = target.kind === 'wire' ? target.segment : null;
  const targetComp = target.kind === 'component' ? target.comp : null;
  const targetJunctionNodeId = target.kind === 'junction' ? target.nodeId : null;

  // Resolve target-specific static simulation summaries (only recomputes when switching hovered element/segment)
  const targetMeta = useMemo(() => {
    if (targetSegment) {
      const node = simResult.nodes.find((n) => n.nodeId === targetSegment.nodeId) ?? null;
      const segCurr = computeSegmentCurrentSummary(targetSegment, simResult);
      const nodeRms = node
        ? computeMultiFreqRms(node.harmonics.map((h) => h.potential))
        : 0;
      const vRefMag = Math.max(nodeRms * Math.SQRT2, 0.1);
      const iRefMag = Math.max(segCurr.totalRms * Math.SQRT2, 0.001);
      return {
        kind: 'wire' as const,
        segment: targetSegment,
        node,
        nodeRms,
        segCurr,
        vUnitScale: pickStableScale(vRefMag, 'V'),
        iUnitScale: pickStableScale(iRefMag, 'A'),
      };
    }

    if (targetJunctionNodeId !== null) {
      const node = simResult.nodes.find((n) => n.nodeId === targetJunctionNodeId) ?? null;
      const nodeRms = node
        ? computeMultiFreqRms(node.harmonics.map((h) => h.potential))
        : 0;
      const vRefMag = Math.max(nodeRms * Math.SQRT2, 0.1);
      return {
        kind: 'junction' as const,
        nodeId: targetJunctionNodeId,
        node,
        nodeRms,
        vUnitScale: pickStableScale(vRefMag, 'V'),
      };
    }

    // Component target
    const comp = targetComp!;
    const specInfo = formatComponentSpec(comp, circuit.couplings);
    const branch = simResult.branches[comp.id] ?? null;

    let terminalNode = null;
    let terminalRms = 0;
    if (comp.kind === 'terminal' || comp.kind === 'ground') {
      const nid = simResult.pinToNode[`${comp.id}:0`];
      if (nid !== undefined) {
        terminalNode = simResult.nodes.find((n) => n.nodeId === nid) ?? null;
        if (terminalNode) {
          terminalRms = computeMultiFreqRms(terminalNode.harmonics.map((h) => h.potential));
        }
      }
    }

    const uRms = branch ? computeMultiFreqRms(branch.harmonics.map((h) => h.voltage)) : 0;
    const iRms = branch ? computeMultiFreqRms(branch.harmonics.map((h) => h.current)) : 0;

    return {
      kind: 'component' as const,
      comp,
      specInfo,
      branch,
      terminalNode,
      terminalRms,
      uRms,
      iRms,
      vUnitScale: pickStableScale(Math.max(terminalRms * Math.SQRT2, 0.1), 'V'),
      uUnitScale: pickStableScale(Math.max(uRms * Math.SQRT2, 0.1), 'V'),
      iUnitScale: pickStableScale(Math.max(iRms * Math.SQRT2, 0.001), 'A'),
      pUnitScale: pickStableScale(Math.max(uRms * iRms, 0.01), 'W'),
    };
  }, [targetSegment, targetJunctionNodeId, targetComp, simResult, circuit.couplings]);

  // Pre-build lookup map for Laplace signals by label
  const compIdByLabel = useMemo(() => {
    const m = new Map<string, string>();
    for (const c of circuit.components) m.set(c.label, c.id);
    return m;
  }, [circuit.components]);

  // Measure rendered tooltip once target/mode changes so viewport clamping is exact
  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      setBoxSize((prev) =>
        Math.abs(prev.w - rect.width) > 2 || Math.abs(prev.h - rect.height) > 2
          ? { w: rect.width, h: rect.height }
          : prev
      );
    }
  }, [targetKey, targetMeta, isDc, isAc, isMultiFreq, isLaplaceLive]);

  // Subscribe to simClock for live instantaneous values (throttled ~18 Hz when playing)
  useEffect(() => {
    let lastDraw = 0;

    const evalInstantState = (t: number) => {
      const nodeV: Record<number, number> = { 0: 0 };
      const compI: Record<string, number> = {};
      const compU: Record<string, number> = {};

      if (isLaplaceLive && laplaceResult?.ok) {
        if (t < 0) {
          const preSol = laplacePreData?.preSol;
          if (preSol?.ok) {
            for (let nid = 0; nid < preSol.nodePotentials.length; nid++) {
              nodeV[nid] = preSol.nodePotentials[nid]?.re ?? 0;
            }
            for (const [cid, cur] of Object.entries(preSol.branchCurrents)) compI[cid] = cur.re;
            for (const [cid, volt] of Object.entries(preSol.branchVoltages)) compU[cid] = volt.re;
          }
        } else {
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

      return { nodeV, compI, compU };
    };

    const unsub = simClock.subscribeFrame((snap, dtWall) => {
      const now = performance.now();
      if (snap.playing && dtWall > 0 && now - lastDraw < 55) return;
      lastDraw = now;

      const t = snap.t;
      if (phaseTagRef.current && isLaplaceLive) {
        phaseTagRef.current.textContent = t < 0 ? 't < 0' : 't ≥ 0';
      }

      if (!simResult.ok && !isLaplaceLive) return;
      const { nodeV, compI, compU } = evalInstantState(t);

      if (targetMeta.kind === 'wire') {
        const seg = targetMeta.segment;
        const vVal = nodeV[seg.nodeId] ?? 0;

        if (vDotRef.current) {
          vDotRef.current.style.backgroundColor = voltageToColor(vVal, vScale, theme);
        }
        if (liveVRef.current) {
          liveVRef.current.textContent = targetMeta.node?.isGround
            ? '0 V'
            : isLaplaceLive
              ? formatEngValue(vVal, 'V', { signed: true })
              : formatWithScale(vVal, targetMeta.vUnitScale, { signed: true });
        }

        // Exact KCL segment current
        let iVal = 0;
        if (isLaplaceLive && t < 0 && laplacePreData) {
          const preSeg = laplacePreData.flowBefore.segments.find(
            (s) =>
              (s.ax === seg.ax && s.ay === seg.ay && s.bx === seg.bx && s.by === seg.by) ||
              (s.ax === seg.bx && s.ay === seg.by && s.bx === seg.ax && s.by === seg.ay)
          );
          if (preSeg) {
            const raw = evaluateSegmentCurrent(preSeg, compI);
            const sameDir = preSeg.ax === seg.ax && preSeg.ay === seg.ay;
            iVal = sameDir ? raw : -raw;
          }
        } else {
          iVal = evaluateSegmentCurrent(seg, compI);
        }

        if (liveIRef.current) {
          const arrow = currentDirectionArrow(seg.ax, seg.ay, seg.bx, seg.by, iVal);
          const magStr = isLaplaceLive
            ? formatEngValue(Math.abs(iVal), 'A')
            : formatWithScale(iVal, targetMeta.iUnitScale, { absolute: true });
          liveIRef.current.textContent = arrow ? `${magStr} ${arrow}` : magStr;
        }
      } else if (targetMeta.kind === 'junction') {
        const vVal = nodeV[targetMeta.nodeId] ?? 0;
        if (vDotRef.current) {
          vDotRef.current.style.backgroundColor = voltageToColor(vVal, vScale, theme);
        }
        if (liveVRef.current) {
          liveVRef.current.textContent = targetMeta.node?.isGround
            ? '0 V'
            : isLaplaceLive
              ? formatEngValue(vVal, 'V', { signed: true })
              : formatWithScale(vVal, targetMeta.vUnitScale, { signed: true });
        }
      } else {
        const comp = targetMeta.comp;
        if (comp.kind === 'terminal') {
          const nid = targetMeta.terminalNode?.nodeId ?? 0;
          const vVal = nodeV[nid] ?? 0;
          if (vDotRef.current) {
            vDotRef.current.style.backgroundColor = voltageToColor(vVal, vScale, theme);
          }
          if (liveVRef.current) {
            liveVRef.current.textContent = targetMeta.terminalNode?.isGround
              ? '0 V'
              : isLaplaceLive
                ? formatEngValue(vVal, 'V', { signed: true })
                : formatWithScale(vVal, targetMeta.vUnitScale, { signed: true });
          }
        } else if (comp.kind !== 'ground') {
          const uVal = compU[comp.id] ?? 0;
          const iVal = compI[comp.id] ?? 0;
          if (liveURef.current) {
            liveURef.current.textContent = isLaplaceLive
              ? formatEngValue(uVal, 'V', { signed: true })
              : formatWithScale(uVal, targetMeta.uUnitScale, { signed: true });
          }
          if (liveIRef.current) {
            liveIRef.current.textContent = isLaplaceLive
              ? formatEngValue(iVal, 'A', { signed: true })
              : formatWithScale(iVal, targetMeta.iUnitScale, { signed: true });
          }
          if (livePRef.current && isLaplaceLive) {
            const pVal = uVal * iVal;
            livePRef.current.textContent = formatEngValue(pVal, 'W', { signed: true });
          }
        }
      }
    });

    return unsub;
  }, [
    simClock,
    targetKey,
    targetMeta,
    simResult,
    isLaplaceLive,
    laplaceResult,
    laplacePreData,
    compIdByLabel,
    vScale,
    theme,
  ]);

  // Compute smart clamped screen coordinates inside the visible canvas pane
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const paneRect =
    typeof document !== 'undefined'
      ? document.querySelector('.app-canvas-pane')?.getBoundingClientRect()
      : null;
  const leftLimit = paneRect ? Math.max(8, paneRect.left + 8) : 12;
  const rightLimit = paneRect ? Math.min(vw - 8, paneRect.right - 8) : vw - (inspectorOpen ? 386 : 52);
  const topLimit = paneRect ? Math.max(8, paneRect.top + 8) : 52;
  const bottomLimit = paneRect ? Math.min(vh - 8, paneRect.bottom - 8) : vh - 44;

  let left = clientPos.x + 16;
  if (left + boxSize.w > rightLimit) {
    left = Math.max(leftLimit, clientPos.x - boxSize.w - 14);
  }
  if (left < leftLimit) left = leftLimit;
  let top = clientPos.y - 14;
  if (top + boxSize.h > bottomLimit) {
    top = Math.max(topLimit, clientPos.y - boxSize.h - 10);
  }
  if (top < topLimit) {
    top = topLimit;
  }

  /* ==========================================================================
   * Render Body by Target Kind
   * ======================================================================== */

  const renderWireBody = () => {
    if (targetMeta.kind !== 'wire' || target.kind !== 'wire') return null;
    const { node, nodeRms, segCurr } = targetMeta;
    const isGround = node?.isGround ?? false;
    const title = isGround ? 'Masa (GND)' : node ? `Węzeł ${node.name}` : 'Przewód';

    const dcVText = node
      ? isGround
        ? '0 V'
        : formatEngValue(node.potential.re, 'V')
      : '—';
    const rmsVText = isGround
      ? '0 V'
      : isAc && node
        ? formatPhasorCompact(node.potential, 'V')
        : formatEngValue(nodeRms, 'V');

    const dcIVal = segCurr.primaryPhasor.re;
    const dcIArrow = currentDirectionArrow(
      target.segment.ax,
      target.segment.ay,
      target.segment.bx,
      target.segment.by,
      dcIVal
    );
    const dcIText =
      Math.abs(dcIVal) < 1e-9
        ? '0 A'
        : `${formatEngValue(Math.abs(dcIVal), 'A')}${dcIArrow ? ` ${dcIArrow}` : ''}`;
    const rmsIText = isAc
      ? formatPhasorCompact(segCurr.primaryPhasor, 'A')
      : formatEngValue(segCurr.totalRms, 'A');

    return (
      <>
        <div className="probe-header">
          <div className="probe-title-row">
            <span ref={vDotRef} className="probe-v-dot" />
            <span className="probe-title">{title}</span>
          </div>
          <span className="probe-tag">
            {isLaplaceLive ? <span ref={phaseTagRef}>t ≥ 0</span> : 'przewód'}
          </span>
        </div>

        {!simResult.ok && !isLaplaceLive ? (
          <div className="probe-empty">Brak symulacji — sprawdź wskazówki u góry</div>
        ) : hasTwoCols ? (
          <div className="probe-grid probe-grid-2col">
            <div className="probe-col-head" />
            <div className="probe-col-head">chwilowe</div>
            <div className="probe-col-head">skuteczne</div>

            <div className="probe-label">Potencjał</div>
            <div className="probe-val-live">
              <span ref={liveVRef}>—</span>
            </div>
            <div className="probe-val-rms">{rmsVText}</div>

            <div className="probe-label">Prąd</div>
            <div className="probe-val-live">
              <span ref={liveIRef}>—</span>
            </div>
            <div className="probe-val-rms">{rmsIText}</div>
          </div>
        ) : (
          <div className="probe-grid probe-grid-1col">
            <div className="probe-label">Potencjał</div>
            <div className="probe-val-live">
              {isLaplaceLive ? <span ref={liveVRef}>—</span> : dcVText}
            </div>

            <div className="probe-label">Prąd</div>
            <div className="probe-val-live">
              {isLaplaceLive ? <span ref={liveIRef}>—</span> : dcIText}
            </div>
          </div>
        )}
      </>
    );
  };

  const renderJunctionBody = () => {
    if (targetMeta.kind !== 'junction' || target.kind !== 'junction') return null;
    const { node, nodeRms } = targetMeta;
    const isGround = node?.isGround ?? false;
    const title = isGround ? 'Masa (GND)' : node ? `Węzeł ${node.name}` : 'Węzeł';

    const dcVText = node
      ? isGround
        ? '0 V'
        : formatEngValue(node.potential.re, 'V')
      : '—';
    const rmsVText = isGround
      ? '0 V'
      : isAc && node
        ? formatPhasorCompact(node.potential, 'V')
        : formatEngValue(nodeRms, 'V');

    return (
      <>
        <div className="probe-header">
          <div className="probe-title-row">
            <span ref={vDotRef} className="probe-v-dot" />
            <span className="probe-title">{title}</span>
          </div>
          <span className="probe-tag">
            {isLaplaceLive ? <span ref={phaseTagRef}>t ≥ 0</span> : 'węzeł'}
          </span>
        </div>

        {!simResult.ok && !isLaplaceLive ? (
          <div className="probe-empty">Brak symulacji — sprawdź wskazówki u góry</div>
        ) : hasTwoCols ? (
          <div className="probe-grid probe-grid-2col">
            <div className="probe-col-head" />
            <div className="probe-col-head">chwilowe</div>
            <div className="probe-col-head">skuteczne</div>

            <div className="probe-label">Potencjał</div>
            <div className="probe-val-live">
              <span ref={liveVRef}>—</span>
            </div>
            <div className="probe-val-rms">{rmsVText}</div>
          </div>
        ) : (
          <div className="probe-grid probe-grid-1col">
            <div className="probe-label">Potencjał</div>
            <div className="probe-val-live">
              {isLaplaceLive ? <span ref={liveVRef}>—</span> : dcVText}
            </div>
          </div>
        )}

        {target.connectedLabels.length > 0 && (
          <div className="probe-meta-row">
            <span className="probe-label">Gałęzie</span>
            <span className="probe-meta-val">{target.connectedLabels.join(', ')}</span>
          </div>
        )}
      </>
    );
  };

  const renderComponentBody = () => {
    if (targetMeta.kind !== 'component') return null;
    const { comp, specInfo, branch, terminalNode, terminalRms, uRms, iRms } = targetMeta;

    // Ground
    if (comp.kind === 'ground') {
      return (
        <>
          <div className="probe-header">
            <div className="probe-title-row">
              <span className="probe-title">GND</span>
              <span className="probe-type">{specInfo.typeName}</span>
            </div>
          </div>
          <div className="probe-grid probe-grid-1col">
            <div className="probe-label">Potencjał</div>
            <div className="probe-val-live">0 V</div>
          </div>
        </>
      );
    }

    // Terminal (A, B, ...)
    if (comp.kind === 'terminal') {
      const isGround = terminalNode?.isGround ?? false;
      const dcVText = terminalNode
        ? isGround
          ? '0 V'
          : formatEngValue(terminalNode.potential.re, 'V')
        : '—';
      const rmsVText = isGround
        ? '0 V'
        : isAc && terminalNode
          ? formatPhasorCompact(terminalNode.potential, 'V')
          : formatEngValue(terminalRms, 'V');

      return (
        <>
          <div className="probe-header">
            <div className="probe-title-row">
              <span ref={vDotRef} className="probe-v-dot" />
              <span className="probe-title">{comp.label}</span>
              <span className="probe-type">{specInfo.typeName}</span>
            </div>
            {isLaplaceLive && (
              <span className="probe-tag">
                <span ref={phaseTagRef}>t ≥ 0</span>
              </span>
            )}
          </div>
          {!simResult.ok && !isLaplaceLive ? (
            <div className="probe-empty">Brak symulacji — sprawdź wskazówki u góry</div>
          ) : hasTwoCols ? (
            <div className="probe-grid probe-grid-2col">
              <div className="probe-col-head" />
              <div className="probe-col-head">chwilowe</div>
              <div className="probe-col-head">skuteczne</div>

              <div className="probe-label">Potencjał</div>
              <div className="probe-val-live">
                <span ref={liveVRef}>—</span>
              </div>
              <div className="probe-val-rms">{rmsVText}</div>
            </div>
          ) : (
            <div className="probe-grid probe-grid-1col">
              <div className="probe-label">Potencjał</div>
              <div className="probe-val-live">
                {isLaplaceLive ? <span ref={liveVRef}>—</span> : dcVText}
              </div>
            </div>
          )}
        </>
      );
    }

    // Standard 2-terminal / 3-terminal components
    const showPower = comp.kind !== 'voltmeter' && comp.kind !== 'ammeter';
    const showReactive = showPower && hasTwoCols && branch && Math.abs(branch.reactivePower) > 1e-6;
    const showImpedance =
      isAc &&
      branch?.impedance &&
      ['resistor', 'inductor', 'capacitor'].includes(comp.kind) &&
      cAbs(branch.impedance) < 1e12;

    const rmsUText = branch
      ? isAc
        ? formatPhasorCompact(branch.voltage, 'V')
        : formatEngValue(uRms, 'V')
      : '—';
    const rmsIText = branch
      ? isAc
        ? formatPhasorCompact(branch.current, 'A')
        : formatEngValue(iRms, 'A')
      : '—';

    return (
      <>
        <div className="probe-header">
          <div className="probe-title-row">
            <span className="probe-title">{comp.label}</span>
            <span className="probe-type">{specInfo.typeName}</span>
          </div>
          {isLaplaceLive && (
            <span className="probe-tag">
              <span ref={phaseTagRef}>t ≥ 0</span>
            </span>
          )}
        </div>

        {specInfo.spec && <div className="probe-spec">{specInfo.spec}</div>}

        {!simResult.ok && !isLaplaceLive ? (
          <div className="probe-empty">Brak symulacji — sprawdź wskazówki u góry</div>
        ) : !branch && !isLaplaceLive ? null : hasTwoCols ? (
          <div className="probe-grid probe-grid-2col">
            <div className="probe-col-head" />
            <div className="probe-col-head">chwilowe</div>
            <div className="probe-col-head">skuteczne</div>

            <div className="probe-label">Napięcie</div>
            <div className="probe-val-live">
              <span ref={liveURef}>—</span>
            </div>
            <div className="probe-val-rms">{rmsUText}</div>

            <div className="probe-label">Prąd</div>
            <div className="probe-val-live">
              <span ref={liveIRef}>—</span>
            </div>
            <div className="probe-val-rms">{rmsIText}</div>

            {showPower && branch && (
              <>
                <div className="probe-label">{showReactive ? 'Moc P' : 'Moc'}</div>
                <div className="probe-val-span2">
                  {formatEngValue(branch.activePower, 'W')}
                </div>
              </>
            )}

            {showReactive && branch && (
              <>
                <div className="probe-label">Moc bierna Q</div>
                <div className="probe-val-span2">
                  {formatEngValue(branch.reactivePower, 'var')}
                </div>
              </>
            )}

            {showImpedance && branch?.impedance && (
              <>
                <div className="probe-label">Impedancja Z</div>
                <div className="probe-val-span2">
                  {formatImpedanceCompact(branch.impedance)}
                </div>
              </>
            )}
          </div>
        ) : (
          <div className="probe-grid probe-grid-1col">
            <div className="probe-label">Napięcie</div>
            <div className="probe-val-live">
              {isLaplaceLive ? (
                <span ref={liveURef}>—</span>
              ) : branch ? (
                formatEngValue(branch.voltage.re, 'V')
              ) : (
                '—'
              )}
            </div>

            <div className="probe-label">Prąd</div>
            <div className="probe-val-live">
              {isLaplaceLive ? (
                <span ref={liveIRef}>—</span>
              ) : branch ? (
                formatEngValue(branch.current.re, 'A')
              ) : (
                '—'
              )}
            </div>

            {showPower && (
              <>
                <div className="probe-label">Moc</div>
                <div className="probe-val-live">
                  {isLaplaceLive ? (
                    <span ref={livePRef}>—</span>
                  ) : branch ? (
                    formatEngValue(branch.activePower, 'W')
                  ) : (
                    '—'
                  )}
                </div>
              </>
            )}
          </div>
        )}
        <div className="probe-hint">
          {comp.kind === 'switch_spst' || comp.kind === 'switch_spdt'
            ? 'Dwuklik przełącza stan i otwiera opcje · klik = zaznaczenie'
            : 'Klik = zaznaczenie · dwuklik = edycja wartości i opcji'}
        </div>
      </>
    );
  };

  return (
    <div
      ref={boxRef}
      className="circuit-probe-tooltip"
      style={{
        left,
        top,
      }}
      role="tooltip"
    >
      {target.kind === 'wire' && renderWireBody()}
      {target.kind === 'junction' && renderJunctionBody()}
      {target.kind === 'component' && renderComponentBody()}
    </div>
  );
};
