import React, { useEffect, useRef, useState } from 'react';
import {
  RotateCw,
  FlipHorizontal2,
  Trash2,
  Plus,
  X,
  LineChart,
  Copy,
  Calculator,
  AlertCircle,
  ArrowRight,
} from 'lucide-react';
import type {
  CircuitComponent,
  SourceKind,
  SwitchSpstMode,
  SwitchSpdtMode,
} from '../../types/circuit';
import type { WorkspaceStore } from '../../store/useWorkspaceStore';
import { KatexMath } from '../common/KatexMath';
import {
  fmtComplexRectLatex,
  fmtComplexPolarLatex,
  fmtNum,
  cIsReal,
  cAbs,
} from '../../engine/complex';
import { evalSimpleExprToComplex, evalSimpleExprToReal } from '../../engine/math/evaluator';
import { formatEngValue, formatSourceFormula } from '../../engine/circuit/probe';
import { extractUndefinedVarName } from '../../engine/circuit/diagnostics';

interface ComponentPropsViewProps {
  comp: CircuitComponent;
  store: WorkspaceStore;
}

const KIND_NAMES: Record<CircuitComponent['kind'], string> = {
  resistor: 'Rezystor (opornik R)',
  inductor: 'Cewka (indukcyjność L)',
  capacitor: 'Kondensator (pojemność C)',
  voltage_source: 'Źródło napięciowe (E)',
  current_source: 'Źródło prądowe (J)',
  vcvs: 'Źródło nap. ster. napięciem (VCVS)',
  vccs: 'Źródło prąd. ster. napięciem (VCCS)',
  ccvs: 'Źródło nap. ster. prądem (CCVS)',
  cccs: 'Źródło prąd. ster. prądem (CCCS)',
  switch_spst: 'Klucz / Wyłącznik (SPST)',
  switch_spdt: 'Przełącznik 1 → 2 (SPDT)',
  ground: 'Masa GND (0 V)',
  terminal: 'Zacisk pomiarowy (A / B)',
  voltmeter: 'Woltomierz idealny',
  ammeter: 'Amperomierz idealny',
};

const DEP_EXPLAIN: Record<string, { gainLabel: string; formula: string }> = {
  vcvs: { gainLabel: 'Wzmocnienie α [V/V]', formula: 'Wytwarza napięcie u = α · u(element sterujący).' },
  vccs: { gainLabel: 'Transkonduktancja γ [A/V]', formula: 'Wytwarza prąd i = γ · u(element sterujący).' },
  ccvs: { gainLabel: 'Transrezystancja ρ [V/A]', formula: 'Wytwarza napięcie u = ρ · i(element sterujący).' },
  cccs: { gainLabel: 'Wzmocnienie β [A/A]', formula: 'Wytwarza prąd i = β · i(element sterujący).' },
};

