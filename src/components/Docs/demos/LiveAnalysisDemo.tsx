import React, { useMemo, useState } from 'react';
import { PRESETS, openExample } from '../../../data/presets';
import { extractMathVariables } from '../../../engine/math/evaluator';
import { analyzeTwoPort } from '../../../engine/circuit/twoPort';
import { analyzeCircuitMethods } from '../../../engine/circuit/methods';
import { solveCircuitLaplace } from '../../../engine/circuit/laplaceCircuit';
import {
  cIsReal,
  cIsZero,
  fmtComplexPolarLatex,
  fmtComplexRectLatex,
  fmtNum,
} from '../../../engine/complex';
import { KatexMath } from '../../common/KatexMath';
import { DemoFrame } from '../DocsPrimitives';
import { LiveCircuitStage } from './LiveCircuitDemo';

interface LiveAnalysisDemoProps {
  mode: 'twoport' | 'methods' | 'laplace';
  theme: 'light' | 'dark';
  onOpenPreset?: (presetId: string, openInspector?: boolean) => void;
}

export const LiveAnalysisDemo: React.FC<LiveAnalysisDemoProps> = ({
  mode,
  theme,
  onOpenPreset,
}) => {
  const [twoPortPresetId, setTwoPortPresetId] = useState<'siec-rezystorow' | 'dopasowanie'>('siec-rezystorow');
  const [rParam, setRParam] = useState(15);

  const [methodsPresetId, setMethodsPresetId] = useState<'oczka' | 'wezly-ac'>('oczka');
  const [methodTab, setMethodTab] = useState<'mnw' | 'mpo' | 'super'>('mpo');
  const [hoveredMeshId, setHoveredMeshId] = useState<string | null>(null);

  const [laplacePresetId, setLaplacePresetId] = useState<'skok-rlc' | 'komutacja'>('skok-rlc');
  const [selectedLapKey, setSelectedLapKey] = useState<string>('');

  const activePresetId =
    mode === 'twoport' ? twoPortPresetId : mode === 'methods' ? methodsPresetId : laplacePresetId;

  const doc = useMemo(() => {
    const found = PRESETS.find((p) => p.id === activePresetId) ?? PRESETS[0];
    return openExample(found);
  }, [activePresetId]);

  const mathRealEnv = useMemo(() => {
    const base = extractMathVariables(doc.mathBlocks);
    if (mode === 'twoport' && twoPortPresetId === 'siec-rezystorow') {
      return { ...base, R: rParam };
    }
    return base;
  }, [doc.mathBlocks, mode, twoPortPresetId, rParam]);

  const twoPortResult = useMemo(
    () => (mode === 'twoport' ? analyzeTwoPort(doc.circuit, mathRealEnv) : null),
    [mode, doc.circuit, mathRealEnv]
  );

  const methodsResult = useMemo(
    () => (mode === 'methods' ? analyzeCircuitMethods(doc.circuit, mathRealEnv) : null),
    [mode, doc.circuit, mathRealEnv]
  );

  const laplaceResult = useMemo(
    () => (mode === 'laplace' ? solveCircuitLaplace(doc.circuit, mathRealEnv) : null),
    [mode, doc.circuit, mathRealEnv]
  );

  const effectiveLapKey = useMemo(() => {
    if (!laplaceResult?.ok || laplaceResult.availableKeys.length === 0) return '';
    if (selectedLapKey && laplaceResult.signals[selectedLapKey]) return selectedLapKey;
    const preferred =
      laplaceResult.availableKeys.find((k) => k.key.startsWith('U:')) ??
      laplaceResult.availableKeys[0];
    return preferred.key;
  }, [laplaceResult, selectedLapKey]);

  const highlightedCompIds = useMemo(() => {
    if (mode !== 'methods' || methodTab !== 'mpo' || !hoveredMeshId || !methodsResult?.ok) {
      return undefined;
    }
    const mesh = methodsResult.mpo.meshes.find((m) => m.id === hoveredMeshId);
    return mesh ? new Set(mesh.componentIds) : undefined;
  }, [mode, methodTab, hoveredMeshId, methodsResult]);

  const title =
    mode === 'twoport'
      ? 'Analiza Dwójnika A-B (Thévenin, Norton, P_max)'
      : mode === 'methods'
        ? 'Automatyczne równania MNW, MPO i Superpozycja'
        : 'Analiza operatorowa Laplace’a (t >= 0)';

  const badge =
    mode === 'twoport' ? 'Dwójnik A-B' : mode === 'methods' ? 'MNW / MPO' : 'Laplace s';

  const toolbar = (
    <>
      {mode === 'twoport' && (
        <>
          <button
            type="button"
            className={`docs-demo-btn ${twoPortPresetId === 'siec-rezystorow' ? 'active' : ''}`}
            onClick={() => setTwoPortPresetId('siec-rezystorow')}
          >
            Sieć R(R)
          </button>
          <button
            type="button"
            className={`docs-demo-btn ${twoPortPresetId === 'dopasowanie' ? 'active' : ''}`}
            onClick={() => setTwoPortPresetId('dopasowanie')}
          >
            Dopasowanie AC + CCCS
          </button>
        </>
      )}
      {mode === 'methods' && (
        <>
          <button
            type="button"
            className={`docs-demo-btn ${methodsPresetId === 'oczka' ? 'active' : ''}`}
            onClick={() => {
              setMethodsPresetId('oczka');
              setHoveredMeshId(null);
            }}
          >
            DC (2 oczka)
          </button>
          <button
            type="button"
            className={`docs-demo-btn ${methodsPresetId === 'wezly-ac' ? 'active' : ''}`}
            onClick={() => {
              setMethodsPresetId('wezly-ac');
              setHoveredMeshId(null);
            }}
          >
            AC (węzły)
          </button>
        </>
      )}
      {mode === 'laplace' && (
        <>
          <button
            type="button"
            className={`docs-demo-btn ${laplacePresetId === 'skok-rlc' ? 'active' : ''}`}
            onClick={() => {
              setLaplacePresetId('skok-rlc');
              setSelectedLapKey('');
            }}
          >
            Skok RLC (K w t=0)
          </button>
          <button
            type="button"
            className={`docs-demo-btn ${laplacePresetId === 'komutacja' ? 'active' : ''}`}
            onClick={() => {
              setLaplacePresetId('komutacja');
              setSelectedLapKey('');
            }}
          >
            Komutacja SPDT 1-&gt;2
          </button>
        </>
      )}
    </>
  );

  const activeLapSig =
    laplaceResult?.ok && effectiveLapKey ? laplaceResult.signals[effectiveLapKey] : undefined;

  return (
    <DemoFrame
      title={title}
      badge={badge}
      toolbar={toolbar}
      onOpenInApp={onOpenPreset ? () => onOpenPreset(activePresetId, true) : undefined}
      openInAppLabel="Otwórz z panelem analizy"
      footerHint={
        mode === 'methods' && methodTab === 'mpo'
          ? 'Najedź na wybrane oczko po prawej, aby podświetlić jego gałęzie na schemacie po lewej.'
          : 'Wszystkie obliczenia po prawej stronie są wyznaczane na żywo z tego samego silnika co w aplikacji.'
      }
    >
      <div className="docs-analysis-split">
        <LiveCircuitStage
          circuit={doc.circuit}
          mathRealEnv={mathRealEnv}
          laplaceMode={mode === 'laplace'}
          height={mode === 'laplace' ? 390 : 340}
          initialAnnotations={true}
          highlightedCompIds={highlightedCompIds}
          paramControl={
            mode === 'twoport' && twoPortPresetId === 'siec-rezystorow'
              ? { name: 'R', label: 'R', unit: 'Ω', min: 5, max: 45, step: 5, initial: 15 }
              : undefined
          }
          paramVal={rParam}
          onParamChange={setRParam}
          theme={theme}
          showInlineToolbar={mode === 'laplace'}
        />

        <div className="docs-analysis-pane">
          {mode === 'twoport' && twoPortResult && (
            !twoPortResult.ok ? (
              <div style={{ color: 'var(--ink-muted)', fontSize: 12 }}>{twoPortResult.error}</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                <div className="section-heading">
                  Dwójnik {twoPortResult.terminalA}-{twoPortResult.terminalB}
                  {twoPortResult.omega > 0 ? ` (ω = ${fmtNum(twoPortResult.omega, 4)} rad/s)` : ''}
                </div>

                {twoPortResult.symbolicRLatex && (
                  <div className="katex-scroll" style={{ padding: '6px 8px', background: 'var(--bg-subtle)', borderRadius: 4 }}>
                    <KatexMath tex={`R_{AB} = ${twoPortResult.symbolicRLatex}`} />
                  </div>
                )}

                {twoPortResult.symbolicZjwLatex && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4, padding: '6px 8px', background: 'var(--bg-subtle)', borderRadius: 4 }}>
                    <div className="katex-scroll">
                      <KatexMath tex={`Z_{AB}(s) = ${twoPortResult.symbolicZsLatex}`} />
                    </div>
                    <div className="katex-scroll">
                      <KatexMath tex={`Z_{AB}(j\\omega) = ${twoPortResult.symbolicZjwLatex}`} />
                    </div>
                  </div>
                )}

                <div className="katex-scroll">
                  <KatexMath
                    tex={
                      twoPortResult.omega === 0 && cIsReal(twoPortResult.zg, 1e-7)
                        ? `R_g = ${fmtNum(twoPortResult.zg.re, 5)}\\,\\Omega,\\quad G_g = ${fmtNum(twoPortResult.yg.re, 5)}\\,\\text{S}`
                        : `\\underline{Z}_g = ${fmtComplexRectLatex(twoPortResult.zg, true)}\\,\\Omega = ${fmtComplexPolarLatex(twoPortResult.zg, 'deg')}\\,\\Omega`
                    }
                  />
                </div>

                {!cIsZero(twoPortResult.eg, 1e-10) && (
                  <>
                    <div className="section-heading">Thévenin i Norton</div>
                    <div className="katex-scroll">
                      <KatexMath
                        tex={`\\underline{E}_g = ${fmtComplexRectLatex(twoPortResult.eg, true)}\\,\\text{V},\\quad \\underline{I}_g = ${fmtComplexRectLatex(twoPortResult.ig, true)}\\,\\text{A}`}
                      />
                    </div>
                  </>
                )}

                {twoPortResult.matching && (
                  <>
                    <div className="section-heading">Dopasowanie na P_max</div>
                    <div className="katex-scroll">
                      <KatexMath
                        tex={`\\underline{Z}_0 = \\underline{Z}_g^* = ${fmtComplexRectLatex(twoPortResult.matching.z0, true)}\\,\\Omega`}
                      />
                    </div>
                    <div className="katex-scroll" style={{ color: 'var(--accent)', fontWeight: 500 }}>
                      <KatexMath
                        tex={`P_{\\text{dys}} = ${fmtNum(twoPortResult.matching.pMax, 5)}\\,\\text{W}`}
                      />
                    </div>
                    <div className="katex-scroll" style={{ fontSize: 12 }}>
                      <KatexMath tex={`\\text{Szeregowo: } ${twoPortResult.matching.series.latex}`} />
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
              </div>
            )
          )}

          {mode === 'methods' && methodsResult?.ok && (
            <div>
              <div style={{ display: 'flex', gap: 4, marginBottom: 10, paddingBottom: 6, borderBottom: '1px solid var(--border)' }}>
                {(
                  [
                    ['mnw', 'MNW'],
                    ['mpo', 'MPO'],
                    ['super', 'Superpozycja'],
                  ] as const
                ).map(([id, lbl]) => (
                  <button
                    key={id}
                    type="button"
                    className={`docs-demo-btn ${methodTab === id ? 'active' : ''}`}
                    onClick={() => {
                      setMethodTab(id);
                      setHoveredMeshId(null);
                    }}
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              {methodTab === 'mnw' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div className="section-heading">Równania MNW (odniesienie: {methodsResult.mnw.refNode})</div>
                  {methodsResult.mnw.equationsLatex.map((eq, i) => (
                    <div key={i} className="katex-scroll">
                      <KatexMath tex={eq} />
                    </div>
                  ))}
                  {methodsResult.mnw.matrixLatex && (
                    <div className="katex-scroll">
                      <KatexMath tex={methodsResult.mnw.matrixLatex} />
                    </div>
                  )}
                  <div className="section-heading">Rozwiązanie</div>
                  {methodsResult.mnw.solutionsLatex.map((s, i) => (
                    <div key={i} className="katex-scroll">
                      <KatexMath tex={s} />
                    </div>
                  ))}
                </div>
              )}

              {methodTab === 'mpo' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div className="section-heading">Oczka ({methodsResult.mpo.meshes.length})</div>
                  {methodsResult.mpo.meshes.map((m) => (
                    <div
                      key={m.id}
                      onMouseEnter={() => setHoveredMeshId(m.id)}
                      onMouseLeave={() => setHoveredMeshId(null)}
                      style={{
                        padding: '5px 8px',
                        borderRadius: 4,
                        background: hoveredMeshId === m.id ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                        cursor: 'pointer',
                      }}
                    >
                      <KatexMath tex={`${m.name} = ${m.currentLatex}`} />
                    </div>
                  ))}
                  <div className="section-heading">Równania oczkowe</div>
                  {methodsResult.mpo.equationsLatex.map((eq, i) => (
                    <div key={i} className="katex-scroll">
                      <KatexMath tex={eq} />
                    </div>
                  ))}
                  <div className="section-heading">Prądy gałęziowe</div>
                  {methodsResult.mpo.branchMappingLatex.map((bm, i) => (
                    <div key={i} className="katex-scroll">
                      <KatexMath tex={bm} />
                    </div>
                  ))}
                </div>
              )}

              {methodTab === 'super' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {methodsResult.superposition.sources.map((src) => (
                    <div key={src.sourceId}>
                      <div className="section-heading">Źródło {src.sourceLabel}</div>
                      <table className="data-table">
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
                </div>
              )}
            </div>
          )}

          {mode === 'laplace' && laplaceResult?.ok && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {laplaceResult.initialConditions.length > 0 && (
                <>
                  <div className="section-heading">Warunki początkowe (t = 0-)</div>
                  {laplaceResult.initialConditions.map((ic) => (
                    <div key={ic.componentId} className="katex-scroll">
                      <KatexMath tex={ic.symbolLatex} />
                    </div>
                  ))}
                </>
              )}

              <div className="section-heading">Sygnał dla t &gt;= 0</div>
              <select
                className="field-select"
                value={effectiveLapKey}
                onChange={(e) => setSelectedLapKey(e.target.value)}
                aria-label="Wybierz sygnał Laplace'a"
              >
                {laplaceResult.availableKeys.map((k) => (
                  <option key={k.key} value={k.key}>
                    {k.key.replace(':', '(')})
                  </option>
                ))}
              </select>

              {activeLapSig && (
                <>
                  <div style={{ background: 'var(--bg-subtle)', padding: '6px 8px', borderRadius: 4 }}>
                    <div className="field-label">Dziedzina s</div>
                    <div className="katex-scroll">
                      <KatexMath tex={activeLapSig.sDomainLatex} />
                    </div>
                  </div>
                  {activeLapSig.pfeLatex && activeLapSig.pfeLatex !== activeLapSig.sDomainLatex && (
                    <div className="katex-scroll" style={{ fontSize: 11.5 }}>
                      <KatexMath tex={activeLapSig.pfeLatex} />
                    </div>
                  )}
                  <div style={{ background: 'var(--accent-soft)', padding: '7px 9px', borderRadius: 4 }}>
                    <div className="field-label" style={{ color: 'var(--accent)' }}>
                      Odpowiedź czasowa
                    </div>
                    <div className="katex-scroll">
                      <KatexMath tex={activeLapSig.timeDomainLatex} />
                    </div>
                  </div>
                  <div style={{ fontSize: 11.5, display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <div className="katex-scroll">
                      <span style={{ color: 'var(--teal)', fontWeight: 500 }}>Ustalona: </span>
                      <KatexMath tex={activeLapSig.steadyStateLatex} />
                    </div>
                    <div className="katex-scroll">
                      <span style={{ color: 'var(--amber)', fontWeight: 500 }}>Przejściowa: </span>
                      <KatexMath tex={activeLapSig.transientLatex} />
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </DemoFrame>
  );
};
