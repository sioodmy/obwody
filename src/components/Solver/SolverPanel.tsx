import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeftRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Crosshair,
  Dice5,
  Eye,
  EyeOff,
  Lightbulb,
  LineChart,
  SlidersHorizontal,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import type { WorkspaceStore } from '../../store/useWorkspaceStore';
import type { CircuitComponent } from '../../types/circuit';
import { KatexMath } from '../common/KatexMath';
import { RichInlineText } from './RichInlineText';
import { StepCircuitDiagram } from './StepCircuitDiagram';
import { inferDefaultTarget, solveCircuitStepByStep } from '../../engine/solver/stepSolver';
import { describeComponentDirection } from '../../engine/solver/graphReduce';
import {
  checkStudentAnswer,
  type GeneratedProblem,
} from '../../engine/solver/problemGenerator';
import type { SolverMethod, SolverTarget } from '../../engine/solver/types';
import { formatSourceFormula } from '../../engine/circuit/probe';

interface SolverPanelProps {
  store: WorkspaceStore;
  target: SolverTarget;
  onChangeTarget: (target: SolverTarget) => void;
  method: SolverMethod;
  onChangeMethod: (method: SolverMethod) => void;
  pickingTarget: boolean;
  onTogglePickingTarget: () => void;
  editingCompId: string | null;
  onChangeEditingCompId: (id: string | null) => void;
  onOpenGenerator: () => void;
  activeGeneratedProblem: GeneratedProblem | null;
  trainingHidden: boolean;
  onSetTrainingHidden: (hidden: boolean) => void;
  onClearGeneratedProblem: () => void;
}

const METHOD_OPTIONS: Array<{ id: SolverMethod; label: string; title: string }> = [
  { id: 'auto', label: 'Auto', title: 'Automatycznie wybierz najprostszą metodę' },
  { id: 'mpo', label: 'MPO', title: 'Metoda prądów oczkowych (z zamianą źródeł)' },
  { id: 'mnw', label: 'MNW', title: 'Metoda napięć węzłowych / Millmana' },
  { id: 'reduction', label: 'Redukcja', title: 'Redukcja szeregowo-równoległa i Δ→Y' },
  { id: 'thevenin', label: 'Thévenin', title: 'Twierdzenie Thévenina / Nortona' },
  { id: 'superposition', label: 'Superpozycja', title: 'Metoda superpozycji' },
  { id: 'laplace', label: 'Laplace', title: 'Stany nieustalone (Laplace t ≥ 0)' },
];

function serializeTargetKey(t: SolverTarget): string {
  switch (t.kind) {
    case 'branch_current':
      return `I:${t.componentId}`;
    case 'branch_voltage':
      return `U:${t.componentId}`;
    case 'node_voltage':
      return `V:${t.nodeId}:${t.nodeName}`;
    case 'equivalent_z':
      return 'Z_AB';
    case 'thevenin':
      return 'THEVENIN';
    case 'power':
      return t.componentId ? `P:${t.componentId}` : 'P:ALL';
    case 'all':
      return 'ALL';
  }
}

