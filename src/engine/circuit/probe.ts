import {
  type CircuitComponent,
  type CircuitData,
  type MutualCoupling,
  getComponentWorldPins,
} from '../../types/circuit';
import type { CircuitSimResult } from '../../types/analysis';
import {
  type Complex,
  C_ZERO,
  cAdd,
  cScale,
  cAbs,
  cArgDeg,
  cIsReal,
  fmtNumPlain,
  fmtDeg,
} from '../complex';
import type { AtomicWireSegment } from './wireFlow';

export type ProbeTarget =
  | {
      kind: 'component';
      comp: CircuitComponent;
      pointWorld: { x: number; y: number };
    }
  | {
      kind: 'junction';
      nodeId: number;
      pointWorld: { x: number; y: number };
      connectedLabels: string[];
    }
  | {
      kind: 'wire';
      segment: AtomicWireSegment;
      pointWorld: { x: number; y: number };
    };

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Shared wire/node voltage color ramp matching SimulationOverlay:
 * +V warm vermilion red, 0V neutral ink, -V cobalt blue.
 */
export function voltageToColor(v: number, vScale: number, theme: 'light' | 'dark'): string {
  const norm = Math.tanh(v / Math.max(0.5, vScale));
  const nR = theme === 'light' ? 26 : 210;
  const nG = theme === 'light' ? 25 : 208;
  const nB = theme === 'light' ? 23 : 200;

  if (Math.abs(norm) < 0.03) return `rgb(${nR},${nG},${nB})`;
  if (norm > 0) {
    const pR = theme === 'light' ? 215 : 248;
    const pG = theme === 'light' ? 42 : 113;
    const pB = theme === 'light' ? 42 : 113;
    return `rgb(${Math.round(lerp(nR, pR, norm))},${Math.round(lerp(nG, pG, norm))},${Math.round(lerp(nB, pB, norm))})`;
  }
  const m = -norm;
  const mR = theme === 'light' ? 29 : 96;
  const mG = theme === 'light' ? 78 : 165;
  const mB = theme === 'light' ? 216 : 250;
  return `rgb(${Math.round(lerp(nR, mR, m))},${Math.round(lerp(nG, mG, m))},${Math.round(lerp(nB, mB, m))})`;
}

/**
 * Make raw math expressions pleasant to read in Polish circuit notation:
 * e.g. "6*sqrt(2)" -> "6√2", "pi/4" -> "π/4", "1t" -> "t".
 */
export function prettifyExpr(raw: string): string {
  return raw
    .trim()
    .replace(/\*?\bsqrt\(([^()]+)\)/g, (_, inner: string) => `√${inner.length <= 2 ? inner : `(${inner})`}`)
    .replace(/\bpi\b/g, 'π')
    .replace(/\*/g, '·');
}

export function formatSourceFormula(comp: CircuitComponent): string {
  const s = comp.source;
  if (!s) return '';
  const unit = comp.kind === 'voltage_source' ? 'V' : 'A';
  if (s.kind === 'dc') return `${prettifyExpr(s.dcExpr)} ${unit}`;
  if (s.kind === 'phasor') return `(${prettifyExpr(s.phasorExpr)}) ${unit}`;
  if (s.kind === 'time_expr') return prettifyExpr(s.timeExpr);
  const fn = s.kind === 'ac_cos' ? 'cos' : 'sin';
  const amp = prettifyExpr(s.amplitudeExpr);
  const wRaw = s.omegaExpr.trim();
  const wStr = wRaw === '1' ? 't' : `${prettifyExpr(wRaw)}t`;
  const phRaw = s.phaseExpr?.trim() ?? '';
  let phStr = '';
  if (phRaw && phRaw !== '0') {
    const prettyPh = prettifyExpr(phRaw);
    phStr = prettyPh.startsWith('-') ? ` − ${prettyPh.slice(1).trim()}` : ` + ${prettyPh}`;
  }
  return `${amp} ${fn}(${wStr}${phStr}) ${unit}`;
}

