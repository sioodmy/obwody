import React, { useMemo, useState } from 'react';
import { Plus, RotateCcw, Trash2 } from 'lucide-react';
import { evaluateWorksheet } from '../../../engine/math/evaluator';
import { fmtNumPlain } from '../../../engine/complex';
import type { MathBlock } from '../../../types/canvas';
import { DOCS_MATH_SANDBOX_PRESETS, type SandboxPreset } from '../docsConfig';
import { KatexMath } from '../../common/KatexMath';
import { DemoFrame } from '../DocsPrimitives';

interface LiveMathSandboxProps {
  title?: string;
  initialPresetId?: string;
  showPresetTabs?: boolean;
}

function toMathBlocks(preset: SandboxPreset): MathBlock[] {
  return preset.rows.map((r, idx) => ({
    id: r.id,
    x: 0,
    y: idx * 48,
    expr: r.expr,
    slider: r.slider ? { ...r.slider } : undefined,
  }));
}

export const LiveMathSandbox: React.FC<LiveMathSandboxProps> = ({
  title = 'Interaktywny arkusz obliczeniowy',
  initialPresetId = 'units',
  showPresetTabs = true,
}) => {
  const initialPreset =
    DOCS_MATH_SANDBOX_PRESETS.find((p) => p.id === initialPresetId) ?? DOCS_MATH_SANDBOX_PRESETS[0];

  const [activePresetId, setActivePresetId] = useState<string>(initialPreset.id);
  const [blocks, setBlocks] = useState<MathBlock[]>(() => toMathBlocks(initialPreset));

  const currentPreset =
    DOCS_MATH_SANDBOX_PRESETS.find((p) => p.id === activePresetId) ?? initialPreset;

  const worksheet = useMemo(() => evaluateWorksheet(blocks), [blocks]);

  const loadPreset = (presetId: string) => {
    const p = DOCS_MATH_SANDBOX_PRESETS.find((x) => x.id === presetId);
    if (!p) return;
    setActivePresetId(p.id);
    setBlocks(toMathBlocks(p));
  };

  const updateRowExpr = (id: string, expr: string) => {
    setBlocks((prev) => prev.map((b) => (b.id === id ? { ...b, expr } : b)));
  };

  const handleSlider = (block: MathBlock, val: number) => {
    const res = worksheet.results[block.id];
    if (!res?.assignedName) return;
    const rhs = block.expr.split(':=')[1]?.trim() ?? '';
    const unitMatch = rhs.match(
      /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?(\s*[A-Za-zΩµμ°]+)$/
    );
    const suffix = unitMatch ? unitMatch[1] : '';
    updateRowExpr(block.id, `${res.assignedName} := ${fmtNumPlain(val, 4)}${suffix}`);
  };

  const addRow = () => {
    setBlocks((prev) => [
      ...prev,
      {
        id: `row_${Date.now()}_${prev.length}`,
        x: 0,
        y: prev.length * 48,
        expr: '',
      },
    ]);
  };

  const removeRow = (id: string) => {
    setBlocks((prev) => prev.filter((b) => b.id !== id));
  };

  const toolbar = (
    <>
      <button type="button" className="docs-demo-btn" onClick={addRow}>
        <Plus size={12} />
        <span>Dodaj wiersz</span>
      </button>
      <button
        type="button"
        className="docs-demo-btn"
        onClick={() => loadPreset(activePresetId)}
        title="Przywróć przykładowe wyrażenia"
      >
        <RotateCcw size={12} />
        <span>Resetuj</span>
      </button>
    </>
  );

  return (
    <DemoFrame
      title={title}
      badge="SMath / KaTeX"
      toolbar={toolbar}
      footerHint={currentPreset.description}
    >
      {showPresetTabs && (
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 4,
            padding: '8px 12px',
            borderBottom: '1px solid var(--border)',
            background: 'var(--bg-canvas)',
          }}
        >
          {DOCS_MATH_SANDBOX_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`docs-demo-btn ${p.id === activePresetId ? 'active' : ''}`}
              onClick={() => loadPreset(p.id)}
            >
              {p.label}
            </button>
          ))}
        </div>
      )}

      <div className="docs-sandbox-rows">
        {blocks.map((block) => {
          const res = worksheet.results[block.id];
          const showEquals =
            res &&
            !res.error &&
            res.resultLatex &&
            res.resultLatex !== res.inputLatex &&
            !(
              block.expr.includes(':=') &&
              !/[+\-*/^()∠]/.test(block.expr.split(':=')[1] ?? '') &&
              !res.secondaryLatex
            );
          const canSlide =
            block.slider?.enabled &&
            res?.assignedName !== undefined &&
            res.assignedNumeric !== undefined;

          return (
            <div key={block.id} className="docs-sandbox-row">
              <div className="docs-sandbox-input-col">
                <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                  <input
                    className="field-input"
                    value={block.expr}
                    placeholder="Wpisz wyrażenie, np. R1 // R2 lub ilaplace(1/(s+2))"
                    onChange={(e) => updateRowExpr(block.id, e.target.value)}
                    aria-label="Wyrażenie matematyczne"
                  />
                  {blocks.length > 1 && (
                    <button
                      type="button"
                      className="tool-btn"
                      style={{ width: 26, height: 26, flexShrink: 0, color: 'var(--ink-muted)' }}
                      onClick={() => removeRow(block.id)}
                      title="Usuń wiersz"
                    >
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>

                {canSlide && block.slider && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '0 2px' }}>
                    <span style={{ fontSize: 10, fontFamily: 'var(--font-mono)', color: 'var(--ink-faint)' }}>
                      {block.slider.min}
                    </span>
                    <input
                      type="range"
                      className="minimal-slider"
                      min={block.slider.min}
                      max={block.slider.max}
                      step={block.slider.step}
                      value={res!.assignedNumeric!}
                      onChange={(e) => handleSlider(block, parseFloat(e.target.value))}
                    />
                    <span style={{ fontSize: 10, fontFamily: 'var(--font-mono)', color: 'var(--ink-faint)' }}>
                      {block.slider.max}
                    </span>
                  </div>
                )}
              </div>

              <div className="docs-sandbox-output-col">
                {!block.expr.trim() ? (
                  <span style={{ fontSize: 12, color: 'var(--ink-faint)', fontStyle: 'italic' }}>
                    Wpisz wyrażenie po lewej...
                  </span>
                ) : res?.error ? (
                  <div className="math-error">{res.error}</div>
                ) : res ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <div className="katex-scroll">
                      <div className="math-result-row">
                        <KatexMath tex={res.inputLatex} />
                        {showEquals && (
                          <>
                            <span style={{ color: 'var(--ink-muted)' }}>=</span>
                            <span className="math-result-val">
                              <KatexMath tex={res.resultLatex} />
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                    {res.secondaryLatex && (
                      <div className="katex-scroll math-secondary-val">
                        <KatexMath tex={`= ${res.secondaryLatex}`} />
                      </div>
                    )}
                    {res.detailsLatex && res.detailsLatex.length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 2, fontSize: '0.88em', color: 'var(--ink-muted)' }}>
                        {res.detailsLatex.map((d, i) => (
                          <div key={i} className="katex-scroll">
                            <KatexMath tex={d} />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    </DemoFrame>
  );
};
