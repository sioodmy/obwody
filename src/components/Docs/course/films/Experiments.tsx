import { renderSvgMath } from '../CourseText';

const cyan='#78daee', amber='#ffcb75', pink='#ed97ab', ink='#f1eadb', bg='#15232c';
const tau=2*Math.PI;
const format=(v:number)=>v.toFixed(1).replace('.',',');
const clamp=(x:number)=>Math.min(1,Math.max(0,x));

export function HydraulicLoop({ progress, broken = false }: { progress: number; broken?: boolean }) {
  const cut = 0.35;
  const openRatio = broken ? clamp((progress - cut) / 0.22) : 0;
  const flowProgress = broken ? Math.min(progress, cut) : progress;
  const angle = (flowProgress * 720) % 360;
  const loopLength = 2 * (174 + 132);
  const waterPoint = (offset: number): [number, number] => {
    const s = ((offset % loopLength) + loopLength) % loopLength;
    if (s < 174) return [72 + s, 79];
    if (s < 174 + 132) return [246, 79 + (s - 174)];
    if (s < 348 + 132) return [246 - (s - 174 - 132), 211];
    return [72, 211 - (s - 348 - 132)];
  };
  const elecPoint = (offset: number): [number, number] => {
    const s = ((offset % loopLength) + loopLength) % loopLength;
    if (s < 174) return [404 + s, 79];
    if (s < 174 + 132) return [578, 79 + (s - 174)];
    if (s < 348 + 132) return [578 - (s - 174 - 132), 211];
    return [404, 211 - (s - 348 - 132)];
  };
  const valveColor = openRatio > 0 ? pink : cyan;
  return <>
    {broken
      ? <>
          <path d="M72 79H141M177 79H246V116L238 131V159L246 174V211H72Z" fill="none" stroke={cyan} strokeWidth="3" strokeLinejoin="round"/>
          <path d={`M141 79 L${141 + 36 * Math.cos(-openRatio * 0.85)} ${79 + 36 * Math.sin(-openRatio * 0.85)}`} fill="none" stroke={valveColor} strokeWidth="3.5" strokeLinecap="round"/>
          <circle cx="141" cy="79" r="3.5" fill={valveColor}/><circle cx="177" cy="79" r="3.5" fill={valveColor}/>
        </>
      : <path d="M72 79H246V116L238 131V159L246 174V211H72Z" fill="none" stroke={cyan} strokeWidth="3" strokeLinejoin="round"/>}
    <path d="M254 116L262 131V159L254 174" fill="none" stroke={amber} strokeWidth="2.8" strokeLinejoin="round"/>
    <circle cx="72" cy="145" r="24" fill={bg} stroke={cyan} strokeWidth="2.5"/>
    <g transform={`translate(72 145) rotate(${angle})`}>
      <path d="M-13 0H13M0 -13V13" stroke={cyan} strokeWidth="2.5" strokeLinecap="round"/>
    </g>
    {Array.from({ length: 10 }, (_, i) => {
      const [x, y] = waterPoint(loopLength * (i / 10 + flowProgress * 0.9));
      return <circle key={'w' + i} cx={x} cy={y} r="3.6" fill={openRatio > 0 ? '#6b8896' : cyan}/>;
    })}
    <text x="159" y="54" textAnchor="middle" fill={openRatio > 0 ? pink : cyan}>{broken ? 'zawór (przerwa)' : 'ciśnienie (U)'}</text>
    <text x="72" y="247" textAnchor="middle" fill={cyan}>pompa</text>
    <text x="250" y="247" textAnchor="middle" fill={amber}>zwężenie (R)</text>
    <text x="325" y="152" textAnchor="middle" fill={ink} fontSize="22">↔</text>
    {broken
      ? <>
          <path d="M404 79H473M509 79H578V211H404Z" fill="none" stroke={cyan} strokeWidth="3" strokeLinejoin="round"/>
          <path d={`M473 79 L${473 + 36 * Math.cos(-openRatio * 0.85)} ${79 + 36 * Math.sin(-openRatio * 0.85)}`} fill="none" stroke={valveColor} strokeWidth="3.5" strokeLinecap="round"/>
          <circle cx="473" cy="79" r="3.5" fill={valveColor}/><circle cx="509" cy="79" r="3.5" fill={valveColor}/>
        </>
      : <path d="M404 79H578V211H404Z" fill="none" stroke={cyan} strokeWidth="3" strokeLinejoin="round"/>}
    <circle cx="404" cy="145" r="24" fill={bg} stroke={cyan} strokeWidth="2.5"/>
    <path d="M404 157V133l-5 6m5-6 5 6" fill="none" stroke={cyan} strokeWidth="2.4" strokeLinecap="round"/>
    <rect x="568" y="118" width="20" height="54" fill={bg} stroke={amber} strokeWidth="2.5"/>
    {Array.from({ length: 10 }, (_, i) => {
      const [x, y] = elecPoint(loopLength * (i / 10 + flowProgress * 0.9));
      return <circle key={'e' + i} cx={x} cy={y} r="3.6" fill={openRatio > 0 ? '#7c6f59' : amber}/>;
    })}
    <text x="491" y="54" textAnchor="middle" fill={openRatio > 0 ? pink : amber}>{broken ? 'wyłącznik (I = 0)' : 'prąd I'}</text>
    <text x="404" y="247" textAnchor="middle" fill={cyan}>{renderSvgMath('bateria U_0')}</text>
    <text x="578" y="247" textAnchor="middle" fill={amber}>opornik R</text>
    <text x="340" y="285" textAnchor="middle" fill={openRatio > 0 ? pink : '#ece7dc'}>
      {broken ? (openRatio > 0 ? 'pętla przerwana → ruch zatrzymuje się wszędzie' : 'otwieramy zawór i przewód…') : 'zamknięta pętla przenosi energię'}
    </text>
  </>;
}