export function formatComponentSpec(
  comp: CircuitComponent,
  couplings: MutualCoupling[] = []
): { typeName: string; spec: string } {
  const typeNames: Record<CircuitComponent['kind'], string> = {
    resistor: 'Rezystor',
    inductor: 'Cewka',
    capacitor: 'Kondensator',
    voltage_source: 'Źródło napięciowe',
    current_source: 'Źródło prądowe',
    vcvs: 'Źródło VCVS',
    vccs: 'Źródło VCCS',
    ccvs: 'Źródło CCVS',
    cccs: 'Źródło CCCS',
    switch_spst: 'Klucz',
    switch_spdt: 'Przełącznik',
    ground: 'Masa',
    terminal: 'Zacisk',
    voltmeter: 'Woltomierz',
    ammeter: 'Amperomierz',
  };

  const typeName = typeNames[comp.kind];
  let spec = '';

  if (comp.kind === 'resistor') {
    spec = comp.valueExpr ? `${prettifyExpr(comp.valueExpr)}${/\bR\b/.test(comp.valueExpr) ? '' : ' Ω'}` : '';
  } else if (comp.kind === 'inductor') {
    spec = comp.valueExpr ? `${prettifyExpr(comp.valueExpr)} H` : '';
    const coupled = couplings.filter((cp) => cp.l1Id === comp.id || cp.l2Id === comp.id);
    if (coupled.length > 0) {
      const mParts = coupled.map((cp) => `${cp.label}=${prettifyExpr(cp.mExpr)} H`).join(', ');
      spec = spec ? `${spec} · ${mParts}` : mParts;
    }
  } else if (comp.kind === 'capacitor') {
    spec = comp.valueExpr ? `${prettifyExpr(comp.valueExpr)} F` : '';
  } else if (comp.kind === 'voltage_source' || comp.kind === 'current_source') {
    spec = formatSourceFormula(comp);
  } else if (['vcvs', 'vccs', 'ccvs', 'cccs'].includes(comp.kind)) {
    const sym = comp.kind === 'vcvs' || comp.kind === 'vccs' ? 'u' : 'i';
    spec = `${prettifyExpr(comp.valueExpr)}·${sym}(${comp.controlRef || '?'})`;
  } else if (comp.kind === 'switch_spst') {
    if (comp.switchMode === 'open_at_t0') spec = 'otwierany w t = 0';
    else if (comp.switchMode === 'close_at_t0') spec = 'zamykany w t = 0';
    else spec = comp.switchMode === 'open' ? 'otwarty' : 'zamknięty';
  } else if (comp.kind === 'switch_spdt') {
    if (comp.spdtMode === '1_to_2_at_t0') spec = '1 → 2 w t = 0';
    else if (comp.spdtMode === '2_to_1_at_t0') spec = '2 → 1 w t = 0';
    else spec = comp.spdtMode === 'pos1' ? 'pozycja 1' : 'pozycja 2';
  } else if (comp.kind === 'ground') {
    spec = '0 V (odniesienie)';
  } else if (comp.kind === 'voltmeter' || comp.kind === 'ammeter') {
    spec = 'idealny';
  }

  return { typeName, spec };
}

/**
 * Clean SI engineering formatter for tooltip readouts.
 * Uses true minus sign (−) and avoids jitter during live animation.
 */
export function formatEngValue(
  val: number,
  unit: string,
  opts?: { signed?: boolean; fixedDecimals?: number }
): string {
  if (!Number.isFinite(val)) return `— ${unit}`;
  const zeroThresh = 1e-9;
  if (Math.abs(val) < zeroThresh) {
    const zeroText = opts?.fixedDecimals !== undefined ? (0).toFixed(opts.fixedDecimals) : '0';
    return `${zeroText} ${unit}`;
  }

  const sign = val < 0 ? '−' : opts?.signed ? '+' : '';
  const abs = Math.abs(val);

  let scaled = abs;
  let prefix = '';
  if (abs >= 1e6) {
    scaled = abs / 1e6;
    prefix = 'M';
  } else if (abs >= 1e3) {
    scaled = abs / 1e3;
    prefix = 'k';
  } else if (abs >= 0.05) {
    scaled = abs;
    prefix = '';
  } else if (abs >= 1e-4) {
    scaled = abs * 1e3;
    prefix = 'm';
  } else if (abs >= 1e-7) {
    scaled = abs * 1e6;
    prefix = 'µ';
  } else {
    scaled = abs * 1e9;
    prefix = 'n';
  }

  let numStr: string;
  if (opts?.fixedDecimals !== undefined) {
    numStr = scaled.toFixed(opts.fixedDecimals);
  } else if (scaled >= 100) {
    numStr = fmtNumPlain(scaled, 4);
  } else {
    numStr = fmtNumPlain(scaled, 3);
  }

  return `${sign}${numStr} ${prefix}${unit}`;
}

export interface UnitScale {
  factor: number;
  unitLabel: string;
  decimals: number;
}

/**
 * Pick a stable SI scale based on a reference magnitude (e.g. RMS or peak)
 * so animated AC / transient values never jump between V and mV at zero-crossings.
 */
