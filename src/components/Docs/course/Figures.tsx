import type { ReactNode } from 'react';
import { CourseText } from './CourseText';

function Wire({ d }: { d: string }) {
  return <path d={d} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />;
}
function Dot({ x, y }: { x: number; y: number }) {
  return <circle cx={x} cy={y} r="3.5" fill="currentColor" />;
}
function Label({ x, y, children }: { x: number; y: number; children: ReactNode }) {
  return <text x={x} y={y} textAnchor="middle" fill="currentColor">{children}</text>;
}
function Resistor({ x, y, vertical = false, label }: { x: number; y: number; vertical?: boolean; label: string }) {
  return <><rect x={x - 19} y={y - 6} width="38" height="12" transform={vertical ? `rotate(90 ${x} ${y})` : undefined} className="course-symbol" /><Label x={vertical ? x + 24 : x} y={vertical ? y + 5 : y - 14}>{label}</Label></>;
}
function Supply({ x, y, label }: { x: number; y: number; label: string }) {
  return <><circle cx={x} cy={y} r="16" className="course-symbol" /><Wire d={`M${x} ${y + 9}v-18m-5 5 5-5 5 5`} /><Label x={x - 28} y={y + 4}>{label}</Label></>;
}

export type FigureId = 'hydraulic' | 'loaded-rc' | 'line-cell' | 'bridge' | 'networks' | 'scattering' | 'ports' | 'sources' | 'arrows' | 'node' | 'star' | 'divider' | 'ladder' | 'meshes' | 'meshes-4-ac' | 'ac' | 'pulse' | 'switch';
export function Figure({ kind, shuntFirst = false, drawingOnly = false }: { kind: FigureId; shuntFirst?: boolean; drawingOnly?: boolean }) {
  let drawing: ReactNode;
  let caption: string;
  switch (kind) {
    case 'hydraulic':
      caption = 'Porównanie pętli wodnej i prostego obwodu elektrycznego: pompa odpowiada baterii (U_0), strumień wody to prąd (I), a zwężenie rury pełni rolę opornika (R).';
      drawing = <>
        <path d="M52 50H148V64L142 74V88L148 98V118H52Z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
        <path d="M156 64L162 74V88L156 98" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
        <circle cx="52" cy="84" r="15" className="course-symbol" />
        <Wire d="M44 84h16M52 76v16M84 40h28l-6-4m6 4-6 4" />
        <Label x={100} y={29}>woda</Label>
        <Label x={52} y={137}>pompa</Label>
        <Label x={152} y={137}>zwężenie</Label>
        <Label x={190} y={88}>↔</Label>
        <Wire d="M236 50H334V118H236Z" />
        <Supply x={236} y={84} label="U₀" />
        <Wire d="M270 40h28l-6-4m6 4-6 4" />
        <Resistor x={334} y={84} vertical label="R" />
        <Label x={284} y={29}>prąd I</Label>
        <Label x={236} y={137}>bateria</Label>
        <Label x={334} y={137}>opornik</Label>
      </>;
      break;
    case 'loaded-rc':
      caption = 'Za szeregowym opornikiem R_1 znajdują się dwie równoległe gałęzie: kondensator C oraz podłączony odbiornik R_2.';
      drawing = <><Wire d="M56 133V45H304V133ZM202 45v39m0 9v40m-16-49h32m-32 9h32"/><Supply x={56} y={90} label="E"/><Resistor x={132} y={45} label="R₁"/><Resistor x={304} y={90} vertical label="R₂"/><Label x={231} y={93}>C</Label><Dot x={202} y={45}/><Dot x={202} y={133}/></>;
      break;
    case 'line-cell':
      caption = 'Cienki wycinek linii długiej o długości Δz. Wzdłuż przewodów działają opór R′Δz i indukcyjność L′Δz, a między przewodami upływ G′Δz oraz pojemność C′Δz.';
      drawing = <><Wire d="M22 51H125c0-16 13-16 13 0c0-16 13-16 13 0c0-16 13-16 13 0H357M22 130H357M219 51v79M296 51v34m0 8v37m-13-45h26m-26 8h26"/>
        <Resistor x={74} y={51} label="R′Δz"/><Label x={145} y={33}>L′Δz</Label>
        <Resistor x={219} y={89} vertical label="G′Δz"/><Label x={337} y={94}>C′Δz</Label>
        {[219,296].map(x=><g key={x}><Dot x={x} y={51}/><Dot x={x} y={130}/></g>)}
        <Label x={25} y={152}>z</Label><Label x={337} y={152}>z + Δz</Label></>;
      break;
    case 'bridge':
      caption = 'Mostek tworzą dwa równoległe dzielniki napięcia. Przez poprzeczny opornik między punktami A i B prąd płynie tylko wtedy, gdy ich potencjały V_A i V_B są różne.';
      drawing = <><Wire d="M75 25H285V145H75ZM116 25V145M116 85H285"/>
        <Supply x={75} y={85} label="E"/><Resistor x={116} y={54} vertical label="R₁"/><Resistor x={116} y={116} vertical label="R₂"/>
        <Resistor x={285} y={54} vertical label="R₃"/><Resistor x={285} y={116} vertical label="R₄"/><Resistor x={201} y={85} label="R"/>
        <Dot x={116} y={85}/><Dot x={285} y={85}/><Label x={130} y={82}>A</Label><Label x={271} y={82}>B</Label></>;
      break;
    case 'networks':
      caption = 'Dwa najczęstsze kształty czwórników: po lewej układ T ze wspólną nogą Z_m, a po prawej układ Π z jedną gałęzią górną i dwiema poprzecznymi.';
      drawing = <><Wire d="M12 52H178M12 126H178M94 52V126M204 52H368M204 126H368M221 52V126M350 52V126"/>
        <Resistor x={53} y={52} label="Za"/><Resistor x={138} y={52} label="Zb"/><Resistor x={94} y={90} vertical label="Zm"/>
        <Resistor x={285} y={52} label="Zs"/><Resistor x={221} y={90} vertical label="Z₁"/><Resistor x={350} y={90} vertical label="Z₂"/>
        {[94,221,350].map(x=><g key={x}><Dot x={x} y={52}/><Dot x={x} y={126}/></g>)}
        <Label x={94} y={149}>T</Label><Label x={285} y={149}>Π</Label></>;
      break;
    case 'scattering':
      caption = 'Graf fal w układzie o dwóch portach. Strzałki poziome opisują odbicia od wrót, a ukośne pokazują przejście sygnału na drugą stronę.';
      drawing = <><Wire d="M60 35H316m-8-5 8 5-8 5M60 130H316m-8-5 8 5-8 5M60 35l256 95-7-8m7 8-11 1M60 130l256-95-11-1m11 1-7 8"/>
        <Label x={41} y={40}>a₁</Label><Label x={41} y={135}>a₂</Label><Label x={335} y={40}>b₁</Label><Label x={335} y={135}>b₂</Label>
        <Label x={190} y={28}>S₁₁</Label><Label x={190} y={150}>S₂₂</Label><Label x={122} y={53}>S₂₁</Label><Label x={122} y={126}>S₁₂</Label></>;
      break;
    case 'ports':
      caption = 'Umowne znaki w czwórniku: prądy I_1 i I_2 wpływają do wnętrza górnymi zaciskami, a napięcia U_1 i U_2 mierzymy strzałkami skierowanymi w górę.';
      drawing = <><Wire d="M56 59H322M56 119H322"/><rect x={127} y={36} width={126} height={105} rx={4} className="course-symbol"/><Label x={190} y={93}>I = YU</Label><Wire d="M80 53l7 6-7 6m218-12-7 6 7 6M66 110V72m-5 5 5-5 5 5M315 110V72m-5 5 5-5 5 5"/><Label x={89} y={43}>I₁</Label><Label x={294} y={43}>I₂</Label><Label x={44} y={94}>U₁</Label><Label x={339} y={94}>U₂</Label></>;
      break;
    case 'sources':
      caption = 'Dwa równoważne modele tego samego źródła rzeczywistego: po lewej układ Thévenina, po prawej układ Nortona. Odbiornik na zaciskach A i B zobaczy identyczne warunki.';
      drawing = <><Wire d="M66 128V50H151M66 128H151M221 128V50H337M221 128H337M281 50v78"/><Supply x={66} y={92} label="E"/><Resistor x={107} y={50} label="Rg"/><Resistor x={281} y={90} vertical label="Rg"/><circle cx={221} cy={92} r={16} className="course-symbol"/><Wire d="M219 102V82m-4 5 4-5 4 5M224 102V82"/><Label x={201} y={96}>J</Label><Dot x={281} y={50}/><Dot x={281} y={128}/>
        {[151,337].map(x=><g key={x}><Dot x={x} y={50}/><Dot x={x} y={128}/><Label x={x+10} y={54}>A</Label><Label x={x+10} y={133}>B</Label></g>)}</>;
      break;
    case 'arrows':
      caption = 'Konwencja odbiornikowa na elemencie: prąd i wpływa do zacisku A ze znakiem plus, a strzałka napięcia U_AB wskazuje właśnie ten wyższy potencjał.';
      drawing = <><Wire d="M66 91H310M96 62h40m-7-5 7 5-7 5M240 128H130m7-5-7 5 7 5" /><Dot x={66} y={91}/><Dot x={310} y={91}/><Resistor x={188} y={91} label="R" /><Label x={50} y={96}>A</Label><Label x={325} y={96}>B</Label><Label x={93} y={51}>i</Label><Label x={184} y={150}>UAB</Label><Label x={77} y={118}>+</Label><Label x={301} y={118}>−</Label></>;
      break;
    case 'star':
      caption = 'Te same trzy zaciski A, B i C można połączyć w trójkąt (opory na bokach) albo w gwiazdę (trzy ramiona zbiegające się w jednym środku).';
      drawing = <><Wire d="M96 37L43 124H149ZM282 37V90L229 124M282 90l53 34" />
        <g transform="translate(69.5 80.5) rotate(-59)"><rect x="-15" y="-5" width="30" height="10" className="course-symbol" /></g>
        <g transform="translate(122.5 80.5) rotate(59)"><rect x="-15" y="-5" width="30" height="10" className="course-symbol" /></g>
        <g transform="translate(255.5 107) rotate(-33)"><rect x="-15" y="-5" width="30" height="10" className="course-symbol" /></g>
        <g transform="translate(308.5 107) rotate(33)"><rect x="-15" y="-5" width="30" height="10" className="course-symbol" /></g>
        <rect x="81" y="119" width="30" height="10" className="course-symbol"/><rect x="277" y="51" width="10" height="24" className="course-symbol"/><Dot x={282} y={90}/>
        {[96,282].map(x => <g key={x}><Dot x={x} y={37}/><Dot x={x-53} y={124}/><Dot x={x+53} y={124}/><Label x={x} y={26}>A</Label><Label x={x-53} y={148}>B</Label><Label x={x+53} y={148}>C</Label></g>)}<Label x={190} y={93}>⇄</Label></>;
      break;
    case 'node':
      caption = 'Przykładowy węzeł A w metodzie potencjałów węzłowych: dolny przewód przyjmujemy jako poziom odniesienia 0 V i bilansujemy prądy przy węźle A.';
      drawing = <><Wire d="M66 135V46H302V135ZM204 46v89" /><Supply x={66} y={92} label="12 V"/><Resistor x={132} y={46} label="3 Ω"/><Resistor x={204} y={92} vertical label="6 Ω"/><circle cx={302} cy={92} r={16} className="course-symbol"/><Wire d="M299 104V80m-4 5 4-5 4 5M305 104V80"/><Dot x={204} y={46}/><Dot x={204} y={135}/><Label x={204} y={32}>A</Label><Label x={204} y={156}>0 V</Label><Label x={342} y={96}>1 A</Label></>;
      break;
    case 'divider':
      caption = 'Klasyczny dzielnik napięcia: między punktem A i dolną szyną odniesienia B odbieramy część napięcia zasilającego E.';
      drawing = <><Wire d="M75 132V50H252V132Z" /><Supply x={75} y={93} label="E" /><Resistor x={166} y={50} label="R₁" /><Resistor x={252} y={93} vertical label="R₂" /><Wire d="M252 50h48m-48 82h48" /><Dot x={252} y={50} /><Dot x={252} y={132} /><Label x={312} y={55}>A</Label><Label x={312} y={138}>B</Label></>;
      break;
    case 'ladder':
      caption = shuntFirst ? 'Drabinka zaczynająca się od gałęzi poprzecznej: pierwsza droga do dolnej szyny leży od razu między zaciskami A i B.' : 'Drabinka zaczynająca się od szeregowego opornika R, za którym prąd może skręcić w dół lub płynąć dalej w prawo.';
      drawing = <><Wire d="M35 55H350M35 135H350" />{[110, 211, 312].map(x => <g key={x}><Wire d={`M${x} 55v80`} /><Resistor x={x} y={95} vertical label="6R" /><Dot x={x} y={55} /><Dot x={x} y={135} /></g>)}{(shuntFirst ? [161, 262] : [70, 161, 262]).map(x => <Resistor key={x} x={x} y={55} label="R" />)}<Label x={25} y={60}>A</Label><Label x={25} y={139}>B</Label><Label x={362} y={60}>…</Label></>;
      break;
    case 'meshes':
      caption = 'Dwa oczka ze strzałkami obiegu zgodnymi z ruchem wskazówek zegara: przez środkowy opornik R_w prąd I_1 płynie w dół, a prąd I_2 w górę.';
      drawing = <><Wire d="M65 135V48H314V135ZM188 48v87" /><Supply x={65} y={93} label="E" /><Resistor x={124} y={48} label="R₁" /><Resistor x={253} y={48} label="R₂" /><Resistor x={188} y={92} vertical label="Rw" /><Dot x={188} y={48} /><Dot x={188} y={135} /><Label x={124} y={100}>I₁ ↻</Label><Label x={257} y={100}>I₂ ↻</Label></>;
      break;
    case 'meshes-4-ac':
      caption = 'Cztery oczka AC z cewką L, kondensatorem C oraz dwoma źródłami prądowymi: brzegowym i_1(t) oraz wewnętrznym i_2(t) tworzącym superoczko III+IV.';
      drawing = <FourMeshAcDrawing stage={0} />;
      break;
    case 'ac':
      caption = 'Obwód prądu przemiennego: cały prąd przepływa najpierw przez kondensator C, a potem w węźle dzieli się między opornik R i cewkę L.';
      drawing = <><Wire d="M67 135V52H142M150 52H308V72M308 113V135H67M221 52v83M142 39v26m8-26v26M308 72c-18 0 -18 13 0 13c-18 0 -18 14 0 14c-18 0 -18 14 0 14" /><Supply x={67} y={94} label="E" /><Resistor x={221} y={94} vertical label="R" /><Label x={146} y={30}>C</Label><Label x={329} y={98}>L</Label><Dot x={221} y={52} /><Dot x={221} y={135} /></>;
      break;
    case 'switch':
      caption = 'Przed chwilą t = 0 klucz K jest zamknięty. W chwili t = 0 otwieramy go i odłączamy opornik R_0, a kondensator C zaczyna ładować się dalej przez opornik R.';
      drawing = <><Wire d="M67 137V46H307V87m0 7v43H67M294 87h26m-26 7h26M214 46v13m0 24v54m0-54 15-24" /><Supply x={67} y={91} label="E" /><Resistor x={140} y={46} label="R" /><Resistor x={214} y={111} vertical label="R₀" /><Dot x={214} y={46} /><Dot x={214} y={137} /><Label x={191} y={72}>K</Label><Label x={337} y={94}>C</Label></>;
      break;
    case 'pulse':
      caption = 'Wykres napięcia z zadania: przed t = 0 wynosi zero, w t = 0 skacze do 2 V, między 1 s a 2 s rośnie do 4 V, a w t = 3 s spada do zera.';
      drawing = <><Wire d="M42 138V19M32 130H350" />{[0, 1, 2, 3, 4].map(t => <Label key={t} x={42 + 69*t} y={150}>{t}</Label>)}<Label x={26} y={88}>2</Label><Label x={26} y={42}>4</Label><Label x={51} y={16}>u [V]</Label><Label x={350} y={152}>t [s]</Label><path d="M42 130V84H111L180 38H249V130H332" className="course-trace" /></>;
  }
  if (drawingOnly) return <>{drawing}</>;
  return <figure className="course-figure"><svg viewBox={kind === 'meshes-4-ac' ? '0 0 390 212' : '0 0 380 165'} role="img" aria-label={caption}>{drawing}</svg><figcaption><CourseText text={caption} /></figcaption></figure>;
}