export const SolverPanel: React.FC<SolverPanelProps> = ({
  store,
  target,
  onChangeTarget,
  method,
  onChangeMethod,
  pickingTarget,
  onTogglePickingTarget,
  editingCompId,
  onChangeEditingCompId,
  onOpenGenerator,
  activeGeneratedProblem,
  trainingHidden,
  onSetTrainingHidden,
  onClearGeneratedProblem,
}) => {
  const { doc, simResult, mathRealEnv } = store;
  const comps = doc.circuit.components;
  const effectiveTarget = useMemo(() => target ?? inferDefaultTarget(doc.circuit), [target, doc.circuit]);

  const [dataExpanded, setDataExpanded] = useState(false);
  const [openDetails, setOpenDetails] = useState<Record<string, boolean>>({});
  const [revealedSteps, setRevealedSteps] = useState<number>(0);
  const [answerInput, setAnswerInput] = useState('');
  const [answerFeedback, setAnswerFeedback] = useState<{ matched: boolean; text: string } | null>(null);

  // Auto-open the compact data drawer if the user clicks a source or double-clicks a component on canvas
  useEffect(() => {
    if (editingCompId) setDataExpanded(true);
  }, [editingCompId]);

  useEffect(() => {
    if (activeGeneratedProblem && activeGeneratedProblem.doc.id === doc.id) {
      setRevealedSteps(0);
      setAnswerInput('');
      setAnswerFeedback(null);
      setOpenDetails({});
    }
  }, [activeGeneratedProblem, doc.id]);

  const editableComps = useMemo(
    () =>
      comps.filter((c) =>
        ['resistor', 'inductor', 'capacitor', 'voltage_source', 'current_source', 'vcvs', 'vccs', 'ccvs', 'cccs'].includes(
          c.kind
        )
      ),
    [comps]
  );

  const passiveComps = useMemo(
    () => comps.filter((c) => ['resistor', 'inductor', 'capacitor'].includes(c.kind)),
    [comps]
  );

  const nonGroundNodes = useMemo(
    () => simResult.nodes.filter((n) => !n.isGround),
    [simResult.nodes]
  );

  const hasTerminals = useMemo(
    () => comps.filter((c) => c.kind === 'terminal').length >= 2,
    [comps]
  );

  const solved = useMemo(
    () =>
      solveCircuitStepByStep(doc.circuit, {
        target: effectiveTarget,
        method,
        env: mathRealEnv,
      }),
    [doc.circuit, effectiveTarget, method, mathRealEnv]
  );

  const editingComp = editingCompId ? comps.find((c) => c.id === editingCompId) : undefined;
  const targetComp: CircuitComponent | undefined =
    effectiveTarget.kind === 'branch_current' || effectiveTarget.kind === 'branch_voltage'
      ? comps.find((c) => c.id === effectiveTarget.componentId)
      : undefined;

  const handleSelectTargetKey = (raw: string) => {
    if (raw === 'Z_AB') {
      onChangeTarget({ kind: 'equivalent_z' });
    } else if (raw === 'THEVENIN') {
      onChangeTarget({ kind: 'thevenin' });
    } else if (raw === 'ALL') {
      onChangeTarget({ kind: 'all' });
    } else if (raw === 'P:ALL') {
      onChangeTarget({ kind: 'power' });
    } else if (raw.startsWith('I:')) {
      onChangeTarget({ kind: 'branch_current', componentId: raw.slice(2), direction: 1 });
    } else if (raw.startsWith('U:')) {
      onChangeTarget({ kind: 'branch_voltage', componentId: raw.slice(2), polarity: 1 });
    } else if (raw.startsWith('V:')) {
      const [, idStr, ...rest] = raw.split(':');
      onChangeTarget({ kind: 'node_voltage', nodeId: Number(idStr), nodeName: rest.join(':') });
    }
  };

  const toggleDirection = () => {
    if (effectiveTarget.kind === 'branch_current') {
      onChangeTarget({ ...effectiveTarget, direction: effectiveTarget.direction === 1 ? -1 : 1 });
    } else if (effectiveTarget.kind === 'branch_voltage') {
      onChangeTarget({ ...effectiveTarget, polarity: effectiveTarget.polarity === 1 ? -1 : 1 });
    }
  };

  const handleCheckAnswer = (e: React.FormEvent) => {
    e.preventDefault();
    const res = checkStudentAnswer(answerInput, solved.finalAnswer);
    setAnswerFeedback({ matched: res.matched, text: res.feedback });
  };

  const handleSpawnPlot = () => {
    const pt = solved.finalAnswer?.plotTarget;
    if (!pt) return;
    const maxX = doc.circuit.components.reduce((m, c) => Math.max(m, c.x), 200);
    store.addPlotBlock(maxX + 120, 100, {
      title: pt.title,
      kind: pt.kind,
      xMin: 0,
      xMax: pt.xMax,
      series: pt.series.map((s, idx) => ({ id: `sol_s${idx}`, ...s })),
    });
  };

  const renderCompChipValue = (comp: CircuitComponent): string => {
    if (comp.kind === 'resistor') return `${comp.valueExpr} Ω`;
    if (comp.kind === 'inductor') return `${comp.valueExpr} H`;
    if (comp.kind === 'capacitor') return `${comp.valueExpr} F`;
    if (comp.kind === 'voltage_source' || comp.kind === 'current_source') return formatSourceFormula(comp);
    return comp.valueExpr;
  };

  // Empty canvas state
  if (comps.length === 0) {
    return (
      <div className="solver-empty">
        <div className="solver-empty-icon">
          <Wand2 size={22} />
        </div>
        <div className="solver-empty-title">Rozwiązywacz krok po kroku</div>
        <p className="solver-empty-desc">
          Narysuj obwód po lewej, kliknij element którego szukasz — a dostaniesz pełne rozwiązanie z uproszczonymi schematami przy każdym kroku.
        </p>
        <div className="solver-empty-actions">
          <button type="button" className="solver-cta-btn" onClick={onOpenGenerator}>
            <Dice5 size={14} /> Wylosuj zadanie
          </button>
          <button
            type="button"
            className="text-btn"
            style={{ border: '1px solid var(--border)' }}
            onClick={() => store.addStarterCircuit('ac')}
          >
            <Sparkles size={13} /> Wstaw prosty obwód AC
          </button>
        </div>
      </div>
    );
  }

  const isSolutionHidden = Boolean(activeGeneratedProblem && trainingHidden);
  const visibleSteps = isSolutionHidden
    ? solved.steps.slice(0, revealedSteps)
    : solved.steps;

  const dataPreviewText = editableComps
    .slice(0, 4)
    .map((c) => `${c.label}=${renderCompChipValue(c)}`)
    .join(' · ');

  return (
    <div className="solver-root">
      {/* CLEAN UNIFIED CONTROL CARD */}
      <div className="solver-control-card">
        {/* Row 1: Target dropdown + Click-on-Circuit Picker */}
        <div className="solver-target-row">
          <select
            className="field-select solver-target-select"
            value={serializeTargetKey(effectiveTarget)}
            onChange={(e) => handleSelectTargetKey(e.target.value)}
            aria-label="Szukana wielkość"
          >
            {passiveComps.length > 0 && (
              <optgroup label="Prąd przez element">
                {passiveComps.map((c) => (
                  <option key={`I:${c.id}`} value={`I:${c.id}`}>
                    Szukane: prąd przez {c.label}
                  </option>
                ))}
              </optgroup>
            )}
            {passiveComps.length > 0 && (
              <optgroup label="Napięcie na elemencie">
                {passiveComps.map((c) => (
                  <option key={`U:${c.id}`} value={`U:${c.id}`}>
                    Szukane: napięcie na {c.label}
                  </option>
                ))}
              </optgroup>
            )}
            {nonGroundNodes.length > 0 && (
              <optgroup label="Potencjał węzła">
                {nonGroundNodes.map((n) => (
                  <option key={`V:${n.nodeId}`} value={`V:${n.nodeId}:${n.name}`}>
                    Szukane: potencjał węzła {n.name}
                  </option>
                ))}
              </optgroup>
            )}
            <optgroup label="Dwójnik, moc i całość">
              {hasTerminals && <option value="Z_AB">Szukane: impedancja / rezystancja A–B</option>}
              {hasTerminals && <option value="THEVENIN">Szukane: dwójnik Thévenina / P_max</option>}
              <option value="P:ALL">Szukane: bilans mocy (P, Q, |S|)</option>
              <option value="ALL">Szukane: wszystkie prądy i napięcia</option>
            </optgroup>
          </select>

          <button
            type="button"
            className={`solver-pick-btn ${pickingTarget ? 'active' : ''}`}
            onClick={onTogglePickingTarget}
            title="Kliknij dowolny element, przewód lub zacisk bezpośrednio na schemacie"
          >
            <Crosshair size={13} />
            <span>{pickingTarget ? 'Kliknij układ...' : 'Wskaż'}</span>
          </button>
        </div>

        {/* Row 1b: Instant Prąd / Napięcie + Zwrot strip (when an element is targeted) */}
        {targetComp && (
          <div className="solver-quick-toggle-row">
            <div className="solver-segmented" role="group" aria-label="Wielkość na elemencie">
              <button
                type="button"
                className={`solver-seg-btn ${effectiveTarget.kind === 'branch_current' ? 'active' : ''}`}
                onClick={() =>
                  onChangeTarget({
                    kind: 'branch_current',
                    componentId: targetComp.id,
                    direction: effectiveTarget.kind === 'branch_current' ? effectiveTarget.direction : 1,
                  })
                }
              >
                Prąd i({targetComp.label})
              </button>
              <button
                type="button"
                className={`solver-seg-btn ${effectiveTarget.kind === 'branch_voltage' ? 'active' : ''}`}
                onClick={() =>
                  onChangeTarget({
                    kind: 'branch_voltage',
                    componentId: targetComp.id,
                    polarity: effectiveTarget.kind === 'branch_voltage' ? effectiveTarget.polarity : 1,
                  })
                }
              >
                Napięcie u({targetComp.label})
              </button>
            </div>

            <button
              type="button"
              className="solver-dir-btn"
              onClick={toggleDirection}
              title="Odwróć zwrot (możesz też kliknąć znacznik na schemacie)"
            >
              <ArrowLeftRight size={11} />
              {effectiveTarget.kind === 'branch_current'
                ? describeComponentDirection(targetComp, effectiveTarget.direction).short
                : effectiveTarget.kind === 'branch_voltage' && effectiveTarget.polarity === 1
                  ? '+ / −'
                  : '− / +'}
            </button>
          </div>
        )}

        {/* Row 2: Clean Method Pills */}
        <div className="solver-method-pills" role="radiogroup" aria-label="Metoda rozwiązania">
          {METHOD_OPTIONS.map((m) => (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={method === m.id}
              className={`solver-method-pill ${method === m.id ? 'active' : ''}`}
              title={m.title}
              onClick={() => onChangeMethod(m.id)}
            >
              {m.label}
            </button>
          ))}
        </div>

        {/* Row 3: Collapsible Compact "Dane" Strip */}
        <div className="solver-data-collapse">
          <button
            type="button"
            className="solver-data-bar-btn"
            onClick={() => setDataExpanded((v) => !v)}
          >
            <SlidersHorizontal size={12} style={{ flexShrink: 0, color: 'var(--ink-muted)' }} />
            <span className="solver-data-bar-label">Dane ({editableComps.length})</span>
            <span className="solver-data-bar-preview">{dataPreviewText}</span>
            {dataExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
          </button>

          {dataExpanded && (
            <div className="solver-data-drawer">
              <div className="solver-data-chips">
                {editableComps.map((comp) => {
                  const active = editingCompId === comp.id;
                  return (
                    <button
                      key={comp.id}
                      type="button"
                      className={`solver-data-chip ${active ? 'active' : ''}`}
                      onClick={() => onChangeEditingCompId(active ? null : comp.id)}
                      title={`Kliknij, aby edytować wartość ${comp.label}`}
                    >
                      <span className="solver-chip-name">{comp.label}</span>
                      <span className="solver-chip-val">{renderCompChipValue(comp)}</span>
                    </button>
                  );
                })}
              </div>

              {editingComp && (
                <div className="solver-inline-editor">
                  <div className="solver-inline-editor-head">
                    <strong>Edytuj {editingComp.label}</strong>
                    <button
                      type="button"
                      className="studio-icon-btn"
                      style={{ width: 20, height: 20 }}
                      onClick={() => onChangeEditingCompId(null)}
                      aria-label="Zamknij edycję"
                    >
                      <X size={12} />
                    </button>
                  </div>
                  {(editingComp.kind === 'resistor' || editingComp.kind === 'inductor' || editingComp.kind === 'capacitor') && (
                    <div className="solver-inline-row">
                      <label>Wartość ({editingComp.kind === 'resistor' ? 'Ω' : editingComp.kind === 'inductor' ? 'H' : 'F'}):</label>
                      <input
                        className="field-input"
                        value={editingComp.valueExpr}
                        onChange={(e) => store.updateComponent(editingComp.id, { valueExpr: e.target.value })}
                        placeholder="np. 4, 0.2, 12.5m"
                      />
                    </div>
                  )}
                  {(editingComp.kind === 'voltage_source' || editingComp.kind === 'current_source') && editingComp.source && (
                    <div className="solver-inline-grid">
                      {editingComp.source.kind === 'dc' ? (
                        <div className="solver-inline-row">
                          <label>DC ({editingComp.kind === 'voltage_source' ? 'V' : 'A'}):</label>
                          <input
                            className="field-input"
                            value={editingComp.source.dcExpr}
                            onChange={(e) =>
                              store.updateComponent(editingComp.id, {
                                source: { ...editingComp.source!, dcExpr: e.target.value },
                              })
                            }
                          />
                        </div>
                      ) : editingComp.source.kind === 'phasor' ? (
                        <>
                          <div className="solver-inline-row">
                            <label>Wskaz RMS:</label>
                            <input
                              className="field-input"
                              value={editingComp.source.phasorExpr}
                              onChange={(e) =>
                                store.updateComponent(editingComp.id, {
                                  source: { ...editingComp.source!, phasorExpr: e.target.value },
                                })
                              }
                            />
                          </div>
                          <div className="solver-inline-row">
                            <label>ω [rad/s]:</label>
                            <input
                              className="field-input"
                              value={editingComp.source.omegaExpr}
                              onChange={(e) =>
                                store.updateComponent(editingComp.id, {
                                  source: { ...editingComp.source!, omegaExpr: e.target.value },
                                })
                              }
                            />
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="solver-inline-row">
                            <label>Amplituda:</label>
                            <input
                              className="field-input"
                              value={editingComp.source.amplitudeExpr}
                              onChange={(e) =>
                                store.updateComponent(editingComp.id, {
                                  source: { ...editingComp.source!, amplitudeExpr: e.target.value },
                                })
                              }
                            />
                          </div>
                          <div className="solver-inline-row">
                            <label>ω [rad/s]:</label>
                            <input
                              className="field-input"
                              value={editingComp.source.omegaExpr}
                              onChange={(e) =>
                                store.updateComponent(editingComp.id, {
                                  source: { ...editingComp.source!, omegaExpr: e.target.value },
                                })
                              }
                            />
                          </div>
                          <div className="solver-inline-row">
                            <label>Faza φ [rad]:</label>
                            <input
                              className="field-input"
                              value={editingComp.source.phaseExpr}
                              onChange={(e) =>
                                store.updateComponent(editingComp.id, {
                                  source: { ...editingComp.source!, phaseExpr: e.target.value },
                                })
                              }
                            />
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* TRAINING MODE CARD (for Generated Random Problems) */}
      {activeGeneratedProblem && activeGeneratedProblem.doc.id === doc.id && (
        <div className="solver-training-card">
          <div className="solver-training-head">
            <span className="solver-training-badge">
              <Dice5 size={12} /> Zadanie · {activeGeneratedProblem.seed}
            </span>
            <div style={{ display: 'flex', gap: 4 }}>
              <button
                type="button"
                className="text-btn"
                style={{ height: 22, fontSize: 11, padding: '0 6px' }}
                onClick={() => onSetTrainingHidden(!trainingHidden)}
              >
                {trainingHidden ? <Eye size={12} /> : <EyeOff size={12} />}
                {trainingHidden ? 'Pokaż' : 'Ukryj'}
              </button>
              <button
                type="button"
                className="studio-icon-btn"
                style={{ width: 22, height: 22 }}
                onClick={onClearGeneratedProblem}
                title="Zamknij kartę zadania"
              >
                <X size={12} />
              </button>
            </div>
          </div>

          <div className="solver-training-statement">{activeGeneratedProblem.statement}</div>

          {trainingHidden && (
            <>
              <form className="solver-check-form" onSubmit={handleCheckAnswer}>
                <input
                  className="field-input"
                  value={answerInput}
                  onChange={(e) => setAnswerInput(e.target.value)}
                  placeholder="Wpisz wynik, np. 2.5-2.5j lub 5*sin(20*t-pi/4)"
                />
                <button type="submit" className="solver-cta-btn" style={{ height: 30, padding: '0 10px' }}>
                  Sprawdź
                </button>
              </form>

              {answerFeedback && (
                <div className={`solver-feedback ${answerFeedback.matched ? 'ok' : 'bad'}`}>
                  {answerFeedback.matched ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
                  <span>{answerFeedback.text}</span>
                </div>
              )}

              <div className="solver-training-actions">
                <button
                  type="button"
                  className="text-btn"
                  style={{ border: '1px solid var(--border)', fontSize: 11 }}
                  disabled={revealedSteps >= solved.steps.length}
                  onClick={() => setRevealedSteps((n) => Math.min(solved.steps.length, n + 1))}
                >
                  <Lightbulb size={12} /> Podpowiedź ({revealedSteps}/{solved.steps.length})
                </button>
                <button
                  type="button"
                  className="text-btn active"
                  style={{ fontSize: 11 }}
                  onClick={() => onSetTrainingHidden(false)}
                >
                  <Eye size={12} /> Pokaż całe rozwiązanie
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* ERROR STATE */}
      {!solved.ok && (
        <div className="diag-card diag-error">
          <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
          <div>
            <strong>Nie można jeszcze rozwiązać obwodu</strong>
            <div style={{ marginTop: 2 }}>{solved.error}</div>
          </div>
        </div>
      )}

      {/* FINAL ANSWER HERO CARD */}
      {solved.ok && solved.finalAnswer && !isSolutionHidden && (
        <div className="solver-answer-hero">
          <div className="solver-answer-meta">
            <span className="solver-answer-tag">Wynik</span>
            <span className="solver-answer-method">{solved.methodLabel}</span>
          </div>
          <div className="solver-answer-main katex-scroll">
            <KatexMath tex={solved.finalAnswer.primaryLatex} displayMode />
          </div>
          {solved.finalAnswer.secondaryLatex.length > 0 && (
            <div className="solver-answer-secondary">
              {solved.finalAnswer.secondaryLatex.map((line, i) => (
                <div key={i} className="katex-scroll">
                  <KatexMath tex={line} />
                </div>
              ))}
            </div>
          )}
          <div className="solver-answer-actions">
            {solved.finalAnswer.plotTarget && (
              <button
                type="button"
                className="text-btn"
                style={{ border: '1px solid var(--border)', fontSize: 11, height: 25 }}
                onClick={handleSpawnPlot}
              >
                <LineChart size={12} /> + Wykres
              </button>
            )}
            <button
              type="button"
              className="text-btn"
              style={{ border: '1px solid var(--border)', fontSize: 11, height: 25 }}
              onClick={onOpenGenerator}
            >
              <Dice5 size={12} /> Losuj nowe zadanie
            </button>
          </div>
        </div>
      )}

      {/* STEP-BY-STEP PHOTOMATH TIMELINE */}
      {solved.ok && visibleSteps.length > 0 && (
        <div className="solver-timeline">
          <div className="solver-timeline-heading">
            Krok po kroku ({visibleSteps.length}
            {isSolutionHidden ? `/${solved.steps.length}` : ''})
          </div>

          {visibleSteps.map((step) => {
            const hasDetails = Boolean(step.detailsLatex && step.detailsLatex.length > 0);
            const detailsOpen = Boolean(openDetails[step.id]);

            return (
              <article key={step.id} className="solver-step-card">
                <div className="solver-step-header">
                  <span className="solver-step-num">{step.index}</span>
                  <div className="solver-step-head-text">
                    <span className="solver-step-badge">{step.badge}</span>
                    <h4 className="solver-step-title">
                      <RichInlineText text={step.title} />
                    </h4>
                  </div>
                </div>

                <p className="solver-step-commentary">
                  <RichInlineText text={step.commentary} />
                </p>

                {step.diagram && <StepCircuitDiagram diagram={step.diagram} />}

                {step.equations.length > 0 && (
                  <div className="solver-step-equations">
                    {step.equations.map((eq, ei) => (
                      <div key={ei} className="solver-eq-line katex-scroll">
                        <KatexMath tex={eq} />
                      </div>
                    ))}
                  </div>
                )}

                {hasDetails && (
                  <div className="solver-details-wrap">
                    <button
                      type="button"
                      className="solver-details-toggle"
                      onClick={() =>
                        setOpenDetails((prev) => ({ ...prev, [step.id]: !prev[step.id] }))
                      }
                    >
                      {detailsOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                      {detailsOpen ? 'Ukryj rachunki' : 'Pokaż rachunki'}
                    </button>
                    {detailsOpen && (
                      <div className="solver-details-body">
                        {step.detailsLatex!.map((d, di) => (
                          <div key={di} className="solver-eq-line katex-scroll">
                            <KatexMath tex={d} />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {step.tip && (
                  <div className="solver-step-tip">
                    <Lightbulb size={13} style={{ flexShrink: 0, marginTop: 2 }} />
                    <span>
                      <RichInlineText text={step.tip} />
                    </span>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