export function pickStableScale(refMagnitude: number, baseUnit: string): UnitScale {
  const abs = Math.abs(refMagnitude);
  if (!Number.isFinite(abs) || abs < 1e-12) {
    return { factor: 1, unitLabel: baseUnit, decimals: 2 };
  }
  let factor = 1;
  let prefix = '';
  if (abs >= 1e6) {
    factor = 1e-6;
    prefix = 'M';
  } else if (abs >= 1e3) {
    factor = 1e-3;
    prefix = 'k';
  } else if (abs >= 0.05) {
    factor = 1;
    prefix = '';
  } else if (abs >= 1e-4) {
    factor = 1e3;
    prefix = 'm';
  } else if (abs >= 1e-7) {
    factor = 1e6;
    prefix = 'µ';
  } else {
    factor = 1e9;
    prefix = 'n';
  }
  const scaledRef = abs * factor;
  const decimals = scaledRef >= 100 ? 1 : scaledRef >= 10 ? 2 : 2;
  return { factor, unitLabel: `${prefix}${baseUnit}`, decimals };
}

export function formatWithScale(
  val: number,
  scale: UnitScale,
  opts?: { signed?: boolean; absolute?: boolean }
): string {
  if (!Number.isFinite(val)) return `— ${scale.unitLabel}`;
  const scaled = val * scale.factor;
  const eps = Math.pow(10, -(scale.decimals + 1));
  if (Math.abs(scaled) < eps) {
    return `${(0).toFixed(scale.decimals)} ${scale.unitLabel}`;
  }
  if (opts?.absolute) {
    return `${Math.abs(scaled).toFixed(scale.decimals)} ${scale.unitLabel}`;
  }
  const sign = scaled < 0 ? '−' : opts?.signed ? '+' : '';
  return `${sign}${Math.abs(scaled).toFixed(scale.decimals)} ${scale.unitLabel}`;
}

export function formatPhasorCompact(z: Complex, unit: string, isDc = false): string {
  if (isDc || cIsReal(z, 1e-5)) {
    return formatEngValue(z.re, unit);
  }
  const mag = cAbs(z);
  if (mag < 1e-9) return `0 ${unit}`;
  const deg = fmtDeg(cArgDeg(z), 1).replace('-', '−');
  return `${formatEngValue(mag, '')}∠${deg}° ${unit}`.replace(/\s+∠/, '∠');
}

export function formatImpedanceCompact(z: Complex): string {
  const re = Math.abs(z.re) < 1e-9 ? 0 : z.re;
  const im = Math.abs(z.im) < 1e-9 ? 0 : z.im;
  if (re === 0 && im === 0) return '0 Ω';
  if (im === 0) return formatEngValue(re, 'Ω');
  if (re === 0) {
    const sign = im < 0 ? '−' : '';
    const absIm = Math.abs(im);
    const valStr = Math.abs(absIm - 1) < 1e-6 ? '' : fmtNumPlain(absIm, 3);
    return `${sign}j${valStr} Ω`;
  }
  const sign = im < 0 ? ' − ' : ' + ';
  const absIm = Math.abs(im);
  const imStr = Math.abs(absIm - 1) < 1e-6 ? '' : fmtNumPlain(absIm, 3);
  return `${fmtNumPlain(re, 3)}${sign}j${imStr} Ω`;
}

/** True multi-harmonic RMS = sqrt(sum |X_k|^2) */
export function computeMultiFreqRms(harmonics: Complex[]): number {
  let sumSq = 0;
  for (const h of harmonics) {
    sumSq += h.re * h.re + h.im * h.im;
  }
  return Math.sqrt(sumSq);
}

/** Compute exact KCL complex current phasors on an atomic wire segment across all frequencies */
export function computeSegmentCurrentSummary(
  seg: AtomicWireSegment,
  simResult: CircuitSimResult
): { primaryPhasor: Complex; totalRms: number } {
  if (!simResult.ok || simResult.frequencies.length === 0) {
    return { primaryPhasor: C_ZERO, totalRms: 0 };
  }
  const numFreq = simResult.frequencies.length;
  const freqPhasors: Complex[] = Array.from({ length: numFreq }, () => C_ZERO);

  for (const contrib of seg.contributors) {
    const br = simResult.branches[contrib.compId];
    if (!br) continue;
    for (let k = 0; k < Math.min(numFreq, br.harmonics.length); k++) {
      freqPhasors[k] = cAdd(freqPhasors[k], cScale(br.harmonics[k].current, contrib.coeff));
    }
  }

  return {
    primaryPhasor: freqPhasors[freqPhasors.length - 1] ?? C_ZERO,
    totalRms: computeMultiFreqRms(freqPhasors),
  };
}