export function ArrowsCompare({ progress }: { progress: number }) {
  const leftReveal = clamp(progress * 2.2);
  const rightReveal = clamp((progress - 0.35) * 2.2);
  return <>
    <g opacity={0.35 + 0.65 * leftReveal}>
      <text x="175" y="50" textAnchor="middle" fill={cyan}>przeciwne (odbiornikowa)</text>
      <path d="M62 128H288" stroke={cyan} strokeWidth="2.6"/>
      <circle cx="62" cy="128" r="4.5" fill={cyan}/><circle cx="288" cy="128" r="4.5" fill={cyan}/>
      <rect x="142" y="114" width="66" height="28" fill="#15232c" stroke={amber} strokeWidth="2.4"/>
      <text x="175" y="134" textAnchor="middle" fill={amber}>R</text>
      <text x="62" y="106" textAnchor="middle" fill={pink}>+</text>
      <text x="288" y="106" textAnchor="middle" fill="#a7b5c1">−</text>
      <path d="M90 92H136l-8-5m8 5-8 5" fill="none" stroke={cyan} strokeWidth="2.5"/>
      <text x="112" y="81" textAnchor="middle" fill={cyan}>i</text>
      <path d="M250 174H100l10-6m-10 6 10 6" fill="none" stroke={pink} strokeWidth="2.5"/>
      <text x="175" y="200" textAnchor="middle" fill={pink}>U</text>
      <text x="175" y="240" textAnchor="middle" fill={amber} fontSize="20">U = +R · i</text>
    </g>
    <line x1="340" y1="42" x2="340" y2="245" stroke="#364654" strokeDasharray="4 6"/>
    <g opacity={0.35 + 0.65 * rightReveal}>
      <text x="505" y="50" textAnchor="middle" fill={amber}>zgodne strzałki</text>
      <path d="M392 128H618" stroke={cyan} strokeWidth="2.6"/>
      <circle cx="392" cy="128" r="4.5" fill={cyan}/><circle cx="618" cy="128" r="4.5" fill={cyan}/>
      <rect x="472" y="114" width="66" height="28" fill="#15232c" stroke={amber} strokeWidth="2.4"/>
      <text x="505" y="134" textAnchor="middle" fill={amber}>R</text>
      <text x="392" y="106" textAnchor="middle" fill="#a7b5c1">−</text>
      <text x="618" y="106" textAnchor="middle" fill={pink}>+</text>
      <path d="M420 92H466l-8-5m8 5-8 5" fill="none" stroke={cyan} strokeWidth="2.5"/>
      <text x="442" y="81" textAnchor="middle" fill={cyan}>i</text>
      <path d="M430 174H580l-10-6m10 6-10 6" fill="none" stroke={pink} strokeWidth="2.5"/>
      <text x="505" y="200" textAnchor="middle" fill={pink}>U</text>
      <text x="505" y="240" textAnchor="middle" fill={pink} fontSize="20">U = −R · i</text>
    </g>
    <text x="340" y="285" textAnchor="middle" fill="#ece7dc">grot napięcia zawsze wskazuje przyjęty plus</text>
  </>;
}

