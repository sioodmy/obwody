import React, { useRef, useState, useCallback, useEffect, useMemo } from 'react';
import {
  RotateCw,
  FlipHorizontal2,
  Copy,
  Trash2,
  ToggleLeft,
  AlertCircle,
  AlertTriangle,
  X,
  Zap,
  Waves,
  GitFork,
  Activity,
  Sigma,
  BookOpen,
  HelpCircle,
  Pencil,
  LineChart,
  Maximize2,
  Type,
  Plus,
  Gauge,
  Crosshair,
  Sparkles,
} from 'lucide-react';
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
import { findWireInsertion, findParallelVoltmeter } from '../../engine/circuit/insertion';
import { useCoarsePointer } from '../../hooks/useMediaQuery';
import type { SolverTarget } from '../../engine/solver/types';
import { describeComponentDirection } from '../../engine/solver/graphReduce';

/** Finger movement (px) tolerated before a touch counts as a drag instead of a tap. */
const TOUCH_SLOP = 8;
/** Hold duration (ms) that opens the context menu on touch screens. */
const LONG_PRESS_MS = 500;

function isPointOnWireSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): boolean {
  const minX = Math.min(ax, bx) - 1;
  const maxX = Math.max(ax, bx) + 1;
  const minY = Math.min(ay, by) - 1;
  const maxY = Math.max(ay, by) + 1;
  if (px < minX || px > maxX || py < minY || py > maxY) return false;
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return Math.hypot(px - ax, py - ay) <= 1;
  return Math.abs((px - ax) * dy - (py - ay) * dx) / Math.sqrt(lenSq) <= 1.0;
}

interface InfiniteCanvasProps {
  store: WorkspaceStore;
  svgRef: React.RefObject<SVGSVGElement | null>;
  onOpenPresets?: () => void;
  onOpenHelp?: () => void;
  solverActive?: boolean;
  solverTarget?: SolverTarget;
  pickingTarget?: boolean;
  onCancelPickingTarget?: () => void;
  onPickCanvasComponent?: (compId: string, explicitPick: boolean) => void;
  onPickCanvasWire?: (wireId: string) => void;
  onFlipTargetDirection?: () => void;
  onQuickEditSolverComp?: (compId: string) => void;
}

type ContextMenuState =
  | { kind: 'component'; id: string; clientX: number; clientY: number }
  | { kind: 'wire'; id: string; worldX: number; worldY: number; clientX: number; clientY: number }
  | { kind: 'canvas'; worldX: number; worldY: number; clientX: number; clientY: number }
  | null;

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

const WIRE_INSERT_TOOLS: Array<{ kind: ComponentKind; label: string }> = [
  { kind: 'resistor', label: 'Rezystor' },
  { kind: 'inductor', label: 'Cewka' },
  { kind: 'capacitor', label: 'Kondensator' },
  { kind: 'ammeter', label: 'Amperomierz' },
  { kind: 'voltmeter', label: 'Woltomierz (szeregowo)' },
];

