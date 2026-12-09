import React, { useRef, useEffect, useState } from 'react';
import { SlidersHorizontal, Trash2, Pencil, MessageSquarePlus, MessageSquareText, X } from 'lucide-react';
import type { MathBlock } from '../../types/canvas';
import type { MathBlockResult } from '../../engine/math/evaluator';
import { KatexMath } from '../common/KatexMath';
import { fmtNumPlain } from '../../engine/complex';

/** Render plain text with optional inline `$...$` KaTeX math segments */
function renderInlineComment(text: string): React.ReactNode {
  const parts = text.split(/(\$(?:[^$\\]|\\.)+\$)/g);
  return parts.map((part, idx) => {
    if (part.length >= 2 && part.startsWith('$') && part.endsWith('$')) {
      return <KatexMath key={idx} tex={part.slice(1, -1)} />;
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

interface MathBlockViewProps {
  block: MathBlock;
  result?: MathBlockResult;
  selected: boolean;
  editing: boolean;
  zoom: number;
  circuitProbeSuggestions?: Array<{ label: string; insert: string; title: string }>;
  onSelect: (e: React.PointerEvent) => void;
  onStartEdit: () => void;
  onStopEdit: () => void;
  onChangeExpr: (expr: string) => void;
  onUpdateBlock: (patch: Partial<MathBlock>, transient?: boolean) => void;
  onDelete: () => void;
  onEnterNextLine: () => void;
  onDragStart: (e: React.PointerEvent) => void;
}

function friendlyMathError(rawError: string): string {
  if (rawError.startsWith('Nieznana zmienna')) {
    return `${rawError} — zdefiniuj ją w bloku powyżej (np. x = 10) albo sprawdź wielkość liter.`;
  }
  if (rawError.startsWith('Nieznana funkcja')) {
    return `${rawError} — sprawdź nazwę (np. sin, cos, sqrt, solve, linsolve, laplace, ilaplace, U, I, V).`;
  }
  return rawError;
}

export const MathBlockView: React.FC<MathBlockViewProps> = React.memo(
  ({
    block,
    result,
    selected,
    editing,
    circuitProbeSuggestions,
    onSelect,
    onStartEdit,
    onStopEdit,
    onChangeExpr,
    onUpdateBlock,
    onDelete,
    onEnterNextLine,
    onDragStart,
  }) => {
    const inputRef = useRef<HTMLInputElement>(null);
    const commentInputRef = useRef<HTMLInputElement>(null);
    const [editingComment, setEditingComment] = useState(false);

    const QUICK_SNIPPETS: Array<{ label: string; insert: string; title: string }> = [
      { label: '//', insert: ' // ', title: 'Połączenie równoległe rezystancji / impedancji (R1 // R2)' },
      { label: '∠', insert: '∠', title: 'Kąt wskazowy w stopniach (np. 12∠-30°)' },
      { label: '°', insert: '°', title: 'Stopnie kątowe' },
      { label: 'π', insert: 'pi', title: 'Liczba pi (3,14159...)' },
      { label: 'Ω', insert: ' Ω', title: 'Jednostka: omy' },
      { label: 'µ', insert: 'u', title: 'Przedrostek mikro (10^-6, np. 10 uF)' },
      { label: 'solve', insert: 'solve(x + 2 = 10, x)', title: 'Rozwiąż równanie z jedną niewiadomą' },
      { label: 'linsolve', insert: 'linsolve([2*I1 + I2 = 10, I1 - I2 = 2], [I1, I2])', title: 'Rozwiąż układ równań liniowych (liczbowy lub symboliczny)' },
      { label: 'macierz', insert: 'A := [2, -1; -1, 3]', title: 'Zdefiniuj macierz (średnik rozdziela wiersze)' },
      { label: 'det', insert: 'det(A)', title: 'Wyznacznik macierzy (liczbowy lub symboliczny)' },
      { label: 'inv', insert: 'inv(A)', title: 'Macierz odwrotna A⁻¹' },
      { label: 'cramer', insert: 'cramer(A, [5; 0])', title: 'Rozwiąż A·x = b metodą wyznaczników Cramera' },
      { label: 'sym', insert: 'sym(s, R, L)', title: 'Zadeklaruj zmienne symboliczne' },
      { label: 'formula', insert: 'formula(R1 + s*L)', title: 'Wyprowadź ogólny wzór symboliczny (bez podstawiania liczb)' },
      { label: 'subs', insert: 'subs(H_sym)', title: 'Podstaw wartości z arkusza lub subs(H, s = j*w)' },
      { label: 'diff', insert: 'diff(h, t)', title: 'Pochodna symboliczna względem zmiennej' },
      { label: 'ivt', insert: 'ivt(U_s)', title: 'Twierdzenie o wartości początkowej lim_{s→∞} s·F(s)' },
      { label: 'fvt', insert: 'fvt(U_s)', title: 'Twierdzenie o wartości końcowej lim_{s→0} s·F(s)' },
      { label: 'poles', insert: 'poles(H_s)', title: 'Bieguny funkcji operatorowej F(s)' },
      { label: 'rms_sin', insert: 'rms_sin(10*sqrt(2), 30°)', title: 'Zamień amplitudę sinusa na wskaz skuteczny RMS' },
      { label: 'toTime', insert: 'toTime(U, 2)', title: 'Zamień wskaz zespolony z powrotem na przebieg czasowy u(t)' },
      { label: 'laplace', insert: 'laplace(exp(-2*t)*1(t))', title: 'Transformata Laplace’a z funkcji czasu' },
      { label: 'ilaplace', insert: 'ilaplace((2*s+3)/(s^2+s+2))', title: 'Odwrotna transformata Laplace’a + ułamki proste' },
    ];

    const insertSnippet = (snippet: string) => {
      const el = inputRef.current;
      if (!el) {
        onChangeExpr(block.expr + snippet);
        return;
      }
      const start = el.selectionStart ?? block.expr.length;
      const end = el.selectionEnd ?? block.expr.length;
      const next = block.expr.slice(0, start) + snippet + block.expr.slice(end);
      onChangeExpr(next);
      window.requestAnimationFrame(() => {
        el.focus();
        const pos = start + snippet.length;
        el.setSelectionRange(pos, pos);
      });
    };

    useEffect(() => {
      if (editing && inputRef.current) {
        inputRef.current.focus();
        const len = inputRef.current.value.length;
        inputRef.current.setSelectionRange(len, len);
      }
    }, [editing]);

    useEffect(() => {
      if (editingComment && commentInputRef.current) {
        commentInputRef.current.focus();
        const len = commentInputRef.current.value.length;
        commentInputRef.current.setSelectionRange(len, len);
      }
    }, [editingComment]);

    useEffect(() => {
      if (!selected && editingComment) {
        setEditingComment(false);
      }
    }, [selected, editingComment]);

    const commitComment = (raw: string) => {
      const cleaned = raw.trim();
      onUpdateBlock({ comment: cleaned || undefined });
      setEditingComment(false);
    };

    const canHaveSlider = result?.assignedName !== undefined && result.assignedNumeric !== undefined;

    const toggleSlider = (e: React.MouseEvent) => {
      e.stopPropagation();
      if (!canHaveSlider) return;
      const cur = result!.assignedNumeric!;
      const enabled = !block.slider?.enabled;
      const mag = Math.max(1, Math.abs(cur));
      const min = cur >= 0 ? 0 : -mag * 2;
      const max = Math.max(cur * 3, mag * 2);
      const step = Number((mag / 40).toPrecision(1)) || 0.1;
      onUpdateBlock({
        slider: {
          enabled,
          min: block.slider?.min ?? min,
          max: block.slider?.max ?? max,
          step: block.slider?.step ?? step,
        },
      });
    };

    const handleSliderChange = (val: number) => {
      if (!result?.assignedName) return;
      // Preserve optional trailing unit from original expression!
      const rhsPart = block.expr.split(/:?=/)[1]?.trim() ?? '';
      const unitMatch = rhsPart.match(/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?(\s*[A-Za-zΩµμ°]+)$/);
      const unitSuffix = unitMatch ? unitMatch[1] : '';
      const op = block.expr.includes(':=') ? ':=' : '=';
      onUpdateBlock({ expr: `${result.assignedName} ${op} ${fmtNumPlain(val, 4)}${unitSuffix}` }, true);
    };

    const rhsRaw = block.expr.split(/:?=/).slice(1).join('=').trim();
    const isAssignExpr = block.expr.includes(':=') || /^[A-Za-z_][A-Za-z0-9_]*\s*=/.test(block.expr.trim());
    const rhsIsLiteralMatrix =
      (result?.value?.kind === 'matrix' || result?.value?.kind === 'sym_matrix') &&
      result.inputLatex.endsWith(`:= ${result.resultLatex}`);
    const showEquals =
      result &&
      !result.error &&
      result.resultLatex &&
      result.resultLatex !== result.inputLatex &&
      !rhsIsLiteralMatrix &&
      // Hide redundant `= 10` for trivial literal assignment `E := 10`
      !(
        isAssignExpr &&
        !/[+\-*/^()∠[\]]/.test(rhsRaw) &&
        !/^[A-Za-z_]/.test(rhsRaw) &&
        !result.secondaryLatex
      );

    return (
      <div
        className={`math-block ${selected ? 'selected' : ''} ${editing || editingComment ? 'editing' : ''} ${block.comment ? 'has-comment' : ''}`}
        style={{
          left: block.x,
          top: block.y,
        }}
        onPointerDown={(e) => {
          e.stopPropagation();
          onSelect(e);
          if (!editing && !editingComment) {
            onDragStart(e);
          }
        }}
        onDoubleClick={(e) => {
          e.stopPropagation();
          if (!editingComment) onStartEdit();
        }}
      >
        {/* Floating micro-actions when selected and not editing */}
        {selected && !editing && !editingComment && (
          <div
            style={{
              position: 'absolute',
              top: -26,
              right: 0,
              display: 'flex',
              gap: 2,
              background: 'var(--bg-surface-solid)',
              border: '1px solid var(--border)',
              borderRadius: 4,
              padding: '2px 3px',
              boxShadow: 'var(--shadow-float)',
            }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              title="Edytuj wzór (dwuklik)"
              onClick={(e) => {
                e.stopPropagation();
                onStartEdit();
              }}
              style={{
                width: 22,
                height: 20,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--ink-muted)',
              }}
            >
              <Pencil size={11.5} />
            </button>
            <button
              type="button"
              title={block.comment ? 'Edytuj przypięty komentarz' : 'Przypnij komentarz tekstowy do wzoru'}
              onClick={(e) => {
                e.stopPropagation();
                setEditingComment(true);
              }}
              style={{
                width: 22,
                height: 20,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: block.comment ? 'var(--accent)' : 'var(--ink-muted)',
              }}
            >
              {block.comment ? <MessageSquareText size={12} /> : <MessageSquarePlus size={12} />}
            </button>
            {canHaveSlider && (
              <button
                type="button"
                title="Włącz/wyłącz suwak do płynnej zmiany wartości"
                onClick={toggleSlider}
                style={{
                  width: 22,
                  height: 20,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: block.slider?.enabled ? 'var(--accent)' : 'var(--ink-muted)',
                }}
              >
                <SlidersHorizontal size={12} />
              </button>
            )}
            <button
              type="button"
              title="Usuń blok (Delete)"
              onClick={(e) => {
                e.stopPropagation();
                onDelete();
              }}
              style={{
                width: 22,
                height: 20,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--danger)',
              }}
            >
              <Trash2 size={12} />
            </button>
          </div>
        )}

        {/* Pinned Comment (view or inline quick-edit when not editing formula) */}
        {!editing && editingComment && (
          <div
            className="math-comment-editor-row"
            onPointerDown={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
          >
            <MessageSquareText size={11.5} style={{ color: 'var(--accent)', flexShrink: 0 }} />
            <input
              ref={commentInputRef}
              className="math-comment-input"
              defaultValue={block.comment ?? ''}
              placeholder="Przypięty komentarz (obsługuje $LaTeX$, np. $Z_C = 1/(j\omega C)$)…"
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === 'Enter') {
                  e.preventDefault();
                  commitComment(e.currentTarget.value);
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  setEditingComment(false);
                }
              }}
              onBlur={(e) => commitComment(e.currentTarget.value)}
            />
            {block.comment && (
              <button
                type="button"
                title="Usuń komentarz"
                onMouseDown={(e) => {
                  e.preventDefault();
                  onUpdateBlock({ comment: undefined });
                  setEditingComment(false);
                }}
                style={{ color: 'var(--ink-faint)', display: 'inline-flex', padding: 2 }}
              >
                <X size={11} />
              </button>
            )}
          </div>
        )}

        {!editing && !editingComment && block.comment && (
          <div
            className="math-pinned-comment"
            title="Dwuklik aby edytować przypięty komentarz"
            onDoubleClick={(e) => {
              e.stopPropagation();
              setEditingComment(true);
            }}
          >
            {renderInlineComment(block.comment)}
          </div>
        )}

        {editing ? (
          <div
            style={{ minWidth: 310, maxWidth: 500 }}
            onPointerDown={(e) => e.stopPropagation()}
            onBlur={(e) => {
              if (e.currentTarget.contains(e.relatedTarget as Node)) return;
              if (!block.expr.trim()) {
                onDelete();
              } else {
                onStopEdit();
              }
            }}
          >
            {block.comment && (
              <div className="math-comment-editor-row" style={{ marginBottom: 4 }}>
                <MessageSquareText
                  size={11}
                  style={{ color: 'var(--accent)', flexShrink: 0 }}
                />
                <input
                  className="math-comment-input"
                  value={block.comment}
                  placeholder="Przypięty komentarz…"
                  onChange={(e) => onUpdateBlock({ comment: e.target.value || undefined }, true)}
                  onKeyDown={(e) => {
                    e.stopPropagation();
                    if (e.key === 'Enter' || e.key === 'Escape') {
                      e.preventDefault();
                      inputRef.current?.focus();
                    }
                  }}
                />
                <button
                  type="button"
                  title="Usuń komentarz"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    onUpdateBlock({ comment: undefined });
                  }}
                  style={{ color: 'var(--ink-faint)', display: 'inline-flex', padding: 2 }}
                >
                  <X size={11} />
                </button>
              </div>
            )}

            <input
              ref={inputRef}
              className="math-editor-input"
              value={block.expr}
              placeholder="Wpisz np. R1 = 100 Ω  albo  R1 // 200  albo  solve(2*x+4=10, x)"
              onChange={(e) => onChangeExpr(e.target.value)}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === 'Escape') {
                  onStopEdit();
                } else if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  onStopEdit();
                  if (block.expr.trim()) onEnterNextLine();
                }
              }}
            />

            {/* Dynamic circuit probe quick-insert pills (so students don't need to memorize U(R1)/I(L)) */}
            {circuitProbeSuggestions && circuitProbeSuggestions.length > 0 && (
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  gap: 3,
                  marginTop: 5,
                  paddingTop: 5,
                  borderTop: '1px solid var(--border)',
                }}
              >
                <span style={{ fontSize: 10, color: 'var(--ink-faint)', marginRight: 2 }}>Ze schematu:</span>
                {circuitProbeSuggestions.slice(0, 8).map((sn) => (
                  <button
                    key={sn.label}
                    type="button"
                    title={sn.title}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      insertSnippet(sn.insert);
                    }}
                    className="mini-chip-btn accent"
                  >
                    {sn.label}
                  </button>
                ))}
              </div>
            )}

            {/* Quick Insert helper bar */}
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: 3,
                marginTop: 5,
                paddingTop: 5,
                borderTop: '1px solid var(--border)',
              }}
            >
              {QUICK_SNIPPETS.map((sn) => (
                <button
                  key={sn.label}
                  type="button"
                  title={sn.title}
                  onMouseDown={(e) => {
                    e.preventDefault(); // Keep input focused!
                    insertSnippet(sn.insert);
                  }}
                  className="mini-chip-btn"
                >
                  {sn.label}
                </button>
              ))}
            </div>

            <div style={{ fontSize: 10, color: 'var(--ink-faint)', marginTop: 4 }}>
              Enter = oblicz i kolejna linia · Esc = gotowe · działa zwykłe = i przecinek (0,5)
            </div>

            {result && block.expr.trim() && (
              <div
                style={{
                  borderTop: '1px solid var(--border)',
                  marginTop: 5,
                  paddingTop: 5,
                  fontSize: 12,
                }}
              >
                {result.error ? (
                  <div className="math-error">{friendlyMathError(result.error)}</div>
                ) : (
                  <div className="math-result-row">
                    <KatexMath tex={result.inputLatex} />
                    {showEquals && (
                      <>
                        <span style={{ color: 'var(--ink-muted)' }}>=</span>
                        <span className="math-result-val">
                          <KatexMath tex={result.resultLatex} />
                        </span>
                      </>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          <div
            onClick={(e) => {
              if (selected && e.detail === 1) {
                e.stopPropagation();
              }
            }}
          >
            {block.expr.trim() ? (
              <>
                <div className="math-result-row">
                  <KatexMath tex={result?.inputLatex || block.expr} />
                  {showEquals && result && (
                    <>
                      <span style={{ color: 'var(--ink-muted)' }}>=</span>
                      <span className="math-result-val">
                        <KatexMath tex={result.resultLatex} />
                      </span>
                    </>
                  )}
                </div>
                {result?.secondaryLatex && !result.error && (
                  <div className="math-secondary-val" style={{ marginTop: 2 }}>
                    <KatexMath tex={`= ${result.secondaryLatex}`} />
                  </div>
                )}
                {result?.detailsLatex && !result.error && (
                  <div
                    style={{
                      marginTop: 3,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 2,
                      fontSize: '0.88em',
                      color: 'var(--ink-muted)',
                    }}
                  >
                    {result.detailsLatex.map((d, i) => (
                      <div key={i}>
                        <KatexMath tex={d} />
                      </div>
                    ))}
                  </div>
                )}
                {result?.error && <div className="math-error">{friendlyMathError(result.error)}</div>}
              </>
            ) : (
              <span style={{ color: 'var(--ink-faint)', fontSize: 12, fontStyle: 'italic' }}>
                kliknij dwukrotnie aby wpisać wzór…
              </span>
            )}
          </div>
        )}

        {/* Inline parameter slider */}
        {block.slider?.enabled && canHaveSlider && !editing && (
          <div
            style={{
              marginTop: 6,
              paddingTop: 4,
              borderTop: '1px solid var(--border)',
              minWidth: 148,
              display: 'flex',
              alignItems: 'center',
              gap: 6,
            }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <span style={{ fontSize: 10, fontFamily: 'var(--font-mono)', color: 'var(--ink-faint)' }}>
              {block.slider.min}
            </span>
            <input
              type="range"
              className="minimal-slider"
              min={block.slider.min}
              max={block.slider.max}
              step={block.slider.step}
              value={result!.assignedNumeric!}
              onChange={(e) => handleSliderChange(parseFloat(e.target.value))}
            />
            <span style={{ fontSize: 10, fontFamily: 'var(--font-mono)', color: 'var(--ink-faint)' }}>
              {block.slider.max}
            </span>
          </div>
        )}
      </div>
    );
  }
);
