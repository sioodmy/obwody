import { useState, type ReactNode } from 'react';
import { ExternalLink } from 'lucide-react';
import { KatexMath } from '../../common/KatexMath';
import { CourseText, renderSvgMath } from './CourseText';
import { Figure, FourMeshAcFigure } from './Figures';
import type { CourseId } from './lessons';

const number = (v: number) => v.toLocaleString('pl-PL', { maximumFractionDigits: 3 });

function Slider({ name, value, set, min, max, step = 1, unit = '' }: {
  name: string; value: number; set: (x: number) => void; min: number; max: number; step?: number; unit?: string;
}) {
  return <label className="course-slider"><span><CourseText text={name} /> <b>{number(value)} {unit}</b></span>
    <input type="range" min={min} max={max} step={step} value={value} onChange={e => set(e.target.valueAsNumber)} />
  </label>;
}
function Readings({ values }: { values: [string, string][] }) {
  return <dl className="course-readings">{values.map(([key, value]) => <div key={key}><dt><CourseText text={key} /></dt><dd>{value}</dd></div>)}</dl>;
}
function Plot({ title, xMax, yMin, yMax, xAxis, yAxis, curve, marker, reference }: {
  title: string; xMax: number; yMin: number; yMax: number; xAxis: string; yAxis: string;
  curve: (x: number) => number; marker?: number; reference?: string;
}) {
  const px = (x: number) => 44 + 290*x/xMax;
  const py = (y: number) => 22 + 118*(yMax-y)/(yMax-yMin);
  const points = Array.from({ length: 401 }, (_, i) => {
    const x = i*xMax/400;
    return px(x) + ',' + py(curve(x));
  }).join(' ');
  return <figure className="course-figure"><svg viewBox="0 0 380 175" role="img" aria-label={title}>
    <g className="course-grid">{[yMin, (yMin+yMax)/2, yMax].map(y => <line key={y} x1={44} x2={334} y1={py(y)} y2={py(y)} />)}</g>
    <path d={`M44 22V140M44 ${py(0)}H339`} fill="none" stroke="currentColor" />
    {reference && <path d={reference} fill="none" stroke="currentColor" strokeDasharray="4 4" />}
    <polyline points={points} className="course-trace" />
    {marker !== undefined && <circle cx={px(marker)} cy={py(curve(marker))} r="5" className="course-marker" />}
    <g fill="currentColor" fontSize="12"><text x="10" y="15">{renderSvgMath(yAxis)}</text><text x="15" y="35">{number(yMax)}</text><text x="15" y="142">{number(yMin)}</text><text x="42" y="159">0</text><text x="332" y="159" textAnchor="end">{number(xMax)} {renderSvgMath(xAxis)}</text></g>
  </svg><figcaption>{title}</figcaption></figure>;
}
function DividerLab() {
  const [r, setR] = useState(4);
  const i = 12/(2+r);
  return <><p>Źródło ma 12 V, a górny opornik R₁ ma na stałe 2 kΩ. Zanim przesuniesz suwak, zgadnij: jeśli podwoisz dolny opór R₂ (na przykład z 2 kΩ na 4 kΩ), czy napięcie wyjściowe też się podwoi? Przesuń suwak i sprawdź, dlaczego suma spadku na R₁ i napięcia wyjściowego zawsze wynosi dokładnie 12 V.</p><Figure kind="divider" />
    <Slider name="Dolny rezystor R₂" value={r} set={setR} min={1} max={12} unit="kΩ" />
    <Readings values={[[ 'Prąd obu rezystorów', number(i)+' mA'], ['Spadek na R₁', number(2*i)+' V'], ['U_AB', number(r*i)+' V']]} /></>;
}
function LadderLab() {
  const [n, setN] = useState(1);
  const [shunt, setShunt] = useState(false);
  let resistance = shunt ? 6 : 7; // Jedno ogniwo, koniec otwarty.
  for (let k=1; k<n; k++) resistance = shunt ? 6*(1+resistance)/(7+resistance) : 1+6*resistance/(6+resistance);
  return <><p>Przyjmijmy, że podstawowy opór R = 1 Ω. Dołączaj suwakiem kolejne powtarzające się ogniwa drabinki (z otwartym końcem) i obserwuj licznik oporu wejściowego. Zauważysz zaskakującą rzecz: już po kilku ogniwach opór przestaje rosnąć lub maleć i zatrzymuje się na jednej konkretnej liczbie – dokładnie tej samej, którą daje równanie nieskończonej drabinki!</p>
    <Figure kind="ladder" shuntFirst={shunt} />
    <label className="course-check"><input type="checkbox" checked={shunt} onChange={e => setShunt(e.target.checked)} />Zacznij od gałęzi poprzecznej 6R</label>
    <Slider name="Liczba ogniw" value={n} set={setN} min={1} max={12} />
    <Readings values={[[ 'Opór skończonej sieci', number(resistance)+' Ω'], ['Równanie graniczne', shunt ? 'X = 6 ∥ (1 + X)' : 'X = 1 + (6 ∥ X)']]} /></>;
}
function MeshLab() {
  const [rw, setRw] = useState(2);
  const i1 = 8*(2+rw)/(8+6*rw);
  const i2 = 8*rw/(8+6*rw);
  return <><p>Lewe źródło daje 8 V, R₁ = 4 Ω, R₂ = 2 Ω. Obejrzyj schemat: przez środkowy opornik Rw lewe oczko I₁ pcha prąd w dół, a prawe oczko I₂ pcha prąd w górę. Zwiększaj wspólny opór Rw i sprawdź, jak prąd w środku zawsze równa się różnicy I₁ − I₂.</p><Figure kind="meshes" />
    <Slider name="Wspólny opór" value={rw} set={setRw} min={1} max={12} unit="Ω" />
    <Readings values={[[ 'I₁', number(i1)+' A'], ['I₂', number(i2)+' A'], ['Prąd w dół przez Rw', number(i1-i2)+' A']]} /></>;
}
function PhasorLab() {
  const [w, setW] = useState(2);
  const phase = Math.atan2(w,3)*180/Math.PI;
  return <><p>Przez szeregowy opornik R = 3 Ω i cewkę L = 1 H płynie prąd skuteczny 1 A. Spadek na oporniku zawsze leży poziomo (3 V), a spadek na cewce rośnie pionowo w górę (jωL = jω V). Przesuwaj pulsację ω i patrz, jak wydłuża się bok trójkąta i jak bardzo napięcie wyprzedza prąd.</p>
    <figure className="course-figure"><svg viewBox="0 0 380 180" role="img" aria-label="Trójkąt wskazów napięć na rezystorze i cewce">
      <path d="M66 152V15m-10 128h250" className="course-axis" />
      <path d={`M66 143h48v${-w*16}`} className="course-axis" strokeDasharray="5 3" />
      <path d={`M66 143L114 ${143-w*16}`} className="course-trace" /><circle cx="114" cy={143-w*16} r="4" className="course-marker" />
      <g fill="currentColor" fontSize="13"><text x="72" y="23">Im [V]</text><text x="276" y="162">Re [V]</text><text x="102" y="163">3 V</text><text x="125" y={146-w*16}>U = 3 + j{number(w)} V</text></g>
    </svg><figcaption>Wskaz wypadkowy biegnie od początku układu do punktu U. Kąt między osią poziomą a tym wskazem mówi, o ile stopni napięcie wyprzedza prąd.</figcaption></figure>
    <Slider name="Pulsacja ω" value={w} set={setW} min={0.5} max={7} step={0.5} unit="rad/s" />
    <Readings values={[[ 'Napięcie skuteczne', number(Math.hypot(3,w))+' V'], ['Wyprzedzenie względem prądu', number(phase)+'°']]} /></>;
}
function RcLab() {
  const [t, setT] = useState(0);
  const [c, setC] = useState(1);
  const u = (x: number) => 12-8*Math.exp(-x/(2*c));
  return <><p>W chwili t = 0 otwieramy klucz K z przykładu: kondensator startuje od zapamiętanych 4 V i ładuje się do 12 V przez opornik 2 kΩ. Ustaw suwak czasu dokładnie na jedną stałą czasową τ (dla C = 1 mF jest to 2 s) – zobaczysz, że prąd ładowania spada, im bliżej napięcie podchodzi do 12 V.</p><Figure kind="switch" />
    <Plot title="Napięcie kondensatora po otwarciu klucza. Kropka pokazuje wybraną chwilę czasu." curve={u} yMin={0} yMax={12} xMax={10} marker={t} xAxis="s" yAxis="u [V]" />
    <Slider name="Pojemność" value={c} set={setC} min={0.5} max={2} step={0.5} unit="mF" /><Slider name="Czas od otwarcia" value={t} set={setT} min={0} max={10} step={0.1} unit="s" />
    <Readings values={[[ 'τ', number(2*c)+' s'], ['Napięcie C', number(u(t))+' V'], ['Prąd ładowania', number((12-u(t))/2)+' mA']]} /></>;
}
function FourierLab() {
  const [n, setN] = useState(1);
  function partial(x: number) {
    let y = 0;
    for (let k=1; k<=2*n-1; k+=2) y += 4*Math.sin(2*Math.PI*k*x)/(Math.PI*k);
    return y;
  }
  return <><p>Zbudujmy przebieg prostokątny ±1 V ze zwykłych sinusoid. Suwakiem dodajesz kolejne nieparzyste harmoniczne (1., 3., 5. itd.). Zwróć uwagę, jak środek fali szybko robi się płaski, a w pobliżu pionowego skoku zostają charakterystyczne drobne „uszy” (efekt Gibbsa).</p>
    <Plot title="Suma kolejnych sinusoid na tle idealnego prostokąta (linia przerywana)." curve={partial} xMax={1} yMin={-1.5} yMax={1.5} xAxis="s" yAxis="u [V]" reference="M44 81V41.67H189V120.33H334V81" />
    <Slider name="Liczba sinusoid" value={n} set={setN} min={1} max={12} />
    <Readings values={[[ 'Najwyższa częstotliwość', (2*n-1)+' Hz'], ['Amplituda ostatniej składowej', number(4/(Math.PI*(2*n-1)))+' V']]} /></>;
}
function CascadeLab() {
  const [shuntFirst, setShuntFirst] = useState(false);
  const [load, setLoad] = useState(10);
  const parallel = 10*load/(10+load);
  const input = shuntFirst ? 10*(10+load)/(20+load) : 10+parallel;
  const output = 6*(shuntFirst ? load/(10+load) : parallel/input);
  return <><p>Źródło idealne daje sztywno 6 V. Masz dwa klocki po 10 Ω: jeden szeregowy i jeden poprzeczny (bocznik). Przełączaj kolejność klocków i obserwuj, jak zmienia się napięcie na obciążeniu Rʟ oraz opór widziany ze źródła – kolejność w kaskadzie naprawdę ma znaczenie!</p>
    <label className="course-check"><input type="checkbox" checked={shuntFirst} onChange={e => setShuntFirst(e.target.checked)} /> Umieść bocznik po stronie źródła</label>
    <figure className="course-figure"><svg viewBox="0 0 360 132" role="img" aria-label="Obwód dwóch stopni z obciążeniem na wyjściu">
      <path d="M42 40H310V105H42" className="course-axis"/><rect x="151" y="33" width="48" height="14" className="course-symbol"/>
      <g transform={`translate(${shuntFirst ? 87 : 241},0)`}><path d="M0 40V105" className="course-axis"/><rect x="-7" y="58" width="14" height="31" className="course-symbol"/><text x="12" y="77" fill="currentColor">10 Ω</text></g>
      <rect x="303" y="58" width="14" height="31" className="course-symbol"/>
      <g fill="currentColor"><text x="8" y="76">6 V</text><text x="154" y="25">10 Ω</text><text x="322" y="78">Rʟ</text></g>
    </svg><figcaption>{shuntFirst ? 'Bocznik stoi przy samym źródle, więc dostaje pełne 6 V i obciąża źródło, nie zmniejszając napięcia na szeregowej gałęzi przy otwartym wyjściu.' : 'Bocznik i odbiornik Rʟ dzielą to samo napięcie wyjściowe, więc razem tworzą równoległą parę za szeregowym oporem.'}</figcaption></figure>
    <Slider name="Obciążenie Rʟ" value={load} set={setLoad} min={1} max={100} unit="Ω" />
    <Readings values={[[ 'Z wejściowe', number(input)+' Ω'], ['U₂', number(output)+' V'], ['Prąd źródła', number(6/input)+' A']]} /></>;
}