export function ChargeGate({progress}:{progress:number}) {
  const t=3*Math.min(1,progress/0.93), count=Math.floor(2*t);
  return <>
    <path d="M56 96H625M56 164H625" className="film-axis"/>
    <rect x="333" y="77" width="12" height="106" rx="6" fill={amber} opacity=".22"/>
    {Array.from({length:15},(_,i)=>{
      const x=339+(i-8+2*t)*71;
      if (x<53||x>630) return null;
      return <g key={i}><circle cx={x} cy={130} r={13} fill={x>=339?amber:cyan}/>
        <path d={`M${x-6} 130h12m-6-6v12`} stroke="#10161d" strokeWidth="2"/></g>;
    })}
    <text x="339" y="58" textAnchor="middle" fill={amber}>przekrój przewodu</text>
    <path d="M88 206h89l-11-6m11 6-11 6" fill="none" stroke={cyan} strokeWidth="2"/>
    <text x="86" y="241" fill={cyan}>i = 2 A</text>
    <text x="340" y="232" textAnchor="middle" fill={amber} className="film-matrix-cell">{count} C</text>
    <text x="602" y="232" textAnchor="end" fill="#ece7dc">{format(t)} s</text>
  </>;
}

export function Capacitor({progress,initial,final}:{progress:number;initial:number;final:number}) {
  const voltage=initial+(final-initial)*progress;
  const fraction=voltage/final;
  const curve=Array.from({length:81},(_,i)=>{
    const t=i/80*progress;
    return (354+240*t)+','+(215-122*(initial+(final-initial)*t)/final);
  }).join(' ');
  return <>
    <path d="M57 147H146m60 0h63" className="film-axis"/>
    <path d="M146 66V229M206 66V229" fill="none" stroke={cyan} strokeWidth="5"/>
    {Array.from({length:8},(_,i)=>{
      const turn=clamp(fraction*8-i);
      return <g key={i} opacity={turn} transform={`translate(0 ${i*19})`}>
        <text x={132-20*(1-turn)} y="84" textAnchor="end" fill={amber}>+</text>
        <text x={217+20*(1-turn)} y="84" fill={cyan}>−</text>
        <path d="M154 79h42l-6-3m6 3-6 3" fill="none" stroke={amber} opacity=".7"/>
      </g>;
    })}
    <path d="M354 61V215H610" className="film-axis"/>
    <polyline points={curve} stroke={amber} fill="none" strokeWidth="3.5"/>
    <circle cx={354+240*progress} cy={215-122*fraction} r="5" fill={amber}/>
    <text x="354" y="49" fill={amber}>u [V]</text><text x="605" y="238" fill="#eee">t</text>
    <text x="176" y="271" textAnchor="middle" fill={cyan}>okładki kondensatora</text>
    <text x="477" y="271" textAnchor="middle" fill={amber}>{format(voltage)} V</text>
  </>;
}

