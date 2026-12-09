import React, { useEffect, useState } from 'react';
import { Dice5, Minus, Plus, Shuffle, Sparkles, X } from 'lucide-react';
import type { GeneratedProblem } from '../../engine/solver/problemGenerator';
import {
  createCustomSeed,
  generateCustomProblem,
  GENERATOR_QUICK_PRESETS,
  type GeneratorAskFor,
  type GeneratorConfig,
  type GeneratorDomain,
} from '../../engine/solver/customGenerator';
import type { SolverMethod } from '../../engine/solver/types';

interface ProblemGeneratorModalProps {
  onClose: () => void;
  onGenerate: (problem: GeneratedProblem, hideSolution: boolean) => void;
}

const METHOD_PILLS: Array<{ id: SolverMethod; label: string; hint: string }> = [
  { id: 'auto', label: 'Dowolna', hint: 'Losowa metoda' },
  { id: 'mpo', label: 'MPO', hint: 'Metoda prądów oczkowych' },
  { id: 'mnw', label: 'MNW', hint: 'Metoda napięć węzłowych' },
  { id: 'reduction', label: 'Redukcja', hint: 'Szeregowo-równoległa i Δ→Y' },
  { id: 'thevenin', label: 'Thévenin', hint: 'Dwójnik zastępczy i P_max' },
  { id: 'superposition', label: 'Superpozycja', hint: 'Każde źródło osobno' },
  { id: 'laplace', label: 'Laplace', hint: 'Stan nieustalony t ≥ 0 (klucz K)' },
];

const ASK_PILLS: Array<{ id: GeneratorAskFor; label: string }> = [
  { id: 'auto', label: 'Auto' },
  { id: 'current', label: 'Prąd i(t) / I' },
  { id: 'voltage', label: 'Napięcie u(t) / U' },
  { id: 'node', label: 'Potencjał węzła' },
  { id: 'equivalent_z', label: 'Z_AB / R_AB' },
  { id: 'thevenin', label: 'Thévenin / P_max' },
  { id: 'power', label: 'Moc P, Q, S' },
];

const DOMAIN_PILLS: Array<{ id: GeneratorDomain; label: string }> = [
  { id: 'auto', label: 'Auto' },
  { id: 'dc', label: 'DC' },
  { id: 'ac', label: 'AC (sin)' },
  { id: 'multi_freq', label: '2 częst. (ω₁≠ω₂)' },
];

interface StepperSpec {
  key: 'voltageSources' | 'currentSources' | 'resistors' | 'inductors' | 'capacitors';
  sym: string;
  label: string;
  min: number;
  max: number;
  tone: string;
}

const ELEMENT_STEPPERS: StepperSpec[] = [
  { key: 'voltageSources', sym: 'E', label: 'Źr. napięcia', min: 0, max: 3, tone: 'accent' },
  { key: 'currentSources', sym: 'J', label: 'Źr. prądu', min: 0, max: 3, tone: 'accent' },
  { key: 'resistors', sym: 'R', label: 'Rezystory', min: 0, max: 6, tone: 'ink' },
  { key: 'inductors', sym: 'L', label: 'Cewki', min: 0, max: 3, tone: 'teal' },
  { key: 'capacitors', sym: 'C', label: 'Kondensatory', min: 0, max: 3, tone: 'amber' },
];

