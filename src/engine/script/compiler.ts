import {
  type CircuitData,
  type ComponentKind,
  type SourceConfig,
  type SwitchSpdtMode,
  type SwitchSpstMode,
  defaultSourceConfig,
} from '../../types/circuit';
import type {
  AnalysisTab,
  MathBlock,
  NoteBlock,
  PlotBlock,
  PlotKind,
  PlotSeriesConfig,
  WorkspaceDocument,
} from '../../types/canvas';
import { parseMath } from '../math/ast';
import {
  type ScriptCircuitElement,
  type ScriptCoupling,
  type ScriptWire,
  layoutScriptCircuit,
} from './autoLayout';

export interface ScriptDiagnostic {
  line: number;
  message: string;
}

export interface ScriptCompileResult {
  ok: boolean;
  doc?: WorkspaceDocument;
  analysisTab?: AnalysisTab;
  errors: ScriptDiagnostic[];
  warnings: ScriptDiagnostic[];
}

const DEFAULT_PLOT_COLORS = ['#1d4ed8', '#b91c1c', '#0f766e', '#b45309', '#7c3aed', '#0891b2'];

const ELEMENT_TYPE_MAP: Record<string, ComponentKind> = {
  r: 'resistor',
  res: 'resistor',
  resistor: 'resistor',
  l: 'inductor',
  ind: 'inductor',
  inductor: 'inductor',
  c: 'capacitor',
  cap: 'capacitor',
  capacitor: 'capacitor',
  v: 'voltage_source',
  vs: 'voltage_source',
  voltage: 'voltage_source',
  i: 'current_source',
  is: 'current_source',
  j: 'current_source',
  current: 'current_source',
  e: 'vcvs',
  vcvs: 'vcvs',
  g: 'vccs',
  vccs: 'vccs',
  h: 'ccvs',
  ccvs: 'ccvs',
  f: 'cccs',
  cccs: 'cccs',
  sw: 'switch_spst',
  spst: 'switch_spst',
  switch: 'switch_spst',
  sw3: 'switch_spdt',
  spdt: 'switch_spdt',
  vm: 'voltmeter',
  voltmeter: 'voltmeter',
  a: 'ammeter',
  ammeter: 'ammeter',
  terminal: 'terminal',
  term: 'terminal',
  t: 'terminal',
  gnd: 'ground',
  ground: 'ground',
};

const SPST_MODES: Record<string, SwitchSpstMode> = {
  closed: 'closed',
  close: 'closed',
  on: 'closed',
  open: 'open',
  off: 'open',
  open_at_t0: 'open_at_t0',
  opening: 'open_at_t0',
  close_at_t0: 'close_at_t0',
  closing: 'close_at_t0',
};

const SPDT_MODES: Record<string, SwitchSpdtMode> = {
  pos1: 'pos1',
  '1': 'pos1',
  pos2: 'pos2',
  '2': 'pos2',
  '1_to_2_at_t0': '1_to_2_at_t0',
  '1to2': '1_to_2_at_t0',
  '2_to_1_at_t0': '2_to_1_at_t0',
  '2to1': '2_to_1_at_t0',
};

function stripHashComment(line: string): string {
  let inQuote = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"' && line[i - 1] !== '\\') {
      inQuote = !inQuote;
    } else if (!inQuote && ch === '#') {
      return line.slice(0, i);
    }
  }
  return line;
}

function unquote(raw: string): string {
  const s = raw.trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    return s.slice(1, -1).replace(/\\"/g, '"').replace(/\\n/g, '\n');
  }
  return s;
}

function splitTopLevelCommas(str: string): string[] {
  const parts: string[] = [];
  let cur = '';
  let depth = 0;
  let inQuote = false;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === '"' && str[i - 1] !== '\\') {
      inQuote = !inQuote;
      cur += ch;
      continue;
    }
    if (!inQuote) {
      if (ch === '(' || ch === '[') depth++;
      else if (ch === ')' || ch === ']') depth = Math.max(0, depth - 1);
      else if (ch === ',' && depth === 0) {
        parts.push(cur.trim());
        cur = '';
        continue;
      }
    }
    cur += ch;
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts;
}

/** Parse source spec like `12`, `dc(12)`, `ac(amp=10*sqrt(2), omega=w, phase=0)`, `phasor(10, omega=2)`, `time(5*u(t))` */
function parseSourceSpec(rawRhs: string, defaultOmega: string): { source: SourceConfig; error?: string } {
  const rhs = rawRhs.trim();
  const callMatch = rhs.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*\((.*)\)$/);
  if (!callMatch) {
    // Plain value -> DC source
    return {
      source: {
        ...defaultSourceConfig('dc'),
        dcExpr: rhs || '10',
        omegaExpr: defaultOmega,
      },
    };
  }

  const fn = callMatch[1].toLowerCase();
  const argsStr = callMatch[2].trim();
  const args = splitTopLevelCommas(argsStr);

  if (fn === 'dc') {
    return {
      source: {
        ...defaultSourceConfig('dc'),
        dcExpr: args[0] ?? '10',
        omegaExpr: defaultOmega,
      },
    };
  }

  if (fn === 'ac' || fn === 'ac_sin' || fn === 'sin' || fn === 'ac_cos' || fn === 'cos') {
    const kind = fn === 'ac_cos' || fn === 'cos' ? 'ac_cos' : 'ac_sin';
    const cfg = defaultSourceConfig(kind);
    cfg.omegaExpr = defaultOmega;
    const positional: string[] = [];
    for (const a of args) {
      const kv = a.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.+)$/);
      if (kv) {
        const k = kv[1].toLowerCase();
        const v = kv[2].trim();
        if (k === 'amp' || k === 'amplitude' || k === 'um' || k === 'im') cfg.amplitudeExpr = v;
        else if (k === 'omega' || k === 'w') cfg.omegaExpr = v;
        else if (k === 'freq' || k === 'f') cfg.omegaExpr = `2*pi*(${v})`;
        else if (k === 'phase' || k === 'phi') cfg.phaseExpr = v;
        else if (k === 'wave' && v.toLowerCase() === 'cos') cfg.kind = 'ac_cos';
      } else {
        positional.push(a);
      }
    }
    if (positional[0]) cfg.amplitudeExpr = positional[0];
    if (positional[1]) cfg.omegaExpr = positional[1];
    if (positional[2]) cfg.phaseExpr = positional[2];
    return { source: cfg };
  }

  if (fn === 'phasor' || fn === 'rms') {
    const cfg = defaultSourceConfig('phasor');
    cfg.omegaExpr = defaultOmega;
    const positional: string[] = [];
    for (const a of args) {
      const kv = a.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.+)$/);
      if (kv) {
        const k = kv[1].toLowerCase();
        const v = kv[2].trim();
        if (k === 'val' || k === 'value' || k === 'phasor') cfg.phasorExpr = v;
        else if (k === 'omega' || k === 'w') cfg.omegaExpr = v;
        else if (k === 'freq' || k === 'f') cfg.omegaExpr = `2*pi*(${v})`;
      } else {
        positional.push(a);
      }
    }
    if (positional[0]) cfg.phasorExpr = positional[0];
    if (positional[1]) cfg.omegaExpr = positional[1];
    return { source: cfg };
  }

  if (fn === 'time' || fn === 'time_expr' || fn === 'transient') {
    const cfg = defaultSourceConfig('time_expr');
    cfg.timeExpr = argsStr || '10*u(t)';
    return { source: cfg };
  }

  // Fallback: expression like `10*sqrt(2)` -> DC expression
  return {
    source: {
      ...defaultSourceConfig('dc'),
      dcExpr: rhs,
      omegaExpr: defaultOmega,
    },
  };
}

