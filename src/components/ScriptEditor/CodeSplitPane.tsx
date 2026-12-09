import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  X,
  RefreshCw,
  Download,
  Upload,
  Link2,
  Check,
  ChevronDown,
  AlertCircle,
  CheckCircle2,
  Code2,
} from 'lucide-react';
import {
  SCRIPT_TEMPLATES,
  compileObwodyScript,
  encodeScriptForHash,
  type ScriptDiagnostic,
} from '../../engine/script/compiler';
import type { AnalysisTab, WorkspaceDocument } from '../../types/canvas';

interface CodeSplitPaneProps {
  code: string;
  width: number;
  onChangeCode: (next: string) => void;
  onResizeWidth: (nextWidth: number) => void;
  onApplyCompiled: (doc: WorkspaceDocument, tab?: AnalysisTab, fit?: boolean) => void;
  onPullFromCanvas: () => void;
  onClose: () => void;
}

/** Lightweight HTML syntax highlighter for ObwodyScript (.obw) */
function highlightLine(line: string): React.ReactNode {
  if (!line) return '\n';
  const trimmed = line.trimStart();
  if (trimmed.startsWith('#') || trimmed.startsWith('//')) {
    return <span className="obw-tok-comment">{line}</span>;
  }

  // Split out trailing # comment outside quotes
  let codePart = line;
  let commentPart = '';
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '"' && line[i - 1] !== '\\') inQ = !inQ;
    else if (!inQ && line[i] === '#') {
      codePart = line.slice(0, i);
      commentPart = line.slice(i);
      break;
    }
  }

  const parts: React.ReactNode[] = [];
  const tokenRe =
    /("(?:\\.|[^"\\])*")|(@[A-Za-z_][A-Za-z0-9_]*(?:\([^)]*\))?)|\b(title|omega|laplace_init|tab|circuit|math|note|problem|explain|text|section|plot|kind|range|size|logX|decomposition|series|wire|terminal|GND|VCVS|VCCS|CCVS|CCCS|SW3|SW|VM|dc|ac|ac_cos|phasor|time|sym|simplify|expand|det|inv|adj|cramer|msolve|linsolve|solve|laplace|ilaplace|transpose|tr|rank|rref|eye|zeros|ones|diag|power|rms_sin|rms_cos|toTime)\b|(:=|\|\||\/\/|\->)|(\b\d+(?:\.\d+)?(?:[pnumkMG]|Ω)?\b)/g;

  let last = 0;
  let m: RegExpExecArray | null;
  let key = 0;
  while ((m = tokenRe.exec(codePart)) !== null) {
    if (m.index > last) {
      parts.push(codePart.slice(last, m.index));
    }
    if (m[1]) {
      parts.push(<span key={key++} className="obw-tok-string">{m[1]}</span>);
    } else if (m[2]) {
      parts.push(<span key={key++} className="obw-tok-dir">{m[2]}</span>);
    } else if (m[3]) {
      parts.push(<span key={key++} className="obw-tok-kw">{m[3]}</span>);
    } else if (m[4]) {
      parts.push(<span key={key++} className="obw-tok-op">{m[4]}</span>);
    } else if (m[5]) {
      parts.push(<span key={key++} className="obw-tok-num">{m[5]}</span>);
    }
    last = m.index + m[0].length;
  }
  if (last < codePart.length) parts.push(codePart.slice(last));
  if (commentPart) {
    parts.push(<span key={key++} className="obw-tok-comment">{commentPart}</span>);
  }
  return parts;
}