// Synteza harmonicznych. Rzut końca łańcucha oraz przebieg po prawej
// korzystają z tych samych amplitud, faz i współczynników narastania.
export function Harmonics({progress,from,to}:{progress:number;from:number;to:number}) {
  const count=from+(to-from)*progress;
  const theta=tau*(0.1+1.5*progress);
  let cx=150,cy=143;
  const links=Array.from({length:to},(_,i)=>{
    const n=2*i+1, strength=clamp(count-i);
    const radius=75*4/(Math.PI*n)*strength;
    const x=cx,y=cy;
    cx+=radius*Math.cos(n*theta);
    cy-=radius*Math.sin(n*theta);
    return <g key={n} opacity={strength}>
      <circle cx={x} cy={y} r={radius} className="film-axis" opacity=".65"/>
      <line x1={x} y1={y} x2={cx} y2={cy} stroke={i===0?cyan:amber} strokeWidth="2.4"/>
    </g>;
  });
  const trace=Array.from({length:241},(_,j)=>{
    const u=j/240;
    let height=0;
    for(let i=0;i<to;i++){
      const n=2*i+1;
      height+=clamp(count-i)*4/(Math.PI*n)*Math.sin(n*(theta-u*tau));
    }
    return (328+300*u)+','+(143-75*height);
  }).join(' ');
  return <>
    <path d="M36 143H277M328 143H634" className="film-axis"/>
    {links}<path d={`M${cx} ${cy}H328`} stroke={pink} strokeDasharray="3 5"/>
    <polyline points={trace} stroke={pink} strokeWidth="3.4" fill="none"/>
    <circle cx={cx} cy={cy} r="4" fill={amber}/><circle cx={328} cy={cy} r="5" fill={pink}/>
    <text x="150" y="282" textAnchor="middle" fill={cyan}>wirujące harmoniczne</text>
    <text x="478" y="282" textAnchor="middle" fill={pink}>suma rzutów</text>
  </>;
}

export function Cascade({progress,shuntFirst}:{progress:number;shuntFirst:boolean}) {
  const join=shuntFirst?195:447;
  const bottom=218, top=82, source=98;
  // Prąd biegnie wyłącznie zamkniętą drogą do bocznika.
  const length=2*(join-source+bottom-top);
  function point(offset:number) {
    let s=offset%length;
    if(s<join-source) return [source+s,top];
    s-=join-source;
    if(s<bottom-top) return [join,top+s];
    s-=bottom-top;
    if(s<join-source) return [join-s,bottom];
    return [source,bottom-(s-(join-source))];
  }
  return <>
    <path d={`M${source} ${top}H577M${source} ${bottom}H577M${source} ${bottom}V${top}M${join} ${top}V${bottom}`} fill="none" stroke={cyan} strokeWidth="2.5"/>
    <rect x="294" y="72" width="61" height="20" fill="#15232c" stroke={amber} strokeWidth="2"/>
    <rect x={join-9} y="124" width="18" height="47" fill="#15232c" stroke={amber} strokeWidth="2"/>
    <circle cx={source} cy="148" r="20" fill="#15232c" stroke={cyan} strokeWidth="2"/>
    <path d="M98 161v-25l-5 7m5-7 5 7" fill="none" stroke={cyan} strokeWidth="2"/>
    {Array.from({length:14},(_,i)=>{
      const [x,y]=point(length*(i/14+progress*(shuntFirst?2:1)));
      return <circle key={i} cx={x} cy={y} r="3" fill={amber}/>;
    })}
    <text x="53" y="154" fill={cyan}>6 V</text><text x="324" y="55" textAnchor="middle" fill={amber}>10 Ω</text>
    <text x={join+21} y="154" fill={amber}>10 Ω</text><text x="576" y="154" textAnchor="middle" fill={pink}>{renderSvgMath(`U_2 = ${shuntFirst?6:3} V`)}</text>
    <text x="340" y="276" textAnchor="middle" fill="#e9e9df">rozwarte wyjście</text>
  </>;
}