function StandingWaveLab() {
  const [termination, setTermination] = useState('150');
  const [distance, setDistance] = useState(0);
  const gamma = termination === 'open' ? 1 : (Number(termination)-50)/(Number(termination)+50);
  const magnitude = Math.abs(gamma);
  const voltage = (d: number) => Math.hypot((1+gamma)*Math.cos(2*Math.PI*d), (1-gamma)*Math.sin(2*Math.PI*d));
  return <><p>Wzdłuż bezstratnego kabla 50 Ω biegnie fala o wartości skutecznej 1 V. Wybierz zakończenie na końcu kabla (np. zwarcie, dopasowanie albo rozwarcie) i przesuwaj sondę pomiarową od obciążenia w stronę źródła. Zwróć uwagę: przy dopasowaniu 50 Ω linia jest zupełnie płaska (WFS = 1), a przy zwarciu na końcu (0 λ) napięcie startuje od zera!</p>
    <label>Zakończenie linii <select value={termination} onChange={e => setTermination(e.target.value)}>
      <option value="0">Zwarcie</option><option value="50">Dopasowanie 50 Ω</option><option value="150">Rezystor 150 Ω</option><option value="open">Rozwarcie</option>
    </select></label>
    <Plot title="Wysokość napięcia wzdłuż kabla (obwiednia fali stojącej). Kropka oznacza położenie sondy." curve={voltage} xMax={1} yMin={0} yMax={2} xAxis="λ" yAxis="|U| [V]" marker={distance}/>
    <Slider name="Odległość od obciążenia" value={distance} set={setDistance} min={0} max={1} step={0.01} unit="λ"/>
    <Readings values={[[ 'Γ na obciążeniu', number(gamma)], ['WFS', magnitude === 1 ? '∞' : number((1+magnitude)/(1-magnitude))], ['Napięcie sondy', number(voltage(distance))+' V']]} /></>;
}