export interface ResistorNetwork {
  shuntFirst: boolean;
  mirrored: boolean;
  voltage: number;
  r1: number;
  r2: number;
  r3: number;
}

function CurrentSourceDouble({ x, y, down = false, label }: { x: number; y: number; down?: boolean; label: string }) {
  return <>
    <circle cx={x} cy={y} r="15" className="course-symbol" />
    <circle cx={x} cy={y} r="11" fill="none" stroke="currentColor" strokeWidth="1.4" />
    {down
      ? <Wire d={`M${x} ${y - 8}v16m-4-5 4 5 4-5`} />
      : <Wire d={`M${x} ${y + 8}v-16m-4 5 4-5 4 5`} />}
    <Label x={x + 28} y={y + 4}>{label}</Label>
  </>;
}

function FourMeshAcDrawing({ stage }: { stage: number }) {
  return <>
    {/* Top & bottom outer wires + middle horizontal + middle vertical */}
    <Wire d="M72 32H320V192H72ZM72 112H320M196 32V52M196 94V192" />
    {/* Capacitor plates on right-bottom (320, 112..192) */}
    <rect x="310" y="146" width="20" height="12" fill="var(--bg-subtle)" stroke="none" />
    <Wire d="M307 146h26M307 158h26" />
    {/* Inductor coils on middle-top (196, 52..94) */}
    <path d="M196 52c-16 0-16 14 0 14c-16 0-16 14 0 14c-16 0-16 14 0 14" fill="none" stroke="currentColor" strokeWidth="2" />
    {/* Highlight overlays per interactive step */}
    {stage === 2 && <>
      <rect x="204" y="38" width="108" height="68" rx="6" fill="var(--accent-soft, rgba(59,130,246,0.14))" stroke="var(--accent)" strokeWidth="2" strokeDasharray="5 3" />
      <rect x="174" y="122" width="44" height="62" rx="6" fill="rgba(245,158,11,0.16)" stroke="var(--amber, #d97706)" strokeWidth="2" />
    </>}
    {stage === 3 && (
      <path d="M72 112V32H196V112Z" fill="var(--accent-soft, rgba(59,130,246,0.14))" stroke="var(--accent)" strokeWidth="3.2" strokeLinejoin="round" />
    )}
    {stage === 4 && <>
      <path d="M72 192V112H320V192Z" fill="var(--accent-soft, rgba(59,130,246,0.12))" stroke="var(--accent)" strokeWidth="3.2" strokeLinejoin="round" />
      <line x1="178" y1="136" x2="214" y2="168" stroke="var(--amber, #d97706)" strokeWidth="2.5" />
      <line x1="214" y1="136" x2="178" y2="168" stroke="var(--amber, #d97706)" strokeWidth="2.5" />
    </>}
    {(stage === 5 || stage === 6) && (
      <rect x="172" y="36" width="52" height="72" rx="6" fill="var(--accent-soft, rgba(59,130,246,0.16))" stroke="var(--accent)" strokeWidth="2" />
    )}
    {/* Components */}
    <Supply x={72} y={72} label="e" />
    <Resistor x={72} y={152} vertical label="" />
    <Label x={44} y={156}>R₂</Label>
    <Resistor x={134} y={112} label="R₁" />
    <Resistor x={258} y={112} label="R₃" />
    <CurrentSourceDouble x={320} y={72} label="i₁" />
    <CurrentSourceDouble x={196} y={152} down label="i₂" />
    <Label x={170} y={77}>L</Label>
    <Label x={346} y={156}>C</Label>
    {/* Target current i_m(t) arrow down through L */}
    <path d="M210 38v22m-4-5 4 5 4-5" fill="none" stroke="var(--accent)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    <text x="229" y="53" textAnchor="middle" fill="var(--accent)" fontWeight="700" fontSize="13">iₘ(t)</text>
    {/* Junction dots */}
    <Dot x={196} y={32} /><Dot x={72} y={112} /><Dot x={196} y={112} /><Dot x={320} y={112} /><Dot x={196} y={192} />
    {/* Mesh labels */}
    <Label x={126} y={77}>I ↻</Label>
    <Label x={258} y={77}>II ↻</Label>
    <Label x={126} y={160}>III ↻</Label>
    <Label x={258} y={160}>IV ↻</Label>
  </>;
}

