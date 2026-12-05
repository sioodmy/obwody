import React, { useState, useEffect } from 'react';
import { LineChart, Plus, AlertCircle, AlertTriangle, Info, CheckCircle2, Circle, Calculator, Zap } from 'lucide-react';
import type { WorkspaceStore } from '../../store/useWorkspaceStore';
import { KatexMath } from '../common/KatexMath';
import {
  fmtComplexRectLatex,
  fmtComplexPolarLatex,
  fmtNum,
  cIsReal,
  cIsZero,
} from '../../engine/complex';
import { evalSimpleExprToReal } from '../../engine/math/evaluator';
import type { CircuitDiagnosticItem } from '../../engine/circuit/diagnostics';

interface AnalysisPanelProps {
  store: WorkspaceStore;
}

const DiagnosticCard: React.FC<{ item: CircuitDiagnosticItem; store: WorkspaceStore }> = ({
  item,
  store,
}) => {
  const Icon =
    item.severity === 'error'
      ? AlertCircle
      : item.severity === 'warning'
        ? AlertTriangle
        : Info;
  const cls =
    item.severity === 'error'
      ? 'diag-card diag-error'
      : item.severity === 'warning'
        ? 'diag-card diag-warn'
        : 'diag-card diag-info';

  return (
    <div className={cls}>
      <Icon size={14} style={{ flexShrink: 0, marginTop: 1 }} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontWeight: 600, fontSize: 12 }}>{item.title}</div>
        <div style={{ fontSize: 11.5, opacity: 0.92, marginTop: 2, lineHeight: 1.45 }}>
          {item.detail}
        </div>
        {item.action && (
          <button
            type="button"
            className="text-btn active"
            style={{ height: 24, fontSize: 11, marginTop: 6, padding: '0 8px' }}
            onClick={() => store.executeDiagnosticAction(item.action!)}
          >
            {item.action.label}
          </button>
        )}
      </div>
    </div>
  );
};