export function ShortOpenCompare({ progress }: { progress: number }) {
  const leftReveal = clamp(progress * 2.2);
  const rightReveal = clamp((progress - 0.35) * 2.2);
  const perimeter = 2 * (170 + 120);
  const loopPt = (s: number): [number, number] => {
    const u = ((s % perimeter) + perimeter) % perimeter;
    if (u < 170) return [72 + u, 82];
    if (u < 170 + 120) return [242, 82 + (u - 170)];
    if (u < 340 + 120) return [242 - (u - 290), 202];
    return [72, 202 - (u - 460)];
  };
  return <>
    <g opacity={0.35 + 0.65 * leftReveal}>
      <text x="170" y="42" textAnchor="middle" fill={cyan} fontWeight="600">ZWARCIE (idealny drut)</text>
      <path d="M72 202V82H242V202Z" fill="none" stroke={cyan} strokeWidth="2.8" strokeLinejoin="round"/>
      <circle cx="72" cy="142" r="20" fill={bg} stroke={cyan} strokeWidth="2.4"/>
      <path d="M72 154v-24l-5 6m5-6 5 6" fill="none" stroke={cyan} strokeWidth="2.2"/>
      <rect x="132" y="72" width="46" height="20" fill={bg} stroke={amber} strokeWidth="2.2"/>
      <text x="155" y="61" textAnchor="middle" fill={amber} fontSize="13">3 Ω</text>
      <text x="36" y="147" textAnchor="middle" fill={cyan} fontSize="13">6 V</text>
      <line x1="242" y1="92" x2="242" y2="192" stroke={cyan} strokeWidth="5.5"/>
      <circle cx="242" cy="92" r="4.5" fill={ink}/><circle cx="242" cy="192" r="4.5" fill={ink}/>
      <text x="275" y="147" textAnchor="middle" fill={cyan} fontSize="14">drut</text>
      {Array.from({ length: 8 }, (_, i) => {
        const [x, y] = loopPt(perimeter * (i / 8 + progress * 1.4));
        return <circle key={i} cx={x} cy={y} r="3.6" fill={amber}/>;
      })}
      <text x="170" y="246" textAnchor="middle" fill={amber} fontSize="17">I = 2 A     U = 0 V</text>
    </g>
    <line x1="340" y1="32" x2="340" y2="275" stroke="#364654" strokeDasharray="4 6"/>
    <g opacity={0.35 + 0.65 * rightReveal}>
      <text x="510" y="42" textAnchor="middle" fill={pink} fontWeight="600">ROZWARCIE (przerwa)</text>
      <path d="M412 202V82H582V112M582 172V202H412" fill="none" stroke={cyan} strokeWidth="2.8" strokeLinejoin="round"/>
      <circle cx="412" cy="142" r="20" fill={bg} stroke={cyan} strokeWidth="2.4"/>
      <path d="M412 154v-24l-5 6m5-6 5 6" fill="none" stroke={cyan} strokeWidth="2.2"/>
      <rect x="472" y="72" width="46" height="20" fill={bg} stroke={amber} strokeWidth="2.2"/>
      <text x="495" y="61" textAnchor="middle" fill={amber} fontSize="13">3 Ω</text>
      <text x="376" y="147" textAnchor="middle" fill={cyan} fontSize="13">6 V</text>
      <circle cx="582" cy="114" r="5" fill={pink}/><circle cx="582" cy="170" r="5" fill={pink}/>
      <path d="M615 116V168m-5-7 5 7 5-7" fill="none" stroke={pink} strokeWidth="2.2" strokeDasharray="4 4"/>
      <text x="641" y="147" textAnchor="middle" fill={pink} fontSize="14">6 V</text>
      <text x="510" y="246" textAnchor="middle" fill={pink} fontSize="17">I = 0 A     U = 6 V</text>
    </g>
    <text x="340" y="284" textAnchor="middle" fill={ink}>zwarcie zeruje napięcie · rozwarcie zeruje prąd</text>
  </>;
}