function PowerFlowLab() {
  const [reflected, setReflected] = useState(10);
  const [transmission, setTransmission] = useState(50);
  const output = (1-reflected/100)*transmission;
  const loss = 100-reflected-output;
  return <><p>Na wejście układu wpada 100 mW mocy (wyjście jest idealnie dopasowane). Suwakami decydujesz, jaka część mocy odbija się z powrotem na wejściu oraz jaka część z tego, co weszło do środka, dociera na wyjście. Pasek pokazuje na żywo, jak te 100 mW dzieli się na odbicie, użyteczne wyjście i ciepło stracone w środku.</p>
    <Slider name="Odbita część mocy padającej" value={reflected} set={setReflected} min={0} max={100} unit="%"/>
    <Slider name="Przekazana część mocy przyjętej" value={transmission} set={setTransmission} min={0} max={100} unit="%"/>
    <div className="power-meter" aria-hidden="true">{[reflected, output, loss].map((width,i) => <span key={i} style={{width: width+'%'}} />)}</div>
    <Readings values={[[ 'Odbita', number(reflected)+' mW'], ['Na wyjściu', number(output)+' mW'], ['Straty wewnętrzne', number(loss)+' mW'], ['|S₁₁|', number(Math.sqrt(reflected/100))], ['|S₂₁|', number(Math.sqrt(output/100))]]} /></>;
}

