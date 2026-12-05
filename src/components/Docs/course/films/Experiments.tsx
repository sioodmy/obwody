const cyan='#78daee', amber='#ffcb75', pink='#ed97ab';
const tau=2*Math.PI;
const format=(v:number)=>v.toFixed(1).replace('.',',');
const clamp=(x:number)=>Math.min(1,Math.max(0,x));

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
    <text x={join+21} y="154" fill={amber}>10 Ω</text><text x="576" y="154" textAnchor="middle" fill={pink}>U₂ = {shuntFirst?6:3} V</text>
    <text x="340" y="276" textAnchor="middle" fill="#e9e9df">rozwarte wyjście</text>
  </>;
}