export function SourceTurnOff({ progress }: { progress: number }) {
  const fade = clamp(progress * 1.45);
  return <>
    <g>
      <text x="170" y="48" textAnchor="middle" fill={cyan} fontWeight="600">Źródło napięciowe: E = 0</text>
      <path d="M56 142H284" stroke={cyan} strokeWidth="2.8"/>
      <g opacity={Math.max(0.14, 1 - fade)}>
        <circle cx="170" cy="142" r="28" fill={bg} stroke={cyan} strokeWidth="2.6"/>
        <path d="M164 132h12m-6-6v12m-6 15h12" stroke={cyan} strokeWidth="2.4"/>
      </g>
      <path d="M126 142H214" stroke={amber} strokeWidth="5" opacity={fade} strokeLinecap="round"/>
      <circle cx="126" cy="142" r="4.5" fill={ink}/><circle cx="214" cy="142" r="4.5" fill={ink}/>
      <text x="170" y="218" textAnchor="middle" fill={amber} fontSize="18">zamień na ZWARCIE</text>
      <text x="170" y="248" textAnchor="middle" fill="#a7b5c1" fontSize="14">wymusza zero woltów</text>
    </g>
    <line x1="340" y1="36" x2="340" y2="274" stroke="#364654" strokeDasharray="4 6"/>
    <g>
      <text x="510" y="48" textAnchor="middle" fill={pink} fontWeight="600">Źródło prądowe: J = 0</text>
      <path d="M396 142H468M552 142H624" stroke={cyan} strokeWidth="2.8"/>
      <g opacity={Math.max(0.14, 1 - fade)}>
        <path d="M468 142H552" stroke={cyan} strokeWidth="2.6"/>
        <circle cx="510" cy="142" r="28" fill={bg} stroke={amber} strokeWidth="2.6"/>
        <path d="M494 142h32l-8-6m8 6-8 6" fill="none" stroke={amber} strokeWidth="2.4"/>
      </g>
      <circle cx="468" cy="142" r="5" fill={pink}/><circle cx="552" cy="142" r="5" fill={pink}/>
      <text x="510" y="102" textAnchor="middle" fill={pink} fontSize="14" opacity={fade}>przerwa (I = 0)</text>
      <text x="510" y="218" textAnchor="middle" fill={pink} fontSize="18">zamień na ROZWARCIE</text>
      <text x="510" y="248" textAnchor="middle" fill="#a7b5c1" fontSize="14">przepuszcza zero amperów</text>
    </g>
    <text x="340" y="286" textAnchor="middle" fill={ink}>źródła sterowane zostają włączone</text>
  </>;
}

export function LaplaceBridge({ progress }: { progress: number }) {
  const rightReveal = 0.25 + 0.75 * clamp(progress * 1.5);
  const pulseX = 278 + 120 * ((progress * 1.4) % 1);
  return <>
    <rect x="26" y="34" width="236" height="202" rx="12" fill={bg} stroke={pink} strokeWidth="2" strokeOpacity="0.6"/>
    <text x="144" y="64" textAnchor="middle" fill={pink} fontWeight="600">Dziedzina czasu t</text>
    <text x="144" y="106" textAnchor="middle" fill={ink}>pochodna:  L · di/dt</text>
    <text x="144" y="148" textAnchor="middle" fill={ink}>całka:  (1/C) ∫ i dt</text>
    <text x="144" y="190" textAnchor="middle" fill={amber}>{renderSvgMath('pamięć:  u_C(0⁻), i_L(0⁻)')}</text>
    <text x="144" y="264" textAnchor="middle" fill={pink} fontSize="14">trudne równania różniczkowe</text>

    <path d="M276 135H404l-11-7m11 7-11 7" fill="none" stroke={amber} strokeWidth="3" strokeLinecap="round"/>
    <circle cx={pulseX} cy="135" r="5.5" fill={cyan}/>
    <text x="340" y="114" textAnchor="middle" fill={amber} fontSize="22">ℒ</text>

    <g opacity={rightReveal}>
      <rect x="418" y="34" width="236" height="202" rx="12" fill={bg} stroke={cyan} strokeWidth="2" strokeOpacity="0.7"/>
      <text x="536" y="64" textAnchor="middle" fill={cyan} fontWeight="600">Dziedzina s</text>
      <text x="536" y="106" textAnchor="middle" fill={ink}>{renderSvgMath('cewka:  sL·I(s) − L·i_0')}</text>
      <text x="536" y="148" textAnchor="middle" fill={ink}>{renderSvgMath('kondensator:  I/(sC) + u_0/s')}</text>
      <text x="536" y="190" textAnchor="middle" fill={amber}>opornik:  R · I(s)</text>
      <text x="536" y="264" textAnchor="middle" fill={cyan} fontSize="14">zwykła algebra jak dla DC</text>
    </g>
  </>;
}

