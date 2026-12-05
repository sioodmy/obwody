import type { ReactNode } from 'react';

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

export type FigureId = 'loaded-rc' | 'line-cell' | 'bridge' | 'networks' | 'scattering' | 'ports' | 'sources' | 'arrows' | 'node' | 'star' | 'divider' | 'ladder' | 'meshes' | 'ac' | 'pulse' | 'switch';
export function Figure({ kind, shuntFirst = false, drawingOnly = false }: { kind: FigureId; shuntFirst?: boolean; drawingOnly?: boolean }) {
  let drawing: ReactNode;
  let caption: string;
  switch (kind) {
    case 'loaded-rc':
      caption = 'Za rezystorem szeregowym R₁ znajdują się równoległe gałęzie kondensatora i odbiornika R₂.';
      drawing = <><Wire d="M56 133V45H304V133ZM202 45v39m0 9v40m-16-49h32m-32 9h32"/><Supply x={56} y={90} label="E"/><Resistor x={132} y={45} label="R₁"/><Resistor x={304} y={90} vertical label="R₂"/><Label x={231} y={93}>C</Label><Dot x={202} y={45}/><Dot x={202} y={133}/></>;
      break;
    case 'line-cell':
      caption = 'Jeden odcinek linii o długości Δz. R′ i L′ opisują drogę wzdłuż przewodów, a G′ i C′ gałęzie między przewodami.';
      drawing = <><Wire d="M22 51H125c0-16 13-16 13 0c0-16 13-16 13 0c0-16 13-16 13 0H357M22 130H357M219 51v79M296 51v34m0 8v37m-13-45h26m-26 8h26"/>
        <Resistor x={74} y={51} label="R′Δz"/><Label x={145} y={33}>L′Δz</Label>
        <Resistor x={219} y={89} vertical label="G′Δz"/><Label x={337} y={94}>C′Δz</Label>
        {[219,296].map(x=><g key={x}><Dot x={x} y={51}/><Dot x={x} y={130}/></g>)}
        <Label x={25} y={152}>z</Label><Label x={337} y={152}>z + Δz</Label></>;
      break;
    case 'bridge':
      caption = 'Mostek tworzą dwa dzielniki między szynami zasilania. Przez rezystor między A i B płynie prąd proporcjonalny do V_A − V_B.';
      drawing = <><Wire d="M75 25H285V145H75ZM116 25V145M116 85H285"/>
        <Supply x={75} y={85} label="E"/><Resistor x={116} y={54} vertical label="R₁"/><Resistor x={116} y={116} vertical label="R₂"/>
        <Resistor x={285} y={54} vertical label="R₃"/><Resistor x={285} y={116} vertical label="R₄"/><Resistor x={201} y={85} label="R"/>
        <Dot x={116} y={85}/><Dot x={285} y={85}/><Label x={130} y={82}>A</Label><Label x={271} y={82}>B</Label></>;
      break;
    case 'networks':
      caption = 'Po lewej układ T ze wspólnym ramieniem Zm. Po prawej układ Π z gałęzią szeregową pomiędzy dwiema poprzecznymi.';
      drawing = <><Wire d="M12 52H178M12 126H178M94 52V126M204 52H368M204 126H368M221 52V126M350 52V126"/>
        <Resistor x={53} y={52} label="Za"/><Resistor x={138} y={52} label="Zb"/><Resistor x={94} y={90} vertical label="Zm"/>
        <Resistor x={285} y={52} label="Zs"/><Resistor x={221} y={90} vertical label="Z₁"/><Resistor x={350} y={90} vertical label="Z₂"/>
        {[94,221,350].map(x=><g key={x}><Dot x={x} y={52}/><Dot x={x} y={126}/></g>)}
        <Label x={94} y={149}>T</Label><Label x={285} y={149}>Π</Label></>;
      break;
    case 'scattering':
      caption = 'Graf fal. Poziome gałęzie opisują odbicia, ukośne transmisję. Każda strzałka biegnie od fali padającej do wychodzącej.';
      drawing = <><Wire d="M60 35H316m-8-5 8 5-8 5M60 130H316m-8-5 8 5-8 5M60 35l256 95-7-8m7 8-11 1M60 130l256-95-11-1m11 1-7 8"/>
        <Label x={41} y={40}>a₁</Label><Label x={41} y={135}>a₂</Label><Label x={335} y={40}>b₁</Label><Label x={335} y={135}>b₂</Label>
        <Label x={190} y={28}>S₁₁</Label><Label x={190} y={150}>S₂₂</Label><Label x={122} y={53}>S₂₁</Label><Label x={122} y={126}>S₁₂</Label></>;
      break;
    case 'ports':
      caption = 'Każdy prąd odniesienia wpływa do czwórnika przez górny zacisk swoich wrót. Oba napięcia mierzymy od dolnego zacisku do górnego.';
      drawing = <><Wire d="M56 59H322M56 119H322"/><rect x={127} y={36} width={126} height={105} rx={4} className="course-symbol"/><Label x={190} y={93}>I = YU</Label><Wire d="M80 53l7 6-7 6m218-12-7 6 7 6M66 110V72m-5 5 5-5 5 5M315 110V72m-5 5 5-5 5 5"/><Label x={89} y={43}>I₁</Label><Label x={294} y={43}>I₂</Label><Label x={44} y={94}>U₁</Label><Label x={339} y={94}>U₂</Label></>;
      break;
    case 'sources':
      caption = 'Po lewej źródło Thévenina, po prawej Nortona. Odbiornik podłączony do A i B ma takie samo napięcie i prąd w obu modelach.';
      drawing = <><Wire d="M66 128V50H151M66 128H151M221 128V50H337M221 128H337M281 50v78"/><Supply x={66} y={92} label="E"/><Resistor x={107} y={50} label="Rg"/><Resistor x={281} y={90} vertical label="Rg"/><circle cx={221} cy={92} r={16} className="course-symbol"/><Wire d="M219 102V82m-4 5 4-5 4 5M224 102V82"/><Label x={201} y={96}>J</Label><Dot x={281} y={50}/><Dot x={281} y={128}/>
        {[151,337].map(x=><g key={x}><Dot x={x} y={50}/><Dot x={x} y={128}/><Label x={x+10} y={54}>A</Label><Label x={x+10} y={133}>B</Label></g>)}</>;
      break;
    case 'arrows':
      caption = 'Konwencja odbiornikowa. Prąd odniesienia płynie od A do B, a strzałka napięcia U_AB wskazuje zacisk A.';
      drawing = <><Wire d="M66 91H310M96 62h40m-7-5 7 5-7 5M240 128H130m7-5-7 5 7 5" /><Dot x={66} y={91}/><Dot x={310} y={91}/><Resistor x={188} y={91} label="R" /><Label x={50} y={96}>A</Label><Label x={325} y={96}>B</Label><Label x={93} y={51}>i</Label><Label x={184} y={150}>U_AB</Label><Label x={77} y={118}>+</Label><Label x={301} y={118}>−</Label></>;
      break;
    case 'star':
      caption = 'Ten sam zestaw zacisków A, B i C. Po lewej każdy bok łączy dwa zaciski. Po prawej każde ramię prowadzi od zacisku do środka gwiazdy.';
      drawing = <><Wire d="M96 37L43 124H149ZM282 37V90L229 124M282 90l53 34" />
        <g transform="translate(69.5 80.5) rotate(-59)"><rect x="-15" y="-5" width="30" height="10" className="course-symbol" /></g>
        <g transform="translate(122.5 80.5) rotate(59)"><rect x="-15" y="-5" width="30" height="10" className="course-symbol" /></g>
        <g transform="translate(255.5 107) rotate(-33)"><rect x="-15" y="-5" width="30" height="10" className="course-symbol" /></g>
        <g transform="translate(308.5 107) rotate(33)"><rect x="-15" y="-5" width="30" height="10" className="course-symbol" /></g>
        <rect x="81" y="119" width="30" height="10" className="course-symbol"/><rect x="277" y="51" width="10" height="24" className="course-symbol"/><Dot x={282} y={90}/>
        {[96,282].map(x => <g key={x}><Dot x={x} y={37}/><Dot x={x-53} y={124}/><Dot x={x+53} y={124}/><Label x={x} y={26}>A</Label><Label x={x-53} y={148}>B</Label><Label x={x+53} y={148}>C</Label></g>)}<Label x={190} y={93}>⇄</Label></>;
      break;
    case 'node':
      caption = 'Węzeł A z przykładu MNW. Źródło prądowe wstrzykuje prąd w A. Opory prowadzą do znanych potencjałów +12 V i 0 V.';
      drawing = <><Wire d="M66 135V46H302V135ZM204 46v89" /><Supply x={66} y={92} label="12 V"/><Resistor x={132} y={46} label="3 Ω"/><Resistor x={204} y={92} vertical label="6 Ω"/><circle cx={302} cy={92} r={16} className="course-symbol"/><Wire d="M299 104V80m-4 5 4-5 4 5M305 104V80"/><Dot x={204} y={46}/><Dot x={204} y={135}/><Label x={204} y={32}>A</Label><Label x={204} y={156}>0 V</Label><Label x={342} y={96}>1 A</Label></>;
      break;
    case 'divider':
      caption = 'Dzielnik napięcia. Punkt A łączy dwa rezystory, a B jest węzłem odniesienia.';
      drawing = <><Wire d="M75 132V50H252V132Z" /><Supply x={75} y={93} label="E" /><Resistor x={166} y={50} label="R₁" /><Resistor x={252} y={93} vertical label="R₂" /><Wire d="M252 50h48m-48 82h48" /><Dot x={252} y={50} /><Dot x={252} y={132} /><Label x={312} y={55}>A</Label><Label x={312} y={138}>B</Label></>;
      break;
    case 'ladder':
      caption = shuntFirst ? 'Pierwsza gałąź poprzeczna leży bezpośrednio między zaciskami A i B.' : 'Od zacisku A do pierwszego rozgałęzienia prąd musi przejść przez R.';
      drawing = <><Wire d="M35 55H350M35 135H350" />{[110, 211, 312].map(x => <g key={x}><Wire d={`M${x} 55v80`} /><Resistor x={x} y={95} vertical label="6R" /><Dot x={x} y={55} /><Dot x={x} y={135} /></g>)}{(shuntFirst ? [161, 262] : [70, 161, 262]).map(x => <Resistor key={x} x={x} y={55} label="R" />)}<Label x={25} y={60}>A</Label><Label x={25} y={139}>B</Label><Label x={362} y={60}>…</Label></>;
      break;
    case 'meshes':
      caption = 'Oba prądy oczkowe mają zwrot zgodny z ruchem wskazówek zegara. We wspólnym oporze płyną przeciwnie.';
      drawing = <><Wire d="M65 135V48H314V135ZM188 48v87" /><Supply x={65} y={93} label="E" /><Resistor x={124} y={48} label="R₁" /><Resistor x={253} y={48} label="R₂" /><Resistor x={188} y={92} vertical label="Rw" /><Dot x={188} y={48} /><Dot x={188} y={135} /><Label x={124} y={100}>I₁ ↻</Label><Label x={257} y={100}>I₂ ↻</Label></>;
      break;
    case 'ac':
      caption = 'Prąd wejściowy przechodzi przez C, a w zaznaczonym węźle dzieli się między R i L.';
      drawing = <><Wire d="M67 135V52H142M150 52H308V72M308 113V135H67M221 52v83M142 39v26m8-26v26M308 72c-18 0 -18 13 0 13c-18 0 -18 14 0 14c-18 0 -18 14 0 14" /><Supply x={67} y={94} label="E" /><Resistor x={221} y={94} vertical label="R" /><Label x={146} y={30}>C</Label><Label x={329} y={98}>L</Label><Dot x={221} y={52} /><Dot x={221} y={135} /></>;
      break;
    case 'switch':
      caption = 'Przed t = 0 klucz jest zamknięty. Po otwarciu klucza znika gałąź R₀, a kondensator nadal jest zasilany przez R.';
      drawing = <><Wire d="M67 137V46H307V87m0 7v43H67M294 87h26m-26 7h26M214 46v13m0 24v54m0-54 15-24" /><Supply x={67} y={91} label="E" /><Resistor x={140} y={46} label="R" /><Resistor x={214} y={111} vertical label="R₀" /><Dot x={214} y={46} /><Dot x={214} y={137} /><Label x={191} y={72}>K</Label><Label x={337} y={94}>C</Label></>;
      break;
    case 'pulse':
      caption = 'Przebieg do zadania. Na osi poziomej czas w sekundach, na pionowej napięcie w woltach.';
      drawing = <><Wire d="M42 138V19M32 130H350" />{[0, 1, 2, 3, 4].map(t => <Label key={t} x={42 + 69*t} y={150}>{t}</Label>)}<Label x={26} y={88}>2</Label><Label x={26} y={42}>4</Label><Label x={51} y={16}>u [V]</Label><Label x={350} y={152}>t [s]</Label><path d="M42 130V84H111L180 38H249V130H332" className="course-trace" /></>;
  }
  if (drawingOnly) return <>{drawing}</>;
  return <figure className="course-figure"><svg viewBox="0 0 380 165" role="img" aria-label={caption}>{drawing}</svg><figcaption>{caption}</figcaption></figure>;
}

export interface ResistorNetwork {
  shuntFirst: boolean;
  mirrored: boolean;
  voltage: number;
  r1: number;
  r2: number;
  r3: number;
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