export function CourseLab({ id }: { id: CourseId }) {
  const labs: Record<CourseId, ReactNode> = {
    'kurs-podstawy': <DividerLab />, 'kurs-sieci': <LadderLab />, 'kurs-metody': <MeshLab />,
    'kurs-czworniki': <CascadeLab />, 'kurs-linie': <StandingWaveLab />, 'kurs-rozproszenie': <PowerFlowLab />,
    'kurs-ac': <PhasorLab />, 'kurs-komutacja': <RcLab />, 'kurs-widmo': <FourierLab />,
  };
  return <div className="course-lab">{labs[id]}</div>;
}

export function FilterExperiment() {
  const [ratio, setRatio] = useState(1);
  const gain = (x: number) => 1/Math.hypot(1,x);
  return <div className="course-lab"><h3>Gdzie wypada granica pasma?</h3>
    <p>Podajemy na filtr dolnoprzepustowy RC sinusoidę o wysokości 1 V RMS i powoli zwiększamy jej częstotliwość. Ustaw suwak dokładnie na 1 (częstotliwość graniczna f = f<sub>g</sub>) – zobaczysz wtedy słynny próg 0,707 V (czyli około −3 dB) oraz opóźnienie fazowe dokładnie −45°.</p>
    <Plot title="Spadek wzmocnienia dolnoprzepustowego filtra RC wraz ze wzrostem częstotliwości." curve={gain} marker={ratio} xMax={5} yMin={0} yMax={1} xAxis="× f_g" yAxis="|H|" />
    <Slider name="Stosunek f/f_g" value={ratio} set={setRatio} min={0.1} max={5} step={0.1} />
    <Readings values={[[ 'Napięcie wyjścia', number(gain(ratio))+' V'], ['Faza', number(-Math.atan(ratio)*180/Math.PI)+'°'], ['Wzmocnienie', number(20*Math.log10(gain(ratio)))+' dB']]} /></div>;
}