/** Screen-space directional arrow for wire current flowing a->b (positive) or b->a (negative) */
export function currentDirectionArrow(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  iVal: number
): string {
  if (Math.abs(iVal) < 1e-9) return '';
  const sign = iVal >= 0 ? 1 : -1;
  const dx = (bx - ax) * sign;
  const dy = (by - ay) * sign;
  const angle = Math.atan2(dy, dx); // radians, +y is down
  const octant = Math.round(angle / (Math.PI / 4));
  switch (((octant % 8) + 8) % 8) {
    case 0:
      return '→';
    case 1:
      return '↘';
    case 2:
      return '↓';
    case 3:
      return '↙';
    case 4:
      return '←';
    case 5:
      return '↖';
    case 6:
      return '↑';
    case 7:
      return '↗';
    default:
      return '→';
  }
}

/** Distance from point P to segment AB, plus closest point on AB */
function projectPointToSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): { dist: number; x: number; y: number } {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-9) {
    return { dist: Math.hypot(px - ax, py - ay), x: ax, y: ay };
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  const x = ax + t * dx;
  const y = ay + t * dy;
  return { dist: Math.hypot(px - x, py - y), x, y };
}

/** Transform world point into component's unrotated local frame */
function worldToComponentLocal(
  wx: number,
  wy: number,
  comp: CircuitComponent
): { lx: number; ly: number } {
  const dx = wx - comp.x;
  const dy = wy - comp.y;
  switch (comp.rotation) {
    case 0:
      return { lx: dx, ly: dy };
    case 90:
      return { lx: dy, ly: -dx };
    case 180:
      return { lx: -dx, ly: -dy };
    case 270:
      return { lx: -dy, ly: dx };
  }
}

/**
 * Hit-test any point on the drawn circuit in world coordinates:
 * Priority:
 *  1. Component body (including ground & terminals)
 *  2. Wire junction dot (where >= 3 segments meet)
 *  3. Nearest atomic wire segment (orthogonal projection onto the wire!)
 */
export function findCircuitProbeTarget(
  worldX: number,
  worldY: number,
  zoom: number,
  circuit: CircuitData,
  simResult: CircuitSimResult,
  segments: AtomicWireSegment[]
): ProbeTarget | null {
  const safeZoom = Math.max(0.3, zoom);

  // 1. Check circuit components first (so hovering a component body always inspects that element)
  let bestComp: { comp: CircuitComponent; dist: number } | null = null;
  for (const comp of circuit.components) {
    const { lx, ly } = worldToComponentLocal(worldX, worldY, comp);
    const halfW = comp.kind === 'ground' || comp.kind === 'terminal' ? 18 : 34;
    const halfH = comp.kind === 'ground' || comp.kind === 'terminal' ? 18 : 20;
    if (Math.abs(lx) <= halfW && Math.abs(ly) <= halfH) {
      const dist = Math.hypot(lx, ly);
      if (!bestComp || dist < bestComp.dist) {
        bestComp = { comp, dist };
      }
    }
  }
  if (bestComp) {
    return {
      kind: 'component',
      comp: bestComp.comp,
      pointWorld: { x: bestComp.comp.x, y: bestComp.comp.y },
    };
  }

  // 2. Check junction dots (within ~10 screen px)
  const junctionRadius = Math.max(6, Math.min(16, 10 / safeZoom));
  let bestJunction: { x: number; y: number; nodeId: number; dist: number } | null = null;
  for (const j of simResult.junctions) {
    const d = Math.hypot(worldX - j.x, worldY - j.y);
    if (d <= junctionRadius && (!bestJunction || d < bestJunction.dist)) {
      bestJunction = { ...j, dist: d };
    }
  }
  if (bestJunction) {
    const connectedSet = new Set<string>();
    for (const comp of circuit.components) {
      if (comp.kind === 'ground') continue;
      const pins = getComponentWorldPins(comp);
      for (const p of pins) {
        if (simResult.pinToNode[`${comp.id}:${p.index}`] === bestJunction.nodeId) {
          connectedSet.add(comp.label);
        }
      }
    }
    return {
      kind: 'junction',
      nodeId: bestJunction.nodeId,
      pointWorld: { x: bestJunction.x, y: bestJunction.y },
      connectedLabels: Array.from(connectedSet),
    };
  }

  // 3. Check atomic wire segments (within ~11 screen px)
  const wireRadius = Math.max(6, Math.min(18, 11 / safeZoom));
  let bestWire: { seg: AtomicWireSegment; dist: number; x: number; y: number } | null = null;
  for (const seg of segments) {
    const proj = projectPointToSegment(worldX, worldY, seg.ax, seg.ay, seg.bx, seg.by);
    if (proj.dist <= wireRadius && (!bestWire || proj.dist < bestWire.dist)) {
      bestWire = { seg, dist: proj.dist, x: proj.x, y: proj.y };
    }
  }
  if (bestWire) {
    return {
      kind: 'wire',
      segment: bestWire.seg,
      pointWorld: { x: bestWire.x, y: bestWire.y },
    };
  }

  return null;
}
