import React, { useRef, useEffect } from 'react';
import { SlidersHorizontal, Trash2, Pencil } from 'lucide-react';
import type { MathBlock } from '../../types/canvas';
import type { MathBlockResult } from '../../engine/math/evaluator';
import { KatexMath } from '../common/KatexMath';
import { fmtNumPlain } from '../../engine/complex';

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

    const QUICK_SNIPPETS: Array<{ label: string; insert: string; title: string }> = [
      { label: '//', insert: ' // ', title: 'Połączenie równoległe rezystancji / impedancji (R1 // R2)' },
      { label: '∠', insert: '∠', title: 'Kąt wskazowy w stopniach (np. 12∠-30°)' },
      { label: '°', insert: '°', title: 'Stopnie kątowe' },
      { label: 'π', insert: 'pi', title: 'Liczba pi (3,14159...)' },
      { label: 'Ω', insert: ' Ω', title: 'Jednostka: omy' },
      { label: 'µ', insert: 'u', title: 'Przedrostek mikro (10^-6, np. 10 uF)' },
      { label: 'solve', insert: 'solve(x + 2 = 10, x)', title: 'Rozwiąż równanie z jedną niewiadomą' },
      { label: 'linsolve', insert: 'linsolve([2*I1 + I2 = 10, I1 - I2 = 2], [I1, I2])', title: 'Rozwiąż układ równań liniowych' },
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

    const showEquals =
      result &&
      !result.error &&
      result.resultLatex &&
      result.resultLatex !== result.inputLatex &&
      // Hide redundant `= 10` for trivial literal assignment `E := 10`
      !(
        (block.expr.includes(':=') || /^[A-Za-z_][A-Za-z0-9_]*\s*=/.test(block.expr.trim())) &&
        !/[+\-*/^()∠]/.test(block.expr.split(/:?=/)[1] ?? '') &&
        !result.secondaryLatex
      );

    return (
      <div
        className={`math-block ${selected ? 'selected' : ''} ${editing ? 'editing' : ''}`}
        style={{
          left: block.x,
          top: block.y,
        }}
        onPointerDown={(e) => {
          e.stopPropagation();
          onSelect(e);
          if (!editing) {
            onDragStart(e);
          }
        }}
        onDoubleClick={(e) => {
          e.stopPropagation();
          onStartEdit();
        }}
      >
        {/* Floating micro-actions when selected and not editing */}
        {selected && !editing && (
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

        {editing ? (
          <div style={{ minWidth: 290, maxWidth: 480 }} onPointerDown={(e) => e.stopPropagation()}>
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
              onBlur={() => {
                if (!block.expr.trim()) {
                  onDelete();
                } else {
                  onStopEdit();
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