export function FourMeshAcFigure({ stage = 0, caption }: { stage?: number; caption: string }) {
  return <figure className="course-figure">
    <svg viewBox="0 0 390 212" role="img" aria-label={caption}>
      <FourMeshAcDrawing stage={stage} />
    </svg>
    <figcaption><CourseText text={caption} /></figcaption>
  </figure>;
}

export function ResistorNetworkFigure({ circuit }: { circuit: ResistorNetwork }) {
  const { shuntFirst, mirrored, voltage, r1, r2, r3 } = circuit;
  const x = (position: number) => mirrored ? 380-position : position;
  const branch = shuntFirst ? 116 : 240;
  const topology = shuntFirst ? 'R₁ równolegle do szeregowej pary R₂ i R₃' : 'R₁ szeregowo z równoległą parą R₂ i R₃';
  return <figure className="course-figure"><svg viewBox="0 0 380 155" role="img"
    aria-label={`Źródło ${voltage} V zasila ${topology}. R₁ = ${r1} Ω, R₂ = ${r2} Ω, R₃ = ${r3} Ω.`}>
    <Wire d={`M${x(55)} 130V42H${x(315)}V130ZM${x(branch)} 42v88`}/>
    <Supply x={x(55)} y={87} label="E"/>
    <Resistor x={x(branch)} y={90} vertical label={shuntFirst ? 'R₁' : 'R₂'}/>
    <Resistor x={x(178)} y={42} label={shuntFirst ? 'R₂' : 'R₁'}/>
    <Resistor x={x(315)} y={90} vertical label="R₃"/>
    <Dot x={x(branch)} y={42}/><Dot x={x(branch)} y={130}/>
  </svg><figcaption>E = {voltage} V · R₁ = {r1} Ω · R₂ = {r2} Ω · R₃ = {r3} Ω</figcaption></figure>;
}
