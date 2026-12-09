import React, { useState } from 'react';
import {
  Activity,
  BookOpen,
  CheckCircle2,
  Code2,
  ExternalLink,
  Play,
  Sigma,
  Table2,
  Cpu,
} from 'lucide-react';
import { KatexMath } from '../common/KatexMath';
import { StepCircuitDiagram } from '../Solver/StepCircuitDiagram';
import type {
  ChatWidget,
  CircuitDiagramWidgetData,
  FormulaCardWidgetData,
  KnowledgeSourcesWidgetData,
  ObwScriptWidgetData,
  SimulationTableWidgetData,
  WaveformChartWidgetData,
} from '../../ai/types';
import type { DocsPageId } from '../Docs/docsRoute';

interface ChatWidgetsProps {
  widgets: ChatWidget[];
  onLoadObwToCanvas: (script: string) => void;
  onOpenObwInEditor: (script: string) => void;
  onOpenDocs?: (pageId: DocsPageId, sectionId?: string) => void;
}

const CircuitDiagramWidget: React.FC<{
  widget: CircuitDiagramWidgetData;
  onLoadObwToCanvas: (script: string) => void;
  onOpenObwInEditor: (script: string) => void;
}> = ({ widget, onLoadObwToCanvas, onOpenObwInEditor }) => {
  const [loaded, setLoaded] = useState(false);

  return (
    <div className="ai-widget-card">
      <div className="ai-widget-head">
        <div className="ai-widget-head-title">
          <Cpu size={13} />
          <span>{widget.title}</span>
        </div>
        {widget.obwScript && (
          <div className="ai-widget-actions">
            <button
              type="button"
              className="ai-widget-btn"
              onClick={() => onOpenObwInEditor(widget.obwScript!)}
              title="Otwórz skrypt .obw w edytorze side-by-side"
            >
              <Code2 size={12} />
              <span>Kod</span>
            </button>
            <button
              type="button"
              className="ai-widget-btn primary"
              onClick={() => {
                onLoadObwToCanvas(widget.obwScript!);
                setLoaded(true);
                setTimeout(() => setLoaded(false), 1800);
              }}
            >
              {loaded ? <CheckCircle2 size={12} /> : <Play size={12} />}
              <span>{loaded ? 'Załadowano!' : 'Na canvas'}</span>
            </button>
          </div>
        )}
      </div>
      <div className="ai-widget-diagram-body">
        <StepCircuitDiagram diagram={widget.diagram} />
      </div>
      {widget.caption && <div className="ai-widget-caption">{widget.caption}</div>}
    </div>
  );
};