export function ConnectionTypes({ progress }: { progress: number }) {
  const step = (i: number) => 0.35 + 0.65 * clamp((progress - i * 0.25) / 0.45);
  return <>
    <g opacity={step(0)}>
      <text x="120" y="38" textAnchor="middle" fill={cyan} fontWeight="600">Szeregowo</text>
      <rect x="74" y="58" width="92" height="52" rx="6" fill={bg} stroke={cyan} strokeWidth="2"/>
      <text x="120" y="90" textAnchor="middle" fill={ink}>{renderSvgMath('Z_1')}</text>
      <rect x="74" y="138" width="92" height="52" rx="6" fill={bg} stroke={cyan} strokeWidth="2"/>
      <text x="120" y="170" textAnchor="middle" fill={ink}>{renderSvgMath('Z_2')}</text>
      <path d="M52 72H74M52 176H74M62 110v28m118-66h-14m14 104h-14m4-66v28" fill="none" stroke={cyan} strokeWidth="2"/>
      <text x="120" y="232" textAnchor="middle" fill={cyan} fontSize="18">{renderSvgMath('Z = Z_1 + Z_2')}</text>
      <text x="120" y="262" textAnchor="middle" fill="#a7b5c1" fontSize="13">wspólne prądy</text>
    </g>
    <line x1="226" y1="30" x2="226" y2="275" stroke="#2c3e4c" strokeDasharray="4 5"/>
    <g opacity={step(1)}>
      <text x="340" y="38" textAnchor="middle" fill={amber} fontWeight="600">Równolegle</text>
      <rect x="294" y="58" width="92" height="52" rx="6" fill={bg} stroke={amber} strokeWidth="2"/>
      <text x="340" y="90" textAnchor="middle" fill={ink}>{renderSvgMath('Y_1')}</text>
      <rect x="294" y="138" width="92" height="52" rx="6" fill={bg} stroke={amber} strokeWidth="2"/>
      <text x="340" y="170" textAnchor="middle" fill={ink}>{renderSvgMath('Y_2')}</text>
      <path d="M266 72H294M266 152H294M276 72V152M386 72h28M386 152h28M404 72V152" fill="none" stroke={amber} strokeWidth="2"/>
      <text x="340" y="232" textAnchor="middle" fill={amber} fontSize="18">{renderSvgMath('Y = Y_1 + Y_2')}</text>
      <text x="340" y="262" textAnchor="middle" fill="#a7b5c1" fontSize="13">wspólne napięcia</text>
    </g>
    <line x1="454" y1="30" x2="454" y2="275" stroke="#2c3e4c" strokeDasharray="4 5"/>
    <g opacity={step(2)}>
      <text x="566" y="38" textAnchor="middle" fill={pink} fontWeight="600">Kaskada</text>
      <rect x="476" y="88" width="76" height="72" rx="6" fill={bg} stroke={pink} strokeWidth="2"/>
      <text x="514" y="130" textAnchor="middle" fill={ink}>{renderSvgMath('T_1')}</text>
      <path d="M552 108h28m-28 32h28" stroke={pink} strokeWidth="2.4"/>
      <rect x="580" y="88" width="76" height="72" rx="6" fill={bg} stroke={pink} strokeWidth="2"/>
      <text x="618" y="130" textAnchor="middle" fill={ink}>{renderSvgMath('T_2')}</text>
      <text x="566" y="232" textAnchor="middle" fill={pink} fontSize="18">{renderSvgMath('T = T_1 · T_2')}</text>
      <text x="566" y="262" textAnchor="middle" fill="#a7b5c1" fontSize="13">łańcuch po kolei</text>
    </g>
  </>;
}