export const AnalysisPanel: React.FC<AnalysisPanelProps> = ({ store }) => {
  const { analysisTab, simResult, twoPortResult, methodsResult, laplaceResult, doc, diagnostics } = store;
  const [methodSubTab, setMethodSubTab] = useState<'mnw' | 'mpo' | 'super'>('mnw');
  const [selectedLaplaceKey, setSelectedLaplaceKey] = useState<string>('');

  // Keep selectedLaplaceKey valid when circuit changes
  useEffect(() => {
    if (laplaceResult?.ok && laplaceResult.availableKeys.length > 0) {
      if (!selectedLaplaceKey || !laplaceResult.signals[selectedLaplaceKey]) {
        setSelectedLaplaceKey(laplaceResult.availableKeys[0].key);
      }
    }
  }, [laplaceResult, selectedLaplaceKey]);

  const spawnCanvasX = () => {
    const maxX = doc.circuit.components.reduce((m, c) => Math.max(m, c.x), 200);
    return maxX + 120;
  };

  /* ==========================================================================
   * TAB 1: SYMULACJA (DC / AC / Multi-Frequency)
   * ======================================================================== */
  if (analysisTab === 'sim') {
    const branches = Object.values(simResult.branches);
    const defaultOmegaVal = evalSimpleExprToReal(doc.circuit.defaultOmegaExpr, store.mathRealEnv);

    return (
      <div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'end', marginBottom: 6 }}>
          <div style={{ flex: 1 }}>
            <label className="field-label" title="Domyślna pulsacja ω = 2πf dla analizy AC i dwójnika">
              Domyślna pulsacja ω [rad/s]
            </label>
            <input
              className="field-input"
              value={doc.circuit.defaultOmegaExpr}
              onChange={(e) => store.updateCircuitSettings({ defaultOmegaExpr: e.target.value })}
            />
          </div>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--ink-muted)', paddingBottom: 5 }}>
            {simResult.mode === 'dc'
              ? 'DC (prąd stały)'
              : simResult.mode === 'multi_freq'
                ? `AC (${simResult.frequencies.length} częst.)`
                : `AC · f = ${fmtNum(simResult.omega / (2 * Math.PI), 3)} Hz`}
          </div>
        </div>
        {defaultOmegaVal !== null && defaultOmegaVal > 0 && simResult.mode === 'dc' && (
          <div style={{ fontSize: 10.5, color: 'var(--ink-faint)', marginBottom: 8 }}>
            Domyślne ω = {fmtNum(defaultOmegaVal, 3)} rad/s (f = {fmtNum(defaultOmegaVal / (2 * Math.PI), 3)} Hz)
          </div>
        )}

        {/* Friendly Circuit Doctor diagnostics */}
        {diagnostics.items.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 10 }}>
            {diagnostics.items.map((item) => (
              <DiagnosticCard key={item.id} item={item} store={store} />
            ))}
          </div>
        )}

        {doc.circuit.components.length === 0 ? (
          <div className="inspector-info-box" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div>
              <strong>Plansza jest pusta.</strong> Postaw elementy z górnego paska albo zacznij od gotowego prostego obwodu:
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="text-btn active"
                onClick={() => store.addStarterCircuit('dc')}
              >
                <Zap size={12} /> Prosty obwód DC
              </button>
              <button
                type="button"
                className="text-btn"
                style={{ border: '1px solid var(--border)' }}
                onClick={() => store.addStarterCircuit('ac')}
              >
                Obwód AC (RLC)
              </button>
            </div>
          </div>
        ) : !simResult.ok ? null : (
          <>
            <div style={{ fontSize: 11, color: 'var(--ink-muted)', marginBottom: 8 }}>
              Wskazówka: najedź myszką na dowolny element lub przewód na schemacie, by zobaczyć pomiar na żywo. Kliknij wiersz poniżej, aby zaznaczyć element.
            </div>

            {/* Quick plot insertion buttons */}
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 10 }}>
              <button
                type="button"
                className="text-btn"
                style={{ border: '1px solid var(--border)', fontSize: 11 }}
                onClick={() => {
                  const target = branches.find((b) => ['resistor', 'capacitor', 'inductor'].includes(b.kind));
                  store.addPlotBlock(spawnCanvasX(), 100, {
                    title: target ? `Przebieg u(${target.label})` : 'Przebieg czasowy',
                    kind: 'time',
                    xMin: 0,
                    xMax: simResult.omega > 0 ? Number(((4 * Math.PI) / simResult.omega).toPrecision(3)) : 10,
                    series: target
                      ? [
                          { id: 's1', expr: `u(${target.label})`, label: `u_${target.label}`, color: '#1d4ed8' },
                          { id: 's2', expr: `i(${target.label})`, label: `i_${target.label}`, color: '#b91c1c' },
                        ]
                      : [],
                  });
                }}
              >
                <LineChart size={12} /> + Wykres u(t)/i(t)
              </button>
              {simResult.mode !== 'dc' && (
                <>
                  <button
                    type="button"
                    className="text-btn"
                    style={{ border: '1px solid var(--border)', fontSize: 11 }}
                    onClick={() => {
                      const passives = branches.filter((b) => ['resistor', 'capacitor', 'inductor'].includes(b.kind)).slice(0, 4);
                      const colors = ['#1d4ed8', '#0f766e', '#b45309', '#b91c1c'];
                      store.addPlotBlock(spawnCanvasX(), 340, {
                        title: 'Wykres wskazowy',
                        kind: 'phasor',
                        xMin: -10,
                        xMax: 10,
                        series: passives.map((b, i) => ({
                          id: `ph_${i}`,
                          expr: `U(${b.label})`,
                          label: `U_${b.label}`,
                          color: colors[i % colors.length],
                        })),
                      });
                    }}
                  >
                    + Wskazowy
                  </button>
                  <button
                    type="button"
                    className="text-btn"
                    style={{ border: '1px solid var(--border)', fontSize: 11 }}
                    onClick={() => {
                      const target = branches.find((b) => ['capacitor', 'inductor', 'resistor'].includes(b.kind));
                      store.addPlotBlock(spawnCanvasX(), 120, {
                        title: target ? `Charakterystyka |U(${target.label})(jω)|` : 'Charakterystyka |H(jω)|',
                        kind: 'bode',
                        xMin: Math.max(0.1, simResult.omega * 0.1),
                        xMax: Math.max(10, simResult.omega * 5),
                        logX: false,
                        series: target ? [{ id: 'b1', expr: `U(${target.label})`, label: `|U_${target.label}|`, color: '#1d4ed8' }] : [],
                      });
                    }}
                  >
                    + Bode / Rezonans
                  </button>
                </>
              )}
            </div>

            <div className="section-heading">Potencjały węzłów (względem masy 0 V)</div>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Węzeł</th>
                  <th>Potencjał</th>
                </tr>
              </thead>
              <tbody>
                {simResult.nodes.map((n) => (
                  <tr key={n.nodeId}>
                    <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 500 }}>
                      {n.name}
                      {n.isGround ? ' (GND)' : ''}
                    </td>
                    <td className="katex-scroll">
                      <KatexMath
                        tex={
                          simResult.mode === 'dc' || cIsReal(n.potential, 1e-7)
                            ? `${fmtNum(n.potential.re, 4)}\\,\\text{V}`
                            : `${fmtComplexRectLatex(n.potential)}\\,\\text{V}\\;\\left(${fmtComplexPolarLatex(n.potential, 'deg')}\\right)`
                        }
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="section-heading">Gałęzie (napięcia, prądy i moc)</div>
            <table className="data-table">
              <thead>
                <tr>
                  <th>El.</th>
                  <th>U / I</th>
                  <th>P [W]</th>
                </tr>
              </thead>
              <tbody>
                {branches.map((br) => (
                  <tr
                    key={br.componentId}
                    style={{ cursor: 'pointer' }}
                    title={`Kliknij, aby edytować ${br.label}`}
                    onClick={() => store.setSelection({ type: 'component', id: br.componentId })}
                  >
                    <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 500 }}>{br.label}</td>
                    <td>
                      <div className="katex-scroll">
                        <KatexMath
                          tex={
                            simResult.mode === 'dc'
                              ? `U=${fmtNum(br.voltage.re, 4)}\\text{V}`
                              : `\\underline{U}=${fmtComplexRectLatex(br.voltage)}\\text{V}`
                          }
                        />
                      </div>
                      <div className="katex-scroll" style={{ color: 'var(--ink-muted)' }}>
                        <KatexMath
                          tex={
                            simResult.mode === 'dc'
                              ? `I=${fmtNum(br.current.re, 4)}\\text{A}`
                              : `\\underline{I}=${fmtComplexRectLatex(br.current)}\\text{A}`
                          }
                        />
                      </div>
                      {simResult.mode !== 'dc' && (
                        <div className="katex-scroll" style={{ fontSize: 10.5, color: 'var(--ink-faint)' }}>
                          <KatexMath tex={`u(t) = ${br.voltageTimeLatex}`} />
                        </div>
                      )}
                    </td>
                    <td style={{ fontFamily: 'var(--font-mono)' }}>{fmtNum(br.activePower, 3)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="section-heading">Łączna moc odbiorników</div>
            <div style={{ fontSize: 12, display: 'flex', flexDirection: 'column', gap: 3 }}>
              {simResult.mode === 'dc' ? (
                <KatexMath tex={`P = ${fmtNum(simResult.totalActivePower, 4)}\\,\\text{W}`} />
              ) : (
                <>
                  <KatexMath
                    tex={`P = ${fmtNum(simResult.totalActivePower, 4)}\\,\\text{W},\\quad Q = ${fmtNum(simResult.totalReactivePower, 4)}\\,\\text{var}`}
                  />
                  <KatexMath
                    tex={`|S| = ${fmtNum(simResult.totalApparentPower, 4)}\\,\\text{VA},\\quad \\cos\\varphi = ${fmtNum(simResult.powerFactor, 4)}`}
                  />
                  <div style={{ fontSize: 10.5, color: 'var(--ink-faint)' }}>
                    P = moc czynna · Q = moc bierna · |S| = moc pozorna · cos φ = współczynnik mocy
                  </div>
                </>
              )}
            </div>
          </>
        )}
      </div>
    );
  }

  /* ==========================================================================
   * TAB 2: DWÓJNIK A–B (Thevenin, Norton, Symbolic Z_AB, Max Power Matching)
   * ======================================================================== */
  if (analysisTab === 'twoport') {
    if (!twoPortResult.ok) {
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="inspector-info-box">
            <strong>Do czego służy zakładka Dwójnik A–B?</strong>
            <div style={{ marginTop: 4 }}>
              Automatycznie liczy <strong>rezystancję / impedancję zastępczą</strong> (również symbolicznie krok po kroku), <strong>równoważnik Thevenina (E_g, Z_g)</strong>, <strong>Nortona (I_g)</strong> oraz <strong>maksymalną moc P_max</strong> widziane z zacisków A i B.
            </div>
          </div>

          <div className="checklist-box">
            <div className="checklist-row">
              {diagnostics.hasTerminalA ? (
                <CheckCircle2 size={14} style={{ color: 'var(--teal)' }} />
              ) : (
                <Circle size={14} style={{ color: 'var(--ink-faint)' }} />
              )}
              <span>Zacisk pomiarowy <strong>A</strong> podłączony do obwodu</span>
            </div>
            <div className="checklist-row">
              {diagnostics.hasTerminalB ? (
                <CheckCircle2 size={14} style={{ color: 'var(--teal)' }} />
              ) : (
                <Circle size={14} style={{ color: 'var(--ink-faint)' }} />
              )}
              <span>Zacisk pomiarowy <strong>B</strong> w innym węźle obwodu</span>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="text-btn active"
              onClick={() => store.setTool('terminal')}
            >
              Wybierz narzędzie Zacisk A / B (klawisz A)
            </button>
            {doc.circuit.components.length === 0 && (
              <button
                type="button"
                className="text-btn"
                style={{ border: '1px solid var(--border)' }}
                onClick={() => store.addStarterCircuit('twoport')}
              >
                Wstaw gotowy przykład A–B
              </button>
            )}
          </div>
          {diagnostics.hasTerminalA && diagnostics.hasTerminalB && twoPortResult.error && (
            <div style={{ color: 'var(--danger)', fontSize: 11.5 }}>{twoPortResult.error}</div>
          )}
        </div>
      );
    }

    const isDC = twoPortResult.omega === 0 && cIsReal(twoPortResult.zg, 1e-7);

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="section-heading">
          Dwójnik na zaciskach {twoPortResult.terminalA}–{twoPortResult.terminalB}
          {twoPortResult.omega > 0 ? ` (ω = ${fmtNum(twoPortResult.omega, 4)} rad/s)` : ''}
        </div>

        <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
          Wyniki widziane od strony zacisków <strong>{twoPortResult.terminalA}</strong> i <strong>{twoPortResult.terminalB}</strong>:
        </div>

        {twoPortResult.symbolicRLatex && (
          <div className="katex-scroll" style={{ padding: '6px 8px', background: 'var(--bg-subtle)', borderRadius: 4 }}>
            <div style={{ fontSize: 10.5, color: 'var(--ink-muted)', marginBottom: 2 }}>Wzór symboliczny:</div>
            <KatexMath tex={`R_{AB} = ${twoPortResult.symbolicRLatex}`} />
          </div>
        )}

        {twoPortResult.symbolicZjwLatex && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5, padding: '6px 8px', background: 'var(--bg-subtle)', borderRadius: 4 }}>
            <div style={{ fontSize: 10.5, color: 'var(--ink-muted)' }}>Impedancja i admitancja symbolicznie:</div>
            <div className="katex-scroll">
              <KatexMath tex={`Z_{AB}(s) = ${twoPortResult.symbolicZsLatex}`} />
            </div>
            <div className="katex-scroll">
              <KatexMath tex={`Z_{AB}(j\\omega) = ${twoPortResult.symbolicZjwLatex}`} />
            </div>
            <div className="katex-scroll">
              <KatexMath tex={`Y_{AB}(j\\omega) = ${twoPortResult.symbolicYjwLatex}`} />
            </div>
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
            {isDC ? 'Rezystancja i konduktancja zastępcza:' : 'Impedancja i admitancja zastępcza:'}
          </div>
          <div className="katex-scroll">
            <KatexMath
              tex={
                isDC
                  ? `R_g = ${fmtNum(twoPortResult.zg.re, 5)}\\,\\Omega,\\quad G_g = ${fmtNum(twoPortResult.yg.re, 5)}\\,\\text{S}`
                  : `\\underline{Z}_g = ${fmtComplexRectLatex(twoPortResult.zg, true)}\\,\\Omega = ${fmtComplexPolarLatex(twoPortResult.zg, 'deg')}\\,\\Omega`
              }
            />
          </div>
          {!isDC && (
            <div className="katex-scroll">
              <KatexMath tex={`\\underline{Y}_g = ${fmtComplexRectLatex(twoPortResult.yg, true)}\\,\\text{S}`} />
            </div>
          )}
        </div>

        {!cIsZero(twoPortResult.eg, 1e-10) && (
          <>
            <div className="section-heading">Twierdzenie Thevenina i Nortona</div>
            <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
              E_g = napięcie między rozwartymi zaciskami A–B · I_g = prąd przy ich zwarciu:
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              <div className="katex-scroll">
                <KatexMath
                  tex={
                    isDC
                      ? `E_g = ${fmtNum(twoPortResult.eg.re, 5)}\\,\\text{V}`
                      : `\\underline{E}_g = ${fmtComplexRectLatex(twoPortResult.eg, true)}\\,\\text{V} = ${fmtComplexPolarLatex(twoPortResult.eg, 'deg')}\\,\\text{V}`
                  }
                />
              </div>
              {!isDC && (
                <div className="katex-scroll" style={{ color: 'var(--ink-muted)' }}>
                  <KatexMath tex={`e_g(t) = ${twoPortResult.egTimeLatex}`} />
                </div>
              )}
              <div className="katex-scroll">
                <KatexMath
                  tex={
                    isDC
                      ? `I_g = ${fmtNum(twoPortResult.ig.re, 5)}\\,\\text{A}`
                      : `\\underline{I}_g = ${fmtComplexRectLatex(twoPortResult.ig, true)}\\,\\text{A} = ${fmtComplexPolarLatex(twoPortResult.ig, 'deg')}\\,\\text{A}`
                  }
                />
              </div>
            </div>
          </>
        )}

        {twoPortResult.matching && (
          <>
            <div className="section-heading">Dopasowanie na maksymalną moc czynną</div>
            <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
              Aby odbiornik odebrał największą moc, jego impedancja musi być sprzężeniem Z_g*:
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              <div className="katex-scroll">
                <KatexMath
                  tex={`\\underline{Z}_0 = \\underline{Z}_g^* = ${fmtComplexRectLatex(twoPortResult.matching.z0, true)}\\,\\Omega`}
                />
              </div>
              <div className="katex-scroll" style={{ fontWeight: 500, color: 'var(--accent)' }}>
                <KatexMath
                  tex={`P_{\\text{dys}} = \\frac{|\\underline{E}_g|^2}{4\\operatorname{Re}(\\underline{Z}_g)} = ${fmtNum(twoPortResult.matching.pMax, 5)}\\,\\text{W}`}
                />
              </div>
              <div className="katex-scroll" style={{ fontSize: 12 }}>
                <KatexMath tex={`\\text{Szeregowo: } ${twoPortResult.matching.series.latex}`} />
              </div>
              <div className="katex-scroll" style={{ fontSize: 12 }}>
                <KatexMath tex={`\\text{Równolegle: } ${twoPortResult.matching.parallel.latex}`} />
              </div>
            </div>
          </>
        )}

        {twoPortResult.reductionSteps.length > 0 && (
          <>
            <div className="section-heading">Redukcja krok po kroku</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5 }}>
              {twoPortResult.reductionSteps.map((step, idx) => (
                <div key={idx} className="katex-scroll">
                  <KatexMath tex={`${idx + 1}.\\; ${step}`} />
                </div>
              ))}
            </div>
          </>
        )}

        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', paddingTop: 4, borderTop: '1px solid var(--border)' }}>
          <button
            type="button"
            className="text-btn"
            style={{ border: '1px solid var(--border)', fontSize: 11 }}
            onClick={() => store.addMathProbe(isDC ? 'R_AB' : 'Z_g')}
          >
            <Calculator size={12} /> + Wstaw {isDC ? 'R_AB' : 'Z_g'} na planszę
          </button>
          {!cIsZero(twoPortResult.eg, 1e-10) && (
            <button
              type="button"
              className="text-btn"
              style={{ border: '1px solid var(--border)', fontSize: 11 }}
              onClick={() => store.addMathProbe('E_g')}
            >
              <Calculator size={12} /> + Wstaw E_g
            </button>
          )}
        </div>
      </div>
    );
  }

  /* ==========================================================================
   * TAB 3: METODY (MNW / MPO / SUPERPOZYCJA)
   * ======================================================================== */
  if (analysisTab === 'methods') {
    if (!methodsResult || !methodsResult.ok) {
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="inspector-info-box">
            <strong>Gotowe równania do przepisania na kolokwium i laboratoria!</strong>
            <div style={{ marginTop: 4 }}>
              Zbuduj zamknięty obwód ze źródłem i masą (GND), a program sam wygeneruje układ równań dla <strong>MNW</strong> (węzłowa), <strong>MPO</strong> (oczkowa) oraz <strong>Superpozycji</strong>.
            </div>
          </div>
          {diagnostics.items.map((item) => (
            <DiagnosticCard key={item.id} item={item} store={store} />
          ))}
          {doc.circuit.components.length === 0 && (
            <button
              type="button"
              className="text-btn active"
              style={{ alignSelf: 'flex-start' }}
              onClick={() => store.addStarterCircuit('dc')}
            >
              <Zap size={12} /> Wstaw prosty obwód DC do nauki
            </button>
          )}
        </div>
      );
    }

    return (
      <div>
        <div style={{ display: 'flex', gap: 4, marginBottom: 10, borderBottom: '1px solid var(--border)', paddingBottom: 6 }}>
          {(
            [
              ['mnw', 'MNW (węzłowa)'],
              ['mpo', 'MPO (oczkowa)'],
              ['super', 'Superpozycja'],
            ] as const
          ).map(([id, lbl]) => (
            <button
              key={id}
              type="button"
              className={`text-btn ${methodSubTab === id ? 'active' : ''}`}
              style={{ fontSize: 11.5 }}
              onClick={() => {
                setMethodSubTab(id);
                store.setHighlightedMeshId(null);
              }}
            >
              {lbl}
            </button>
          ))}
        </div>

        {methodSubTab === 'mnw' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="inspector-info-box">
              <strong>Metoda Napięć Węzłowych (MNW):</strong> układa bilans prądów (I prawo Kirchhoffa) dla każdego węzła poza masą <strong>{methodsResult.mnw.refNode} (0 V)</strong>.
            </div>
            <div className="section-heading">Równania węzłowe (MNW)</div>
            {methodsResult.mnw.equationsLatex.map((eq, i) => (
              <div key={i} className="katex-scroll">
                <KatexMath tex={eq} />
              </div>
            ))}
            {methodsResult.mnw.matrixLatex && (
              <>
                <div className="section-heading">Postać macierzowa Y · V = I</div>
                <div className="katex-scroll">
                  <KatexMath tex={methodsResult.mnw.matrixLatex} />
                </div>
              </>
            )}
            <div className="section-heading">Wyznaczone potencjały węzłów</div>
            {methodsResult.mnw.solutionsLatex.map((sol, i) => (
              <div key={i} className="katex-scroll">
                <KatexMath tex={sol} />
              </div>
            ))}
          </div>
        )}

        {methodSubTab === 'mpo' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="inspector-info-box">
              <strong>Metoda Prądów Oczkowych (MPO):</strong> układa równania napięć (II prawo Kirchhoffa) dla zamkniętych pętli. <strong>Najedź na wiersz oczka</strong>, aby podświetlić je na schemacie!
            </div>
            {methodsResult.mpo.notes.map((n, i) => (
              <div
                key={i}
                style={{
                  fontSize: 11.5,
                  color: 'var(--teal)',
                  background: 'var(--bg-subtle)',
                  padding: '6px 8px',
                  borderRadius: 4,
                }}
              >
                {n}
              </div>
            ))}
            <div className="section-heading">Oczka niezależne ({methodsResult.mpo.meshes.length})</div>
            {methodsResult.mpo.meshes.map((m) => (
              <div
                key={m.id}
                onMouseEnter={() => store.setHighlightedMeshId(m.id)}
                onMouseLeave={() => store.setHighlightedMeshId(null)}
                style={{
                  padding: '5px 8px',
                  borderRadius: 4,
                  background: store.highlightedMeshId === m.id ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <KatexMath tex={`${m.name} = ${m.currentLatex}`} />
                <span style={{ fontSize: 10, color: 'var(--ink-faint)' }}>najedź</span>
              </div>
            ))}

            <div className="section-heading">Układ równań oczkowych</div>
            {methodsResult.mpo.equationsLatex.map((eq, i) => (
              <div key={i} className="katex-scroll">
                <KatexMath tex={eq} />
              </div>
            ))}

            <div className="section-heading">Prądy gałęziowe z prądów oczkowych</div>
            {methodsResult.mpo.branchMappingLatex.map((bm, i) => (
              <div key={i} className="katex-scroll">
                <KatexMath tex={bm} />
              </div>
            ))}
          </div>
        )}

        {methodSubTab === 'super' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="inspector-info-box">
              <strong>Metoda Superpozycji:</strong> liczy osobno wpływ każdego źródła (pozostałe źródła napięcia są zwarte, a prądu rozwarte), a potem sumuje składowe.
            </div>
            {methodsResult.superposition.sources.map((src) => (
              <div key={src.sourceId}>
                <div className="section-heading">
                  Gdy działa tylko źródło {src.sourceLabel}
                  {src.omega > 0 ? ` (ω = ${fmtNum(src.omega, 3)})` : ' (DC)'}
                </div>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Gałąź</th>
                      <th>I składowy</th>
                      <th>U składowe</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(src.branchCurrents).map(([cid, info]) => (
                      <tr key={cid}>
                        <td style={{ fontFamily: 'var(--font-mono)' }}>{info.label}</td>
                        <td><KatexMath tex={info.latex} /></td>
                        <td><KatexMath tex={src.branchVoltages[cid]?.latex ?? '0'} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}

            <div className="section-heading">Suma końcowa (wszystkie źródła razem)</div>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Gałąź</th>
                  <th>I całkowity</th>
                  <th>U całkowite</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(methodsResult.superposition.totals).map(([cid, t]) => (
                  <tr key={cid}>
                    <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 500 }}>{t.label}</td>
                    <td><KatexMath tex={t.currentLatex} /></td>
                    <td><KatexMath tex={t.voltageLatex} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  }

  /* ==========================================================================
   * TAB 4: LAPLACE / STANY NIEUSTALONE (t >= 0)
   * ======================================================================== */
  const activeSig =
    laplaceResult?.ok && selectedLaplaceKey ? laplaceResult.signals[selectedLaplaceKey] : undefined;

  const formatLaplaceOption = (key: string): string => {
    const [prefix, target] = key.split(':');
    if (prefix === 'U') return `Napięcie na ${target}  —  u_${target}(t)`;
    if (prefix === 'I') return `Prąd przez ${target}  —  i_${target}(t)`;
    if (prefix === 'V') return `Potencjał węzła ${target}  —  v_${target}(t)`;
    return key.replace(':', '(') + ')';
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="inspector-info-box">
        <strong>Stany nieustalone (Laplace t ≥ 0):</strong> pokazuje, jak napięcia i prądy zmieniają się w czasie po przełączeniu klucza w <code>t = 0</code> lub włączeniu zasilania.
      </div>

      <div>
        <label className="field-label">Warunki początkowe tuż przed przełączeniem (t = 0⁻)</label>
        <select
          className="field-select"
          value={doc.circuit.laplaceInitMode}
          onChange={(e) =>
            store.updateCircuitSettings({
              laplaceInitMode: e.target.value as 'steady_state' | 'zero',
            })
          }
        >
          <option value="steady_state">Stan ustalony dla t &lt; 0 (wylicz automatycznie)</option>
          <option value="zero">Zerowe warunki początkowe (L i C rozładowane)</option>
        </select>
        <div style={{ fontSize: 10.5, color: 'var(--ink-faint)', marginTop: 3 }}>
          Dla konkretnej cewki lub kondensatora możesz też wpisać własne u_C(0⁻) / i_L(0⁻) po jego kliknięciu.
        </div>
      </div>

      {!laplaceResult || !laplaceResult.ok ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {doc.circuit.components.length === 0 ? (
            <div className="inspector-info-box">
              Narysuj obwód z <strong>Kluczem (K)</strong> w trybie <em>t = 0</em> oraz elementem L lub C — albo kliknij poniżej, by zobaczyć gotowy przykład ładowania RC:
              <div style={{ marginTop: 8 }}>
                <button
                  type="button"
                  className="text-btn active"
                  onClick={() => store.addStarterCircuit('laplace')}
                >
                  <Zap size={12} /> Wstaw prosty obwód RC (Laplace)
                </button>
              </div>
            </div>
          ) : (
            <div className="diag-card diag-error">
              <AlertCircle size={14} style={{ flexShrink: 0, marginTop: 1 }} />
              <div>
                <strong>Nie udało się wyznaczyć odpowiedzi Laplace’a</strong>
                <div style={{ marginTop: 2 }}>{laplaceResult?.error ?? 'Sprawdź, czy obwód jest zamknięty i ma podłączoną masę GND.'}</div>
              </div>
            </div>
          )}
        </div>
      ) : (
        <>
          {laplaceResult.initialConditions.length > 0 && (
            <>
              <div className="section-heading">1. Warunki początkowe (energia przed t = 0)</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {laplaceResult.initialConditions.map((ic) => (
                  <div key={ic.componentId} className="katex-scroll">
                    <KatexMath tex={ic.symbolLatex} />
                  </div>
                ))}
              </div>
            </>
          )}

          {laplaceResult.operatorModelsLatex.length > 0 && (
            <>
              <div className="section-heading">2. Modele operatorowe (w dziedzinie s)</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5, color: 'var(--ink-muted)' }}>
                {laplaceResult.operatorModelsLatex.map((m, i) => (
                  <div key={i} className="katex-scroll">
                    <KatexMath tex={m} />
                  </div>
                ))}
              </div>
            </>
          )}

          <div className="section-heading">3. Wybierz szukaną wielkość dla t ≥ 0</div>
          <select
            className="field-select"
            value={selectedLaplaceKey}
            onChange={(e) => setSelectedLaplaceKey(e.target.value)}
          >
            {laplaceResult.availableKeys.map((k) => (
              <option key={k.key} value={k.key}>
                {formatLaplaceOption(k.key)}
              </option>
            ))}
          </select>

          {activeSig && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ background: 'var(--bg-subtle)', padding: '7px 9px', borderRadius: 4 }}>
                <div className="field-label">Transformata Laplace’a (dziedzina s)</div>
                <div className="katex-scroll">
                  <KatexMath tex={activeSig.sDomainLatex} />
                </div>
              </div>

              {activeSig.pfeLatex && activeSig.pfeLatex !== activeSig.sDomainLatex && (
                <div>
                  <div className="field-label">Rozkład na ułamki proste</div>
                  <div className="katex-scroll">
                    <KatexMath tex={activeSig.pfeLatex} />
                  </div>
                </div>
              )}

              <div style={{ background: 'var(--accent-soft)', padding: '8px 10px', borderRadius: 4 }}>
                <div className="field-label" style={{ color: 'var(--accent)' }}>
                  Wynik końcowy — odpowiedź w czasie (t ≥ 0)
                </div>
                <div className="katex-scroll">
                  <KatexMath tex={activeSig.timeDomainLatex} />
                </div>
              </div>

              {activeSig.hasImpulse && activeSig.impulseLatex && (
                <div style={{ fontSize: 11.5, color: 'var(--danger)' }}>
                  Uwaga — zawiera składową impulsową (szpilkę Diraca δ(t)):{' '}
                  <KatexMath tex={activeSig.impulseLatex} />
                </div>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                <div className="katex-scroll">
                  <span style={{ color: 'var(--teal)', fontSize: 11, fontWeight: 500 }} title="Wartość, do której przebieg dąży po długim czasie (t → ∞)">
                    Składowa ustalona (t → ∞):{' '}
                  </span>
                  <KatexMath tex={activeSig.steadyStateLatex} />
                </div>
                <div className="katex-scroll">
                  <span style={{ color: 'var(--amber)', fontSize: 11, fontWeight: 500 }} title="Część, która zanika z czasem do zera">
                    Składowa przejściowa (zanikająca):{' '}
                  </span>
                  <KatexMath tex={activeSig.transientLatex} />
                </div>
              </div>

              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
                <button
                  type="button"
                  className="text-btn"
                  style={{ border: '1px solid var(--border)', fontSize: 11 }}
                  onClick={() => {
                    const [prefix, target] = selectedLaplaceKey.split(':');
                    const expr = `laplace_${prefix}(${target})`;
                    store.addPlotBlock(spawnCanvasX(), 100, {
                      title: `Odpowiedź ${prefix.toLowerCase()}_${target}(t)`,
                      kind: 'time',
                      xMin: 0,
                      xMax: 10,
                      showDecomposition: true,
                      series: [{ id: 'lp1', expr, label: `${prefix.toLowerCase()}_${target}(t)`, color: '#1d4ed8' }],
                    });
                  }}
                >
                  <Plus size={12} /> Wstaw wykres czasowy
                </button>
                <button
                  type="button"
                  className="text-btn"
                  style={{ border: '1px solid var(--border)', fontSize: 11 }}
                  onClick={() => {
                    const [prefix, target] = selectedLaplaceKey.split(':');
                    store.addPlotBlock(spawnCanvasX(), 340, {
                      title: `Zera i bieguny ${prefix}_${target}(s)`,
                      kind: 'polezero',
                      xMin: -3,
                      xMax: 1,
                      series: [{ id: 'pz1', expr: `laplace_${prefix}(${target})`, label: `${prefix}_${target}`, color: '#1d4ed8' }],
                    });
                  }}
                >
                  <Plus size={12} /> Zera i bieguny
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