const SimulationTableWidget: React.FC<{ widget: SimulationTableWidgetData }> = ({ widget }) => {
  const [tab, setTab] = useState<'branches' | 'nodes'>('branches');

  return (
    <div className="ai-widget-card">
      <div className="ai-widget-head">
        <div className="ai-widget-head-title">
          <Table2 size={13} />
          <span>{widget.title}</span>
        </div>
        <div className="ai-widget-tabs">
          <button
            type="button"
            className={`ai-widget-tab ${tab === 'branches' ? 'active' : ''}`}
            onClick={() => setTab('branches')}
          >
            Gałęzie ({widget.branches.length})
          </button>
          <button
            type="button"
            className={`ai-widget-tab ${tab === 'nodes' ? 'active' : ''}`}
            onClick={() => setTab('nodes')}
          >
            Węzły ({widget.nodes.length})
          </button>
        </div>
      </div>

      <div className="ai-widget-table-wrap">
        {tab === 'branches' ? (
          <table className="ai-widget-table">
            <thead>
              <tr>
                <th>Element</th>
                <th>Napięcie U</th>
                <th>Prąd I</th>
                <th>Moc</th>
              </tr>
            </thead>
            <tbody>
              {widget.branches.map((b) => (
                <tr key={b.label}>
                  <td className="mono strong">{b.label}</td>
                  <td className="mono">{b.voltage}</td>
                  <td className="mono">{b.current}</td>
                  <td className="mono muted">{b.power ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <table className="ai-widget-table">
            <thead>
              <tr>
                <th>Węzeł</th>
                <th>Potencjał V</th>
              </tr>
            </thead>
            <tbody>
              {widget.nodes.map((n) => (
                <tr key={n.name}>
                  <td className="mono strong">{n.name}</td>
                  <td className="mono">{n.potential}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};

const WaveformChartWidget: React.FC<{ widget: WaveformChartWidgetData }> = ({ widget }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const allPoints = widget.series.flatMap((s) => s.points);
  if (allPoints.length < 2) return null;

  const tMin = Math.min(...allPoints.map((p) => p.t));
  const tMax = Math.max(...allPoints.map((p) => p.t));
  let yMin = Math.min(...allPoints.map((p) => p.y));
  let yMax = Math.max(...allPoints.map((p) => p.y));
  if (Math.abs(yMax - yMin) < 1e-9) {
    yMin -= 1;
    yMax += 1;
  } else {
    const pad = (yMax - yMin) * 0.12;
    yMin -= pad;
    yMax += pad;
  }

  const W = 440;
  const H = 178;
  const ML = 46;
  const MR = 14;
  const MT = 12;
  const MB = 26;
  const pw = W - ML - MR;
  const ph = H - MT - MB;

  const sx = (t: number) => ML + ((t - tMin) / Math.max(1e-12, tMax - tMin)) * pw;
  const sy = (y: number) => MT + (1 - (y - yMin) / Math.max(1e-12, yMax - yMin)) * ph;

  const yTicks = [yMin, (yMin + yMax) / 2, yMax];
  const xTicks = [tMin, (tMin + tMax) / 2, tMax];
  const primarySeries = widget.series[0];

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * W;
    const norm = Math.max(0, Math.min(1, (relX - ML) / pw));
    const idx = Math.round(norm * (primarySeries.points.length - 1));
    setHoverIdx(idx);
  };

  const hoverT = hoverIdx !== null ? primarySeries.points[hoverIdx]?.t : null;

  return (
    <div className="ai-widget-card">
      <div className="ai-widget-head">
        <div className="ai-widget-head-title">
          <Activity size={13} />
          <span>{widget.title}</span>
        </div>
        {hoverT !== null && (
          <span className="ai-widget-readout mono">t = {hoverT.toPrecision(3)} s</span>
        )}
      </div>

      <div className="ai-widget-chart-wrap">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="ai-waveform-svg"
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHoverIdx(null)}
        >
          {/* Horizontal grid & y ticks */}
          {yTicks.map((val, i) => {
            const y = sy(val);
            return (
              <g key={`yt_${i}`}>
                <line x1={ML} y1={y} x2={W - MR} y2={y} stroke="var(--border)" strokeDasharray="3 3" />
                <text x={ML - 6} y={y + 3} textAnchor="end" fontSize="9.5" fill="var(--ink-muted)" fontFamily="var(--font-mono)">
                  {Number(val.toPrecision(3))}
                </text>
              </g>
            );
          })}

          {/* Zero axis if visible */}
          {yMin < 0 && yMax > 0 && (
            <line x1={ML} y1={sy(0)} x2={W - MR} y2={sy(0)} stroke="var(--border-strong)" strokeWidth="1" />
          )}

          {/* X ticks */}
          {xTicks.map((val, i) => {
            const x = sx(val);
            return (
              <text key={`xt_${i}`} x={x} y={H - 8} textAnchor="middle" fontSize="9.5" fill="var(--ink-muted)" fontFamily="var(--font-mono)">
                {Number(val.toPrecision(3))}s
              </text>
            );
          })}

          {/* Series paths */}
          {widget.series.map((s) => {
            const d = s.points
              .map((p, idx) => `${idx === 0 ? 'M' : 'L'}${sx(p.t).toFixed(1)},${sy(p.y).toFixed(1)}`)
              .join(' ');
            return <path key={s.label} d={d} fill="none" stroke={s.color} strokeWidth="2" strokeLinejoin="round" />;
          })}

          {/* Hover cursor */}
          {hoverIdx !== null && hoverT !== null && (
            <g>
              <line x1={sx(hoverT)} y1={MT} x2={sx(hoverT)} y2={H - MB} stroke="var(--ink-faint)" strokeDasharray="2 2" />
              {widget.series.map((s) => {
                const pt = s.points[hoverIdx];
                if (!pt) return null;
                return <circle key={s.label} cx={sx(pt.t)} cy={sy(pt.y)} r="3.5" fill={s.color} stroke="var(--bg-surface-solid)" strokeWidth="1.5" />;
              })}
            </g>
          )}
        </svg>

        <div className="ai-waveform-legend">
          {widget.series.map((s) => {
            const pt = hoverIdx !== null ? s.points[hoverIdx] : null;
            return (
              <div key={s.label} className="ai-waveform-legend-item">
                <span className="ai-legend-swatch" style={{ background: s.color }} />
                <span className="mono">{s.label}</span>
                {pt && (
                  <span className="mono strong">
                    = {Number(pt.y.toPrecision(4))} {s.unit}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

const FormulaCardWidget: React.FC<{ widget: FormulaCardWidgetData }> = ({ widget }) => (
  <div className="ai-widget-card ai-widget-formula">
    <div className="ai-widget-head">
      <div className="ai-widget-head-title">
        <Sigma size={13} />
        <span>{widget.title}</span>
      </div>
      {widget.badge && <span className="ai-widget-badge">{widget.badge}</span>}
    </div>
    <div className="ai-widget-formula-body">
      {widget.equations.map((eq, idx) => (
        <div key={idx} className="ai-widget-eq-row">
          <KatexMath tex={eq} displayMode />
        </div>
      ))}
      {widget.summary && <div className="ai-widget-caption">{widget.summary}</div>}
    </div>
  </div>
);

const ObwScriptWidget: React.FC<{
  widget: ObwScriptWidgetData;
  onLoadObwToCanvas: (script: string) => void;
  onOpenObwInEditor: (script: string) => void;
}> = ({ widget, onLoadObwToCanvas, onOpenObwInEditor }) => {
  const [loaded, setLoaded] = useState(false);

  return (
    <div className="ai-widget-card">
      <div className="ai-widget-head">
        <div className="ai-widget-head-title">
          <Code2 size={13} />
          <span>{widget.title}</span>
          {widget.verified && (
            <span className="ai-verified-pill">
              <CheckCircle2 size={11} /> Zweryfikowano
            </span>
          )}
        </div>
        <div className="ai-widget-actions">
          <button
            type="button"
            className="ai-widget-btn"
            onClick={() => onOpenObwInEditor(widget.script)}
          >
            Edytuj
          </button>
          <button
            type="button"
            className="ai-widget-btn primary"
            onClick={() => {
              onLoadObwToCanvas(widget.script);
              setLoaded(true);
              setTimeout(() => setLoaded(false), 1800);
            }}
          >
            {loaded ? <CheckCircle2 size={12} /> : <Play size={12} />}
            <span>{loaded ? 'Załadowano!' : 'Załaduj na canvas'}</span>
          </button>
        </div>
      </div>

      {widget.mathPreview && widget.mathPreview.length > 0 && (
        <div className="ai-obw-math-strip">
          {widget.mathPreview.map((m, idx) => (
            <div key={idx} className="ai-obw-math-pill">
              <span className="mono">{m.expr}</span>
              <span className="ai-obw-arrow">→</span>
              <KatexMath tex={m.resultLatex} />
            </div>
          ))}
        </div>
      )}

      <pre className="ai-obw-code">
        <code>{widget.script}</code>
      </pre>
    </div>
  );
};

const KnowledgeSourcesWidget: React.FC<{
  widget: KnowledgeSourcesWidgetData;
  onOpenDocs?: (pageId: DocsPageId, sectionId?: string) => void;
}> = ({ widget, onOpenDocs }) => {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  return (
    <div className="ai-sources-strip">
      <div className="ai-sources-label">
        <BookOpen size={12} />
        <span>Lokalna baza wiedzy ({widget.sources.length})</span>
      </div>
      <div className="ai-sources-chips">
        {widget.sources.map((src) => (
          <button
            key={src.id}
            type="button"
            className={`ai-source-chip ${expandedId === src.id ? 'active' : ''}`}
            onClick={() => setExpandedId((cur) => (cur === src.id ? null : src.id))}
            title={src.snippet}
          >
            <span className="ai-source-chip-title">{src.title}</span>
            <span className="ai-source-chip-src">{src.sourceLabel}</span>
          </button>
        ))}
      </div>
      {expandedId && (() => {
        const picked = widget.sources.find((s) => s.id === expandedId);
        if (!picked) return null;
        return (
          <div className="ai-source-preview">
            <div className="ai-source-preview-head">
              <strong>{picked.title}</strong>
              {picked.docsPageId && onOpenDocs && (
                <button
                  type="button"
                  className="ai-widget-btn"
                  onClick={() => onOpenDocs(picked.docsPageId as DocsPageId, picked.sectionId)}
                >
                  <ExternalLink size={11} /> Otwórz w kursie
                </button>
              )}
            </div>
            <p>{picked.snippet}</p>
          </div>
        );
      })()}
    </div>
  );
};

export const ChatWidgets: React.FC<ChatWidgetsProps> = ({
  widgets,
  onLoadObwToCanvas,
  onOpenObwInEditor,
  onOpenDocs,
}) => {
  if (!widgets || widgets.length === 0) return null;

  return (
    <div className="ai-widgets-stack">
      {widgets.map((w) => {
        switch (w.kind) {
          case 'circuit_diagram':
            return (
              <CircuitDiagramWidget
                key={w.id}
                widget={w}
                onLoadObwToCanvas={onLoadObwToCanvas}
                onOpenObwInEditor={onOpenObwInEditor}
              />
            );
          case 'simulation_table':
            return <SimulationTableWidget key={w.id} widget={w} />;
          case 'waveform_chart':
            return <WaveformChartWidget key={w.id} widget={w} />;
          case 'formula_card':
            return <FormulaCardWidget key={w.id} widget={w} />;
          case 'obw_script':
            return (
              <ObwScriptWidget
                key={w.id}
                widget={w}
                onLoadObwToCanvas={onLoadObwToCanvas}
                onOpenObwInEditor={onOpenObwInEditor}
              />
            );
          case 'knowledge_sources':
            return <KnowledgeSourcesWidget key={w.id} widget={w} onOpenDocs={onOpenDocs} />;
          default:
            return null;
        }
      })}
    </div>
  );
};