export const ComponentPropsView: React.FC<ComponentPropsViewProps> = ({ comp, store }) => {
  const { simResult, doc, mathRealEnv, focusValueTick } = store;
  const br = simResult.branches[comp.id];
  const primaryValueInputRef = useRef<HTMLInputElement>(null);
  const [couplingTargetId, setCouplingTargetId] = useState<string>('');

  const update = (patch: Partial<CircuitComponent>) => store.updateComponent(comp.id, patch);

  // Auto-focus primary value field when user double-clicks a component on the canvas
  useEffect(() => {
    if (focusValueTick > 0 && primaryValueInputRef.current) {
      primaryValueInputRef.current.focus();
      primaryValueInputRef.current.select();
    }
  }, [focusValueTick, comp.id]);

  const otherInductors = doc.circuit.components.filter(
    (x) => x.kind === 'inductor' && x.id !== comp.id
  );
  const myCouplings = doc.circuit.couplings.filter(
    (cp) => cp.l1Id === comp.id || cp.l2Id === comp.id
  );

  useEffect(() => {
    if (otherInductors.length > 0 && !otherInductors.some((x) => x.id === couplingTargetId)) {
      setCouplingTargetId(otherInductors[0].id);
    }
  }, [otherInductors, couplingTargetId]);

  const controllableComponents = doc.circuit.components.filter((x) =>
    ['resistor', 'inductor', 'capacitor', 'ammeter', 'switch_spst'].includes(x.kind)
  );

  // Evaluate passive value for live feedback
  const isPassive = comp.kind === 'resistor' || comp.kind === 'inductor' || comp.kind === 'capacitor';
  const passiveUnit = comp.kind === 'resistor' ? 'Ω' : comp.kind === 'inductor' ? 'H' : 'F';
  const passiveNum = isPassive ? evalSimpleExprToReal(comp.valueExpr, mathRealEnv) : null;
  const passiveMissingVar =
    isPassive && passiveNum === null && comp.valueExpr.trim()
      ? extractUndefinedVarName(comp.valueExpr, mathRealEnv)
      : null;

  // Evaluate AC source live RMS and Hz preview
  const isSource = comp.kind === 'voltage_source' || comp.kind === 'current_source';
  const srcUnit = comp.kind === 'voltage_source' ? 'V' : 'A';
  const acAmpVal =
    isSource && comp.source && (comp.source.kind === 'ac_sin' || comp.source.kind === 'ac_cos')
      ? evalSimpleExprToReal(comp.source.amplitudeExpr, mathRealEnv)
      : null;
  const acOmegaVal =
    isSource &&
    comp.source &&
    (comp.source.kind === 'ac_sin' || comp.source.kind === 'ac_cos' || comp.source.kind === 'phasor')
      ? evalSimpleExprToReal(comp.source.omegaExpr, mathRealEnv)
      : null;
  const dcVal =
    isSource && comp.source?.kind === 'dc'
      ? evalSimpleExprToReal(comp.source.dcExpr, mathRealEnv)
      : null;
  const phasorVal =
    isSource && comp.source?.kind === 'phasor'
      ? evalSimpleExprToComplex(comp.source.phasorExpr, mathRealEnv)
      : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {/* Header row with quick transform actions */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
        <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink)' }}>
          {KIND_NAMES[comp.kind]}
        </span>
        <div style={{ display: 'flex', gap: 2 }}>
          {comp.kind !== 'ground' && (
            <>
              <button
                type="button"
                className="tool-btn"
                style={{ width: 26, height: 26 }}
                title="Obróć o 90° (Tab / Q)"
                onClick={store.rotateSelectedOrPlacement}
              >
                <RotateCw size={13} />
              </button>
              <button
                type="button"
                className="tool-btn"
                style={{ width: 26, height: 26 }}
                title="Odwróć strzałkę / polaryzację o 180° (F)"
                onClick={store.flipSelectedComponent}
              >
                <FlipHorizontal2 size={13} />
              </button>
            </>
          )}
          <button
            type="button"
            className="tool-btn"
            style={{ width: 26, height: 26 }}
            title="Duplikuj element (Ctrl+D)"
            onClick={store.duplicateSelection}
          >
            <Copy size={13} />
          </button>
          <button
            type="button"
            className="tool-btn"
            style={{ width: 26, height: 26, color: 'var(--danger)' }}
            title="Usuń element (Delete)"
            onClick={store.deleteSelection}
          >
            <Trash2 size={13} />
          </button>
        </div>
      </div>

      {/* Label + Value */}
      {comp.kind !== 'ground' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.45fr', gap: 8 }}>
          <div>
            <label className="field-label">Nazwa na schemacie</label>
            <input
              className="field-input"
              value={comp.label}
              onChange={(e) => update({ label: e.target.value })}
            />
          </div>
          {isPassive && (
            <div>
              <label className="field-label">Wartość [{passiveUnit}]</label>
              <input
                ref={primaryValueInputRef}
                className="field-input"
                placeholder={
                  comp.kind === 'resistor'
                    ? 'np. 100, 4.7k, 2*R'
                    : comp.kind === 'capacitor'
                      ? 'np. 10u, 100n, 0.25'
                      : 'np. 1, 10m, 0.5'
                }
                value={comp.valueExpr}
                onChange={(e) => update({ valueExpr: e.target.value })}
              />
            </div>
          )}
          {comp.kind === 'terminal' && (
            <div>
              <label className="field-label">Rola zacisku</label>
              <select
                className="field-select"
                value={comp.terminalRole ?? 'node'}
                onChange={(e) => {
                  const role = e.target.value as 'A' | 'B' | 'node';
                  update({
                    terminalRole: role,
                    label: role === 'A' || role === 'B' ? role : comp.label,
                  });
                }}
              >
                <option value="A">Zacisk A (dwójnik)</option>
                <option value="B">Zacisk B (dwójnik)</option>
                <option value="node">Zwykły węzeł nazwany</option>
              </select>
            </div>
          )}
        </div>
      )}

      {/* Live parsed value confirmation or helpful fix for passive R / L / C */}
      {isPassive && (
        <div style={{ marginTop: -4 }}>
          {passiveNum !== null ? (
            <div className="field-hint-ok">
              Odczytano: <strong>{formatEngValue(passiveNum, passiveUnit)}</strong>
              <span style={{ color: 'var(--ink-faint)' }}> · przedrostki: p, n, u, m, k, M</span>
            </div>
          ) : (
            <div className="field-hint-err">
              <AlertCircle size={12} style={{ flexShrink: 0, marginTop: 1 }} />
              <div style={{ flex: 1 }}>
                {passiveMissingVar ? (
                  <>
                    Zmienna <strong>{passiveMissingVar}</strong> nie ma jeszcze wartości na planszy.
                    <div style={{ marginTop: 4 }}>
                      <button
                        type="button"
                        className="text-btn active"
                        style={{ height: 22, fontSize: 11, padding: '0 7px' }}
                        onClick={() =>
                          store.addMathProbe(
                            `${passiveMissingVar} = ${comp.kind === 'resistor' ? '10' : '1'}`
                          )
                        }
                      >
                        <Plus size={11} /> Zdefiniuj {passiveMissingVar} na planszy
                      </button>
                    </div>
                  </>
                ) : (
                  <>Niepoprawna wartość. Wpisz liczbę (np. <code>100</code>, <code>4.7k</code>, <code>10u</code>, <code>1/3</code>).</>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Terminal helper */}
      {comp.kind === 'terminal' && (
        <div className="inspector-info-box">
          <span>
            Postaw dwa zaciski (<strong>A</strong> i <strong>B</strong>), aby policzyć rezystancję/impedancję zastępczą, Thevenina, Nortona i maksymalną moc.
          </span>
          <button
            type="button"
            className="text-btn active"
            style={{ height: 24, fontSize: 11, marginTop: 6 }}
            onClick={() => store.setAnalysisTab('twoport')}
          >
            Przejdź do Dwójnik A–B <ArrowRight size={11} />
          </button>
        </div>
      )}

      {/* Ground helper */}
      {comp.kind === 'ground' && (
        <div className="inspector-info-box">
          Masa (GND) wyznacza punkt odniesienia <strong>0 V</strong>. Wszystkie potencjały węzłów są liczone względem tego miejsca.
        </div>
      )}

      {/* Independent Source Configuration */}
      {isSource && comp.source && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div>
            <label className="field-label">Rodzaj zasilania</label>
            <select
              className="field-select"
              value={comp.source.kind}
              onChange={(e) =>
                update({ source: { ...comp.source!, kind: e.target.value as SourceKind } })
              }
            >
              <option value="dc">Prąd stały (DC)</option>
              <option value="ac_sin">Sinusoida AC: Um · sin(ωt + φ)</option>
              <option value="ac_cos">Kosinusoida AC: Um · cos(ωt + φ)</option>
              <option value="phasor">Wskaz skuteczny RMS (np. 10 lub 2+2j)</option>
              <option value="time_expr">Funkcja czasu f(t) (Laplace t ≥ 0)</option>
            </select>
          </div>

          {comp.source.kind === 'dc' && (
            <div>
              <label className="field-label">Wartość stała [{srcUnit}]</label>
              <input
                ref={primaryValueInputRef}
                className="field-input"
                placeholder="np. 12, 5m, E"
                value={comp.source.dcExpr}
                onChange={(e) => update({ source: { ...comp.source!, dcExpr: e.target.value } })}
              />
              {dcVal !== null ? (
                <div className="field-hint-ok" style={{ marginTop: 4 }}>
                  Wartość: <strong>{formatEngValue(dcVal, srcUnit)}</strong> (strzałka wskazuje kierunek od − do +)
                </div>
              ) : (
                <div className="field-hint-err" style={{ marginTop: 4 }}>
                  <AlertCircle size={12} /> Nie rozpoznano wyrażenia „{comp.source.dcExpr}”.
                </div>
              )}
            </div>
          )}

          {(comp.source.kind === 'ac_sin' || comp.source.kind === 'ac_cos') && (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
                <div>
                  <label className="field-label" title="Amplituda szczytowa Um (dla 230 V skutecznego wpisz 230*sqrt(2))">
                    Amplituda Um
                  </label>
                  <input
                    ref={primaryValueInputRef}
                    className="field-input"
                    placeholder="10*sqrt(2)"
                    value={comp.source.amplitudeExpr}
                    onChange={(e) =>
                      update({ source: { ...comp.source!, amplitudeExpr: e.target.value } })
                    }
                  />
                </div>
                <div>
                  <label className="field-label" title="Pulsacja ω = 2·π·f [rad/s]">
                    Pulsacja ω
                  </label>
                  <input
                    className="field-input"
                    placeholder="np. 2*pi*50"
                    value={comp.source.omegaExpr}
                    onChange={(e) =>
                      update({ source: { ...comp.source!, omegaExpr: e.target.value } })
                    }
                  />
                </div>
                <div>
                  <label className="field-label" title="Przesunięcie fazowe w radianach (pi/4) lub stopniach (30°)">
                    Faza φ [rad/°]
                  </label>
                  <input
                    className="field-input"
                    placeholder="0, pi/4, 30°"
                    value={comp.source.phaseExpr}
                    onChange={(e) =>
                      update({ source: { ...comp.source!, phaseExpr: e.target.value } })
                    }
                  />
                </div>
              </div>

              {/* Quick omega presets for students who have f [Hz] */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 10.5, color: 'var(--ink-faint)' }}>Szybkie ω:</span>
                {[
                  { label: '50 Hz (sieć)', val: '2*pi*50' },
                  { label: '1 kHz', val: '2*pi*1000' },
                  { label: 'ω = 1', val: '1' },
                  { label: 'ω = 2', val: '2' },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    className="mini-chip-btn"
                    onClick={() => update({ source: { ...comp.source!, omegaExpr: preset.val } })}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              {/* Live human formula & RMS / Hz breakdown */}
              <div className="inspector-info-box">
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5, color: 'var(--ink)', fontWeight: 500 }}>
                  {comp.label}(t) = {formatSourceFormula(comp)}
                </div>
                <div style={{ marginTop: 3 }}>
                  {acAmpVal !== null && (
                    <span>
                      Skuteczna RMS: <strong>{formatEngValue(Math.abs(acAmpVal) / Math.SQRT2, srcUnit)}</strong>
                    </span>
                  )}
                  {acAmpVal !== null && acOmegaVal !== null && ' · '}
                  {acOmegaVal !== null && (
                    <span>
                      Częstotliwość f = <strong>{fmtNum(acOmegaVal / (2 * Math.PI), 4)} Hz</strong>
                    </span>
                  )}
                </div>
                <div style={{ marginTop: 3, color: 'var(--ink-faint)', fontSize: 10.5 }}>
                  Masz podaną wartość skuteczną zamiast amplitudy? Dopisz <code>*sqrt(2)</code> albo przełącz na <strong>Wskaz RMS</strong>.
                </div>
              </div>
            </>
          )}

          {comp.source.kind === 'phasor' && (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr', gap: 6 }}>
                <div>
                  <label className="field-label">Wskaz skuteczny RMS [{srcUnit}]</label>
                  <input
                    ref={primaryValueInputRef}
                    className="field-input"
                    placeholder="np. 10, 2+2j, 12∠30°"
                    value={comp.source.phasorExpr}
                    onChange={(e) =>
                      update({ source: { ...comp.source!, phasorExpr: e.target.value } })
                    }
                  />
                </div>
                <div>
                  <label className="field-label">Pulsacja ω [rad/s]</label>
                  <input
                    className="field-input"
                    placeholder="np. 2*pi*50"
                    value={comp.source.omegaExpr}
                    onChange={(e) =>
                      update({ source: { ...comp.source!, omegaExpr: e.target.value } })
                    }
                  />
                </div>
              </div>
              {phasorVal !== null && (
                <div className="field-hint-ok">
                  Moduł skuteczny: <strong>{formatEngValue(cAbs(phasorVal), srcUnit)}</strong>
                  {acOmegaVal !== null && ` · f = ${fmtNum(acOmegaVal / (2 * Math.PI), 4)} Hz`}
                </div>
              )}
            </>
          )}

          {comp.source.kind === 'time_expr' && (
            <div>
              <label className="field-label">Wzór funkcji czasu f(t) dla t ≥ 0</label>
              <input
                ref={primaryValueInputRef}
                className="field-input"
                placeholder="np. 5*exp(-t)*1(t), E*(1(t)-1(t-T))"
                value={comp.source.timeExpr}
                onChange={(e) =>
                  update({ source: { ...comp.source!, timeExpr: e.target.value } })
                }
              />
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 5 }}>
                {[
                  { label: 'Skok 10·1(t)', val: '10*1(t)' },
                  { label: 'Wykładniczy', val: '4*exp(-t)*1(t)' },
                  { label: 'Impuls 0..4s', val: '12*(1(t) - 1(t - 4))' },
                ].map((ex) => (
                  <button
                    key={ex.label}
                    type="button"
                    className="mini-chip-btn"
                    onClick={() => update({ source: { ...comp.source!, timeExpr: ex.val } })}
                  >
                    {ex.label}
                  </button>
                ))}
              </div>
              <div style={{ fontSize: 10.5, color: 'var(--ink-faint)', marginTop: 4 }}>
                Funkcja czasu automatycznie uruchamia analizę stanów nieustalonych (zakładka <strong>Laplace</strong>).
              </div>
            </div>
          )}
        </div>
      )}

      {/* Controlled Source Configuration */}
      {['vcvs', 'vccs', 'ccvs', 'cccs'].includes(comp.kind) && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="inspector-info-box">{DEP_EXPLAIN[comp.kind].formula}</div>

          {!comp.controlRef && (
            <div className="field-hint-err">
              <AlertCircle size={12} style={{ flexShrink: 0 }} />
              <span>Wybierz poniżej <strong>Element sterujący</strong>, inaczej to źródło daje 0!</span>
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
            <div>
              <label className="field-label">{DEP_EXPLAIN[comp.kind].gainLabel}</label>
              <input
                ref={primaryValueInputRef}
                className="field-input"
                value={comp.valueExpr}
                onChange={(e) => update({ valueExpr: e.target.value })}
              />
            </div>
            <div>
              <label className="field-label">Element sterujący</label>
              <select
                className="field-select"
                value={comp.controlRef ?? ''}
                onChange={(e) => update({ controlRef: e.target.value })}
              >
                <option value="">— wybierz element —</option>
                {controllableComponents.map((c) => (
                  <option key={c.id} value={c.label}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="field-label">Zwrot wielkości sterującej na elemencie</label>
            <select
              className="field-select"
              value={comp.controlPolarity ?? 1}
              onChange={(e) => update({ controlPolarity: Number(e.target.value) as 1 | -1 })}
            >
              <option value={1}>Zgodny ze strzałką odniesienia (+1)</option>
              <option value={-1}>Przeciwny do strzałki (−1)</option>
            </select>
          </div>
        </div>
      )}

      {/* Switch SPST / SPDT */}
      {comp.kind === 'switch_spst' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <label className="field-label">Zachowanie klucza</label>
          <select
            className="field-select"
            value={comp.switchMode ?? 'closed'}
            onChange={(e) => update({ switchMode: e.target.value as SwitchSpstMode })}
          >
            <option value="closed">Stały: Zamknięty (przewodzi prąd)</option>
            <option value="open">Stały: Otwarty (przerwa w obwodzie)</option>
            <option value="close_at_t0">Laplace: Zamyka się w t = 0 (przedtem otwarty)</option>
            <option value="open_at_t0">Laplace: Otwiera się w t = 0 (przedtem zamknięty)</option>
          </select>
          <button
            type="button"
            className="text-btn"
            style={{
              border: '1px solid var(--border)',
              justifyContent: 'center',
              color: 'var(--ink)',
            }}
            onClick={() =>
              update({ switchMode: comp.switchMode === 'open' ? 'closed' : 'open' })
            }
          >
            {comp.switchMode === 'open' ? 'Zamknij klucz teraz' : 'Otwórz klucz teraz'}
          </button>
          <div style={{ fontSize: 10.5, color: 'var(--ink-faint)' }}>
            Wskazówka: dwuklik na kluczu na schemacie szybko go przełącza. Tryby z <code>t = 0</code> włączają zakładkę Laplace.
          </div>
        </div>
      )}
      {comp.kind === 'switch_spdt' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          <label className="field-label">Tryb przełącznika 1 ↔ 2</label>
          <select
            className="field-select"
            value={comp.spdtMode ?? '1_to_2_at_t0'}
            onChange={(e) => update({ spdtMode: e.target.value as SwitchSpdtMode })}
          >
            <option value="1_to_2_at_t0">Laplace: Z pozycji 1 na 2 w chwili t = 0</option>
            <option value="2_to_1_at_t0">Laplace: Z pozycji 2 na 1 w chwili t = 0</option>
            <option value="pos1">Stała pozycja 1 (górny styk)</option>
            <option value="pos2">Stała pozycja 2 (dolny styk)</option>
          </select>
          <div style={{ fontSize: 10.5, color: 'var(--ink-faint)' }}>
            Tryby <code>t = 0</code> automatycznie liczą stan ustalony sprzed przełączenia oraz przebieg po przełączeniu.
          </div>
        </div>
      )}

      {/* Initial Condition Override for L / C */}
      {(comp.kind === 'capacitor' || comp.kind === 'inductor') && (
        <div style={{ borderTop: '1px solid var(--border)', paddingTop: 8 }}>
          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 11.5,
              color: 'var(--ink-muted)',
              cursor: 'pointer',
            }}
          >
            <input
              type="checkbox"
              checked={!!comp.useExplicitInitial}
              onChange={(e) => update({ useExplicitInitial: e.target.checked })}
            />
            Wpisz ręcznie warunek początkowy {comp.kind === 'capacitor' ? 'u_C(0⁻) [V]' : 'i_L(0⁻) [A]'}
          </label>
          {comp.useExplicitInitial && (
            <input
              className="field-input"
              style={{ marginTop: 5 }}
              placeholder={comp.kind === 'capacitor' ? 'np. U0 lub 4' : 'np. I0 lub 2'}
              value={comp.initialExpr ?? '0'}
              onChange={(e) => update({ initialExpr: e.target.value })}
            />
          )}
        </div>
      )}

      {/* Mutual Inductance M Coupling Editor */}
      {comp.kind === 'inductor' && otherInductors.length > 0 && (
        <div style={{ borderTop: '1px solid var(--border)', paddingTop: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4, gap: 4 }}>
            <span className="field-label" style={{ marginBottom: 0 }}>Sprzężenie magnetyczne (M)</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              {otherInductors.length > 1 && (
                <select
                  className="field-select"
                  style={{ height: 22, width: 'auto', fontSize: 11, padding: '0 4px' }}
                  value={couplingTargetId}
                  onChange={(e) => setCouplingTargetId(e.target.value)}
                >
                  {otherInductors.map((ind) => (
                    <option key={ind.id} value={ind.id}>
                      {ind.label}
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                className="text-btn"
                style={{ height: 22, padding: '0 6px', fontSize: 11 }}
                onClick={() => store.addCoupling(comp.id, couplingTargetId || otherInductors[0].id, '0.5')}
              >
                <Plus size={12} /> Sprzęż
              </button>
            </div>
          </div>
          {myCouplings.map((cp) => {
            const otherId = cp.l1Id === comp.id ? cp.l2Id : cp.l1Id;
            const otherComp = doc.circuit.components.find((x) => x.id === otherId);
            return (
              <div
                key={cp.id}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 5,
                  padding: 6,
                  background: 'var(--bg-subtle)',
                  borderRadius: 4,
                  marginTop: 4,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 11.5 }}>
                  <span>
                    {comp.label} ↔ {otherComp?.label ?? '?'} (M [H])
                  </span>
                  <button type="button" onClick={() => store.removeCoupling(cp.id)} style={{ color: 'var(--ink-muted)' }}>
                    <X size={12} />
                  </button>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 4 }}>
                  <input
                    className="field-input"
                    value={cp.mExpr}
                    onChange={(e) => store.updateCoupling(cp.id, { mExpr: e.target.value })}
                    title="Indukcyjność wzajemna M [H]"
                  />
                  <select
                    className="field-select"
                    value={cp.dot1}
                    onChange={(e) => store.updateCoupling(cp.id, { dot1: Number(e.target.value) as 0 | 1 })}
                    title="Położenie kropki na pierwszej cewce"
                  >
                    <option value={0}>•1: początek</option>
                    <option value={1}>•1: koniec</option>
                  </select>
                  <select
                    className="field-select"
                    value={cp.dot2}
                    onChange={(e) => store.updateCoupling(cp.id, { dot2: Number(e.target.value) as 0 | 1 })}
                    title="Położenie kropki na drugiej cewce"
                  >
                    <option value={0}>•2: początek</option>
                    <option value={1}>•2: koniec</option>
                  </select>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Live Measured Readings for Selected Component */}
      {br && simResult.ok && (
        <div style={{ borderTop: '1px solid var(--border)', paddingTop: 8 }}>
          <div className="field-label" style={{ marginBottom: 4 }}>Odczyt na żywo z symulacji</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
            <div className="katex-scroll">
              <KatexMath
                tex={
                  simResult.mode === 'dc' || cIsReal(br.voltage, 1e-7)
                    ? `U = ${fmtNum(br.voltage.re, 4)}\\,\\text{V}`
                    : `\\underline{U} = ${fmtComplexRectLatex(br.voltage)}\\,\\text{V} = ${fmtComplexPolarLatex(br.voltage, 'deg')}\\,\\text{V}`
                }
              />
            </div>
            <div className="katex-scroll">
              <KatexMath
                tex={
                  simResult.mode === 'dc' || cIsReal(br.current, 1e-7)
                    ? `I = ${fmtNum(br.current.re, 4)}\\,\\text{A}`
                    : `\\underline{I} = ${fmtComplexRectLatex(br.current)}\\,\\text{A} = ${fmtComplexPolarLatex(br.current, 'deg')}\\,\\text{A}`
                }
              />
            </div>
            {simResult.mode !== 'dc' && (
              <>
                <div className="katex-scroll" style={{ color: 'var(--ink-muted)' }}>
                  <KatexMath tex={`u(t) = ${br.voltageTimeLatex}`} />
                </div>
                <div className="katex-scroll" style={{ color: 'var(--ink-muted)' }}>
                  <KatexMath tex={`i(t) = ${br.currentTimeLatex}`} />
                </div>
              </>
            )}
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--ink-muted)' }}>
              {simResult.mode === 'dc' ? (
                <>Moc P = {fmtNum(br.activePower, 4)} W</>
              ) : (
                <>
                  Moc czynna P = {fmtNum(br.activePower, 4)} W · bierna Q = {fmtNum(br.reactivePower, 4)} var · pozorna |S| = {fmtNum(br.apparentPower, 4)} VA
                </>
              )}
            </div>
            {['resistor', 'inductor', 'capacitor', 'voltage_source', 'current_source'].includes(comp.kind) && (
              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 4 }}>
                <button
                  type="button"
                  className="text-btn"
                  style={{
                    flex: 1,
                    border: '1px solid var(--border)',
                    justifyContent: 'center',
                    color: 'var(--ink)',
                    fontSize: 11,
                  }}
                  onClick={() => {
                    const maxX = doc.circuit.components.reduce((m, c) => Math.max(m, c.x), 200);
                    const isLap = store.laplaceAnimActive && store.laplaceResult?.ok;
                    store.addPlotBlock(maxX + 120, 120, {
                      title: `Przebiegi dla ${comp.label}`,
                      kind: 'time',
                      xMin: 0,
                      xMax: isLap
                        ? 10
                        : simResult.omega > 0
                          ? Number(((4 * Math.PI) / simResult.omega).toPrecision(3))
                          : 6,
                      showDecomposition: isLap,
                      series: isLap
                        ? [
                            { id: 'su', expr: `laplace_U(${comp.label})`, label: `u_${comp.label}(t)`, color: '#1d4ed8' },
                            { id: 'si', expr: `laplace_I(${comp.label})`, label: `i_${comp.label}(t)`, color: '#b91c1c' },
                          ]
                        : [
                            { id: 'su', expr: `u(${comp.label})`, label: `u_${comp.label}(t)`, color: '#1d4ed8' },
                            { id: 'si', expr: `i(${comp.label})`, label: `i_${comp.label}(t)`, color: '#b91c1c' },
                          ],
                    });
                  }}
                >
                  <LineChart size={12} /> Wykres u(t), i(t)
                </button>
                <button
                  type="button"
                  className="text-btn"
                  style={{
                    border: '1px solid var(--border)',
                    justifyContent: 'center',
                    color: 'var(--ink)',
                    fontSize: 11,
                  }}
                  title="Wstaw blok obliczeniowy z napięciem tego elementu na planszę"
                  onClick={() => store.addMathProbe(`U_${comp.label} = U(${comp.label})`)}
                >
                  <Calculator size={12} /> + Wzór U({comp.label})
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