export const CodeSplitPane: React.FC<CodeSplitPaneProps> = ({
  code,
  width,
  onChangeCode,
  onResizeWidth,
  onApplyCompiled,
  onPullFromCanvas,
  onClose,
}) => {
  const [autoCompile, setAutoCompile] = useState(true);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [errors, setErrors] = useState<ScriptDiagnostic[]>([]);
  const [stats, setStats] = useState<{ comps: number; maths: number; plots: number } | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const highlightRef = useRef<HTMLPreElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const templatesRef = useRef<HTMLDivElement>(null);
  const lastAppliedRef = useRef<string>('');

  const lines = useMemo(() => code.split('\n'), [code]);
  const errorLineSet = useMemo(() => new Set(errors.map((e) => e.line)), [errors]);

  // Close templates dropdown on outside click
  useEffect(() => {
    if (!templatesOpen) return;
    const onDown = (e: PointerEvent) => {
      if (templatesRef.current && !templatesRef.current.contains(e.target as Node)) {
        setTemplatesOpen(false);
      }
    };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, [templatesOpen]);

  const compileAndApply = (source: string, fit = false) => {
    const res = compileObwodyScript(source);
    setErrors(res.errors);
    if (res.ok && res.doc) {
      setStats({
        comps: res.doc.circuit.components.length,
        maths: res.doc.mathBlocks.length,
        plots: res.doc.plotBlocks.length,
      });
      lastAppliedRef.current = source;
      onApplyCompiled(res.doc, res.analysisTab, fit);
    }
  };

  // Debounced live Overleaf-style compilation
  useEffect(() => {
    if (!autoCompile) return;
    if (code === lastAppliedRef.current) return;
    const timer = window.setTimeout(() => {
      compileAndApply(code, false);
    }, 260);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, autoCompile]);

  const syncScroll = () => {
    const ta = textareaRef.current;
    if (!ta) return;
    if (highlightRef.current) {
      highlightRef.current.scrollTop = ta.scrollTop;
      highlightRef.current.scrollLeft = ta.scrollLeft;
    }
    if (gutterRef.current) {
      gutterRef.current.scrollTop = ta.scrollTop;
    }
  };

  const jumpToLine = (lineNum: number) => {
    const ta = textareaRef.current;
    if (!ta) return;
    const prevLines = lines.slice(0, Math.max(0, lineNum - 1));
    const offset = prevLines.reduce((acc, l) => acc + l.length + 1, 0);
    ta.focus();
    ta.setSelectionRange(offset, offset + (lines[lineNum - 1]?.length ?? 0));
    ta.scrollTop = Math.max(0, (lineNum - 4) * 20);
    syncScroll();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    e.stopPropagation();
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      compileAndApply(code, true);
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      const ta = e.currentTarget;
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      const next = code.slice(0, start) + '  ' + code.slice(end);
      onChangeCode(next);
      window.requestAnimationFrame(() => {
        ta.setSelectionRange(start + 2, start + 2);
      });
    }
  };

  const handleDownloadObw = () => {
    const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const titleM = code.match(/^title\s+"?([^"\n]+)"?/m);
    const slug = (titleM?.[1] ?? 'obwod').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'obwod';
    a.download = `${slug}.obw`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleUploadObw = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result ?? '');
      onChangeCode(text);
      compileAndApply(text, true);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleCopyShareLink = () => {
    const encoded = encodeScriptForHash(code);
    const base = `${window.location.origin}${window.location.pathname}`;
    const url = `${base}#/script=${encoded}&split=1`;
    navigator.clipboard?.writeText(url).then(() => {
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    });
  };

  const handleResizePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = width;
    const onMove = (ev: PointerEvent) => {
      const maxW = Math.min(820, window.innerWidth * 0.72);
      const nextW = Math.max(300, Math.min(maxW, startW + (ev.clientX - startX)));
      onResizeWidth(Math.round(nextW));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <aside className="code-split-pane" style={{ width }} aria-label="Edytor kodu ObwodyScript">
      {/* Top toolbar */}
      <div className="code-pane-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
          <Code2 size={14} style={{ color: 'var(--accent)', flexShrink: 0 }} />
          <span className="code-pane-title">ObwodyScript</span>
          <span className="code-pane-ext">.obw</span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
          <div ref={templatesRef} style={{ position: 'relative' }}>
            <button
              type="button"
              className={`text-btn ${templatesOpen ? 'active' : ''}`}
              style={{ height: 26, padding: '0 7px', fontSize: 11.5 }}
              onClick={() => setTemplatesOpen((v) => !v)}
              title="Wczytaj gotowy szablon skryptu"
            >
              <span>Szablony</span>
              <ChevronDown size={11} />
            </button>
            {templatesOpen && (
              <div
                className="chrome-bar"
                style={{
                  position: 'absolute',
                  top: 30,
                  right: 0,
                  width: 280,
                  padding: 5,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 2,
                  zIndex: 60,
                }}
              >
                {SCRIPT_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    className="dep-menu-item"
                    onClick={() => {
                      onChangeCode(tpl.code);
                      compileAndApply(tpl.code, true);
                      setTemplatesOpen(false);
                    }}
                  >
                    <strong>{tpl.title}</strong>
                    <span>{tpl.subtitle}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            className="tool-btn"
            style={{ width: 26, height: 26 }}
            title="Zsynchronizuj kod z aktualnej planszy (Canvas → .obw)"
            onClick={onPullFromCanvas}
          >
            <RefreshCw size={12.5} />
          </button>

          <button
            type="button"
            className="tool-btn"
            style={{ width: 26, height: 26 }}
            title="Kopiuj link do tego skryptu"
            onClick={handleCopyShareLink}
          >
            {copiedLink ? <Check size={12.5} style={{ color: 'var(--teal)' }} /> : <Link2 size={12.5} />}
          </button>

          <button
            type="button"
            className="tool-btn"
            style={{ width: 26, height: 26 }}
            title="Pobierz plik .obw"
            onClick={handleDownloadObw}
          >
            <Download size={12.5} />
          </button>

          <button
            type="button"
            className="tool-btn"
            style={{ width: 26, height: 26 }}
            title="Wczytaj plik .obw"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload size={12.5} />
          </button>

          <button
            type="button"
            className="tool-btn"
            style={{ width: 26, height: 26 }}
            title="Zamknij panel kodu"
            onClick={onClose}
          >
            <X size={13.5} />
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".obw,.txt,text/plain"
            style={{ display: 'none' }}
            onChange={handleUploadObw}
          />
        </div>
      </div>

      {/* Sub-bar: Compile button + Auto toggle + Status */}
      <div className="code-pane-subbar">
        <button
          type="button"
          className="code-compile-btn"
          onClick={() => compileAndApply(code, true)}
          title="Skompiluj i dopasuj widok (Ctrl+Enter)"
        >
          <Play size={11.5} />
          <span>Kompiluj</span>
        </button>

        <label className="code-auto-toggle" title="Kompiluj na żywo w trakcie pisania (jak Overleaf)">
          <input
            type="checkbox"
            checked={autoCompile}
            onChange={(e) => setAutoCompile(e.target.checked)}
          />
          <span>Na żywo</span>
        </label>

        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 5, fontSize: 11 }}>
          {errors.length > 0 ? (
            <span style={{ color: 'var(--danger)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <AlertCircle size={12} />
              {errors.length === 1 ? '1 błąd' : `${errors.length} błędy`}
            </span>
          ) : stats ? (
            <span style={{ color: 'var(--teal)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <CheckCircle2 size={12} />
              <span>
                {stats.comps} elem. · {stats.maths} wzorów
              </span>
            </span>
          ) : null}
        </div>
      </div>

      {/* Monospace code editor with line numbers and highlight overlay */}
      <div className="code-editor-body">
        <div ref={gutterRef} className="code-line-gutter" aria-hidden="true">
          {lines.map((_, i) => (
            <div
              key={i}
              className={`code-line-num ${errorLineSet.has(i + 1) ? 'err' : ''}`}
            >
              {i + 1}
            </div>
          ))}
        </div>

        <div className="code-editor-surface">
          <pre ref={highlightRef} className="code-highlight-layer" aria-hidden="true">
            {lines.map((line, i) => (
              <div key={i} className={`code-hl-line ${errorLineSet.has(i + 1) ? 'err' : ''}`}>
                {highlightLine(line)}
              </div>
            ))}
          </pre>
          <textarea
            ref={textareaRef}
            className="code-textarea"
            value={code}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            onChange={(e) => onChangeCode(e.target.value)}
            onScroll={syncScroll}
            onKeyDown={handleKeyDown}
            placeholder={'title "Mój obwód"\ncircuit {\n  V E1 (n1, 0) = dc(12)\n  R R1 (n1, 0) = 100\n}\nmath {\n  I_R1 := I(R1)\n}'}
          />
        </div>
      </div>

      {/* Compile errors tray */}
      {errors.length > 0 && (
        <div className="code-errors-tray">
          {errors.map((err, i) => (
            <button
              key={`${err.line}-${i}`}
              type="button"
              className="code-error-row"
              onClick={() => jumpToLine(err.line)}
            >
              <span className="code-error-line">linia {err.line}</span>
              <span className="code-error-msg">{err.message}</span>
            </button>
          ))}
        </div>
      )}

      {/* Draggable splitter handle */}
      <div
        className="code-split-resizer"
        onPointerDown={handleResizePointerDown}
        title="Przeciągnij, aby zmienić szerokość edytora"
      />
    </aside>
  );
};