interface ParsedCircuitLine {
  element?: ScriptCircuitElement;
  coupling?: ScriptCoupling;
  wire?: ScriptWire;
  error?: string;
}

function parseCircuitLine(
  rawLine: string,
  seq: number,
  defaultOmega: string
): ParsedCircuitLine {
  let line = stripHashComment(rawLine).trim();
  if (!line || line.startsWith('//')) return {};

  // Explicit wire: wire (x1, y1) -> (x2, y2) -> ...
  if (/^wire\b/i.test(line)) {
    const body = line.replace(/^wire\b/i, '').trim();
    const ptMatches = Array.from(body.matchAll(/\(\s*([+-]?\d+(?:\.\d+)?)\s*,\s*([+-]?\d+(?:\.\d+)?)\s*\)/g));
    if (ptMatches.length < 2) {
      return { error: 'Linia wire wymaga co najmniej 2 punktów, np. wire (100, 140) -> (200, 140)' };
    }
    return {
      wire: {
        points: ptMatches.map((m) => ({ x: parseFloat(m[1]), y: parseFloat(m[2]) })),
      },
    };
  }

  // Extract optional explicit placement `@(x, y, rot)` at end
  let placement: { x: number; y: number; rotation: 0 | 90 | 180 | 270 } | undefined;
  const placeMatch = line.match(/@\(\s*([+-]?\d+(?:\.\d+)?)\s*,\s*([+-]?\d+(?:\.\d+)?)(?:\s*,\s*(\d+))?\s*\)\s*$/);
  if (placeMatch) {
    const rotRaw = placeMatch[3] ? parseInt(placeMatch[3], 10) : 0;
    const rot = (([0, 90, 180, 270].includes(rotRaw) ? rotRaw : 0) as 0 | 90 | 180 | 270);
    placement = { x: parseFloat(placeMatch[1]), y: parseFloat(placeMatch[2]), rotation: rot };
    line = line.slice(0, placeMatch.index).trim();
  }

  // Mutual coupling: M M1 (L1, L2) = 0.5 [dot=(0, 1)]
  const coupMatch = line.match(/^M\s+([A-Za-z_][A-Za-z0-9_]*)\s*\(([^)]+)\)\s*=\s*(.+)$/i);
  if (coupMatch) {
    const label = coupMatch[1];
    const coils = splitTopLevelCommas(coupMatch[2]);
    if (coils.length !== 2) return { error: 'Sprzężenie M wymaga dwóch cewek, np. M M1 (L1, L2) = 0.5' };
    let rest = coupMatch[3].trim();
    let dot1: 0 | 1 = 0;
    let dot2: 0 | 1 = 0;
    const dotMatch = rest.match(/\bdot\s*=\s*\(\s*([01])\s*,\s*([01])\s*\)/i);
    if (dotMatch) {
      dot1 = (parseInt(dotMatch[1], 10) === 1 ? 1 : 0);
      dot2 = (parseInt(dotMatch[2], 10) === 1 ? 1 : 0);
      rest = rest.replace(dotMatch[0], '').trim();
    }
    return {
      coupling: {
        id: `m_${seq}`,
        label,
        l1: coils[0],
        l2: coils[1],
        mExpr: rest || '0.5',
        dot1,
        dot2,
      },
    };
  }

  // Standard element: TYPE [LABEL] (nodes...) [= value [options...]]
  // Also allow `GND (0)` without label
  const gndOnly = line.match(/^(?:GND|ground)\s*(?:\(([^)]*)\))?$/i);
  if (gndOnly) {
    return {
      element: {
        id: `gnd_${seq}`,
        label: 'GND',
        kind: 'ground',
        nodes: [gndOnly[1]?.trim() || '0'],
        valueExpr: '',
        placement,
      },
    };
  }

  const headMatch = line.match(/^([A-Za-z][A-Za-z0-9_]*)\s+([A-Za-z0-9_]+)\s*\(([^)]*)\)(?:\s*=\s*(.*))?$/);
  if (!headMatch) {
    return {
      error: `Nieprawidłowy element w circuit: "${line}". Oczekiwano np. R R1 (n1, n2) = 100 lub V E1 (n1, 0) = dc(12)`,
    };
  }

  const rawType = headMatch[1].toLowerCase();
  const label = headMatch[2];
  const nodes = splitTopLevelCommas(headMatch[3]);
  let rhs = (headMatch[4] ?? '').trim();

  const kind = ELEMENT_TYPE_MAP[rawType];
  if (!kind) {
    return {
      error: `Nieznany typ elementu "${headMatch[1]}". Dostępne: R, L, C, V, I, E/VCVS, G/VCCS, H/CCVS, F/CCCS, SW, SW3, VM, A, terminal, M, GND`,
    };
  }

  // Extract trailing options like `init=5`, `dot=1`, `control=R1`, `polarity=-1`, `role=A`
  let initialExpr: string | undefined;
  let useExplicitInitial: boolean | undefined;
  let dotPin: 0 | 1 | undefined;
  let controlRef: string | undefined;
  let controlPolarity: 1 | -1 | undefined;
  let terminalRole: 'A' | 'B' | 'node' | undefined;

  const extractOption = (re: RegExp, onMatch: (m: RegExpMatchArray) => void) => {
    const m = rhs.match(re);
    if (m) {
      onMatch(m);
      rhs = rhs.replace(m[0], '').trim();
    }
  };

  // Only strip options outside parentheses
  extractOption(/\binit\s*=\s*([^\s,]+)/i, (m) => {
    initialExpr = m[1].trim();
    useExplicitInitial = true;
  });
  extractOption(/\bdot\s*=\s*([01])\b/i, (m) => {
    dotPin = parseInt(m[1], 10) === 1 ? 1 : 0;
  });
  extractOption(/\bcontrol\s*=\s*([A-Za-z_][A-Za-z0-9_]*)/i, (m) => {
    controlRef = m[1].trim();
  });
  extractOption(/\bpolarity\s*=\s*([+-]?1)\b/i, (m) => {
    controlPolarity = parseInt(m[1], 10) === -1 ? -1 : 1;
  });
  extractOption(/\brole\s*=\s*(A|B|node)\b/i, (m) => {
    terminalRole = m[1] as 'A' | 'B' | 'node';
  });

  const id = `c_${label.replace(/[^A-Za-z0-9_]/g, '')}_${seq}`;

  if (kind === 'terminal') {
    if (nodes.length < 1 && !placement) {
      return { error: `Zacisk "${label}" wymaga nazwy węzła, np. terminal A (out)` };
    }
    return {
      element: {
        id,
        label,
        kind,
        nodes: nodes.length > 0 ? nodes : [label],
        valueExpr: '',
        terminalRole: terminalRole ?? (label === 'A' ? 'A' : label === 'B' ? 'B' : 'node'),
        placement,
      },
    };
  }

  if (kind === 'switch_spdt') {
    if (nodes.length !== 3 && !placement) {
      return { error: `Przełącznik SW3 "${label}" wymaga 3 węzłów: (wspólny, poz1, poz2)` };
    }
    const mode = SPDT_MODES[rhs.toLowerCase()] ?? '1_to_2_at_t0';
    return {
      element: {
        id,
        label,
        kind,
        nodes,
        valueExpr: '',
        spdtMode: mode,
        placement,
      },
    };
  }

  if (nodes.length !== 2 && !placement) {
    return { error: `Element "${label}" (${headMatch[1]}) wymaga dokładnie 2 węzłów w nawiasie (węzeł1, węzeł2)` };
  }

  if (kind === 'voltage_source' || kind === 'current_source') {
    const parsed = parseSourceSpec(rhs || (kind === 'voltage_source' ? '10' : '1'), defaultOmega);
    if (parsed.error) return { error: parsed.error };
    return {
      element: {
        id,
        label,
        kind,
        nodes,
        valueExpr: '',
        source: parsed.source,
        placement,
      },
    };
  }

  if (kind === 'vcvs' || kind === 'vccs' || kind === 'ccvs' || kind === 'cccs') {
    // Support expressive shorthand: `2 * U(R1)` or `-0.5 * I(R2)`!
    let gainExpr = rhs;
    const exprRef = rhs.match(/^(.+?)\s*\*\s*([UI])\s*\(\s*([A-Za-z_][A-Za-z0-9_]*)\s*\)$/i);
    const bareRef = rhs.match(/^([+-]?)\s*([UI])\s*\(\s*([A-Za-z_][A-Za-z0-9_]*)\s*\)$/i);
    if (exprRef) {
      gainExpr = exprRef[1].trim();
      controlRef = controlRef ?? exprRef[3].trim();
    } else if (bareRef) {
      gainExpr = bareRef[1] === '-' ? '-1' : '1';
      controlRef = controlRef ?? bareRef[3].trim();
    }
    return {
      element: {
        id,
        label,
        kind,
        nodes,
        valueExpr: gainExpr || '1',
        controlRef,
        controlPolarity: controlPolarity ?? 1,
        placement,
      },
    };
  }

  if (kind === 'switch_spst') {
    const mode = SPST_MODES[rhs.toLowerCase()] ?? 'closed';
    return {
      element: {
        id,
        label,
        kind,
        nodes,
        valueExpr: '',
        switchMode: mode,
        placement,
      },
    };
  }

  if (kind === 'voltmeter' || kind === 'ammeter') {
    return {
      element: {
        id,
        label,
        kind,
        nodes,
        valueExpr: '',
        placement,
      },
    };
  }

  // Passive R, L, C
  return {
    element: {
      id,
      label,
      kind,
      nodes,
      valueExpr: rhs || (kind === 'resistor' ? '100' : '1'),
      initialExpr,
      useExplicitInitial,
      dotPin,
      placement,
    },
  };
}

