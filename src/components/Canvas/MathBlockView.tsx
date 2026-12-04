import React, { useRef, useEffect } from 'react';
import { SlidersHorizontal, Trash2 } from 'lucide-react';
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
  onSelect: (e: React.PointerEvent) => void;
  onStartEdit: () => void;
  onStopEdit: () => void;
  onChangeExpr: (expr: string) => void;
  onUpdateBlock: (patch: Partial<MathBlock>, transient?: boolean) => void;
  onDelete: () => void;
  onEnterNextLine: () => void;
  onDragStart: (e: React.PointerEvent) => void;
}

export const MathBlockView: React.FC<MathBlockViewProps> = React.memo(
  ({
    block,
    result,
    selected,
    editing,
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
      { label: '//', insert: ' // ', title: 'Połączenie równoległe (R1 // R2)' },
      { label: '∠', insert: '∠', title: 'Kąt wskazowy (np. 12∠-30°)' },
      { label: '°', insert: '°', title: 'Stopnie' },
      { label: 'π', insert: 'pi', title: 'Liczba pi' },
      { label: 'ω', insert: 'w', title: 'Pulsacja ω' },
      { label: 'Ω', insert: ' Ω', title: 'Omy' },
      { label: 'µ', insert: 'u', title: 'Mikro (10^-6)' },
      { label: 'solve', insert: 'solve(x + 2 = 10, x)', title: 'Rozwiąż równanie 1D' },
      { label: 'linsolve', insert: 'linsolve([2*I1 + I2 = 10, I1 - I2 = 2], [I1, I2])', title: 'Układ równań liniowych' },
      { label: 'rms_sin', insert: 'rms_sin(10, pi/4)', title: 'Wskaz RMS z Um·sin(ωt+φ)' },
      { label: 'toTime', insert: 'toTime(U, 2)', title: 'Zamień wskaz na funkcję czasu' },
      { label: 'laplace', insert: 'laplace(exp(-2*t)*1(t))', title: 'Transformata Laplace’a' },
      { label: 'ilaplace', insert: 'ilaplace((2*s+3)/(s^2+s+2))', title: 'Odwrotna transformata Laplace’a' },
    ];

    const insertSnippet = (snippet: string) => {
      const el = inputRef.current;
      if (!el) {
        onChangeExpr(block.expr + snippet);
        return;
      }
      const start = el.selectionStart ?? block.expr.length;
      const end = el.selectionEnd ?? block.expr.length;
      // If empty and user picks a full template like solve/ilaplace, replace cleanly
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
      const rhsPart = block.expr.split(':=')[1]?.trim() ?? '';
      const unitMatch = rhsPart.match(/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?(\s*[A-Za-zΩµμ°]+)$/);
      const unitSuffix = unitMatch ? unitMatch[1] : '';
      onUpdateBlock({ expr: `${result.assignedName} := ${fmtNumPlain(val, 4)}${unitSuffix}` }, true);
    };

    const showEquals =
      result &&
      !result.error &&
      result.resultLatex &&
      result.resultLatex !== result.inputLatex &&
      // Hide redundant `= 10` for trivial literal assignment `E := 10`
      !(block.expr.includes(':=') && !/[+\-*/^()∠]/.test(block.expr.split(':=')[1] ?? '') && !result.secondaryLatex);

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
        {/* Subtle floating micro-actions only when selected and not editing */}
        {selected && !editing && (
          <div
            style={{
              position: 'absolute',
              top: -24,
              right: 0,
              display: 'flex',
              gap: 2,
              background: 'var(--bg-surface-solid)',
              border: '1px solid var(--border)',
              borderRadius: 4,
              padding: '1px 2px',
            }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            {canHaveSlider && (
              <button
                type="button"
                title="Suwak wartości"
                onClick={toggleSlider}
                style={{
                  width: 20,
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
              title="Usuń (Delete)"
              onClick={(e) => {
                e.stopPropagation();
                onDelete();
              }}
              style={{
                width: 20,
                height: 20,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--ink-muted)',
              }}
            >
              <Trash2 size={12} />
            </button>
          </div>
        )}

        {editing ? (
          <div style={{ minWidth: 260, maxWidth: 460 }} onPointerDown={(e) => e.stopPropagation()}>
            <input
              ref={inputRef}
              className="math-editor-input"
              value={block.expr}
              placeholder="np. R1 = 100 Ω  ·  Z = R1 // (1/(j*w*C))  ·  ilaplace(1/(s+2))"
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
            {/* Compact zero-slop Quick Insert helper bar for beginners */}
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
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
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: 10.5,
                    padding: '1px 5px',
                    borderRadius: 3,
                    border: '1px solid var(--border)',
                    background: 'var(--bg-subtle)',
                    color: 'var(--ink-muted)',
                  }}
                >
                  {sn.label}
                </button>
              ))}
            </div>
            {result && block.expr.trim() && (
              <div
                style={{
                  borderTop: '1px solid var(--border)',
                  marginTop: 4,
                  paddingTop: 4,
                  fontSize: 12,
                }}
              >
                {result.error ? (
                  <div className="math-error">{result.error}</div>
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
              // Single click when already selected enters edit mode quickly (SMath feel)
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
                  <div style={{ marginTop: 3, display: 'flex', flexDirection: 'column', gap: 2, fontSize: '0.88em', color: 'var(--ink-muted)' }}>
                    {result.detailsLatex.map((d, i) => (
                      <div key={i}>
                        <KatexMath tex={d} />
                      </div>
                    ))}
                  </div>
                )}
                {result?.error && <div className="math-error">{result.error}</div>}
              </>
            ) : (
              <span style={{ color: 'var(--ink-faint)', fontSize: 12, fontStyle: 'italic' }}>
                kliknij dwukrotnie aby wpisać wyrażenie…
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