export const ProblemGeneratorModal: React.FC<ProblemGeneratorModalProps> = ({
  onClose,
  onGenerate,
}) => {
  const [config, setConfig] = useState<Omit<GeneratorConfig, 'seed'>>({
    method: 'mpo',
    askFor: 'current',
    domain: 'auto',
    voltageSources: 1,
    currentSources: 1,
    resistors: 2,
    inductors: 1,
    capacitors: 1,
    niceResonance: true,
  });
  const [activePresetId, setActivePresetId] = useState<string | null>('mpo-ac-classic');
  const [seed, setSeed] = useState<string>('');
  const [trainingMode, setTrainingMode] = useState<boolean>(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const updateConfig = (patch: Partial<Omit<GeneratorConfig, 'seed'>>) => {
    setActivePresetId(null);
    setConfig((prev) => ({ ...prev, ...patch }));
  };

  const handleSelectMethod = (m: SolverMethod) => {
    setActivePresetId(null);
    setConfig((prev) => {
      const next = { ...prev, method: m };
      // Smart, helpful nudges when switching method (user can still override freely right after)
      if (m === 'laplace') {
        if (next.voltageSources === 0) next.voltageSources = 1;
        if (next.resistors === 0) next.resistors = 2;
        if (next.inductors + next.capacitors === 0) next.capacitors = 1;
        next.domain = 'dc';
      } else if (m === 'superposition') {
        if (next.voltageSources + next.currentSources < 2) {
          next.voltageSources = Math.max(1, next.voltageSources);
          next.currentSources = Math.max(1, next.currentSources);
        }
      } else if (m === 'thevenin') {
        if (next.voltageSources + next.currentSources === 0) next.voltageSources = 1;
        next.askFor = 'thevenin';
      } else if (m === 'reduction' && next.askFor === 'thevenin') {
        next.askFor = 'auto';
      }
      return next;
    });
  };

  const handleSelectAsk = (ask: GeneratorAskFor) => {
    setActivePresetId(null);
    setConfig((prev) => {
      const next = { ...prev, askFor: ask };
      if (ask === 'equivalent_z') {
        next.voltageSources = 0;
        next.currentSources = 0;
        if (next.resistors + next.inductors + next.capacitors < 2) next.resistors = 4;
        next.method = 'reduction';
      } else if (ask === 'thevenin') {
        if (next.voltageSources + next.currentSources === 0) next.voltageSources = 1;
        next.method = 'thevenin';
      } else if (prev.voltageSources + prev.currentSources === 0) {
        next.voltageSources = 1;
      }
      return next;
    });
  };

  const stepElement = (spec: StepperSpec, delta: number) => {
    setActivePresetId(null);
    setConfig((prev) => ({
      ...prev,
      [spec.key]: Math.max(spec.min, Math.min(spec.max, prev[spec.key] + delta)),
    }));
  };

  const handleApplyPreset = (presetId: string) => {
    const found = GENERATOR_QUICK_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setActivePresetId(presetId);
    setConfig({ ...found.config });
  };

  const handleRun = () => {
    const chosenSeed = seed.trim() || createCustomSeed(config.method);
    const problem = generateCustomProblem({ ...config, seed: chosenSeed });
    onGenerate(problem, trainingMode);
    onClose();
  };

  const effectiveIsAC =
    config.method !== 'laplace' &&
    (config.domain === 'ac' ||
      config.domain === 'multi_freq' ||
      (config.domain === 'auto' && (config.inductors > 0 || config.capacitors > 0)));

  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal-card gen-modal-card gen-simple-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Generator losowych zadań z teorii obwodów"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="gen-modal-header">
          <div className="gen-modal-title-wrap">
            <div className="gen-modal-icon">
              <Dice5 size={17} />
            </div>
            <div>
              <h2 className="gen-modal-title">Generator zadań</h2>
              <p className="gen-modal-sub">
                Wybierz metodę, skład układu i czego szukamy — program zbuduje gotowy schemat i rozwiązanie.
              </p>
            </div>
          </div>
          <button
            type="button"
            className="studio-icon-btn"
            onClick={onClose}
            aria-label="Zamknij generator"
          >
            <X size={16} />
          </button>
        </div>

        <div className="gen-modal-body">
          {/* Quick 1-click presets */}
          <div className="gen-presets-strip">
            <span className="gen-presets-label">Szybki wybór:</span>
            <div className="gen-presets-pills">
              {GENERATOR_QUICK_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={`gen-preset-chip ${activePresetId === p.id ? 'active' : ''}`}
                  onClick={() => handleApplyPreset(p.id)}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {/* 1. Method */}
          <div className="gen-field-group">
            <div className="gen-field-label">1. Metoda rozwiązania</div>
            <div className="gen-pill-row" role="radiogroup" aria-label="Metoda rozwiązania">
              {METHOD_PILLS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  role="radio"
                  aria-checked={config.method === m.id}
                  className={`gen-pill ${config.method === m.id ? 'active' : ''}`}
                  title={m.hint}
                  onClick={() => handleSelectMethod(m.id)}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* 2. Element Counts */}
          <div className="gen-field-group">
            <div className="gen-field-label">
              <span>2. Elementy układu</span>
              <span className="gen-field-hint">
                {config.method === 'laplace'
                  ? 'Stan nieustalony (automatycznie dodaje klucz K w t = 0)'
                  : effectiveIsAC
                    ? 'Obwód AC (ładne reaktancje X_L, X_C)'
                    : 'Obwód prądu stałego DC'}
              </span>
            </div>

            <div className="gen-stepper-grid">
              {ELEMENT_STEPPERS.map((sp) => {
                const val = config[sp.key];
                return (
                  <div key={sp.key} className={`gen-stepper-card ${val > 0 ? 'has-val' : ''}`}>
                    <div className="gen-stepper-top">
                      <span className={`gen-stepper-sym tone-${sp.tone}`}>{sp.sym}</span>
                      <span className="gen-stepper-name">{sp.label}</span>
                    </div>
                    <div className="gen-stepper-controls">
                      <button
                        type="button"
                        className="gen-step-btn"
                        disabled={val <= sp.min}
                        onClick={() => stepElement(sp, -1)}
                        aria-label={`Zmniejsz ${sp.label}`}
                      >
                        <Minus size={12} />
                      </button>
                      <span className="gen-step-val">{val}</span>
                      <button
                        type="button"
                        className="gen-step-btn"
                        disabled={val >= sp.max}
                        onClick={() => stepElement(sp, 1)}
                        aria-label={`Zwiększ ${sp.label}`}
                      >
                        <Plus size={12} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Domain & Resonance sub-row */}
            {config.method !== 'laplace' && (
              <div className="gen-suboptions-row">
                <div className="gen-domain-group">
                  <span className="gen-sub-label">Rodzaj prądu:</span>
                  <div className="gen-mini-pills">
                    {DOMAIN_PILLS.map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        className={`gen-mini-pill ${config.domain === d.id ? 'active' : ''}`}
                        onClick={() => updateConfig({ domain: d.id })}
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>
                </div>

                {config.inductors > 0 && config.capacitors > 0 && effectiveIsAC && (
                  <label className="gen-inline-check">
                    <input
                      type="checkbox"
                      checked={Boolean(config.niceResonance)}
                      onChange={(e) => updateConfig({ niceResonance: e.target.checked })}
                    />
                    <span>Rezonans (X_L = X_C)</span>
                  </label>
                )}
              </div>
            )}
          </div>

          {/* 3. What to find */}
          <div className="gen-field-group">
            <div className="gen-field-label">3. Co ma wychodzić (szukane)</div>
            <div className="gen-pill-row" role="radiogroup" aria-label="Co ma wychodzić">
              {ASK_PILLS.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  role="radio"
                  aria-checked={config.askFor === a.id}
                  className={`gen-pill ${config.askFor === a.id ? 'active' : ''}`}
                  onClick={() => handleSelectAsk(a.id)}
                >
                  {a.label}
                </button>
              ))}
            </div>
          </div>

          {/* Bottom compact row: Training mode + optional seed */}
          <div className="gen-bottom-row">
            <label className="gen-training-toggle" style={{ flex: 1 }}>
              <input
                type="checkbox"
                checked={trainingMode}
                onChange={(e) => setTrainingMode(e.target.checked)}
              />
              <span>
                <strong>Tryb treningowy</strong> — ukryj rozwiązanie na start i sprawdź swój wynik
              </span>
            </label>

            <div className="gen-seed-box" title="Opcjonalny kod seed (ten sam kod generuje identyczne zadanie)">
              <input
                className="field-input"
                style={{ width: 108, height: 30, fontSize: 11.5 }}
                value={seed}
                onChange={(e) => setSeed(e.target.value)}
                placeholder="Kod (opcj.)"
              />
              <button
                type="button"
                className="studio-icon-btn"
                style={{ width: 30, height: 30, border: '1px solid var(--border)', borderRadius: 5 }}
                title="Wylosuj nowy kod"
                onClick={() => setSeed(createCustomSeed(config.method))}
              >
                <Shuffle size={12.5} />
              </button>
            </div>
          </div>
        </div>

        <div className="gen-modal-footer">
          <button type="button" className="text-btn" onClick={onClose}>
            Anuluj
          </button>
          <button type="button" className="solver-cta-btn" onClick={handleRun}>
            <Sparkles size={14} /> Wylosuj zadanie
          </button>
        </div>
      </div>
    </div>
  );
};