function parseMathLine(
  rawLine: string,
  lineNum: number
): { block?: Omit<MathBlock, 'id' | 'x' | 'y'>; error?: ScriptDiagnostic } {
  let line = stripHashComment(rawLine).trim();
  if (!line) return {};

  let slider: MathBlock['slider'] | undefined;
  let complexFormat: MathBlock['complexFormat'] | undefined;
  let comment: string | undefined;

  const commentMatch = line.match(/@comment\s*\(\s*"((?:[^"\\]|\\.)*)"\s*\)/i);
  if (commentMatch) {
    comment = commentMatch[1].replace(/\\([\\n"])/g, (_, ch) => (ch === 'n' ? '\n' : ch)).trim();
    line = line.replace(commentMatch[0], '').trim();
  }

  const sliderMatch = line.match(
    /@slider\s*\(\s*([+-]?\d+(?:\.\d+)?)\s*\.\.\s*([+-]?\d+(?:\.\d+)?)(?:\s*,\s*([+-]?\d+(?:\.\d+)?))?\s*\)/i
  );
  if (sliderMatch) {
    const min = parseFloat(sliderMatch[1]);
    const max = parseFloat(sliderMatch[2]);
    const step = sliderMatch[3] ? parseFloat(sliderMatch[3]) : Number(((max - min) / 40).toPrecision(1)) || 0.1;
    slider = { enabled: true, min, max, step };
    line = line.replace(sliderMatch[0], '').trim();
  }

  const fmtMatch = line.match(/@(polar|rect|both)\b/i);
  if (fmtMatch) {
    complexFormat = fmtMatch[1].toLowerCase() as 'polar' | 'rect' | 'both';
    line = line.replace(fmtMatch[0], '').trim();
  }

  if (!line) return {};

  // Validate syntax eagerly so the Overleaf editor shows exact line errors
  try {
    parseMath(line);
  } catch (err) {
    return {
      error: {
        line: lineNum,
        message: `Błąd we wzorze "${line}": ${err instanceof Error ? err.message : String(err)}`,
      },
    };
  }

  return {
    block: {
      expr: line,
      ...(comment ? { comment } : {}),
      ...(slider ? { slider } : {}),
      ...(complexFormat ? { complexFormat } : {}),
    },
  };
}

function estimateMathBlockHeight(expr: string, hasSlider: boolean, comment?: string): number {
  let h = 58;
  if (comment) {
    const lines = Math.max(1, Math.ceil(comment.length / 56));
    h += lines * 18 + 10;
  }
  if (hasSlider) h += 30;
  const lower = expr.toLowerCase();
  if (lower.includes('ilaplace')) h += 64;
  if (lower.includes('cramer')) h += 64;
  // Count matrix rows in literal `[...; ...]` or `[[...], [...]]`
  const semiCount = (expr.match(/;/g) ?? []).length;
  const nestedRows = (expr.match(/\],\s*\[/g) ?? []).length;
  const matRows = Math.max(semiCount, nestedRows);
  if (matRows > 0) {
    h += matRows * 26 + 22;
  } else if (/\b(inv|adj|cofactor|rref|eye|zeros|ones|diag)\s*\(/i.test(expr)) {
    h += 44;
  }
  return h;
}

type WorksheetItem =
  | { kind: 'note'; title?: string; body: string; isSection?: boolean }
  | { kind: 'math'; block: Omit<MathBlock, 'id' | 'x' | 'y'> };

interface DraftPlot {
  title: string;
  kind: PlotKind;
  xMin: number;
  xMax: number;
  width: number;
  height: number;
  logX?: boolean;
  showDecomposition?: boolean;
  series: PlotSeriesConfig[];
}

export function compileObwodyScript(source: string): ScriptCompileResult {
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  const errors: ScriptDiagnostic[] = [];
  const warnings: ScriptDiagnostic[] = [];

  let title = 'Arkusz ObwodyScript';
  let defaultOmegaExpr = '1';
  let laplaceInitMode: 'steady_state' | 'zero' = 'steady_state';
  let analysisTab: AnalysisTab | undefined;

  const circuitElements: ScriptCircuitElement[] = [];
  const circuitCouplings: ScriptCoupling[] = [];
  const circuitWires: ScriptWire[] = [];
  const worksheetItems: WorksheetItem[] = [];
  const plots: DraftPlot[] = [];

  type BlockMode = 'none' | 'circuit' | 'math' | 'note' | 'plot';
  let mode: BlockMode = 'none';
  let noteTitle = '';
  let noteLines: string[] = [];
  let activePlot: DraftPlot | null = null;
  let compSeq = 1;
  let seriesSeq = 1;

  for (let idx = 0; idx < lines.length; idx++) {
    const lineNum = idx + 1;
    const raw = lines[idx];

    if (mode === 'note') {
      if (raw.trim() === '}') {
        // Dedent note lines cleanly
        const nonEmpty = noteLines.filter((l) => l.trim().length > 0);
        const minIndent = nonEmpty.reduce((m, l) => {
          const lead = l.match(/^\s*/)?.[0].length ?? 0;
          return Math.min(m, lead);
        }, Infinity);
        const dedented = noteLines
          .map((l) => (Number.isFinite(minIndent) ? l.slice(minIndent) : l))
          .join('\n')
          .trim();
        worksheetItems.push({ kind: 'note', title: noteTitle || undefined, body: dedented });
        mode = 'none';
        noteTitle = '';
        noteLines = [];
      } else {
        noteLines.push(raw);
      }
      continue;
    }

    if (mode === 'circuit') {
      const cleaned = stripHashComment(raw).trim();
      if (cleaned === '}') {
        mode = 'none';
        continue;
      }
      if (!cleaned || cleaned.startsWith('//')) continue;
      const parsed = parseCircuitLine(cleaned, compSeq++, defaultOmegaExpr);
      if (parsed.error) {
        errors.push({ line: lineNum, message: parsed.error });
      } else {
        if (parsed.element) circuitElements.push(parsed.element);
        if (parsed.coupling) circuitCouplings.push(parsed.coupling);
        if (parsed.wire) circuitWires.push(parsed.wire);
      }
      continue;
    }

    if (mode === 'math') {
      const cleaned = stripHashComment(raw).trim();
      if (cleaned === '}') {
        mode = 'none';
        continue;
      }
      if (!cleaned) continue;
      const res = parseMathLine(cleaned, lineNum);
      if (res.error) errors.push(res.error);
      else if (res.block) worksheetItems.push({ kind: 'math', block: res.block });
      continue;
    }

    if (mode === 'plot' && activePlot) {
      const cleaned = stripHashComment(raw).trim();
      if (cleaned === '}') {
        plots.push(activePlot);
        activePlot = null;
        mode = 'none';
        continue;
      }
      if (!cleaned || cleaned.startsWith('//')) continue;

      const kindM = cleaned.match(/^kind\s+(time|phasor|bode|polezero)\b/i);
      if (kindM) {
        activePlot.kind = kindM[1].toLowerCase() as PlotKind;
        if (activePlot.kind === 'phasor') {
          activePlot.width = 300;
          activePlot.height = 240;
          activePlot.xMin = -10;
          activePlot.xMax = 10;
        } else if (activePlot.kind === 'bode') {
          activePlot.xMin = 0.1;
          activePlot.xMax = 1000;
          activePlot.logX = true;
        }
        continue;
      }

      const rangeM = cleaned.match(/^range\s+([+-]?\d+(?:\.\d+)?)\s*(?:\.\.|,|to)\s*([+-]?\d+(?:\.\d+)?)/i);
      if (rangeM) {
        activePlot.xMin = parseFloat(rangeM[1]);
        activePlot.xMax = parseFloat(rangeM[2]);
        continue;
      }

      const sizeM = cleaned.match(/^size\s+(\d+)\s*[x×,]\s*(\d+)/i);
      if (sizeM) {
        activePlot.width = Math.max(220, Math.min(720, parseInt(sizeM[1], 10)));
        activePlot.height = Math.max(150, Math.min(480, parseInt(sizeM[2], 10)));
        continue;
      }

      const logM = cleaned.match(/^logX\s+(true|false)/i);
      if (logM) {
        activePlot.logX = logM[1].toLowerCase() === 'true';
        continue;
      }

      const decompM = cleaned.match(/^decomposition\s+(true|false)/i);
      if (decompM) {
        activePlot.showDecomposition = decompM[1].toLowerCase() === 'true';
        continue;
      }

      const seriesM = cleaned.match(/^series\s+(.+)$/i);
      if (seriesM) {
        let rest = seriesM[1].trim();
        let color = DEFAULT_PLOT_COLORS[(activePlot.series.length) % DEFAULT_PLOT_COLORS.length];
        let label: string | undefined;

        const colorM = rest.match(/(#[0-9a-fA-F]{3,8})\s*$/);
        if (colorM) {
          color = colorM[1];
          rest = rest.slice(0, colorM.index).trim();
        }
        const labelM = rest.match(/"([^"]+)"\s*$/);
        if (labelM) {
          label = labelM[1];
          rest = rest.slice(0, labelM.index).trim();
        }
        if (rest) {
          activePlot.series.push({
            id: `s${seriesSeq++}`,
            expr: rest,
            label: label ?? rest,
            color,
          });
        }
        continue;
      }

      errors.push({ line: lineNum, message: `Nieznana opcja wykresu: "${cleaned}"` });
      continue;
    }

    // Top-level statements
    const trimmed = stripHashComment(raw).trim();
    if (!trimmed || trimmed.startsWith('//')) continue;

    // title "..."
    const titleM = trimmed.match(/^title\s+(.+)$/i);
    if (titleM) {
      title = unquote(titleM[1]);
      continue;
    }

    // omega <expr>
    const omegaM = trimmed.match(/^omega\s+(.+)$/i);
    if (omegaM) {
      defaultOmegaExpr = omegaM[1].trim();
      continue;
    }

    // laplace_init steady_state | zero
    const lapM = trimmed.match(/^laplace_init\s+(steady_state|zero)\b/i);
    if (lapM) {
      laplaceInitMode = lapM[1].toLowerCase() as 'steady_state' | 'zero';
      continue;
    }

    // tab sim | twoport | methods | laplace
    const tabM = trimmed.match(/^tab\s+(sim|twoport|methods|laplace)\b/i);
    if (tabM) {
      analysisTab = tabM[1].toLowerCase() as AnalysisTab;
      continue;
    }

    // section "Title"
    const secM = trimmed.match(/^section\s+(.+)$/i);
    if (secM) {
      worksheetItems.push({ kind: 'note', body: unquote(secM[1]), isSection: true });
      continue;
    }

    // circuit {
    if (/^circuit\s*\{$/i.test(trimmed)) {
      mode = 'circuit';
      continue;
    }

    // math {
    if (/^math\s*\{$/i.test(trimmed)) {
      mode = 'math';
      continue;
    }

    // Single-line math: `math expr`
    const singleMathM = trimmed.match(/^math\s+(.+)$/i);
    if (singleMathM) {
      const res = parseMathLine(singleMathM[1], lineNum);
      if (res.error) errors.push(res.error);
      else if (res.block) worksheetItems.push({ kind: 'math', block: res.block });
      continue;
    }

    // note / problem / explain / text ["Title"] {
    const noteM = trimmed.match(/^(?:note|problem|explain|text)\s*(?:"([^"]*)"|'([^']*)')?\s*\{$/i);
    if (noteM) {
      noteTitle = noteM[1] ?? noteM[2] ?? '';
      noteLines = [];
      mode = 'note';
      continue;
    }

    // Single-line note: `note "Text"`
    const singleNoteM = trimmed.match(/^(?:note|problem|explain|text)\s+(".*"|'.*')$/i);
    if (singleNoteM) {
      worksheetItems.push({ kind: 'note', body: unquote(singleNoteM[1]) });
      continue;
    }

    // plot ["Title"] {
    const plotM = trimmed.match(/^plot\s*(?:"([^"]*)"|'([^']*)')?\s*\{$/i);
    if (plotM) {
      activePlot = {
        title: plotM[1] ?? plotM[2] ?? 'Wykres',
        kind: 'time',
        xMin: 0,
        xMax: 10,
        width: 420,
        height: 220,
        series: [],
      };
      mode = 'plot';
      continue;
    }

    errors.push({
      line: lineNum,
      message: `Nieznana instrukcja "${trimmed}". Użyj: title, omega, circuit { ... }, math { ... }, section "...", note "..." { ... }, plot "..." { ... }`,
    });
  }

  if (mode !== 'none') {
    errors.push({
      line: lines.length,
      message: `Niezamknięty blok "${mode} {" — brakuje zamykającego znaku "}"`,
    });
  }

  if (errors.length > 0) {
    return { ok: false, errors, warnings };
  }

  // Layout circuit
  const laidOut = layoutScriptCircuit({
    elements: circuitElements,
    couplings: circuitCouplings,
    explicitWires: circuitWires,
    defaultOmegaExpr,
    laplaceInitMode,
  });

  const hasCircuit = laidOut.circuit.components.length > 0;
  const noteBlocks: NoteBlock[] = [];
  const mathBlocks: MathBlock[] = [];
  const plotBlocks: PlotBlock[] = [];

  // Two-column spatial rhythm when circuit exists:
  // - Left column: Circuit schematic at top, Plots neatly stacked underneath.
  // - Right column: Problem notes, step sections, and live symbolic MathBlocks in exact reading order!
  // Single clean column when pure math/matrices worksheet.
  const leftX = hasCircuit ? Math.max(60, laidOut.bounds.minX) : 80;
  const rightX = hasCircuit ? Math.max(640, laidOut.bounds.maxX + 90) : 80;

  let curWorksheetY = hasCircuit ? Math.min(80, Math.max(40, laidOut.bounds.minY)) : 80;
  let noteSeq = 1;
  let mathSeq = 1;

  for (const item of worksheetItems) {
    if (item.kind === 'note') {
      if (item.isSection) {
        if (noteSeq > 1 || mathSeq > 1) curWorksheetY += 12;
        noteBlocks.push({
          id: `n${noteSeq++}`,
          x: rightX,
          y: curWorksheetY,
          width: 480,
          text: item.body,
          fontSize: 'lg',
        });
        curWorksheetY += 42;
      } else {
        const text = item.title ? `${item.title}\n${item.body}` : item.body;
        const lineCount = text.split('\n').reduce((acc, l) => acc + Math.max(1, Math.ceil(l.length / 58)), 0);
        const estH = Math.max(68, lineCount * 22 + (item.title ? 34 : 24));
        noteBlocks.push({
          id: `n${noteSeq++}`,
          x: rightX,
          y: curWorksheetY,
          width: 480,
          text,
          format: item.title ? 'solution' : undefined,
          fontSize: 'md',
        });
        curWorksheetY += estH + 22;
      }
    } else {
      mathBlocks.push({
        id: `m${mathSeq++}`,
        x: rightX,
        y: curWorksheetY,
        ...item.block,
      });
      curWorksheetY += estimateMathBlockHeight(item.block.expr, Boolean(item.block.slider?.enabled), item.block.comment) + 16;
    }
  }

  // Place plots neatly underneath circuit (or to the right of pure-math worksheet)
  let plotY = hasCircuit ? laidOut.bounds.maxY + 56 : 80;
  const plotX = hasCircuit ? leftX : 620;
  plots.forEach((p, idx) => {
    plotBlocks.push({
      id: `p${idx + 1}`,
      x: plotX,
      y: plotY,
      width: p.width,
      height: p.height,
      title: p.title,
      kind: p.kind,
      xMin: p.xMin,
      xMax: p.xMax,
      logX: p.logX,
      showDecomposition: p.showDecomposition,
      series: p.series,
    });
    plotY += p.height + 28;
  });

  const doc: WorkspaceDocument = {
    id: `script_${title.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 24) || 'doc'}`,
    title,
    circuit: laidOut.circuit,
    mathBlocks,
    plotBlocks,
    noteBlocks,
    viewport: { x: 40, y: 20, zoom: 0.9 },
  };

  return { ok: true, doc, analysisTab, errors, warnings };
}

/* ============================================================================
 * Reverse Serializer: WorkspaceDocument -> ObwodyScript (.obw)
 * Preserves hand-drawn schematics cleanly via @(x, y, rot) and wire directives.
 * ========================================================================== */

const KIND_TO_SHORT: Record<ComponentKind, string> = {
  resistor: 'R',
  inductor: 'L',
  capacitor: 'C',
  voltage_source: 'V',
  current_source: 'I',
  vcvs: 'VCVS',
  vccs: 'VCCS',
  ccvs: 'CCVS',
  cccs: 'CCCS',
  switch_spst: 'SW',
  switch_spdt: 'SW3',
  ground: 'GND',
  terminal: 'terminal',
  voltmeter: 'VM',
  ammeter: 'A',
};

function serializeSource(src: SourceConfig): string {
  switch (src.kind) {
    case 'dc':
      return `dc(${src.dcExpr})`;
    case 'ac_sin':
      return `ac(amp=${src.amplitudeExpr}, omega=${src.omegaExpr}, phase=${src.phaseExpr})`;
    case 'ac_cos':
      return `ac_cos(amp=${src.amplitudeExpr}, omega=${src.omegaExpr}, phase=${src.phaseExpr})`;
    case 'phasor':
      return `phasor(${src.phasorExpr}, omega=${src.omegaExpr})`;
    case 'time_expr':
      return `time(${src.timeExpr})`;
  }
}

export function documentToObwodyScript(doc: WorkspaceDocument, analysisTab?: AnalysisTab): string {
  const out: string[] = [];
  out.push(`title "${doc.title.replace(/"/g, '\\"')}"`);
  if (doc.circuit.defaultOmegaExpr && doc.circuit.defaultOmegaExpr !== '1') {
    out.push(`omega ${doc.circuit.defaultOmegaExpr}`);
  }
  if (doc.circuit.laplaceInitMode === 'zero') {
    out.push(`laplace_init zero`);
  }
  if (analysisTab && analysisTab !== 'sim') {
    out.push(`tab ${analysisTab}`);
  }
  out.push('');

  // Circuit block (preserving exact geometry for lossless editing)
  if (doc.circuit.components.length > 0) {
    out.push('circuit {');
    const compById = new Map(doc.circuit.components.map((c) => [c.id, c]));
    for (const c of doc.circuit.components) {
      const place = `@(${c.x}, ${c.y}, ${c.rotation})`;
      if (c.kind === 'ground') {
        out.push(`  GND (0) ${place}`);
        continue;
      }
      const short = KIND_TO_SHORT[c.kind];
      if (c.kind === 'terminal') {
        const rolePart = c.terminalRole ? ` role=${c.terminalRole}` : '';
        out.push(`  terminal ${c.label} (${c.label}) = ${rolePart.trim()} ${place}`.replace('=  ', ''));
        continue;
      }
      if (c.kind === 'voltage_source' || c.kind === 'current_source') {
        const rhs = c.source ? serializeSource(c.source) : 'dc(10)';
        out.push(`  ${short} ${c.label} (n1, n2) = ${rhs} ${place}`);
        continue;
      }
      if (c.kind === 'vcvs' || c.kind === 'vccs' || c.kind === 'ccvs' || c.kind === 'cccs') {
        const ctrl = c.controlRef ? ` control=${c.controlRef}` : '';
        const pol = c.controlPolarity === -1 ? ' polarity=-1' : '';
        out.push(`  ${short} ${c.label} (n1, n2) = ${c.valueExpr}${ctrl}${pol} ${place}`);
        continue;
      }
      if (c.kind === 'switch_spst') {
        out.push(`  SW ${c.label} (n1, n2) = ${c.switchMode ?? 'closed'} ${place}`);
        continue;
      }
      if (c.kind === 'switch_spdt') {
        out.push(`  SW3 ${c.label} (c, p1, p2) = ${c.spdtMode ?? '1_to_2_at_t0'} ${place}`);
        continue;
      }
      if (c.kind === 'voltmeter' || c.kind === 'ammeter') {
        out.push(`  ${short} ${c.label} (n1, n2) ${place}`);
        continue;
      }
      const initPart = c.useExplicitInitial && c.initialExpr ? ` init=${c.initialExpr}` : '';
      const dotPart = c.dotPin !== undefined ? ` dot=${c.dotPin}` : '';
      out.push(`  ${short} ${c.label} (n1, n2) = ${c.valueExpr}${initPart}${dotPart} ${place}`);
    }
    for (const cp of doc.circuit.couplings) {
      const l1 = compById.get(cp.l1Id)?.label ?? cp.l1Id;
      const l2 = compById.get(cp.l2Id)?.label ?? cp.l2Id;
      out.push(`  M ${cp.label} (${l1}, ${l2}) = ${cp.mExpr} dot=(${cp.dot1}, ${cp.dot2})`);
    }
    for (const w of doc.circuit.wires) {
      const pts = w.points.map((p) => `(${p.x}, ${p.y})`).join(' -> ');
      out.push(`  wire ${pts}`);
    }
    out.push('}');
    out.push('');
  }

  // Notes & Math interleaved by vertical order
  const sortedNotes = [...doc.noteBlocks].sort((a, b) => a.y - b.y || a.x - b.x);
  for (const n of sortedNotes) {
    const lines = n.text.split('\n');
    if (n.fontSize === 'lg' && lines.length === 1) {
      out.push(`section "${lines[0].replace(/"/g, '\\"')}"`);
    } else if (n.format === 'solution' && lines.length > 1) {
      out.push(`note "${lines[0].replace(/"/g, '\\"')}" {`);
      for (const l of lines.slice(1)) out.push(`  ${l}`);
      out.push('}');
    } else {
      out.push('note {');
      for (const l of lines) out.push(`  ${l}`);
      out.push('}');
    }
    out.push('');
  }

  const sortedMath = [...doc.mathBlocks].sort((a, b) => a.y - b.y || a.x - b.x);
  if (sortedMath.length > 0) {
    out.push('math {');
    for (const m of sortedMath) {
      let line = `  ${m.expr}`;
      if (m.slider?.enabled) {
        line += ` @slider(${m.slider.min}..${m.slider.max}, ${m.slider.step})`;
      }
      if (m.complexFormat && m.complexFormat !== 'both') {
        line += ` @${m.complexFormat}`;
      }
      if (m.comment) {
        line += ` @comment("${m.comment.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}")`;
      }
      out.push(line);
    }
    out.push('}');
    out.push('');
  }

  for (const p of doc.plotBlocks) {
    out.push(`plot "${p.title.replace(/"/g, '\\"')}" {`);
    out.push(`  kind ${p.kind}`);
    out.push(`  range ${p.xMin}..${p.xMax}`);
    if (p.logX) out.push(`  logX true`);
    if (p.showDecomposition) out.push(`  decomposition true`);
    for (const s of p.series) {
      const lbl = s.label && s.label !== s.expr ? ` "${s.label.replace(/"/g, '\\"')}"` : '';
      out.push(`  series ${s.expr}${lbl} ${s.color}`);
    }
    out.push('}');
    out.push('');
  }

  return out.join('\n').trim() + '\n';
}

/* ============================================================================
 * URL Hash Codec (Shareable links & CLI browser opening)
 * Format: v1:<base64url(utf8)> (synchronous, zero deps, Node + Browser)
 * ========================================================================== */

function bytesToBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  const b64 = btoa(bin);
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(b64url: string): Uint8Array {
  const padded = b64url.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64url.length + 3) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function encodeScriptForHash(source: string): string {
  const bytes = new TextEncoder().encode(source);
  return `v1:${bytesToBase64Url(bytes)}`;
}

export function decodeScriptFromHash(payload: string): string | null {
  try {
    const clean = decodeURIComponent(payload.trim());
    const body = clean.startsWith('v1:') ? clean.slice(3) : clean;
    const bytes = base64UrlToBytes(body);
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

/* ============================================================================
 * Curated Starter Templates for the Overleaf-style Code Editor
 * ========================================================================== */

export interface ScriptTemplate {
  id: string;
  title: string;
  subtitle: string;
  code: string;
}

export const SCRIPT_TEMPLATES: ScriptTemplate[] = [
  {
    id: 'rlc-mnw-matrices',
    title: 'Obwód AC + Macierz MNW i Cramer',
    subtitle: 'Schemat RLC, impedancje, macierz admitancji Y, det(Y), cramer(Y, J) i wykresy',
    code: `title "Obwód AC — analiza macierzowa (MNW)"
omega w
tab sim

note "Treść zadania" {
  Dany jest obwód RLC zasilany źródłem sinusoidalnym e(t) = 10√2·sin(ωt) [V] dla ω = 2 rad/s.
  Wyznacz impedancję wejściową, ułóż macierz admitancji węzłowych Y, policz wyznacznik det(Y) oraz rozwiąż układ metodą Cramera.
}

circuit {
  V e (n1, 0) = ac(amp=10*sqrt(2), omega=w, phase=0)
  R R1 (n1, n2) = R1
  L L1 (n2, A) = L1
  R R2 (A, 0) = 4
  C C1 (A, 0) = C1
  terminal A (A)
}

section "1. Parametry (interaktywne suwaki)"
math {
  w := 2 @slider(0.2..10, 0.1)
  R1 := 2 Ω @slider(0.5..20, 0.5)
  L1 := 1 H
  C1 := 0.25 F
  Z_L := j * w * L1
  Z_C := 1 / (j * w * C1)
  Z_we := R1 + Z_L + (4 // Z_C)
}

section "2. Równanie macierzowe MNW (Y · V = J)"
math {
  Y := [1/R1 + 1/Z_L, -1/Z_L; -1/Z_L, 1/Z_L + 1/4 + 1/Z_C]
  det(Y)
  J_w := [10 / R1; 0]
  V_wezly := cramer(Y, J_w)
}

section "3. Weryfikacja z symulatora i bilans mocy"
math {
  V_A_sim := V(A)
  I_L := I(L1)
  power(U(R2), I(R2))
}

plot "Przebiegi czasowe u_C(t) i i_L(t)" {
  kind time
  range 0..6.28
  series u(C1) "u_C(t)" #1d4ed8
  series i(L1) "i_L(t)" #b91c1c
}

plot "Wykres wskazowy napięć" {
  kind phasor
  series U(R1) "U_R1" #1d4ed8
  series U(L1) "U_L1" #0f766e
  series U(C1) "U_C1" #b45309
}
`,
  },
  {
    id: 'symbolic-matrices',
    title: 'Algebra macierzowa i wyznaczniki (symbolicznie)',
    subtitle: 'Mnożenie macierzy, wyznaczniki, macierz odwrotna, transpozycja i Cramer symboliczny',
    code: `title "Rachunek macierzowy — obliczenia symboliczne i liczbowe"

note "Algebra macierzy w arkuszu symbolicznym" {
  Arkusz obsługuje zarówno macierze liczbowe (rzeczywiste i zespolone), jak i w pełni symboliczne (np. ze zmienną s, R, L).
  Używaj średników [a, b; c, d] albo zagnieżdżonych list [[a, b], [c, d]].
}

section "1. Macierze liczbowe i zespolone"
math {
  A := [2, -1, 0; -1, 3, -1; 0, -1, 2]
  B := [1, 2, 0; 0, 1, 1; 2, 0, 1]
  AB := A * B
  det(A)
  inv(A)
  A^T
  tr(A)
  rank(A)
  cramer(A, [5; 0; 1])
}

section "2. Macierz impedancji oczkowych — symbolicznie w s"
math {
  sym(s, R, L)
  Z_s := [R + s*L, -s*L; -s*L, 2*R + s*L]
  det_Z := det(Z_s)
  inv_Z := inv(Z_s)
  I_s := cramer(Z_s, [1; 0])
}
`,
  },
  {
    id: 'thevenin-ab',
    title: 'Dwójnik zastępczy Thévenina A–B',
    subtitle: 'Układ z zaciskami A i B, R_AB, E_g oraz maksymalna moc P_max',
    code: `title "Twierdzenie Thévenina i dopasowanie mocy"
tab twoport

note "Treść zadania" {
  Wyznacz parametry dwójnika zastępczego Thévenina (E_g, R_AB) widzianego z zacisków A–B
  oraz maksymalną moc P_max, jaką można wydzielić w odbiorniku R_0.
}

circuit {
  V E1 (n1, 0) = dc(24)
  R R1 (n1, A) = R1
  R R2 (A, 0) = R2
  R R3 (n1, 0) = 12
  terminal A (A)
  terminal B (0)
}

section "Obliczenia symboliczne i weryfikacja z zacisków A–B"
math {
  R1 := 6 Ω @slider(1..24, 1)
  R2 := 12 Ω @slider(1..24, 1)
  E1_val := 24 V
  R_th := R1 // R2
  E_th := E1_val * R2 / (R1 + R2)
  P_max_wz := E_th^2 / (4 * R_th)
  R_AB_sim := R_AB
  E_g_sim := E_g
  P_max_sim := P_max
}
`,
  },
  {
    id: 'laplace-transient',
    title: 'Stan nieustalony RC/RL (Laplace t ≥ 0)',
    subtitle: 'Przełączenie klucza w t = 0, transformata odwrotna ilaplace i przebieg czasowy',
    code: `title "Stan nieustalony w obwodzie RC (metoda operatorowa)"
laplace_init steady_state
tab laplace

note "Treść zadania" {
  Dla t < 0 klucz K był otwarty, a kondensator C rozładowany. W chwili t = 0 klucz zamyka się.
  Wyznacz przebieg napięcia u_C(t) metodą transformaty Laplace’a i porównaj z symulacją.
}

circuit {
  V E1 (n1, 0) = dc(12)
  SW K1 (n1, n2) = close_at_t0
  R R1 (n2, n3) = R1
  C C1 (n3, 0) = C1
}

section "Analiza operatorowa w dziedzinie s"
math {
  E := 12 V
  R1 := 2 Ω @slider(0.5..10, 0.5)
  C1 := 0.5 F @slider(0.1..2, 0.1)
  tau := R1 * C1
  u_C := ilaplace((E / s) * (1 / (s * C1)) / (R1 + 1 / (s * C1)))
}

plot "Odpowiedź skokowa u_C(t) dla t ≥ 0" {
  kind time
  range 0..6
  decomposition true
  series laplace_u(C1) "u_C(t) symulacja" #1d4ed8
}
`,
  },
];