export const InfiniteCanvas: React.FC<InfiniteCanvasProps> = ({
  store,
  svgRef,
  onOpenPresets,
  onOpenHelp,
  solverActive = false,
  solverTarget,
  pickingTarget = false,
  onCancelPickingTarget,
  onPickCanvasComponent,
  onPickCanvasWire,
  onFlipTargetDirection,
  onQuickEditSolverComp,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const { doc, tool, selection, simResult, laplaceResult, worksheetResult, methodsResult, diagnostics } = store;
  const vp = doc.viewport;
  const vpRef = useRef(vp);
  vpRef.current = vp;
  const isCoarse = useCoarsePointer();

  // Touch gesture bookkeeping (pinch-zoom, long-press, tap-vs-drag)
  const touchPointsRef = useRef(new Map<number, { x: number; y: number }>());
  const pinchRef = useRef<{
    startDist: number;
    startMid: { x: number; y: number };
    startVp: { x: number; y: number; zoom: number };
  } | null>(null);
  /** True from the moment a multi-touch / long-press gesture starts until every finger is lifted. */
  const gestureBlockedRef = useRef(false);
  /** Incremented whenever a gesture "takes over" so pending taps know they were cancelled. */
  const gestureIdRef = useRef(0);
  const lastPointerTypeRef = useRef<string>('mouse');
  const longPressRef = useRef<{ timer: number; x: number; y: number } | null>(null);

  const [mouseWorld, setMouseWorld] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [mouseClient, setMouseClient] = useState<{ x: number; y: number } | null>(null);
  const [pointerOverOverlay, setPointerOverOverlay] = useState(false);
  const placementRotation = tool === 'ground' ? 0
    : tool === 'voltage_source' || tool === 'current_source' ? 270 : store.placementRotation;
  const placementTarget = useMemo(() => COMPONENT_TOOLS.has(tool)
    ? findWireInsertion(doc.circuit, tool as ComponentKind, mouseWorld, placementRotation, Math.max(10, 8 / vp.zoom))
    : null, [doc.circuit, tool, mouseWorld, placementRotation, vp.zoom]);
  const [isDragging, setIsDragging] = useState(false);
  const [spaceDown, setSpaceDown] = useState(false);
  const [hoveredCompId, setHoveredCompId] = useState<string | null>(null);
  const [hoveredWireId, setHoveredWireId] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState>(null);
  const contextWireInsertion = useMemo(() => contextMenu?.kind === 'wire'
    ? findWireInsertion(doc.circuit, 'resistor', { x: contextMenu.worldX, y: contextMenu.worldY },
      store.placementRotation, Math.max(10, 8 / vp.zoom), contextMenu.id)
    : null, [contextMenu, doc.circuit, store.placementRotation, vp.zoom]);
  const suppressContextMenuRef = useRef(false);
  const [starterDismissed, setStarterDismissed] = useState(false);
  const [diagDismissedSig, setDiagDismissedSig] = useState<string | null>(null);

  // Reset empty-canvas starter card when user explicitly creates a new blank document
  const isDocEmpty =
    doc.circuit.components.length === 0 &&
    doc.circuit.wires.length === 0 &&
    doc.mathBlocks.length === 0 &&
    doc.plotBlocks.length === 0 &&
    doc.noteBlocks.length === 0;

  useEffect(() => {
    if (isDocEmpty) setStarterDismissed(false);
  }, [doc.id, isDocEmpty]);

  // Active wire drawing state
  const [draftWire, setDraftWire] = useState<WirePoint[] | null>(null);
  const [wireBendHorizontalFirst, setWireBendHorizontalFirst] = useState(true);

  const isPointOnAnyWire = useCallback(
    (gx: number, gy: number): boolean => {
      for (const wire of doc.circuit.wires) {
        for (let i = 0; i < wire.points.length - 1; i++) {
          const a = wire.points[i];
          const b = wire.points[i + 1];
          if (isPointOnWireSegment(gx, gy, a.x, a.y, b.x, b.y)) return true;
        }
      }
      return false;
    },
    [doc.circuit.wires]
  );

  // Build quick-insert probe chips for MathBlockView so students can click U(R1)/I(L)/Z_AB instead of guessing syntax
  const circuitProbeSuggestions = useMemo(() => {
    const list: Array<{ label: string; insert: string; title: string }> = [];
    const comps = doc.circuit.components.filter((cp) =>
      ['resistor', 'inductor', 'capacitor', 'voltage_source', 'current_source'].includes(cp.kind)
    );
    for (const cp of comps.slice(0, 3)) {
      list.push({
        label: `U(${cp.label})`,
        insert: `U(${cp.label})`,
        title: `Napięcie na elemencie ${cp.label}`,
      });
      list.push({
        label: `I(${cp.label})`,
        insert: `I(${cp.label})`,
        title: `Prąd płynący przez ${cp.label}`,
      });
    }
    if (store.twoPortResult.ok) {
      list.push({ label: 'Z_AB', insert: 'Z_AB', title: 'Impedancja / rezystancja zastępcza między zaciskami A i B' });
      list.push({ label: 'E_g', insert: 'E_g', title: 'Napięcie Thevenina między A i B' });
      if (store.twoPortResult.matching) {
        list.push({ label: 'P_max', insert: 'P_max', title: 'Maksymalna moc czynna dla dopasowania' });
      }
    }
    return list;
  }, [doc.circuit.components, store.twoPortResult]);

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
        if (contextMenu) {
          setContextMenu(null);
        } else if (draftWire) {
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
  }, [draftWire, contextMenu, store]);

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

  /**
   * Drag the viewport with the pointer that triggered `e`.
   * For touch, movement within TOUCH_SLOP counts as a tap and fires `onTap` on release
   * (used to place elements with a finger without fighting one-finger panning).
   */
  const startPan = useCallback(
    (e: React.PointerEvent, onTap?: () => void) => {
      const pointerId = e.pointerId;
      const isTouch = e.pointerType === 'touch';
      const slop = isTouch ? TOUCH_SLOP : 0;
      const startX = e.clientX;
      const startY = e.clientY;
      const initVpX = vp.x;
      const initVpY = vp.y;
      const gestureId = gestureIdRef.current;
      let moved = false;
      setIsDragging(true);
      const onMove = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId || gestureBlockedRef.current) return;
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;
        if (!moved) {
          if (Math.hypot(dx, dy) <= slop) return;
          moved = true;
          if (isTouch) setMouseClient(null);
        }
        store.setViewport((prev) => ({
          ...prev,
          x: initVpX + dx,
          y: initVpY + dy,
        }));
      };
      const onUp = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        setIsDragging(false);
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        if (onTap && ev.type === 'pointerup' && !moved && gestureIdRef.current === gestureId) {
          onTap();
        }
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    },
    [vp.x, vp.y, store]
  );

  const cancelLongPress = useCallback(() => {
    if (longPressRef.current) {
      window.clearTimeout(longPressRef.current.timer);
      longPressRef.current = null;
    }
  }, []);

  // Native touch gestures: two-finger pinch zoom/pan + long-press context menu.
  // Registered as capture listeners so they run before React's pointer handlers.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const pts = touchPointsRef.current;

    const firstTwo = () => {
      const it = pts.values();
      return [it.next().value!, it.next().value!] as const;
    };

    const onDown = (e: PointerEvent) => {
      lastPointerTypeRef.current = e.pointerType;
      if (e.pointerType !== 'touch') return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (pts.size === 1) {
        // Ignore long-press on form controls / editable blocks so text selection keeps working
        const target = e.target as Element | null;
        if (target?.closest('input, textarea, select, button, [contenteditable="true"], .math-block, .plot-block, .note-block')) {
          return;
        }
        const startX = e.clientX;
        const startY = e.clientY;
        const timer = window.setTimeout(() => {
          longPressRef.current = null;
          if (pts.size !== 1) return;
          gestureBlockedRef.current = true;
          gestureIdRef.current += 1;
          target?.dispatchEvent(
            new MouseEvent('contextmenu', {
              bubbles: true,
              cancelable: true,
              clientX: startX,
              clientY: startY,
              button: 2,
            })
          );
          try {
            navigator.vibrate?.(12);
          } catch {
            // ignore
          }
        }, LONG_PRESS_MS);
        longPressRef.current = { timer, x: startX, y: startY };
      } else if (pts.size === 2) {
        cancelLongPress();
        gestureBlockedRef.current = true;
        gestureIdRef.current += 1;
        const [a, b] = firstTwo();
        pinchRef.current = {
          startDist: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
          startMid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
          startVp: { ...vpRef.current },
        };
      }
    };

    const onMove = (e: PointerEvent) => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const lp = longPressRef.current;
      if (lp && Math.hypot(e.clientX - lp.x, e.clientY - lp.y) > TOUCH_SLOP) cancelLongPress();

      const pinch = pinchRef.current;
      if (!pinch || pts.size < 2) return;
      const [a, b] = firstTwo();
      const rect = el.getBoundingClientRect();
      const dist = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const { startVp, startMid, startDist } = pinch;
      const zoom = Math.min(3, Math.max(0.3, startVp.zoom * (dist / startDist)));
      // Keep the world point that was under the initial finger midpoint under the current midpoint
      const wx = (startMid.x - rect.left - startVp.x) / startVp.zoom;
      const wy = (startMid.y - rect.top - startVp.y) / startVp.zoom;
      store.setViewport({
        zoom,
        x: mid.x - rect.left - wx * zoom,
        y: mid.y - rect.top - wy * zoom,
      });
    };

    const onUp = (e: PointerEvent) => {
      if (!pts.delete(e.pointerId)) return;
      cancelLongPress();
      if (pts.size < 2) pinchRef.current = null;
      if (pts.size === 0) gestureBlockedRef.current = false;
    };

    el.addEventListener('pointerdown', onDown, { capture: true });
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      el.removeEventListener('pointerdown', onDown, { capture: true });
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      cancelLongPress();
    };
  }, [store, cancelLongPress]);

  /** A second finger landed: ignore it here, the pinch gesture handles it. */
  const isExtraTouch = (e: React.PointerEvent) =>
    e.pointerType === 'touch' && touchPointsRef.current.size > 1;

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

  /** Wire / component / block placement at a screen point. Returns true when the active tool consumed it. */
  const performToolAction = (clientX: number, clientY: number, shiftKey: boolean): boolean => {
    const wPt = clientToWorld(clientX, clientY);
    const gx = snapGrid(wPt.x);
    const gy = snapGrid(wPt.y);

    // Finish or extend active wire (supports snapping to pins AND mid-segments of existing wires!)
    if (tool === 'wire' || draftWire) {
      if (!draftWire) {
        setDraftWire([{ x: gx, y: gy }]);
      } else {
        const full = computeWirePreviewPoints(draftWire, gx, gy);
        const key = `${gx},${gy}`;
        const hitPin = allPins.has(key);
        const hitExistingWire = isPointOnAnyWire(gx, gy);
        if (
          hitPin ||
          hitExistingWire ||
          (gx === draftWire[draftWire.length - 1].x && gy === draftWire[draftWire.length - 1].y)
        ) {
          store.addWire(full);
          setDraftWire(null);
        } else {
          setDraftWire(full);
        }
      }
      return true;
    }

    // Place circuit component (auto-return to Select unless Shift is held — beginner-friendly!)
    if (COMPONENT_TOOLS.has(tool)) {
      const target = findWireInsertion(doc.circuit, tool as ComponentKind, wPt, placementRotation, Math.max(10, 8 / vp.zoom));
      if (target?.blockedReason) return true;
      store.addComponent(tool as ComponentKind, target?.x ?? gx, target?.y ?? gy,
        target?.rotation ?? placementRotation, target?.wireId);
      if (!shiftKey) {
        store.setTool('select');
      }
      return true;
    }

    // Place Math block
    if (tool === 'math') {
      store.addMathBlock(wPt.x, wPt.y - 12, '');
      store.setTool('select');
      return true;
    }

    // Place Plot block
    if (tool === 'plot') {
      store.addPlotBlock(wPt.x, wPt.y);
      store.setTool('select');
      return true;
    }

    // Place Note block
    if (tool === 'note') {
      store.addNoteBlock(wPt.x, wPt.y - 10, '');
      store.setTool('select');
      return true;
    }

    return false;
  };

  const handleCanvasPointerDown = (e: React.PointerEvent) => {
    if (contextMenu) setContextMenu(null);
    if (isExtraTouch(e)) return;

    const isTouch = e.pointerType === 'touch';
    if (isTouch) {
      // No hover on touch screens: the tap position drives previews & the live probe
      setMouseWorld(clientToWorld(e.clientX, e.clientY));
      setMouseClient({ x: e.clientX, y: e.clientY });
      setPointerOverOverlay(false);
    }

    // Middle click or spacebar or pan tool -> pan
    if (e.button === 1 || spaceDown || tool === 'pan') {
      e.preventDefault();
      startPan(e);
      return;
    }

    // Right click: rotate placement or cancel wire (context menu handled in onContextMenu)
    if (e.button === 2) {
      e.preventDefault();
      if (draftWire) {
        if (draftWire.length >= 2) store.addWire(draftWire);
        setDraftWire(null);
        suppressContextMenuRef.current = true;
      } else if (COMPONENT_TOOLS.has(tool)) {
        store.rotateSelectedOrPlacement();
        suppressContextMenuRef.current = true;
      }
      return;
    }

    if (e.button !== 0) return;

    const toolActive =
      tool === 'wire' || Boolean(draftWire) || COMPONENT_TOOLS.has(tool) ||
      tool === 'math' || tool === 'plot' || tool === 'note';

    // Touch: a one-finger drag pans, a clean tap places — so the board stays navigable with any tool
    if (isTouch && toolActive) {
      const { clientX, clientY, shiftKey } = e;
      startPan(e, () => {
        performToolAction(clientX, clientY, shiftKey);
      });
      return;
    }

    if (performToolAction(e.clientX, e.clientY, e.shiftKey)) return;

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
      (e.target as HTMLElement | null)?.closest(
        '.math-block, .plot-block, .note-block, .chrome-bar, .inspector-drawer, .context-menu, .selection-action-bar, .empty-starter-card, .diag-floating-banner, .welcome-tip-pill'
      )
    );
    setPointerOverOverlay(overOverlay);
  };

  const handleCanvasPointerLeave = (e: React.PointerEvent) => {
    // Touch "leaves" right after every lift — keep the last tap so its probe stays readable
    if (e.pointerType === 'touch') return;
    setMouseClient(null);
    setPointerOverOverlay(false);
    setHoveredCompId(null);
    setHoveredWireId(null);
  };

  // Start dragging a component on the grid
  const startComponentDrag = (compId: string, e: React.PointerEvent) => {
    if (tool !== 'select' || spaceDown || e.button !== 0) return;
    e.stopPropagation();
    if (isExtraTouch(e)) return;
    const comp = doc.circuit.components.find((x) => x.id === compId);
    if (!comp) return;
    store.setSelection({ type: 'component', id: compId });

    const pointerId = e.pointerId;
    const startWorld = clientToWorld(e.clientX, e.clientY);
    const origX = comp.x;
    const origY = comp.y;
    let moved = false;
    setIsDragging(true);

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId || gestureBlockedRef.current) return;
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
    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      setIsDragging(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  // Start dragging an HTML block (math, plot, note)
  const startBlockDrag = (
    kind: 'math' | 'plot' | 'note',
    id: string,
    origX: number,
    origY: number,
    e: React.PointerEvent
  ) => {
    if (spaceDown || e.button !== 0 || isExtraTouch(e)) return;
    const pointerId = e.pointerId;
    const startClientX = e.clientX;
    const startClientY = e.clientY;
    let moved = false;
    setIsDragging(true);

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId || gestureBlockedRef.current) return;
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
    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      setIsDragging(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  // Start or finish wire directly from a component pin!
  const handlePinPointerDown = (compId: string, pinIdx: number, e: React.PointerEvent) => {
    if (spaceDown || e.button !== 0 || isExtraTouch(e)) return;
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
    if (
      isDragging ||
      spaceDown ||
      draftWire ||
      contextMenu ||
      tool !== 'select' ||
      pointerOverOverlay ||
      !mouseClient
    ) {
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
    contextMenu,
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
    : pickingTarget
      ? 'crosshair'
      : tool === 'wire' || draftWire
        ? 'crosshair'
        : tool === 'math' || tool === 'note'
          ? 'text'
          : COMPONENT_TOOLS.has(tool)
            ? 'copy'
            : 'default';

  const snapCurX = snapGrid(mouseWorld.x);
  const snapCurY = snapGrid(mouseWorld.y);
  const isWiringMode = tool === 'wire' || Boolean(draftWire);
  const showOpenPinIndicators = doc.circuit.components.length >= 2 || doc.circuit.wires.length > 0;

  // Compute primary actionable diagnostic for the floating Circuit Doctor banner
  const actionableDiags = diagnostics.items.filter(
    (it) => it.severity === 'error' || it.severity === 'warning'
  );
  const primaryDiag = actionableDiags[0] ?? null;
  const diagSig = actionableDiags.map((it) => it.id).join('|');
  const showDiagBanner = Boolean(primaryDiag) && diagDismissedSig !== diagSig;

  // Selected component or wire for floating quick-action bar
  const selectedComp =
    !isDragging && !contextMenu && selection?.type === 'component'
      ? doc.circuit.components.find((c) => c.id === selection.id)
      : undefined;
  const selectedWire =
    !isDragging && !contextMenu && selection?.type === 'wire'
      ? doc.circuit.wires.find((wItem) => wItem.id === selection.id)
      : undefined;
  const parallelMeterPlacement = useMemo(() => selectedComp
    ? findParallelVoltmeter(doc.circuit, selectedComp.id) : null, [doc.circuit, selectedComp]);

  return (
    <div
      ref={containerRef}
      style={{
        position: 'absolute',
        inset: 0,
        overflow: 'hidden',
        cursor: cursorStyle,
        backgroundColor: 'var(--bg-canvas)',
        backgroundImage: store.showGrid
          ? `radial-gradient(circle, var(--bg-grid-dot) 1px, transparent 1px)`
          : 'none',
        backgroundSize: `${gridSpacing}px ${gridSpacing}px`,
        backgroundPosition: `${vp.x % gridSpacing}px ${vp.y % gridSpacing}px`,
        // Finger gestures are handled in JS (pan, pinch, long-press) — stop the browser from scrolling/zooming the page
        touchAction: 'none',
        WebkitTouchCallout: 'none',
        WebkitTapHighlightColor: 'transparent',
      }}
      onWheel={handleWheel}
      onPointerDown={handleCanvasPointerDown}
      onPointerMove={handleCanvasPointerMove}
      onPointerLeave={handleCanvasPointerLeave}
      onDoubleClick={handleCanvasDoubleClick}
      onContextMenuCapture={(e) => {
        // On touch screens the browser's own long-press menu is replaced by our synthetic one
        if (lastPointerTypeRef.current === 'touch' && e.nativeEvent.isTrusted) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        if (suppressContextMenuRef.current) {
          suppressContextMenuRef.current = false;
          return;
        }
        if (draftWire || COMPONENT_TOOLS.has(tool)) return;
        const wPt = clientToWorld(e.clientX, e.clientY);
        setContextMenu({
          kind: 'canvas',
          worldX: wPt.x,
          worldY: wPt.y,
          clientX: e.clientX,
          clientY: e.clientY,
        });
      }}
    >
      {/* ==================== SVG SCHEMATIC LAYER ==================== */}
      <svg
        ref={svgRef}
        width="100%"
        height="100%"
        style={{ position: 'absolute', inset: 0, pointerEvents: 'all', userSelect: 'none', WebkitUserSelect: 'none' }}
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
                  strokeWidth={isCoarse ? 22 : 12}
                  style={{ cursor: cursorStyle === 'default' ? 'pointer' : cursorStyle }}
                  onMouseEnter={() => setHoveredWireId(wire.id)}
                  onMouseLeave={() => setHoveredWireId(null)}
                  onPointerDown={(e) => {
                    if (pickingTarget && e.button === 0 && !spaceDown) {
                      e.stopPropagation();
                      onPickCanvasWire?.(wire.id);
                      return;
                    }
                    if (tool !== 'select' || draftWire) return; // let canvas handle drawing, insertion and panning
                    if (e.button !== 0 || spaceDown || isExtraTouch(e)) return;
                    e.stopPropagation();
                    setContextMenu(null);
                    store.setSelection({ type: 'wire', id: wire.id });
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (suppressContextMenuRef.current) {
                      suppressContextMenuRef.current = false;
                      return;
                    }
                    if (draftWire || COMPONENT_TOOLS.has(tool)) {
                      suppressContextMenuRef.current = false;
                      return;
                    }
                    const point = clientToWorld(e.clientX, e.clientY);
                    store.setSelection({ type: 'wire', id: wire.id });
                    setContextMenu({
                      kind: 'wire',
                      id: wire.id,
                      worldX: point.x,
                      worldY: point.y,
                      clientX: e.clientX,
                      clientY: e.clientY,
                    });
                  }}
                  onDoubleClick={(e) => e.stopPropagation()}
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
              showValues={true}
              wiringMode={isWiringMode}
              pinHitRadius={isCoarse ? (isWiringMode ? 14 : 10) : 8}
              openPinKeys={showOpenPinIndicators ? diagnostics.openPinKeys : undefined}
              mathRealEnv={store.mathRealEnv}
              branchResult={simResult.branches[comp.id]}
              simMode={simResult.mode}
              hasDot={inductorDotMap.get(comp.id) ?? null}
              isSensedControl={sensedControlMap.get(comp.id) ?? null}
              onPointerDown={(e) => {
                setContextMenu(null);
                if (pickingTarget && e.button === 0 && !spaceDown) {
                  e.stopPropagation();
                  onPickCanvasComponent?.(comp.id, true);
                  return;
                }
                if (solverActive && tool === 'select' && e.button === 0 && !spaceDown) {
                  onPickCanvasComponent?.(comp.id, false);
                }
                startComponentDrag(comp.id, e);
              }}
              onPinPointerDown={(pinIdx, e) => {
                setContextMenu(null);
                if (COMPONENT_TOOLS.has(tool)) {
                  handleCanvasPointerDown(e);
                  return;
                }
                handlePinPointerDown(comp.id, pinIdx, e);
              }}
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
              onDoubleClickEdit={(e) => {
                e.stopPropagation();
                if (solverActive) {
                  onQuickEditSolverComp?.(comp.id);
                  return;
                }
                store.setSelection({ type: 'component', id: comp.id });
                store.requestFocusValue();
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (draftWire || COMPONENT_TOOLS.has(tool)) {
                  suppressContextMenuRef.current = false;
                  return;
                }
                store.setSelection({ type: 'component', id: comp.id });
                setContextMenu({
                  kind: 'component',
                  id: comp.id,
                  clientX: e.clientX,
                  clientY: e.clientY,
                });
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

          {/* 5b2. Live Solver Target Halo & Clickable Direction Arrow directly on the Schematic */}
          {solverActive && solverTarget && (() => {
            if (solverTarget.kind === 'branch_current' || solverTarget.kind === 'branch_voltage') {
              const tc = doc.circuit.components.find((c) => c.id === solverTarget.componentId);
              if (!tc) return null;
              const isVert = tc.rotation === 90 || tc.rotation === 270;
              const isI = solverTarget.kind === 'branch_current';
              const dirInfo = isI ? describeComponentDirection(tc, solverTarget.direction) : null;
              const pillText = isI
                ? `i_${tc.label} ${dirInfo!.arrow}`
                : `u_${tc.label} ${solverTarget.polarity === 1 ? '+' : '−'}`;
              const pillW = Math.max(54, pillText.length * 7.2 + 16);
              const badgeX = isVert ? tc.x - pillW / 2 - 26 : tc.x;
              const badgeY = isVert ? tc.y : tc.y + 34;

              return (
                <g key="solver_target_overlay">
                  {/* Subtle teal halo around the target component */}
                  <rect
                    x={tc.x - (isVert ? 24 : 36)}
                    y={tc.y - (isVert ? 36 : 24)}
                    width={isVert ? 48 : 72}
                    height={isVert ? 72 : 48}
                    rx={10}
                    fill="rgba(15, 118, 110, 0.09)"
                    stroke="var(--teal)"
                    strokeWidth={1.6}
                    strokeDasharray="4 3"
                    pointerEvents="none"
                  />
                  {/* Clickable target badge: 1 click flips arrow direction! */}
                  <g
                    transform={`translate(${badgeX}, ${badgeY})`}
                    style={{ cursor: 'pointer' }}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      onFlipTargetDirection?.();
                    }}
                  >
                    <title>Kliknij, aby odwrócić zwrot szukanej wielkości</title>
                    <rect
                      x={-pillW / 2}
                      y={-11}
                      width={pillW}
                      height={22}
                      rx={11}
                      fill="var(--teal)"
                    />
                    <text
                      x={0}
                      y={3.5}
                      textAnchor="middle"
                      fontSize="10.5"
                      fontWeight="700"
                      fontFamily="var(--font-mono)"
                      fill="#ffffff"
                    >
                      {pillText}
                    </text>
                  </g>
                </g>
              );
            }
            if (solverTarget.kind === 'node_voltage') {
              const nd = simResult.nodes.find((n) => n.nodeId === solverTarget.nodeId);
              if (!nd) return null;
              return (
                <g key="solver_node_overlay" transform={`translate(${nd.anchor.x}, ${nd.anchor.y})`} pointerEvents="none">
                  <circle r={11} fill="rgba(15, 118, 110, 0.14)" stroke="var(--teal)" strokeWidth={1.8} />
                  <rect x={-26} y={-30} width={52} height={18} rx={9} fill="var(--teal)" />
                  <text x={0} y={-18} textAnchor="middle" fontSize="10" fontWeight="700" fontFamily="var(--font-mono)" fill="#ffffff">
                    V({nd.name})
                  </text>
                </g>
              );
            }
            return null;
          })()}

          {/* 5b3. Hover Highlight while Picking Target on Canvas */}
          {pickingTarget && hoveredCompId && (() => {
            const hc = doc.circuit.components.find((c) => c.id === hoveredCompId);
            if (!hc || !['resistor', 'inductor', 'capacitor', 'terminal', 'voltage_source', 'current_source'].includes(hc.kind)) return null;
            return (
              <circle
                cx={hc.x}
                cy={hc.y}
                r={34}
                fill="rgba(15, 118, 110, 0.12)"
                stroke="var(--teal)"
                strokeWidth={2}
                pointerEvents="none"
              />
            );
          })()}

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

          {/* 6. Active Draft Wire Preview + Magnetic Pin / Wire Snap Target */}
          {isWiringMode && (allPins.has(`${snapCurX},${snapCurY}`) || isPointOnAnyWire(snapCurX, snapCurY)) && (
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
          {COMPONENT_TOOLS.has(tool) && mouseClient && !pointerOverOverlay && (
            <g pointerEvents="none">
              {placementTarget && !placementTarget.blockedReason && (
                <>
                  <line x1={placementTarget.start.x} y1={placementTarget.start.y}
                    x2={placementTarget.end.x} y2={placementTarget.end.y}
                    stroke="var(--bg-canvas)" strokeWidth={12} />
                  {[placementTarget.start, placementTarget.end].map((p, i) => (
                    <circle key={i} cx={p.x} cy={p.y} r={5} fill="var(--accent-soft)" stroke="var(--accent)" />
                  ))}
                </>
              )}
              <CircuitSymbol
                comp={{
                  id: '__ghost__',
                  kind: tool as ComponentKind,
                  label: '',
                  x: placementTarget && !placementTarget.blockedReason ? placementTarget.x : snapCurX,
                  y: placementTarget && !placementTarget.blockedReason ? placementTarget.y : snapCurY,
                  rotation: placementTarget?.rotation ?? placementRotation,
                  valueExpr: '',
                }}
                selected={false}
                hovered={false}
                showAnnotations={false}
                simMode="dc"
                ghost
              />
            </g>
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
              circuitProbeSuggestions={circuitProbeSuggestions}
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

      {/* Floating Pick-Target Banner when user clicks "Wskaż na schemacie" */}
      {pickingTarget && (
        <div
          className="chrome-bar solver-pick-banner"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <Crosshair size={14} style={{ color: 'var(--teal)', flexShrink: 0 }} />
          <span>Kliknij element (<strong>R, L, C</strong>), przewód (<strong>węzeł</strong>) lub <strong>zacisk A/B</strong> na schemacie</span>
          <button
            type="button"
            className="text-btn"
            style={{ height: 24, fontSize: 11, padding: '0 8px' }}
            onClick={() => onCancelPickingTarget?.()}
          >
            Anuluj
          </button>
        </div>
      )}

      {/* Floating Quick-Action Pill above Selected Component or Wire */}
      {selectedComp && tool === 'select' && !pickingTarget && (
        <div
          className="chrome-bar selection-action-bar"
          style={{
            left: vp.x + selectedComp.x * vp.zoom,
            top: Math.max(12, vp.y + selectedComp.y * vp.zoom - 52 * vp.zoom - 18),
          }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <span className="sel-action-label">{selectedComp.label}</span>
          {['resistor', 'inductor', 'capacitor', 'terminal'].includes(selectedComp.kind) && !solverActive && (
            <button
              type="button"
              className="sel-action-btn"
              style={{ color: 'var(--accent)', fontWeight: 600 }}
              title={`Rozwiąż krok po kroku dla ${selectedComp.label}`}
              onClick={() => {
                onPickCanvasComponent?.(selectedComp.id, false);
                store.setAnalysisTab('solver');
                store.setInspectorOpen(true);
              }}
            >
              <Sparkles size={12.5} />
              <span>Rozwiąż</span>
            </button>
          )}
          {parallelMeterPlacement && selectedComp.kind !== 'voltmeter' && (
            <button type="button" className="sel-action-btn"
              title="Podłącz woltomierz równolegle do tego elementu"
              onClick={() => store.addVoltmeterAcross(selectedComp.id)}>
              <Gauge size={13} /><span>Zmierz U</span>
            </button>
          )}
          {(selectedComp.kind === 'switch_spst' || selectedComp.kind === 'switch_spdt') && (
            <button
              type="button"
              className="sel-action-btn"
              title="Przełącz stan klucza"
              onClick={() => {
                if (selectedComp.kind === 'switch_spst') {
                  store.updateComponent(selectedComp.id, {
                    switchMode: selectedComp.switchMode === 'open' ? 'closed' : 'open',
                  });
                } else {
                  store.updateComponent(selectedComp.id, {
                    spdtMode: selectedComp.spdtMode === 'pos1' ? 'pos2' : 'pos1',
                  });
                }
              }}
            >
              <ToggleLeft size={13} />
              <span>Przełącz</span>
            </button>
          )}
          {selectedComp.kind !== 'ground' && (
            <>
              <button
                type="button"
                className="sel-action-btn"
                title="Obróć o 90° (Tab / Q)"
                onClick={store.rotateSelectedOrPlacement}
              >
                <RotateCw size={12.5} />
                <span>Obróć</span>
              </button>
              <button
                type="button"
                className="sel-action-btn"
                title="Odwróć o 180° (F)"
                onClick={store.flipSelectedComponent}
              >
                <FlipHorizontal2 size={12.5} />
              </button>
            </>
          )}
          <button
            type="button"
            className="sel-action-btn"
            title="Duplikuj (Ctrl+D)"
            onClick={store.duplicateSelection}
          >
            <Copy size={12.5} />
          </button>
          <button
            type="button"
            className="sel-action-btn danger"
            title="Usuń (Delete)"
            onClick={store.deleteSelection}
          >
            <Trash2 size={12.5} />
          </button>
        </div>
      )}

      {selectedWire && tool === 'select' && selectedWire.points.length >= 2 && (() => {
        const mid = selectedWire.points[Math.floor(selectedWire.points.length / 2)];
        return (
          <div
            className="chrome-bar selection-action-bar"
            style={{
              left: vp.x + mid.x * vp.zoom,
              top: Math.max(12, vp.y + mid.y * vp.zoom - 36),
            }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <span className="sel-action-label">Przewód</span>
            <button
              type="button"
              className="sel-action-btn danger"
              title="Usuń zaznaczony przewód (Delete)"
              onClick={store.deleteSelection}
            >
              <Trash2 size={12.5} />
              <span>Usuń</span>
            </button>
          </div>
        );
      })()}

      {/* Smart Circuit Doctor Floating Banner (only appears when there's an error or actionable warning) */}
      {showDiagBanner && primaryDiag && (
        <div
          className={`chrome-bar diag-floating-banner ${primaryDiag.severity === 'error' ? 'is-error' : 'is-warn'}`}
          onPointerDown={(e) => e.stopPropagation()}
        >
          {primaryDiag.severity === 'error' ? (
            <AlertCircle size={15} style={{ color: 'var(--danger)', flexShrink: 0 }} />
          ) : (
            <AlertTriangle size={15} style={{ color: 'var(--amber)', flexShrink: 0 }} />
          )}
          <div style={{ flex: 1, minWidth: 0 }}>
            <strong>{primaryDiag.title}</strong>
            <span className="diag-floating-sub"> — {primaryDiag.detail}</span>
          </div>
          {primaryDiag.action && (
            <button
              type="button"
              className="text-btn active"
              style={{ height: 24, fontSize: 11, flexShrink: 0 }}
              onClick={() => store.executeDiagnosticAction(primaryDiag.action!)}
            >
              {primaryDiag.action.label}
            </button>
          )}
          {actionableDiags.length > 1 && (
            <button
              type="button"
              className="text-btn"
              style={{ height: 24, fontSize: 11, flexShrink: 0 }}
              onClick={() => {
                store.setAnalysisTab('sim');
                store.setInspectorOpen(true);
              }}
            >
              +{actionableDiags.length - 1} więcej
            </button>
          )}
          <button
            type="button"
            className="tool-btn"
            style={{ width: 22, height: 22, flexShrink: 0 }}
            title="Ukryj ten komunikat"
            onClick={() => setDiagDismissedSig(diagSig)}
          >
            <X size={12} />
          </button>
        </div>
      )}

      {/* Empty Canvas Starter Card ("Od czego zaczynamy?" — disappears as soon as user starts drawing!) */}
      {isDocEmpty && !starterDismissed && tool === 'select' && (
        <div
          className="chrome-bar empty-starter-card"
          onPointerDown={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
        >
          <div className="empty-starter-header">
            <div>
              <h2>Pusty arkusz — od czego chcesz zacząć?</h2>
              <p>
                Wybierz gotowy szkielet do szybkiej edycji albo zacznij stawiać elementy z lewego panelu.
              </p>
            </div>
            <button
              type="button"
              className="tool-btn"
              style={{ width: 26, height: 26 }}
              title="Schowaj i rysuj od zera"
              onClick={() => setStarterDismissed(true)}
            >
              <X size={14} />
            </button>
          </div>

          <div className="empty-starter-grid">
            <button
              type="button"
              className="starter-tile"
              onClick={() => store.addStarterCircuit('dc')}
            >
              <Zap size={16} style={{ color: 'var(--accent)' }} />
              <strong>Prosty obwód DC</strong>
              <span>Źródło 12 V, 3 rezystory i masa — gotowy do przerabiania</span>
            </button>
            <button
              type="button"
              className="starter-tile"
              onClick={() => store.addStarterCircuit('ac')}
            >
              <Waves size={16} style={{ color: 'var(--teal)' }} />
              <strong>Obwód AC (RLC)</strong>
              <span>Sinusoida, R, L, C i wykres czasowy u(t), i(t)</span>
            </button>
            <button
              type="button"
              className="starter-tile"
              onClick={() => store.addStarterCircuit('twoport')}
            >
              <GitFork size={16} style={{ color: 'var(--amber)' }} />
              <strong>Dwójnik A–B (R_AB)</strong>
              <span>Zaciski A i B gotowe do liczenia Thevenina i rezystancji</span>
            </button>
            <button
              type="button"
              className="starter-tile"
              onClick={() => store.addStarterCircuit('laplace')}
            >
              <Activity size={16} style={{ color: 'var(--danger)' }} />
              <strong>Laplace t ≥ 0 (RC)</strong>
              <span>Klucz zamykany w t = 0 + pełna odpowiedź przejściowa</span>
            </button>
          </div>

          <div className="empty-starter-footer">
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="text-btn"
                style={{ border: '1px solid var(--border)' }}
                onClick={() => {
                  setStarterDismissed(true);
                  store.addMathBlock(160, 180, '');
                }}
              >
                <Sigma size={13} /> Sam kalkulator wzorów
              </button>
              {onOpenPresets && (
                <button
                  type="button"
                  className="text-btn"
                  style={{ border: '1px solid var(--border)' }}
                  onClick={onOpenPresets}
                >
                  <BookOpen size={13} /> Rozwiązane zadania
                </button>
              )}
              {onOpenHelp && (
                <button
                  type="button"
                  className="text-btn"
                  onClick={onOpenHelp}
                >
                  <HelpCircle size={13} /> Jak rysować?
                </button>
              )}
            </div>
            <button
              type="button"
              className="text-btn"
              style={{ fontSize: 11.5 }}
              onClick={() => setStarterDismissed(true)}
            >
              Rysuję sam od zera
            </button>
          </div>
        </div>
      )}

      {/* Right-Click Context Menu */}
      {contextMenu && (
        <div
          className="chrome-bar context-menu"
          style={{
            left: Math.max(8, Math.min(contextMenu.clientX, (typeof window !== 'undefined' ? window.innerWidth : 1200) - 290)),
            top: Math.max(8, Math.min(contextMenu.clientY, (typeof window !== 'undefined' ? window.innerHeight : 800) - 320)),
          }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          {contextMenu.kind === 'component' && (() => {
            const comp = doc.circuit.components.find((c) => c.id === contextMenu.id);
            if (!comp) return null;
            return (
              <>
                <div className="context-menu-title">Element {comp.label}</div>
                {comp.kind !== 'voltmeter' && findParallelVoltmeter(doc.circuit, comp.id) && (
                  <button type="button" className="context-menu-item" onClick={() => {
                    store.addVoltmeterAcross(comp.id);
                    setContextMenu(null);
                  }}>
                    <Gauge size={13} /> Podłącz woltomierz równolegle
                  </button>
                )}
                <button
                  type="button"
                  className="context-menu-item"
                  onClick={() => {
                    store.setSelection({ type: 'component', id: comp.id });
                    store.requestFocusValue();
                    setContextMenu(null);
                  }}
                >
                  <Pencil size={13} /> Edytuj wartość i ustawienia
                </button>
                {comp.kind !== 'ground' && (
                  <>
                    <button
                      type="button"
                      className="context-menu-item"
                      onClick={() => {
                        store.setSelection({ type: 'component', id: comp.id });
                        store.rotateSelectedOrPlacement();
                        setContextMenu(null);
                      }}
                    >
                      <RotateCw size={13} /> Obróć o 90° (Q)
                    </button>
                    <button
                      type="button"
                      className="context-menu-item"
                      onClick={() => {
                        store.setSelection({ type: 'component', id: comp.id });
                        store.flipSelectedComponent();
                        setContextMenu(null);
                      }}
                    >
                      <FlipHorizontal2 size={13} /> Odwróć polaryzację (F)
                    </button>
                  </>
                )}
                <button
                  type="button"
                  className="context-menu-item"
                  onClick={() => {
                    store.setSelection({ type: 'component', id: comp.id });
                    store.duplicateSelection();
                    setContextMenu(null);
                  }}
                >
                  <Copy size={13} /> Duplikuj (Ctrl+D)
                </button>
                {['resistor', 'inductor', 'capacitor', 'voltage_source', 'current_source'].includes(comp.kind) && (
                  <button
                    type="button"
                    className="context-menu-item"
                    onClick={() => {
                      const maxX = doc.circuit.components.reduce((m, c) => Math.max(m, c.x), 200);
                      const isLap = store.laplaceAnimActive && store.laplaceResult?.ok;
                      store.addPlotBlock(maxX + 120, 120, {
                        title: `Przebiegi dla ${comp.label}`,
                        kind: 'time',
                        xMin: 0,
                        xMax: isLap ? 10 : simResult.omega > 0 ? Number(((4 * Math.PI) / simResult.omega).toPrecision(3)) : 6,
                        showDecomposition: isLap,
                        series: isLap
                          ? [
                              { id: 'su', expr: `laplace_U(${comp.label})`, label: `u_${comp.label}(t)`, color: '#1d4ed8' },
                              { id: 'si', expr: `laplace_I(${comp.label})`, label: `i_${comp.label}(t)`, color: '#b91c1c' },
                            ]
                          : [
                              { id: 'su', expr: `u(${comp.label})`, label: `u_${comp.label}(t)`, color: '#1d4ed8' },
                              { id: 'si', expr: `i(${comp.label})`, label: `i_${comp.label}(t)`, color: '#b91c1c' },
                            ],
                      });
                      setContextMenu(null);
                    }}
                  >
                    <LineChart size={13} /> Pokaż wykres u(t), i(t)
                  </button>
                )}
                <div className="context-menu-sep" />
                <button
                  type="button"
                  className="context-menu-item danger"
                  onClick={() => {
                    store.setSelection({ type: 'component', id: comp.id });
                    store.deleteSelection();
                    setContextMenu(null);
                  }}
                >
                  <Trash2 size={13} /> Usuń (Delete)
                </button>
              </>
            );
          })()}

          {contextMenu.kind === 'wire' && (
            <>
              <div className="context-menu-title">Przewód</div>
              {contextWireInsertion?.blockedReason && (
                <div className="wire-insertion-help" role="status">{contextWireInsertion.blockedReason}</div>
              )}
              {WIRE_INSERT_TOOLS.map(({ kind, label }) => {
                const target = contextWireInsertion;
                return (
                  <button key={kind} type="button" className="context-menu-item"
                    disabled={!target || Boolean(target.blockedReason)}
                    title={target?.blockedReason ?? 'Wstaw element i automatycznie rozdziel przewód'}
                    onClick={() => {
                      if (!target || target.blockedReason) return;
                      store.addComponent(kind, target.x, target.y, target.rotation, target.wireId);
                      setContextMenu(null);
                    }}>
                    <Plus size={13} /> Wstaw: {label}
                  </button>
                );
              })}
              <div className="context-menu-sep" />
              <button
                type="button"
                className="context-menu-item danger"
                onClick={() => {
                  store.setSelection({ type: 'wire', id: contextMenu.id });
                  store.deleteSelection();
                  setContextMenu(null);
                }}
              >
                <Trash2 size={13} /> Usuń przewód (Delete)
              </button>
            </>
          )}

          {contextMenu.kind === 'canvas' && (
            <>
              <div className="context-menu-title">Plansza</div>
              <button
                type="button"
                className="context-menu-item"
                onClick={() => {
                  store.addMathBlock(contextMenu.worldX, contextMenu.worldY - 12, '');
                  setContextMenu(null);
                }}
              >
                <Sigma size={13} /> Dodaj blok obliczeń (wzór)
              </button>
              <button
                type="button"
                className="context-menu-item"
                onClick={() => {
                  store.addPlotBlock(contextMenu.worldX, contextMenu.worldY);
                  setContextMenu(null);
                }}
              >
                <LineChart size={13} /> Dodaj wykres
              </button>
              <button
                type="button"
                className="context-menu-item"
                onClick={() => {
                  store.addNoteBlock(contextMenu.worldX, contextMenu.worldY - 10, '');
                  setContextMenu(null);
                }}
              >
                <Type size={13} /> Dodaj notatkę tekstową
              </button>
              <div className="context-menu-sep" />
              <button
                type="button"
                className="context-menu-item"
                onClick={() => {
                  store.fitToContent();
                  setContextMenu(null);
                }}
              >
                <Maximize2 size={13} /> Dopasuj widok do zawartości
              </button>
            </>
          )}
        </div>
      )}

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

      {/* Contextual floating pill ONLY during active wire drawing or live wire-insertion preview */}
      {(draftWire || placementTarget?.blockedReason || (placementTarget && tool !== 'voltmeter')) && (
        <div
          className="chrome-bar canvas-live-pill"
          style={{
            position: 'absolute',
            left: '50%',
            bottom: 14,
            transform: 'translateX(-50%)',
            padding: '5px 12px',
            fontFamily: 'var(--font-sans)',
            fontSize: 11.5,
            color: placementTarget?.blockedReason ? 'var(--danger)' : 'var(--ink-muted)',
            pointerEvents: 'none',
            zIndex: 15,
            whiteSpace: 'pre',
            maxWidth: 'calc(100% - 28px)',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {draftWire
            ? 'Kliknij niebieską kropkę lub inny przewód, aby zakończyć · X zmienia zakręt · Esc przerywa'
            : placementTarget?.blockedReason ??
              'Kliknij, aby wstawić w przewód · Obrót i rozcięcie połączenia są automatyczne · Shift = wstaw kilka'}
        </div>
      )}
    </div>
  );
};
