import React from 'react';
import { RotateCw, FlipHorizontal2, Trash2, Plus, X, LineChart } from 'lucide-react';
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
} from '../../engine/complex';

interface ComponentPropsViewProps {
  comp: CircuitComponent;
  store: WorkspaceStore;
}

const KIND_NAMES: Record<CircuitComponent['kind'], string> = {
  resistor: 'Rezystor',
  inductor: 'Cewka',
  capacitor: 'Kondensator',
  voltage_source: 'Źródło napięciowe',
  current_source: 'Źródło prądowe',
  vcvs: 'Źródło nap. ster. napięciem (VCVS)',
  vccs: 'Źródło prąd. ster. napięciem (VCCS)',
  ccvs: 'Źródło nap. ster. prądem (CCVS)',
  cccs: 'Źródło prąd. ster. prądem (CCCS)',
  switch_spst: 'Klucz SPST',
  switch_spdt: 'Przełącznik SPDT 1→2',
  ground: 'Masa GND',
  terminal: 'Zacisk pomiarowy',
  voltmeter: 'Woltomierz idealny',
  ammeter: 'Amperomierz idealny',
};

export const ComponentPropsView: React.FC<ComponentPropsViewProps> = ({ comp, store }) => {
  const { simResult, doc } = store;
  const br = simResult.branches[comp.id];

  const update = (patch: Partial<CircuitComponent>) => store.updateComponent(comp.id, patch);

  const otherInductors = doc.circuit.components.filter(
    (x) => x.kind === 'inductor' && x.id !== comp.id
  );
  const myCouplings = doc.circuit.couplings.filter(
    (cp) => cp.l1Id === comp.id || cp.l2Id === comp.id
  );

  const controllableComponents = doc.circuit.components.filter((x) =>
    ['resistor', 'inductor', 'capacitor', 'ammeter', 'switch_spst'].includes(x.kind)
  );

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
                title="Obróć 90° (Q / Tab)"
                onClick={store.rotateSelectedOrPlacement}
              >
                <RotateCw size={13} />
              </button>
              <button
                type="button"
                className="tool-btn"
                style={{ width: 26, height: 26 }}
                title="Odwróć polaryzację 180° (F)"
                onClick={store.flipSelectedComponent}
              >
                <FlipHorizontal2 size={13} />
              </button>
            </>
          )}
          <button
            type="button"
            className="tool-btn"
            style={{ width: 26, height: 26, color: 'var(--danger)' }}
            title="Usuń (Delete)"
            onClick={store.deleteSelection}
          >
            <Trash2 size={13} />
          </button>
        </div>
      </div>

      {/* Label + Value */}
      {comp.kind !== 'ground' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.4fr', gap: 8 }}>
          <div>
            <label className="field-label">Oznaczenie</label>
            <input
              className="field-input"
              value={comp.label}
              onChange={(e) => update({ label: e.target.value })}
            />
          </div>
          {['resistor', 'inductor', 'capacitor'].includes(comp.kind) && (
            <div>
              <label className="field-label">
                Wartość [{comp.kind === 'resistor' ? 'Ω' : comp.kind === 'inductor' ? 'H' : 'F'}]
              </label>
              <input
                className="field-input"
                placeholder="np. 100, 10u, 2*R, 1/3"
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
                <option value="node">Węzeł nazwany</option>
              </select>
            </div>
          )}
        </div>
      )}

      {/* Independent Source Configuration */}
      {(comp.kind === 'voltage_source' || comp.kind === 'current_source') && comp.source && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div>
            <label className="field-label">Typ wymuszenia</label>
            <select
              className="field-select"
              value={comp.source.kind}
              onChange={(e) =>
                update({ source: { ...comp.source!, kind: e.target.value as SourceKind } })
              }
            >
              <option value="dc">Stałe DC</option>
              <option value="ac_sin">Sinusoidalne Um·sin(ωt + φ)</option>
              <option value="ac_cos">Kosinusoidalne Um·cos(ωt + φ)</option>
              <option value="phasor">Wskaz RMS (a + jb)</option>
              <option value="time_expr">Funkcja czasu f(t) (Laplace)</option>
            </select>
          </div>

          {comp.source.kind === 'dc' && (
            <div>
              <label className="field-label">
                Wartość stała [{comp.kind === 'voltage_source' ? 'V' : 'A'}]
              </label>
              <input
                className="field-input"
                value={comp.source.dcExpr}
                onChange={(e) => update({ source: { ...comp.source!, dcExpr: e.target.value } })}
              />
            </div>
          )}

          {(comp.source.kind === 'ac_sin' || comp.source.kind === 'ac_cos') && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
              <div>
                <label className="field-label">Amplituda Um</label>
                <input
                  className="field-input"
                  value={comp.source.amplitudeExpr}
                  onChange={(e) =>
                    update({ source: { ...comp.source!, amplitudeExpr: e.target.value } })
                  }
                />
              </div>
              <div>
                <label className="field-label">Pulsacja ω</label>
                <input
                  className="field-input"
                  value={comp.source.omegaExpr}
                  onChange={(e) =>
                    update({ source: { ...comp.source!, omegaExpr: e.target.value } })
                  }
                />
              </div>
              <div>
                <label className="field-label">Faza φ [rad/°]</label>
                <input
                  className="field-input"
                  value={comp.source.phaseExpr}
                  onChange={(e) =>
                    update({ source: { ...comp.source!, phaseExpr: e.target.value } })
                  }
                />
              </div>
            </div>
          )}

          {comp.source.kind === 'phasor' && (
            <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr', gap: 6 }}>
              <div>
                <label className="field-label">Wartość skuteczna (np. 2+2j)</label>
                <input
                  className="field-input"
                  value={comp.source.phasorExpr}
                  onChange={(e) =>
                    update({ source: { ...comp.source!, phasorExpr: e.target.value } })
                  }
                />
              </div>
              <div>
                <label className="field-label">Pulsacja ω</label>
                <input
                  className="field-input"
                  value={comp.source.omegaExpr}
                  onChange={(e) =>
                    update({ source: { ...comp.source!, omegaExpr: e.target.value } })
                  }
                />
              </div>
            </div>
          )}

          {comp.source.kind === 'time_expr' && (
            <div>
              <label className="field-label">Wyrażenie f(t) dla t ≥ 0</label>
              <input
                className="field-input"
                placeholder="np. 5*exp(-t)*1(t), E*(1(t)-1(t-T))"
                value={comp.source.timeExpr}
                onChange={(e) =>
                  update({ source: { ...comp.source!, timeExpr: e.target.value } })
                }
              />
            </div>
          )}
        </div>
      )}

      {/* Controlled Source Configuration */}
      {['vcvs', 'vccs', 'ccvs', 'cccs'].includes(comp.kind) && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
            <div>
              <label className="field-label">Wzmocnienie (α/β/γ/ρ)</label>
              <input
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
                <option value="">— wybierz —</option>
                {controllableComponents.map((c) => (
                  <option key={c.id} value={c.label}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="field-label">Zwrot wielkości sterującej</label>
            <select
              className="field-select"
              value={comp.controlPolarity ?? 1}
              onChange={(e) => update({ controlPolarity: Number(e.target.value) as 1 | -1 })}
            >
              <option value={1}>Zgodny (+1: pin 0 → pin 1)</option>
              <option value={-1}>Przeciwny (-1: pin 1 → pin 0)</option>
            </select>
          </div>
        </div>
      )}

      {/* Switch SPST / SPDT */}
      {comp.kind === 'switch_spst' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <label className="field-label">Stan klucza</label>
          <select
            className="field-select"
            value={comp.switchMode ?? 'closed'}
            onChange={(e) => update({ switchMode: e.target.value as SwitchSpstMode })}
          >
            <option value="closed">Zamknięty (zwarcie)</option>
            <option value="open">Otwarty (rozwarcie)</option>
            <option value="open_at_t0">Rozwarcie w chwili t = 0 (t&lt;0 zamknięty)</option>
            <option value="close_at_t0">Zwarcie w chwili t = 0 (t&lt;0 otwarty)</option>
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
        </div>
      )}
      {comp.kind === 'switch_spdt' && (
        <div>
          <label className="field-label">Tryb przełącznika 1 ↔ 2</label>
          <select
            className="field-select"
            value={comp.spdtMode ?? '1_to_2_at_t0'}
            onChange={(e) => update({ spdtMode: e.target.value as SwitchSpdtMode })}
          >
            <option value="1_to_2_at_t0">Pozycja 1 → 2 w chwili t = 0</option>
            <option value="2_to_1_at_t0">Pozycja 2 → 1 w chwili t = 0</option>
            <option value="pos1">Stała pozycja 1</option>
            <option value="pos2">Stała pozycja 2</option>
          </select>
        </div>
      )}

      {/* Initial Condition Override for L / C */}
      {(comp.kind === 'capacitor' || comp.kind === 'inductor') && (
        <div style={{ borderTop: '1px solid var(--border)', paddingTop: 8 }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5, color: 'var(--ink-muted)', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={!!comp.useExplicitInitial}
              onChange={(e) => update({ useExplicitInitial: e.target.checked })}
            />
            Jawny warunek początkowy {comp.kind === 'capacitor' ? 'u_C(0⁻)' : 'i_L(0⁻)'}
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
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
            <span className="field-label" style={{ marginBottom: 0 }}>Sprzężenie magnetyczne (M)</span>
            <button
              type="button"
              className="text-btn"
              style={{ height: 22, padding: '0 6px', fontSize: 11 }}
              onClick={() => store.addCoupling(comp.id, otherInductors[0].id, '0.5')}
            >
              <Plus size={12} /> Sprzęż
            </button>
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
                    {comp.label} ↔ {otherComp?.label ?? '?'}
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
                    title="Kropka na pierwszej cewce"
                  >
                    <option value={0}>•1: pin 0</option>
                    <option value={1}>•1: pin 1</option>
                  </select>
                  <select
                    className="field-select"
                    value={cp.dot2}
                    onChange={(e) => store.updateCoupling(cp.id, { dot2: Number(e.target.value) as 0 | 1 })}
                    title="Kropka na drugiej cewce"
                  >
                    <option value={0}>•2: pin 0</option>
                    <option value={1}>•2: pin 1</option>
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
          <div className="field-label" style={{ marginBottom: 4 }}>Odczyt na żywo</div>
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
              P = {fmtNum(br.activePower, 4)} W · Q = {fmtNum(br.reactivePower, 4)} var · |S| = {fmtNum(br.apparentPower, 4)} VA
            </div>
            {['resistor', 'inductor', 'capacitor', 'voltage_source', 'current_source'].includes(comp.kind) && (
              <button
                type="button"
                className="text-btn"
                style={{
                  marginTop: 4,
                  border: '1px solid var(--border)',
                  justifyContent: 'center',
                  color: 'var(--ink)',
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
                <LineChart size={13} /> Pokaż wykres u(t), i(t) dla {comp.label}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