export function RampExperiment() {
  const [stage, setStage] = useState(1);
  const labels = ['Dodaj rampę 2tH(t)', 'Zatrzymaj wzrost w t = 2 s', 'Wyłącz prąd w t = 3 s'];
  const paths = ['M50 132L270 20', 'M50 132L160 76H270', 'M50 132L160 76H215V132H270'];
  return <div className="course-lab"><h3>Zbuduj przebieg z zadania</h3>
    <p>Klikaj kolejne trzy kroki, żeby zobaczyć na własne oczy, jak z pojedynczych klocków Heaviside’a (ramp i skoków) składa się cały wykres od lewej do prawej.</p>
    <div className="course-stages">{labels.map((label,k) => <button key={label} type="button" className={'docs-demo-btn'+(stage === k+1 ? ' active' : '')} aria-pressed={stage === k+1} onClick={() => setStage(k+1)}>{k+1}. {label}</button>)}</div>
    <figure className="course-figure"><svg viewBox="0 0 340 164" role="img" aria-label={labels[stage-1]}>
      <path d="M50 15V132H291" className="course-axis"/><path d="M50 76H270M160 76v56m55-56v56" className="course-grid" fill="none" strokeDasharray="3 4"/>
      <path d={paths[stage-1]} className="course-trace"/>
      <g fill="currentColor" fontSize="12"><text x="15" y="16">i [A]</text><text x="34" y="24">8</text><text x="34" y="80">4</text><text x="45" y="149">0</text><text x="156" y="149">2</text><text x="211" y="149">3</text><text x="266" y="149">4</text><text x="289" y="148">t [s]</text></g>
    </svg><figcaption>{['i(t) = 2tH(t)', 'i(t) = 2tH(t) − 2(t−2)H(t−2)', 'i(t) = 2tH(t) − 2(t−2)H(t−2) − 4H(t−3)'][stage-1]}</figcaption></figure>
  </div>;
}

const meshAcStages = [
  {
    label: '1. Skąd te „j” i zespolone?',
    caption: 'Zadanie z 4 oczkami AC: e(t) = √2 sin(10t) V, i_1(t) = 3√2 sin(10t + π/2) A, i_2(t) = 4√2 sin(10t) A, R_1 = 2 Ω, R_2 = R_3 = 1 Ω, L = 0,6 H, C = 0,2 F. Szukamy prądu i_m(t) przez cewkę w dół.',
  },
  {
    label: '2. Dwa darmowe skróty',
    caption: 'Niebieskie oczko II daje gotowe I_{II} = −I_1 = −j3 A (bo i_1 leży na brzegu). Pomarańczowe i_2 stoi między oczkami III i IV, więc narzuca różnicę I_{III} − I_{IV} = 4 A.',
  },
  {
    label: '3. Równanie oczka I',
    caption: 'Idziemy zgodnie z zegarem po lewym górnym oczku I: od minusa do plusa przez e(t), potem w dół przez cewkę L i w lewo przez opornik R_1.',
  },
  {
    label: '4. Superoczko III + IV',
    caption: 'Przekreślone źródło i_2 omijamy szerokim łukiem po zewnętrznym płocie oczek III i IV: przez R_2, R_1, R_3 i kondensator C.',
  },
  {
    label: '5. Rachunki z „j” bez magii',
    caption: 'Zostają tylko 2 równania z 2 niewiadomymi (I_I i I_{IV}). Wyliczamy I_I krok po kroku.',
  },
  {
    label: '6. Wynik i powrót do sinusa',
    caption: 'Prąd w cewce to różnica I_m = I_I − I_{II}. Na koniec zamieniamy strzałkę z „j” z powrotem na zwykłą falę i_m(t).',
  },
] as const;

