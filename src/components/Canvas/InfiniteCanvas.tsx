import React, { useRef, useState, useCallback, useEffect, useMemo } from 'react';
import {
  type ComponentKind,
  type WirePoint,
  GRID_SIZE,
  getComponentWorldPins,
} from '../../types/circuit';
import { snapGrid, type WorkspaceStore } from '../../store/useWorkspaceStore';
import { CircuitSymbol } from './CircuitSymbol';
import { SimulationOverlay } from './SimulationOverlay';
import { CircuitProbeTooltip } from './CircuitProbeTooltip';
import { MathBlockView } from './MathBlockView';
import { PlotBlockView } from './PlotBlockView';
import { NoteBlockView } from './NoteBlockView';
import { cAbs, cArgDeg, cIsReal, fmtNumPlain, fmtDeg } from '../../engine/complex';
import { buildWireFlowModel } from '../../engine/circuit/wireFlow';
import { buildNetlist } from '../../engine/circuit/netlist';
import { solveCircuitAtOmega } from '../../engine/circuit/mna';
import { computeMultiFreqRms, findCircuitProbeTarget } from '../../engine/circuit/probe';

const TOOL_HINTS: Partial<Record<string, string>> = {
  wire: 'Kliknij punkt startowy (lub pin), potem punkt końcowy · X zmienia załamanie · Esc kończy',
  resistor: 'Kliknij na planszę, aby wstawić Rezystor · Tab / PPM obraca · Shift pozwala wstawić kilka',
  inductor: 'Kliknij na planszę, aby wstawić Cewkę · Tab / PPM obraca · Shift pozwala wstawić kilka',
  capacitor: 'Kliknij na planszę, aby wstawić Kondensator · Tab / PPM obraca · Shift pozwala wstawić kilka',
  voltage_source: 'Kliknij, aby wstawić Źródło napięciowe E (strzałka od − do +) · Tab obraca',
  current_source: 'Kliknij, aby wstawić Źródło prądowe J · Tab obraca',
  vcvs: 'Kliknij, aby wstawić źródło sterowane VCVS · element sterujący wybierzesz w panelu po prawej',
  vccs: 'Kliknij, aby wstawić źródło sterowane VCCS · element sterujący wybierzesz w panelu po prawej',
  ccvs: 'Kliknij, aby wstawić źródło sterowane CCVS · element sterujący wybierzesz w panelu po prawej',
  cccs: 'Kliknij, aby wstawić źródło sterowane CCCS · element sterujący wybierzesz w panelu po prawej',
  switch_spst: 'Kliknij, aby wstawić Klucz K (dwuklik przełącza otwarty/zamknięty, tryb t=0 w panelu)',
  switch_spdt: 'Kliknij, aby wstawić Przełącznik 1 → 2',
  ground: 'Kliknij na przewód lub pin, aby podłączyć Masę GND (0 V)',
  terminal: 'Kliknij, aby wstawić Zacisk A lub B (do analizy Thevenina / Z_AB / dopasowania mocy)',
  voltmeter: 'Kliknij, aby wstawić Woltomierz idealny',
  ammeter: 'Kliknij, aby wstawić Amperomierz idealny',
  math: 'Kliknij dowolne miejsce na planszy, aby zacząć pisać obliczenia',
  plot: 'Kliknij dowolne miejsce, aby wstawić interaktywny wykres',
  note: 'Kliknij dowolne miejsce, aby dodać notatkę',
};

interface InfiniteCanvasProps {
  store: WorkspaceStore;
  svgRef: React.RefObject<SVGSVGElement | null>;
}

const COMPONENT_TOOLS = new Set<string>([
  'resistor',
  'inductor',
  'capacitor',
  'voltage_source',
  'current_source',
  'vcvs',
  'vccs',
  'ccvs',
  'cccs',
  'switch_spst',
  'switch_spdt',
  'ground',
  'terminal',
  'voltmeter',
  'ammeter',
]);

