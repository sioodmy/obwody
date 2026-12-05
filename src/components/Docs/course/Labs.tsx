import { useState, type ReactNode } from 'react';
import { Figure } from './Figures';
import type { CourseId } from './lessons';

const number = (v: number) => v.toLocaleString('pl-PL', { maximumFractionDigits: 3 });

function Slider({ name, value, set, min, max, step = 1, unit = '' }: {
  name: string; value: number; set: (x: number) => void; min: number; max: number; step?: number; unit?: string;
}) {
  return <label className="course-slider"><span>{name} <b>{number(value)} {unit}</b></span>
    <input type="range" min={min} max={max} step={step} value={value} onChange={e => set(e.target.valueAsNumber)} />
  </label>;
}
function Readings({ values }: { values: [string, string][] }) {
  return <dl className="course-readings">{values.map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>;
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
    <g fill="currentColor" fontSize="12"><text x="10" y="15">{yAxis}</text><text x="15" y="35">{number(yMax)}</text><text x="15" y="142">{number(yMin)}</text><text x="42" y="159">0</text><text x="332" y="159" textAnchor="end">{number(xMax)} {xAxis}</text></g>
  </svg><figcaption>{title}</figcaption></figure>;
}
function DividerLab() {
  const [r, setR] = useState(4);
  const i = 12/(2+r);
  return <><p>Źródło ma 12 V, a R₁ = 2 kΩ. Przewidź, czy podwojenie dolnego oporu podwoi napięcie wyjścia. Potem sprawdź sumę obu spadków.</p><Figure kind="divider" />
    <Slider name="Dolny rezystor R₂" value={r} set={setR} min={1} max={12} unit="kΩ" />
    <Readings values={[[ 'Prąd obu rezystorów', number(i)+' mA'], ['Spadek na R₁', number(2*i)+' V'], ['U_AB', number(r*i)+' V']]} /></>;
}
function LadderLab() {
  const [n, setN] = useState(1);
  const [shunt, setShunt] = useState(false);
  let resistance = shunt ? 6 : 7; // Jedno ogniwo, koniec otwarty.
  for (let k=1; k<n; k++) resistance = shunt ? 6*(1+resistance)/(7+resistance) : 1+6*resistance/(6+resistance);
  return <><p>Przyjmij R = 1 Ω. Rysunek pokazuje wzór powtarzania. Dołączaj kolejne ogniwa do sieci z otwartym końcem i sprawdź, do jakiej wartości zbliża się pomiar.</p>
    <Figure kind="ladder" shuntFirst={shunt} />
    <label className="course-check"><input type="checkbox" checked={shunt} onChange={e => setShunt(e.target.checked)} />Zacznij od gałęzi poprzecznej 6R</label>
    <Slider name="Liczba ogniw" value={n} set={setN} min={1} max={12} />
    <Readings values={[[ 'Opór skończonej sieci', number(resistance)+' Ω'], ['Równanie graniczne', shunt ? 'X = 6 ∥ (1 + X)' : 'X = 1 + (6 ∥ X)']]} /></>;
}
function MeshLab() {
  const [rw, setRw] = useState(2);
  const i1 = 8*(2+rw)/(8+6*rw);
  const i2 = 8*rw/(8+6*rw);
  return <><p>Lewe źródło daje 8 V, R₁ = 4 Ω, R₂ = 2 Ω. Zwiększ wspólny opór i sprawdź, jak zmienia się różnica prądów oczkowych.</p><Figure kind="meshes" />
    <Slider name="Wspólny opór" value={rw} set={setRw} min={1} max={12} unit="Ω" />
    <Readings values={[[ 'I₁', number(i1)+' A'], ['I₂', number(i2)+' A'], ['Prąd w dół przez Rw', number(i1-i2)+' A']]} /></>;
}
function PhasorLab() {
  const [w, setW] = useState(2);
  const phase = Math.atan2(w,3)*180/Math.PI;
  return <><p>Przez szeregowe R = 3 Ω i L = 1 H płynie prąd skuteczny 1 A o fazie 0°. Przesuń pulsację. Poziomy spadek na R i pionowy na L składają się na napięcie źródła.</p>
    <figure className="course-figure"><svg viewBox="0 0 380 180" role="img" aria-label="Trójkąt wskazów napięć na rezystorze i cewce">
      <path d="M66 152V15m-10 128h250" className="course-axis" />
      <path d={`M66 143h48v${-w*16}`} className="course-axis" strokeDasharray="5 3" />
      <path d={`M66 143L114 ${143-w*16}`} className="course-trace" /><circle cx="114" cy={143-w*16} r="4" className="course-marker" />
      <g fill="currentColor" fontSize="13"><text x="72" y="23">Im [V]</text><text x="276" y="162">Re [V]</text><text x="102" y="163">3 V</text><text x="125" y={146-w*16}>U = 3 + j{number(w)} V</text></g>
    </svg><figcaption>Wskaz wypadkowy biegnie od początku układu do punktu U. Kąt z dodatnią osią rzeczywistą odpowiada wyprzedzeniu napięcia względem prądu.</figcaption></figure>
    <Slider name="Pulsacja ω" value={w} set={setW} min={0.5} max={7} step={0.5} unit="rad/s" />
    <Readings values={[[ 'Napięcie skuteczne', number(Math.hypot(3,w))+' V'], ['Wyprzedzenie względem prądu', number(phase)+'°']]} /></>;
}
function RcLab() {
  const [t, setT] = useState(0);
  const [c, setC] = useState(1);
  const u = (x: number) => 12-8*Math.exp(-x/(2*c));
  return <><p>Otwórz w myślach klucz z przykładu: C zaczyna od 4 V i ładuje się do 12 V przez 2 kΩ. Ustaw czas na jedną stałą czasową. Jaka część początkowej różnicy 8 V jeszcze pozostaje?</p><Figure kind="switch" />
    <Plot title="Napięcie kondensatora po otwarciu klucza. Punkt oznacza wybraną chwilę." curve={u} yMin={0} yMax={12} xMax={10} marker={t} xAxis="s" yAxis="u [V]" />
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
  return <><p>Odtwórz okres prostokąta ±1 V o częstotliwości 1 Hz. Każdy kolejny składnik to sinus o nieparzystym numerze k i amplitudzie 4/(πk) V. Obserwuj środek połówki okresu i okolice skoku.</p>
    <Plot title="Suma harmonicznych na tle idealnego prostokąta (linia przerywana)." curve={partial} xMax={1} yMin={-1.5} yMax={1.5} xAxis="s" yAxis="u [V]" reference="M44 81V41.67H189V120.33H334V81" />
    <Slider name="Liczba sinusoid" value={n} set={setN} min={1} max={12} />
    <Readings values={[[ 'Najwyższa częstotliwość', (2*n-1)+' Hz'], ['Amplituda ostatniej składowej', number(4/(Math.PI*(2*n-1)))+' V']]} /></>;
}
function CascadeLab() {
  const [shuntFirst, setShuntFirst] = useState(false);
  const [load, setLoad] = useState(10);
  const parallel = 10*load/(10+load);
  const input = shuntFirst ? 10*(10+load)/(20+load) : 10+parallel;
  const output = 6*(shuntFirst ? load/(10+load) : parallel/input);
  return <><p>Źródło idealne utrzymuje U₁ = 6 V. Między źródłem a odbiornikiem włączono opór szeregowy 10 Ω i bocznik 10 Ω. Zamień kolejność stopni i sprawdź, który prąd płynie przez opór szeregowy.</p>
    <label className="course-check"><input type="checkbox" checked={shuntFirst} onChange={e => setShuntFirst(e.target.checked)} /> Umieść bocznik po stronie źródła</label>
    <figure className="course-figure"><svg viewBox="0 0 360 132" role="img" aria-label="Obwód dwóch stopni z obciążeniem na wyjściu">
      <path d="M42 40H310V105H42" className="course-axis"/><rect x="151" y="33" width="48" height="14" className="course-symbol"/>
      <g transform={`translate(${shuntFirst ? 87 : 241},0)`}><path d="M0 40V105" className="course-axis"/><rect x="-7" y="58" width="14" height="31" className="course-symbol"/><text x="12" y="77" fill="currentColor">10 Ω</text></g>
      <rect x="303" y="58" width="14" height="31" className="course-symbol"/>
      <g fill="currentColor"><text x="8" y="76">6 V</text><text x="154" y="25">10 Ω</text><text x="322" y="78">Rʟ</text></g>
    </svg><figcaption>{shuntFirst ? 'Bocznik na wejściu ma pełne napięcie źródła.' : 'Bocznik i odbiornik mają wspólne napięcie wyjściowe.'}</figcaption></figure>
    <Slider name="Obciążenie Rʟ" value={load} set={setLoad} min={1} max={100} unit="Ω" />
    <Readings values={[[ 'Z wejściowe', number(input)+' Ω'], ['U₂', number(output)+' V'], ['Prąd źródła', number(6/input)+' A']]} /></>;
}

function StandingWaveLab() {
  const [termination, setTermination] = useState('150');
  const [distance, setDistance] = useState(0);
  const gamma = termination === 'open' ? 1 : (Number(termination)-50)/(Number(termination)+50);
  const magnitude = Math.abs(gamma);
  const voltage = (d: number) => Math.hypot((1+gamma)*Math.cos(2*Math.PI*d), (1-gamma)*Math.sin(2*Math.PI*d));
  return <><p>Na bezstratnej linii 50 Ω fala padająca ma 1 V RMS. Wybierz zakończenie, a potem przesuń sondę od odbiornika ku źródłu. Sprawdź, co przy przejściu od zwarcia do rozwarcia dzieje się z położeniem minimum.</p>
    <label>Zakończenie linii <select value={termination} onChange={e => setTermination(e.target.value)}>
      <option value="0">Zwarcie</option><option value="50">Dopasowanie 50 Ω</option><option value="150">Rezystor 150 Ω</option><option value="open">Rozwarcie</option>
    </select></label>
    <Plot title="Moduł napięcia skutecznego w funkcji odległości od obciążenia. Punkt oznacza sondę." curve={voltage} xMax={1} yMin={0} yMax={2} xAxis="λ" yAxis="|U| [V]" marker={distance}/>
    <Slider name="Odległość od obciążenia" value={distance} set={setDistance} min={0} max={1} step={0.01} unit="λ"/>
    <Readings values={[[ 'Γ na obciążeniu', number(gamma)], ['WFS', magnitude === 1 ? '∞' : number((1+magnitude)/(1-magnitude))], ['Napięcie sondy', number(voltage(distance))+' V']]} /></>;
}

function PowerFlowLab() {
  const [reflected, setReflected] = useState(10);
  const [transmission, setTransmission] = useState(50);
  const output = (1-reflected/100)*transmission;
  const loss = 100-reflected-output;
  return <><p>Na port 1 pada 100 mW. Port 2 jest dopasowany. Ustaw odbicie na wejściu oraz część przyjętej mocy docierającą do wyjścia. Odczytaj moduły parametrów S z bilansu mocy.</p>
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
    <p>Podaj na filtr RC sinusoidę 1 V RMS. Oś pozioma pokazuje częstotliwość względem granicznej. Przesuń punkt od 0,1 do 5 i obserwuj zmianę napięcia oraz fazy.</p>
    <Plot title="Moduł transmitancji dolnoprzepustowego filtra RC." curve={gain} marker={ratio} xMax={5} yMin={0} yMax={1} xAxis="× f_g" yAxis="|H|" />
    <Slider name="Stosunek f/f_g" value={ratio} set={setRatio} min={0.1} max={5} step={0.1} />
    <Readings values={[[ 'Napięcie wyjścia', number(gain(ratio))+' V'], ['Faza', number(-Math.atan(ratio)*180/Math.PI)+'°'], ['Wzmocnienie', number(20*Math.log10(gain(ratio)))+' dB']]} /></div>;
}

export function RampExperiment() {
  const [stage, setStage] = useState(1);
  const labels = ['Dodaj rampę 2tH(t)', 'Zatrzymaj wzrost w t = 2 s', 'Wyłącz prąd w t = 3 s'];
  const paths = ['M50 132L270 20', 'M50 132L160 76H270', 'M50 132L160 76H215V132H270'];
  return <div className="course-lab"><h3>Zbuduj przebieg z zadania</h3>
    <p>Dodawaj składniki wzoru od lewej do prawej. Zobacz, który fragment wykresu zmienia każdy składnik.</p>
    <div className="course-stages">{labels.map((label,k) => <button key={label} type="button" className={'docs-demo-btn'+(stage === k+1 ? ' active' : '')} aria-pressed={stage === k+1} onClick={() => setStage(k+1)}>{k+1}. {label}</button>)}</div>
    <figure className="course-figure"><svg viewBox="0 0 340 164" role="img" aria-label={labels[stage-1]}>
      <path d="M50 15V132H291" className="course-axis"/><path d="M50 76H270M160 76v56m55-56v56" className="course-grid" fill="none" strokeDasharray="3 4"/>
      <path d={paths[stage-1]} className="course-trace"/>
      <g fill="currentColor" fontSize="12"><text x="15" y="16">i [A]</text><text x="34" y="24">8</text><text x="34" y="80">4</text><text x="45" y="149">0</text><text x="156" y="149">2</text><text x="211" y="149">3</text><text x="266" y="149">4</text><text x="289" y="148">t [s]</text></g>
    </svg><figcaption>{['i(t) = 2tH(t)', 'i(t) = 2tH(t) − 2(t−2)H(t−2)', 'i(t) = 2tH(t) − 2(t−2)H(t−2) − 4H(t−3)'][stage-1]}</figcaption></figure>
  </div>;
}