export function MeshAcDeepDive({ onOpenPreset }: { onOpenPreset?: (presetId: string, openAnalysis?: boolean) => void }) {
  const [stage, setStage] = useState(1);
  return <div className="course-lab">
    <h3><CourseText text="Rozbudowane MPO krok po kroku (jak dla debila): 4 oczka, L, C i superoczko" /></h3>
    <p><CourseText text="Klasyczne zadanie egzaminacyjne wygląda strasznie, bo miesza naraz sinusy, cewkę L, kondensator C, cztery oczka i dwa różne źródła prądowe. Klikaj kolejne kroki – zobaczysz dokładnie, co dzieje się na schemacie i dlaczego nigdzie nie ma żadnej czarnej magii z „j”." /></p>
    <div className="course-stages">
      {meshAcStages.map((s, idx) => (
        <button
          key={s.label}
          type="button"
          className={'docs-demo-btn' + (stage === idx + 1 ? ' active' : '')}
          aria-pressed={stage === idx + 1}
          onClick={() => setStage(idx + 1)}
        >
          {s.label}
        </button>
      ))}
    </div>
    <FourMeshAcFigure stage={stage} caption={meshAcStages[stage - 1].caption} />

    {stage === 1 && (
      <div>
        <p><strong>Po co tu w ogóle liczby zespolone z „j”?</strong> W baterii DC prąd ma jedną liczbę (np. 4 A). Tutaj wszystkie sygnały to fale <CourseText text="sin(10t + φ)" /> o tej samej prędkości <CourseText text="ω = 10 rad/s" />. Jedna fala może być przesunięta względem drugiej o 90° (jedna ma szczyt, kiedy druga przechodzi przez zero!). Zwykłe dodanie 3 + 4 dałoby głupotę, bo szczyty nie wypadają w tym samym momencie.</p>
        <p>Zamiast rysować wykresy sinusów, każdą falę zapisujemy jak <strong>wskazówkę zegara zatrzymaną w chwili startu</strong>: oś pozioma (zwykła liczba) to kierunek 0°, a oś pionowa (z literką <strong>j</strong>) to obrót o +90° w lewo. Tyle – <strong>j nie jest niczym urojonym, to po prostu znak „w górę na wykresie o 90°”</strong>.</p>
        <ul>
          <li><CourseText text="e(t) = √2 sin(10t) V -> dzielimy przez √2 (bo liczymy wartość skuteczną RMS), kąt 0° -> E = 1 V." /></li>
          <li><CourseText text="i_2(t) = 4√2 sin(10t) A -> dzielimy przez √2, kąt 0° -> I_2 = 4 A." /></li>
          <li><CourseText text="i_1(t) = 3√2 sin(10t + π/2) A -> długość 3, ale faza +π/2 (+90°) obraca strzałkę pionowo w górę -> I_1 = j3 A." /></li>
          <li><CourseText text="Cewka L = 0,6 H: napięcie na cewce wyprzedza prąd o +90°, więc dostaje +j i rośnie z ω: Z_L = j·ω·L = j·10·0,6 = j6 Ω." /></li>
          <li><CourseText text="Kondensator C = 0,2 F: robi odwrotnie (opóźnia o −90°): Z_C = 1/(j·ω·C) = 1/(j·10·0,2) = 1/(j2). Jak zniknąć j z mianownika? Zapamiętaj na zawsze: 1/j = −j (bo j·(−j) = −j² = +1). Czyli Z_C = −j0,5 Ω!" /></li>
        </ul>
      </div>
    )}

    {stage === 2 && (
      <div>
        <p><strong>Cztery oczka (I, II, III, IV) rysujemy zawsze zgodnie z ruchem zegara (↻).</strong> Normalnie dałoby to 4 równania z 4 niewiadomymi, ale dwa źródła prądowe robią nam ogromną przysługę:</p>
        <ul>
          <li><strong>Źródło na brzegu (<CourseText text="i_1" /> w oczku II):</strong> po prawej krawędzi płynie tylko i wyłącznie prąd oczka II. Nasz obieg zegarowy idzie tam <em>w dół</em>, a strzałka <CourseText text="i_1" /> celuje <em>w górę</em>. Dlatego nie piszemy żadnego równania dla oczka II, tylko od razu bierzemy: <KatexMath tex={String.raw`I_{II} = -I_1 = -j3\text{ A}`} /></li>
          <li><strong>Źródło na granicy między oczkami (<CourseText text="i_2" /> między III i IV):</strong> przez środkową dolną gałąź oczko III idzie <em>w dół</em> (zgodnie ze strzałką <CourseText text="i_2" />), a oczko IV idzie <em>w górę</em> (przeciwnie). Dlatego ich różnica musi dać dokładnie prąd źródła: <KatexMath tex={String.raw`I_{III} - I_{IV} = I_2 = 4 \implies I_{III} = I_{IV} + 4`} /></li>
          <li><strong>Co z tego wynika?</strong> Z 4 niewiadomych (<CourseText text="I_I, I_{II}, I_{III}, I_{IV}" />) tak naprawdę nie znamy już tylko <strong>dwóch</strong>: <CourseText text="I_I" /> oraz <CourseText text="I_{IV}" />!</li>
        </ul>
      </div>
    )}

    {stage === 3 && (
      <div>
        <p><strong>Idziemy palcem po oczku I zgodnie z zegarem</strong> i zapisujemy: <em>suma spadków napięć = siły elektromotoryczne popychające prąd</em>.</p>
        <ol>
          <li>Przez źródło <CourseText text="e(t)" /> idziemy w górę (zgodnie ze strzałką źródła) – po prawej stronie równania dajemy <CourseText text="+E = 1" />.</li>
          <li>Przez cewkę <CourseText text="L" /> nasz obieg I idzie <em>w dół</em>, a sąsiad II <em>w górę</em>. Spadek to <CourseText text="Z_L(I_I − I_{II})" />:
            <KatexMath tex={String.raw`j6\,(I_I - I_{II}) = j6\,(I_I - (-j3)) = j6\,I_I + j6 \cdot j3 = j6\,I_I - 18`} displayMode />
            <span>Dlaczego +18 zmieniło się w <strong>−18</strong>? Bo <CourseText text="j · j = j^2 = -1" /> (dwa obroty o 90° to obrót o 180°, czyli minus!).</span>
          </li>
          <li>Przez <CourseText text="R_1" /> nasz obieg I idzie <em>w lewo</em>, a sąsiad III <em>w prawo</em>. Wstawiamy <CourseText text="I_{III} = I_{IV} + 4" />:
            <KatexMath tex={String.raw`R_1\,(I_I - I_{III}) = 2\,(I_I - (I_{IV} + 4)) = 2\,I_I - 2\,I_{IV} - 8`} displayMode />
          </li>
          <li>Składamy całe oczko I i przerzucamy gołe liczby (−18 i −8) na prawą stronę:
            <KatexMath tex={String.raw`(2 + j6)\,I_I - 2\,I_{IV} = 1 + 18 + 8 = 27`} displayMode />
          </li>
        </ol>
      </div>
    )}

    {stage === 4 && (
      <div>
        <p><strong>Dlaczego robimy superoczko III + IV?</strong> Bo na idealnym źródle prądowym <CourseText text="i_2" /> w ogóle nie znamy napięcia! Gdybyśmy chcieli napisać osobne równanie dla oczka III albo IV, zatrzymalibyśmy się na <CourseText text="i_2" /> z nową niewiadomą <CourseText text="U_{i2}" />. Zamiast tego <strong>omijamy środkową gałąź z <CourseText text="i_2" /></strong> i robimy jedną dużą pętlę dookoła III + IV zgodnie z zegarem:</p>
        <ol>
          <li>W górę przez <CourseText text="R_2 = 1 Ω" /> (brzeg, należy tylko do III): <KatexMath tex={String.raw`1 \cdot I_{III} = I_{IV} + 4`} /></li>
          <li>W prawo przez <CourseText text="R_1 = 2 Ω" /> (wspólny z oczkiem I): <KatexMath tex={String.raw`2\,(I_{III} - I_I) = 2\,(I_{IV} + 4 - I_I)`} /></li>
          <li>W prawo przez <CourseText text="R_3 = 1 Ω" /> (wspólny z oczkiem II): <KatexMath tex={String.raw`1\,(I_{IV} - I_{II}) = I_{IV} - (-j3) = I_{IV} + j3`} /></li>
          <li>W dół przez kondensator <CourseText text="Z_C = -j0,5 Ω" /> (brzeg, należy tylko do IV): <KatexMath tex={String.raw`-j0{,}5\,I_{IV}`} /></li>
        </ol>
        <p>W tej dużej pętli nie ma żadnych źródeł napięcia, więc suma = 0. Zbieramy wszystkie <CourseText text="I_I" />, <CourseText text="I_{IV}" /> i liczby:</p>
        <KatexMath tex={String.raw`-2\,I_I + (1 + 2 + 1 - j0{,}5)\,I_{IV} + 4 + 8 + j3 = 0 \implies -2\,I_I + (4 - j0{,}5)\,I_{IV} = -12 - j3`} displayMode />
      </div>
    )}

    {stage === 5 && (
      <div>
        <p><strong>Jak policzyć układ 2 równań z „j” i nie oszaleć?</strong> Z drugiego równania wyznaczamy <CourseText text="I_{IV}" /> (przenosimy <CourseText text="-2I_I" /> na prawo):</p>
        <KatexMath tex={String.raw`I_{IV} = \frac{2\,I_I - 12 - j3}{4 - j0{,}5}`} displayMode />
        <p>Wstawiamy to do pierwszego równania <CourseText text="(2 + j6)I_I - 2I_{IV} = 27" /> i żeby zniknął brzydki ułamek, mnożymy obustronnie przez <CourseText text="(4 - j0,5)" />. Policzmy uważnie iloczyn z pamięcią o <CourseText text="j^2 = -1" />:</p>
        <KatexMath tex={String.raw`(2 + j6)(4 - j0{,}5) = 8 - j1 + j24 - j^2\cdot 3 = 8 + 3 + j23 = 11 + j23`} displayMode />
        <p>Po wymnożeniu mamy już czyste równanie liniowe na jedną niewiadomą <CourseText text="I_I" />:</p>
        <KatexMath tex={String.raw`(11 + j23)\,I_I - 2\,(2\,I_I - 12 - j3) = 27\,(4 - j0{,}5)`} displayMode />
        <KatexMath tex={String.raw`(7 + j23)\,I_I = 84 - j19{,}5`} displayMode />
        <p><strong>Jak podzielić przez liczbę z „j”?</strong> Mnożymy górę i dół przez tzw. sprzężenie (ten sam wyraz, tylko przeciwny znak przy j, czyli <CourseText text="7 - j23" />). Dzięki temu na dole znika j i zostaje zwykła liczba <CourseText text="7^2 + 23^2 = 578" />:</p>
        <KatexMath tex={String.raw`I_I = \frac{(84 - j19{,}5)(7 - j23)}{7^2 + 23^2} = \frac{139{,}5 - j2068{,}5}{578} \approx 0{,}241 - j3{,}579\text{ A}`} displayMode />
      </div>
    )}

    {stage === 6 && (
      <div>
        <p><strong>Ostatnia prosta: wyznaczamy <CourseText text="I_m" /> i wracamy do sinusa!</strong> Przez cewkę <CourseText text="L" /> strzałka <CourseText text="i_m" /> wskazuje <em>w dół</em>, czyli zgodnie z <CourseText text="I_I" /> i przeciwnie do <CourseText text="I_{II}" />:</p>
        <KatexMath tex={String.raw`I_m = I_I - I_{II} = (0{,}241 - j3{,}579) - (-j3) = 0{,}241 - j0{,}579\text{ A}`} displayMode />
        <p>Co to znaczy po ludzku? Wskazówka prądu leży w punkcie 0,241 w prawo i −0,579 w dół. Robimy dwa końcowe ruchy, żeby wrócić do funkcji czasu <CourseText text="i_m(t)" />:</p>
        <ul>
          <li><strong>Długość strzałki (wartość skuteczna RMS) z Pitagorasa:</strong> <KatexMath tex={String.raw`|I_m| = \sqrt{0{,}241^2 + (-0{,}579)^2} \approx 0{,}627\text{ A}`} /></li>
          <li><strong>Kąt opóźnienia:</strong> <KatexMath tex={String.raw`\varphi = \operatorname{atan2}(-0{,}579,\; 0{,}241) \approx -67{,}4^\circ \approx -1{,}176\text{ rad}`} /></li>
          <li><strong>Powrót do amplitudy szczytowej (mnożymy z powrotem przez √2):</strong> <KatexMath tex={String.raw`i_m(t) = 0{,}627\sqrt{2}\sin(10t - 67{,}4^\circ) \approx 0{,}887\sin(10t - 1{,}176)\text{ A}`} /></li>
        </ul>
      </div>
    )}

    {onOpenPreset && (
      <div style={{ marginTop: 14 }}>
        <button type="button" className="docs-demo-btn active" onClick={() => onOpenPreset('oczka-ac-superoczko', true)}>
          <ExternalLink size={14} />
          <span>Otwórz ten dokładny obwód w symulatorze</span>
        </button>
      </div>
    )}
  </div>;
}