export const InfiniteCanvas: React.FC<InfiniteCanvasProps> = ({ store, svgRef }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const { doc, tool, selection, simResult, laplaceResult, worksheetResult, methodsResult } = store;
  const vp = doc.viewport;

  const [mouseWorld, setMouseWorld] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [mouseClient, setMouseClient] = useState<{ x: number; y: number } | null>(null);
  const [pointerOverOverlay, setPointerOverOverlay] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [spaceDown, setSpaceDown] = useState(false);
  const [hoveredCompId, setHoveredCompId] = useState<string | null>(null);
  const [hoveredWireId, setHoveredWireId] = useState<string | null>(null);

  // Active wire drawing state
  const [draftWire, setDraftWire] = useState<WirePoint[] | null>(null);
  const [wireBendHorizontalFirst, setWireBendHorizontalFirst] = useState(true);

  // Precompute atomic wire segments (KCL flow) & Laplace pre-switch data once, shared by SimulationOverlay & ProbeTooltip
  const wireFlowDefault = useMemo(() => buildWireFlowModel(doc.circuit, 'dc_ac'), [doc.circuit]);
  const wireFlowPost = useMemo(
    () => (store.laplaceAnimActive ? buildWireFlowModel(doc.circuit, 't_after') : wireFlowDefault),
    [store.laplaceAnimActive, doc.circuit, wireFlowDefault]
  );
  const activeSegments = store.laplaceAnimActive ? wireFlowPost.segments : wireFlowDefault.segments;

  const laplacePreData = useMemo(() => {
    if (!store.laplaceAnimActive) return null;
    const netBefore = buildNetlist(doc.circuit, 't_before');
    const flowBefore = buildWireFlowModel(doc.circuit, 't_before', netBefore);
    const preSol =
      doc.circuit.laplaceInitMode === 'steady_state'
        ? solveCircuitAtOmega(doc.circuit, {
            omega: 0,
            phase: 't_before',
            netlist: netBefore,
            env: store.mathRealEnv,
          })
        : null;
    return { flowBefore, preSol };
  }, [store.laplaceAnimActive, doc.circuit, store.mathRealEnv]);

  // Shared reference voltage scale for consistent wire & probe tooltip polarity coloring
  const voltageColorScale = useMemo(() => {
    let maxV = 1;
    if (simResult.ok) {
      const mult = simResult.mode === 'dc' ? 1 : Math.SQRT2;
      for (const n of simResult.nodes) {
        const mag = computeMultiFreqRms(n.harmonics.map((h) => h.potential)) * mult;
        if (mag > maxV) maxV = mag;
      }
    }
    if (store.laplaceAnimActive && laplaceResult?.ok) {
      for (const sig of Object.values(laplaceResult.signals)) {
        if (sig.targetKind === 'current') continue;
        for (const sampleT of [0, 0.2, 0.8, 2, 5]) {
          const val = Math.abs(sig.evalTime(sampleT));
          if (Number.isFinite(val) && val < 1e4 && val > maxV) maxV = val;
        }
      }
    }
    return Math.max(1, maxV);
  }, [simResult, store.laplaceAnimActive, laplaceResult]);

  const clientToWorld = useCallback(
    (clientX: number, clientY: number) => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      return {
        x: (clientX - rect.left - vp.x) / vp.zoom,
        y: (clientY - rect.top - vp.y) / vp.zoom,
      };
    },
    [vp.x, vp.y, vp.zoom]
  );

  // Build lookup of all component pin coordinates for snapping wire endpoints
  const allPins = useMemo(() => {
    const map = new Map<string, { x: number; y: number; compId: string; pinIdx: number }>();
    for (const comp of doc.circuit.components) {
      for (const p of getComponentWorldPins(comp)) {
        map.set(`${p.x},${p.y}`, { x: p.x, y: p.y, compId: comp.id, pinIdx: p.index });
      }
    }
    return map;
  }, [doc.circuit.components]);

  // Lookup dot polarity per inductor from couplings
  const inductorDotMap = useMemo(() => {
    const m = new Map<string, 0 | 1>();
    for (const cp of doc.circuit.couplings) {
      m.set(cp.l1Id, cp.dot1);
      m.set(cp.l2Id, cp.dot2);
    }
    return m;
  }, [doc.circuit.couplings]);

  // Lookup sensed components for controlled sources
  const sensedControlMap = useMemo(() => {
    const m = new Map<string, 'voltage' | 'current'>();
    for (const comp of doc.circuit.components) {
      if (!comp.controlRef) continue;
      const target = doc.circuit.components.find(
        (x) => x.id === comp.controlRef || x.label === comp.controlRef
      );
      if (!target) continue;
      if (comp.kind === 'vcvs' || comp.kind === 'vccs') m.set(target.id, 'voltage');
      if (comp.kind === 'ccvs' || comp.kind === 'cccs') m.set(target.id, 'current');
    }
    return m;
  }, [doc.circuit.components]);

  // Highlighted mesh components from MPO hover
  const highlightedMeshCompIds = useMemo(() => {
    if (!store.highlightedMeshId || !methodsResult?.ok) return new Set<string>();
    const mesh = methodsResult.mpo.meshes.find((m) => m.id === store.highlightedMeshId);
    return new Set(mesh?.componentIds ?? []);
  }, [store.highlightedMeshId, methodsResult]);

  // Spacebar pan + wire bend flip + cancel draft
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        setSpaceDown(true);
      } else if (e.key === 'x' || e.key === 'X') {
        setWireBendHorizontalFirst((b) => !b);
      } else if (e.key === 'Escape') {
        if (draftWire) {
          setDraftWire(null);
        } else {
          store.setTool('select');
          store.setSelection(null);
          store.setEditingMathId(null);
          store.setEditingNoteId(null);
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpaceDown(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [draftWire, store]);

  // Wheel zoom anchored at mouse cursor
  const handleWheel = useCallback(
    (e: React.WheelEvent) => {
      // Allow scrolling inside plot config / textareas
      if ((e.target as HTMLElement)?.closest('.plot-block, textarea, input')) return;
      e.preventDefault();
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const factor = e.deltaY < 0 ? 1.1 : 1 / 1.1;
      store.setViewport((prev) => {
        const nextZoom = Math.min(3, Math.max(0.3, prev.zoom * factor));
        const scale = nextZoom / prev.zoom;
        return {
          zoom: nextZoom,
          x: mx - (mx - prev.x) * scale,
          y: my - (my - prev.y) * scale,
        };
      });
    },
    [store]
  );

  const startPan = useCallback(
    (e: React.PointerEvent) => {
      const startX = e.clientX;
      const startY = e.clientY;
      const initVpX = vp.x;
      const initVpY = vp.y;
      setIsDragging(true);
      const onMove = (ev: PointerEvent) => {
        store.setViewport((prev) => ({
          ...prev,
          x: initVpX + (ev.clientX - startX),
          y: initVpY + (ev.clientY - startY),
        }));
      };
      const onUp = () => {
        setIsDragging(false);
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    },
    [vp.x, vp.y, store]
  );

  // Build orthogonal preview points from draftWire + current mouse grid
  const computeWirePreviewPoints = useCallback(
    (pts: WirePoint[], curX: number, curY: number): WirePoint[] => {
      const last = pts[pts.length - 1];
      if (last.x === curX || last.y === curY) {
        return [...pts, { x: curX, y: curY }];
      }
      const corner = wireBendHorizontalFirst ? { x: curX, y: last.y } : { x: last.x, y: curY };
      return [...pts, corner, { x: curX, y: curY }];
    },
    [wireBendHorizontalFirst]
  );

  const handleCanvasPointerDown = (e: React.PointerEvent) => {
    // Middle click or spacebar or pan tool -> pan
    if (e.button === 1 || spaceDown || tool === 'pan') {
      e.preventDefault();
      startPan(e);
      return;
    }

    // Right click: rotate placement or cancel wire
    if (e.button === 2) {
      e.preventDefault();
      if (draftWire) {
        if (draftWire.length >= 2) store.addWire(draftWire);
        setDraftWire(null);
      } else if (COMPONENT_TOOLS.has(tool)) {
        store.rotateSelectedOrPlacement();
      }
      return;
    }

    if (e.button !== 0) return;

    const wPt = clientToWorld(e.clientX, e.clientY);
    const gx = snapGrid(wPt.x);
    const gy = snapGrid(wPt.y);

    // Finish or extend active wire
    if (tool === 'wire' || draftWire) {
      if (!draftWire) {
        setDraftWire([{ x: gx, y: gy }]);
      } else {
        const full = computeWirePreviewPoints(draftWire, gx, gy);
        const key = `${gx},${gy}`;
        const hitPin = allPins.has(key);
        const hitExistingWire = doc.circuit.wires.some((wire) =>
          wire.points.some((p) => p.x === gx && p.y === gy)
        );
        if (hitPin || hitExistingWire || (gx === draftWire[draftWire.length - 1].x && gy === draftWire[draftWire.length - 1].y)) {
          store.addWire(full);
          setDraftWire(null);
        } else {
          setDraftWire(full);
        }
      }
      return;
    }

    // Place circuit component (auto-return to Select unless Shift is held — beginner-friendly!)
    if (COMPONENT_TOOLS.has(tool)) {
      store.addComponent(tool as ComponentKind, gx, gy);
      if (!e.shiftKey) {
        store.setTool('select');
      }
      return;
    }

    // Place Math block
    if (tool === 'math') {
      store.addMathBlock(wPt.x, wPt.y - 12, '');
      store.setTool('select');
      return;
    }

    // Place Plot block
    if (tool === 'plot') {
      store.addPlotBlock(wPt.x, wPt.y);
      store.setTool('select');
      return;
    }

    // Place Note block
    if (tool === 'note') {
      store.addNoteBlock(wPt.x, wPt.y - 10, '');
      store.setTool('select');
      return;
    }

    // Empty canvas click in Select mode -> deselect & allow panning by dragging empty background!
    store.setSelection(null);
    store.setEditingMathId(null);
    store.setEditingNoteId(null);
    startPan(e);
  };

  const handleCanvasDoubleClick = (e: React.MouseEvent) => {
    if (draftWire) {
      if (draftWire.length >= 2) store.addWire(draftWire);
      setDraftWire(null);
      return;
    }
    if (tool !== 'select') return;
    // Double-click empty canvas -> spawn Math Block right under cursor! (SMath / Symbolical magic!)
    const wPt = clientToWorld(e.clientX, e.clientY);
    store.addMathBlock(wPt.x, wPt.y - 14, '');
  };

  const handleCanvasPointerMove = (e: React.PointerEvent) => {
    const wPt = clientToWorld(e.clientX, e.clientY);
    setMouseWorld(wPt);
    setMouseClient({ x: e.clientX, y: e.clientY });
    const overOverlay = Boolean(
      (e.target as HTMLElement | null)?.closest('.math-block, .plot-block, .note-block, .chrome-bar, .inspector-drawer')
    );
    setPointerOverOverlay(overOverlay);
  };

  const handleCanvasPointerLeave = () => {
    setMouseClient(null);
    setPointerOverOverlay(false);
    setHoveredCompId(null);
    setHoveredWireId(null);
  };

  // Start dragging a component on the grid
  const startComponentDrag = (compId: string, e: React.PointerEvent) => {
    if (tool !== 'select' || spaceDown || e.button !== 0) return;
    e.stopPropagation();
    const comp = doc.circuit.components.find((x) => x.id === compId);
    if (!comp) return;
    store.setSelection({ type: 'component', id: compId });
    store.setInspectorOpen(true);

    const startWorld = clientToWorld(e.clientX, e.clientY);
    const origX = comp.x;
    const origY = comp.y;
    let moved = false;
    setIsDragging(true);

    const onMove = (ev: PointerEvent) => {
      const cur = clientToWorld(ev.clientX, ev.clientY);
      const nx = snapGrid(origX + (cur.x - startWorld.x));
      const ny = snapGrid(origY + (cur.y - startWorld.y));
      if (nx !== origX || ny !== origY) {
        if (!moved) {
          store.pushUndoSnapshot();
          moved = true;
        }
        store.moveComponentWithWires(compId, nx, ny);
      }
    };
    const onUp = () => {
      setIsDragging(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Start dragging an HTML block (math, plot, note)
  const startBlockDrag = (
    kind: 'math' | 'plot' | 'note',
    id: string,
    origX: number,
    origY: number,
    e: React.PointerEvent
  ) => {
    if (spaceDown || e.button !== 0) return;
    const startClientX = e.clientX;
    const startClientY = e.clientY;
    let moved = false;
    setIsDragging(true);

    const onMove = (ev: PointerEvent) => {
      const dx = (ev.clientX - startClientX) / vp.zoom;
      const dy = (ev.clientY - startClientY) / vp.zoom;
      if (!moved && Math.hypot(dx, dy) > 3) {
        store.pushUndoSnapshot();
        moved = true;
      }
      if (moved) {
        const nx = Math.round(origX + dx);
        const ny = Math.round(origY + dy);
        if (kind === 'math') store.updateMathBlock(id, { x: nx, y: ny }, true);
        if (kind === 'plot') store.updatePlotBlock(id, { x: nx, y: ny }, true);
        if (kind === 'note') store.updateNoteBlock(id, { x: nx, y: ny }, true);
      }
    };
    const onUp = () => {
      setIsDragging(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Start or finish wire directly from a component pin!
  const handlePinPointerDown = (compId: string, pinIdx: number, e: React.PointerEvent) => {
    if (spaceDown || e.button !== 0) return;
    const comp = doc.circuit.components.find((x) => x.id === compId);
    if (!comp) return;
    const pin = getComponentWorldPins(comp)[pinIdx];
    if (!pin) return;

    if (!draftWire) {
      setDraftWire([{ x: pin.x, y: pin.y }]);
    } else {
      const full = computeWirePreviewPoints(draftWire, pin.x, pin.y);
      store.addWire(full);
      setDraftWire(null);
    }
  };

  // Unified geometric circuit probe (works on ANY component, junction, or point along any wire!)
  const probeTarget = useMemo(() => {
    if (isDragging || spaceDown || draftWire || tool !== 'select' || pointerOverOverlay || !mouseClient) {
      return null;
    }
    return findCircuitProbeTarget(
      mouseWorld.x,
      mouseWorld.y,
      vp.zoom,
      doc.circuit,
      simResult,
      activeSegments
    );
  }, [
    isDragging,
    spaceDown,
    draftWire,
    tool,
    pointerOverOverlay,
    mouseClient,
    mouseWorld.x,
    mouseWorld.y,
    vp.zoom,
    doc.circuit,
    simResult,
    activeSegments,
  ]);

  const gridSpacing = GRID_SIZE * vp.zoom;
  const cursorStyle = spaceDown || tool === 'pan'
    ? 'grab'
    : tool === 'wire' || draftWire
      ? 'crosshair'
      : tool === 'math' || tool === 'note'
        ? 'text'
        : COMPONENT_TOOLS.has(tool)
          ? 'copy'
          : 'default';

  const snapCurX = snapGrid(mouseWorld.x);
  const snapCurY = snapGrid(mouseWorld.y);

  return (
    <div
      ref={containerRef}
      style={{
        position: 'fixed',
        inset: 'var(--canvas-top, 0px) 0 0',
        overflow: 'hidden',
        cursor: cursorStyle,
        backgroundColor: 'var(--bg-canvas)',
        backgroundImage: store.showGrid
          ? `radial-gradient(circle, var(--bg-grid-dot) 1px, transparent 1px)`
          : 'none',
        backgroundSize: `${gridSpacing}px ${gridSpacing}px`,
        backgroundPosition: `${vp.x % gridSpacing}px ${vp.y % gridSpacing}px`,
      }}
      onWheel={handleWheel}
      onPointerDown={handleCanvasPointerDown}
      onPointerMove={handleCanvasPointerMove}
      onPointerLeave={handleCanvasPointerLeave}
      onDoubleClick={handleCanvasDoubleClick}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* ==================== SVG SCHEMATIC LAYER ==================== */}
      <svg
        ref={svgRef}
        width="100%"
        height="100%"
        style={{ position: 'absolute', inset: 0, pointerEvents: 'all' }}
      >
        <g transform={`translate(${vp.x}, ${vp.y}) scale(${vp.zoom})`}>
          {/* 1. Wires */}
          {doc.circuit.wires.map((wire) => {
            const isSel = selection?.type === 'wire' && selection.id === wire.id;
            const isHov = hoveredWireId === wire.id;
            const ptsStr = wire.points.map((p) => `${p.x},${p.y}`).join(' ');
            return (
              <g key={wire.id}>
                {/* Wide invisible hit target */}
                <polyline
                  points={ptsStr}
                  fill="none"
                  stroke="transparent"
                  strokeWidth={12}
                  style={{ cursor: tool === 'wire' ? 'crosshair' : 'pointer' }}
                  onMouseEnter={() => setHoveredWireId(wire.id)}
                  onMouseLeave={() => setHoveredWireId(null)}
                  onPointerDown={(e) => {
                    if (tool === 'wire' || draftWire) return; // let canvas handle wire junction click
                    if (e.button !== 0 || spaceDown) return;
                    e.stopPropagation();
                    store.setSelection({ type: 'wire', id: wire.id });
                  }}
                />
                {isSel && (
                  <polyline
                    points={ptsStr}
                    fill="none"
                    stroke="var(--accent-soft)"
                    strokeWidth={7}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    pointerEvents="none"
                  />
                )}
                <polyline
                  points={ptsStr}
                  fill="none"
                  stroke={isSel || isHov ? 'var(--accent)' : 'var(--ink)'}
                  strokeWidth={isSel ? 2.6 : 1.75}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  pointerEvents="none"
                />
              </g>
            );
          })}

          {/* 2. Automatic Junction Dots */}
          {simResult.junctions.map((j, idx) => (
            <circle
              key={`j_${idx}`}
              cx={j.x}
              cy={j.y}
              r={3.2}
              fill="var(--ink)"
              pointerEvents="none"
            />
          ))}

          {/* 3. Mutual Inductance Coupling Arcs */}
          {doc.circuit.couplings.map((cp) => {
            const l1 = doc.circuit.components.find((x) => x.id === cp.l1Id);
            const l2 = doc.circuit.components.find((x) => x.id === cp.l2Id);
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
                  {store.showAnnotations ? `${cp.label} = ${cp.mExpr} H` : cp.label}
                </text>
              </g>
            );
          })}

          {/* 4. Node Potential Annotations (only when opt-in annotations enabled) */}
          {store.showAnnotations &&
            simResult.ok &&
            simResult.nodes
              .filter((n) => !n.isGround && n.name !== '0')
              .map((n) => {
                // Only show node potentials cleanly on nodes that have a terminal or significant non-zero voltage
                const isNamed = !/^V\d+$/.test(n.name);
                if (!isNamed && simResult.nodes.length > 8) return null;
                const valStr =
                  simResult.mode === 'multi_freq'
                    ? `${fmtNumPlain(computeMultiFreqRms(n.harmonics.map((h) => h.potential)), 3)} V`
                    : simResult.mode === 'dc' || cIsReal(n.potential, 1e-6)
                      ? `${fmtNumPlain(n.potential.re, 3)} V`
                      : `${fmtNumPlain(cAbs(n.potential), 3)}∠${fmtDeg(cArgDeg(n.potential), 0)}° V`;
                return (
                  <g key={`nd_${n.nodeId}`} pointerEvents="none">
                    <text
                      x={n.anchor.x + 6}
                      y={n.anchor.y - 7}
                      fontSize="9.5"
                      fontFamily="var(--font-mono)"
                      fill="var(--accent)"
                    >
                      {n.name}: {valStr}
                    </text>
                  </g>
                );
              })}

          {/* 5. Circuit Components */}
          {doc.circuit.components.map((comp) => (
            <CircuitSymbol
              key={comp.id}
              comp={comp}
              selected={selection?.type === 'component' && selection.id === comp.id}
              hovered={
                hoveredCompId === comp.id ||
                (probeTarget?.kind === 'component' && probeTarget.comp.id === comp.id)
              }
              highlightedMesh={highlightedMeshCompIds.has(comp.id)}
              showAnnotations={store.showAnnotations}
              branchResult={simResult.branches[comp.id]}
              simMode={simResult.mode}
              hasDot={inductorDotMap.get(comp.id) ?? null}
              isSensedControl={sensedControlMap.get(comp.id) ?? null}
              onPointerDown={(e) => startComponentDrag(comp.id, e)}
              onPinPointerDown={(pinIdx, e) => handlePinPointerDown(comp.id, pinIdx, e)}
              onMouseEnter={() => setHoveredCompId(comp.id)}
              onMouseLeave={() => setHoveredCompId(null)}
              onToggleSwitch={(e) => {
                e.stopPropagation();
                if (comp.kind === 'switch_spst') {
                  const next = comp.switchMode === 'open' ? 'closed' : 'open';
                  store.updateComponent(comp.id, { switchMode: next });
                } else if (comp.kind === 'switch_spdt') {
                  const next = comp.spdtMode === 'pos1' ? 'pos2' : 'pos1';
                  store.updateComponent(comp.id, { spdtMode: next });
                }
              }}
            />
          ))}

          {/* 5b. Live Animated Physics Layer (voltage-colored wires, KCL flowing charges, C charge, L flux, R heat) */}
          <SimulationOverlay
            circuit={doc.circuit}
            simResult={simResult}
            laplaceResult={laplaceResult}
            laplaceActive={store.laplaceAnimActive}
            simClock={store.simClock}
            mathRealEnv={store.mathRealEnv}
            showCurrentFlow={store.showCurrentFlow}
            showVoltageColor={store.showVoltageColor}
            theme={store.theme}
            activeSegments={activeSegments}
            laplacePreData={laplacePreData}
            vScaleOverride={voltageColorScale}
          />

          {/* 5c. Active Hover Probe Reticle on Wire / Junction */}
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

          {/* 6. Active Draft Wire Preview + Magnetic Pin Snap Target */}
          {(tool === 'wire' || draftWire) && allPins.has(`${snapCurX},${snapCurY}`) && (
            <circle
              cx={snapCurX}
              cy={snapCurY}
              r={7.5}
              fill="var(--accent-soft)"
              stroke="var(--accent)"
              strokeWidth={1.6}
              pointerEvents="none"
            />
          )}
          {draftWire && (
            <g pointerEvents="none">
              <polyline
                points={computeWirePreviewPoints(draftWire, snapCurX, snapCurY)
                  .map((p) => `${p.x},${p.y}`)
                  .join(' ')}
                fill="none"
                stroke="var(--accent)"
                strokeWidth={1.8}
                strokeDasharray="5 3"
              />
              <circle cx={snapCurX} cy={snapCurY} r={3.5} fill="var(--accent)" />
            </g>
          )}

          {/* 7. Component Placement Ghost Preview */}
          {COMPONENT_TOOLS.has(tool) && (
            <CircuitSymbol
              comp={{
                id: '__ghost__',
                kind: tool as ComponentKind,
                label: '',
                x: snapCurX,
                y: snapCurY,
                rotation:
                  tool === 'ground'
                    ? 0
                    : tool === 'voltage_source' || tool === 'current_source'
                      ? 270
                      : store.placementRotation,
                valueExpr: '',
              }}
              selected={false}
              hovered={false}
              showAnnotations={false}
              simMode="dc"
              ghost
            />
          )}
        </g>
      </svg>

      {/* ==================== HTML OVERLAY LAYER (Math, Plots, Notes) ==================== */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          transformOrigin: '0 0',
          transform: `translate(${vp.x}px, ${vp.y}px) scale(${vp.zoom})`,
          pointerEvents: 'none',
        }}
      >
        {/* Notes */}
        {doc.noteBlocks.map((block) => (
          <div key={block.id} style={{ pointerEvents: 'auto' }}>
            <NoteBlockView
              block={block}
              selected={selection?.type === 'note' && selection.id === block.id}
              editing={store.editingNoteId === block.id}
              onSelect={() => {
                store.setSelection({ type: 'note', id: block.id });
                store.setEditingMathId(null);
              }}
              onStartEdit={() => store.setEditingNoteId(block.id)}
              onStopEdit={() => store.setEditingNoteId(null)}
              onChangeText={(text) => store.updateNoteBlock(block.id, { text }, true)}
              onDelete={() => {
                store.setSelection({ type: 'note', id: block.id });
                store.deleteSelection();
              }}
              onDragStart={(e) => startBlockDrag('note', block.id, block.x, block.y, e)}
            />
          </div>
        ))}

        {/* Math Blocks (SMath / Symbolical) */}
        {doc.mathBlocks.map((block) => (
          <div key={block.id} style={{ pointerEvents: 'auto' }}>
            <MathBlockView
              block={block}
              result={worksheetResult.results[block.id]}
              selected={selection?.type === 'math' && selection.id === block.id}
              editing={store.editingMathId === block.id}
              zoom={vp.zoom}
              onSelect={() => {
                store.setSelection({ type: 'math', id: block.id });
                store.setEditingNoteId(null);
              }}
              onStartEdit={() => store.setEditingMathId(block.id)}
              onStopEdit={() => store.setEditingMathId(null)}
              onChangeExpr={(expr) => store.updateMathBlock(block.id, { expr }, true)}
              onUpdateBlock={(patch, transient) => store.updateMathBlock(block.id, patch, transient)}
              onDelete={() => {
                store.setSelection({ type: 'math', id: block.id });
                store.deleteSelection();
              }}
              onEnterNextLine={() => {
                store.addMathBlock(block.x, block.y + 48, '');
              }}
              onDragStart={(e) => startBlockDrag('math', block.id, block.x, block.y, e)}
            />
          </div>
        ))}

        {/* Embedded Interactive Plots */}
        {doc.plotBlocks.map((plot) => (
          <div key={plot.id} style={{ pointerEvents: 'auto' }}>
            <PlotBlockView
              plot={plot}
              selected={selection?.type === 'plot' && selection.id === plot.id}
              circuit={doc.circuit}
              simResult={simResult}
              laplaceResult={laplaceResult}
              worksheetResult={worksheetResult}
              simClock={store.simClock}
              onSelect={() => {
                store.setSelection({ type: 'plot', id: plot.id });
                store.setEditingMathId(null);
                store.setEditingNoteId(null);
              }}
              onUpdate={(patch, transient) => store.updatePlotBlock(plot.id, patch, transient)}
              onDelete={() => {
                store.setSelection({ type: 'plot', id: plot.id });
                store.deleteSelection();
              }}
              onDragStart={(e) => startBlockDrag('plot', plot.id, plot.x, plot.y, e)}
            />
          </div>
        ))}
      </div>

      {/* Floating Live Circuit Measurement Tooltip */}
      {probeTarget && mouseClient && (
        <CircuitProbeTooltip
          target={probeTarget}
          clientPos={mouseClient}
          circuit={doc.circuit}
          simResult={simResult}
          laplaceResult={laplaceResult}
          laplaceActive={store.laplaceAnimActive}
          laplacePreData={laplacePreData}
          simClock={store.simClock}
          vScale={voltageColorScale}
          theme={store.theme}
          inspectorOpen={store.inspectorOpen}
        />
      )}

      {/* Contextual 1-line guidance above bottom transport bar (active tool / wire drawing hint) */}
      {(draftWire || TOOL_HINTS[tool]) && (
        <div
          className="chrome-bar"
          style={{
            position: 'fixed',
            left: '50%',
            bottom: 52,
            transform: 'translateX(-50%)',
            padding: '4px 12px',
            fontFamily: 'var(--font-sans)',
            fontSize: 11.5,
            color: 'var(--ink-muted)',
            pointerEvents: 'none',
            zIndex: 15,
            whiteSpace: 'pre',
            maxWidth: 'calc(100vw - 32px)',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {draftWire
            ? 'Kliknij punkt końcowy (lub pin) · X zmienia załamanie · Dwuklik/Esc kończy'
            : TOOL_HINTS[tool]}
        </div>
      )}
    </div>
  );
};
