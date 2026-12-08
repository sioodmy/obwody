import type {ReactNode} from 'react';

export type Experiment = 'load' | 'ohm' | 'battery' | 'power' | 'resistor' | 'filter' | 'inductor' |
  'superposition' | 'transformer' | 'ports' | 'cascade' | 'cable' | 'compensation' | 'pulse';

const wire='#93b9c9', blue='#78daee', amber='#ffcb75', ink='#f1eadb';
const paper='#111c24';
const fmt=(x:number)=>x.toLocaleString('pl-PL',{maximumFractionDigits:2});
const tau=Math.PI*2;
function Wire({d,color=wire}:{d:string;color?:string}) {
  return <path d={d} stroke={color} fill="none" strokeWidth="2.6" strokeLinejoin="round"/>;
}
function Label({x,y,children,color=ink}:{x:number;y:number;children:ReactNode;color?:string}) {
  return <text x={x} y={y} fill={color} textAnchor="middle">{children}</text>;
}
function Resistor({x,y,vertical=false}:{x:number;y:number;vertical?:boolean}) {
  return <rect x={x-26} y={y-8} width="52" height="16" transform={`rotate(${vertical?90:0} ${x} ${y})`} stroke={amber} strokeWidth="2.6" fill={paper}/>;
}
function Source({x,y,ac=false,current=false}:{x:number;y:number;ac?:boolean;current?:boolean}) {
  return <g transform={`translate(${x} ${y})`}><circle r="23" stroke={blue} strokeWidth="2.6" fill={paper}/>
    <Wire color={blue} d={ac?'M-15 0q7-17 15 0t15 0':current?'M0 13v-26l-5 7m5-7 5 7':'M-6 -9h12m-6-6v12m-6 13h12'}/></g>;
}
function Meter({x,y,unit='V'}:{x:number;y:number;unit?:string}) {
  return <><circle cx={x} cy={y} r={20} fill={paper} stroke={amber} strokeWidth="2"/>
    <Label x={x} y={y+6} color={amber}>{unit}</Label></>;
}
function Reading({text}:{text:string}) {
  return <Label x={340} y={279} color={amber}>{text}</Label>;
}
function Flow({from,to,p}:{from:number;to:number;p:number}) {
  return <circle cx={from+(to-from)*(p%1)} cy={80} r="4" fill={blue}/>;
}
function Load({kind,p}:{kind:'load'|'ohm'|'battery'|'power'|'resistor';p:number}) {
  const battery=kind==='battery', power=kind==='power', heating=kind==='resistor', ohm=kind==='ohm';
  const voltage=power?12:heating?1:ohm?9:6;
  const internal=battery?0.5:power?3:(heating||ohm)?0:2;
  const amps=battery?2*p:power?12/(3+12*p):ohm?3:1;
  const u=voltage-amps*internal;
  const load=battery?(amps>0.001?fmt(u/amps)+' Ω':'∞'):power?fmt(12*p)+' Ω':heating?'1 Ω':ohm?'3 Ω':'4 Ω';
  return <>
    <Wire d="M118 216V80H414V216ZM414 80H554V216H414"/>
    <Source x={118} y={150}/><Label x={69} y={154}>{voltage} V</Label>
    {internal>0 && <><Resistor x={236} y={80}/><Label x={236} y={53}>{fmt(internal)} Ω</Label></>}
    <Meter x={333} y={80} unit="A"/><Label x={333} y={41} color={blue}>{fmt(amps)} A</Label>
    <Resistor x={414} y={150} vertical/><Label x={463} y={156}>{load}</Label>
    <Meter x={554} y={150}/><Label x={606} y={155} color={amber}>{fmt(u)} V</Label>
    <Flow from={146} to={197} p={p*3}/>
    <Reading text={power?`Moc odbiornika   ${fmt(amps*u)} W`:heating?`Wydzielone ciepło   ${fmt(4*p)} J`:ohm?'Prawo Ohma:   I = 9 V / 3 Ω = 3 A':battery?'Pomiar napięcia pod obciążeniem':'Punkt pracy odbiornika'}/>
  </>;
}

function Reactive({kind,p}:{kind:'filter'|'inductor'|'pulse';p:number}) {
  const rl=kind==='inductor', pulse=kind==='pulse';
  const t=2*p, x=tau*t;
  const input=pulse?(t<1?2:0):Math.sin(x);
  const output=pulse?2*Math.min(t,1):rl?Math.cos(x):Math.sin(x-Math.PI/4)/Math.sqrt(2);
  const trace=(f:(v:number)=>number)=>Array.from({length:141},(_,i)=>{
    const a=t*i/140;
    return (354+129*a)+','+((pulse?205:148)-f(a)*(pulse?55:57));
  }).join(' ');
  return <>
    <Wire d="M76 217V80H229V129M229 174v43H76"/>
    <Source x={76} y={150} ac={!pulse} current={pulse}/>
    {!pulse&&<><Resistor x={153} y={80}/><Label x={153} y={56}>R</Label></>}
    {rl ? <Wire color={amber} d="M229 129c-23 0-23 15 0 15c-23 0-23 15 0 15c-23 0-23 15 0 15"/> :
      <Wire color={amber} d="M229 129v16m-19 0h38m-38 10h38m-19 0v19"/>}
    <Label x={260} y={154} color={amber}>{rl?'L':'C'}</Label>
    <Wire d="M229 98h62m-62 104h62" color={amber}/>
    <Label x={299} y={103}>+</Label><Label x={299} y={207}>−</Label>
    <path d={`M354 67V214M354 ${pulse?205:148}H620`} className="film-axis"/>
    <polyline points={trace(a=>pulse?(a<1?2:0):Math.sin(tau*a))} stroke={blue} fill="none" strokeWidth="3"/>
    <polyline points={trace(a=>pulse?2*Math.min(a,1):rl?Math.cos(tau*a):Math.sin(tau*a-Math.PI/4)/Math.sqrt(2))} stroke={amber} fill="none" strokeWidth="3"/>
    {[input,output].map((v,i)=><circle key={i} cx={354+129*t} cy={(pulse?205:148)-v*(pulse?55:57)} r="4" fill={i?amber:blue}/>)}
    <Label x={419} y={249} color={blue}>{rl||pulse?'prąd':'wejście'}</Label><Label x={557} y={249} color={amber}>{rl?'napięcie cewki':'napięcie na C'}</Label>
    <Reading text={pulse?`t = ${fmt(t)} s     u = ${fmt(output)} V`:rl?'Przebiegi względem własnych amplitud':'Pomiar przy częstotliwości granicznej'}/>
  </>;
}

function Transformer({p}:{p:number}) {
  const phase=Math.sin(tau*p*2);
  return <>
    <Wire d="M125 217V80H275V101M275 193v24H125M350 102V80H514V217H350V192"/>
    <Source x={125} y={150} ac/>
    <Wire color={blue} d="M275 101q27 7.7 0 15.4q27 7.7 0 15.4q27 7.7 0 15.4q27 7.7 0 15.4q27 7.7 0 15.4q27 7.7 0 15.4"/>
    <Wire color={amber} d="M350 102q-38 22.5 0 45q-38 22.5 0 45"/>
    <Wire d="M307 91v112m9-112v112"/>
    <path d="M311 105v85" stroke={phase>0?blue:amber} strokeWidth="7" opacity={Math.abs(phase)*0.7}/>
    <Resistor x={514} y={150} vertical/><Label x={566} y={155}>8 Ω</Label>
    <Label x={173} y={50} color={blue}>24 V RMS</Label><Label x={445} y={50} color={amber}>8 V RMS</Label>
    <Reading text="Przekładnia zwojowa   3 : 1"/>
  </>;
}
function TwoPorts({p,reverse,matched}:{p:number;reverse:boolean;matched:boolean}) {
  const generatorX=reverse?558:117, loadX=reverse?117:558;
  return <>
    <Wire d="M117 84H558M117 213H558"/>
    <Wire d={`M${generatorX} 84V213`}/><Source x={generatorX} y={149} current={!matched} ac={matched}/>
    {matched && <><Wire d={`M${loadX} 84V213`}/><Resistor x={loadX} y={148} vertical/></>}
    <rect x="250" y="106" width="172" height="80" fill={paper} stroke={wire} strokeWidth="2" transform="translate(0,-25) scale(1,1.3)"/>
    <Label x={336} y={153}>czwórnik</Label>
    <Flow from={reverse?525:149} to={reverse?433:238} p={p*3}/>
    <Label x={164} y={52} color={blue}>port 1</Label><Label x={511} y={52} color={amber}>port 2</Label>
    <Label x={loadX} y={248}>{matched?'dopasowanie':'rozwarcie'}</Label>
    <Reading text={matched?'Pomiar fal przy dopasowanym drugim porcie':reverse?'I₂ = 1 A     I₁ = 0':'I₁ = 1 A     I₂ = 0'}/>
  </>;
}
function Parallel({p,compensate,stage=0}:{p:number;compensate:boolean;stage?:number}) {
  const leftOn = stage !== 2;
  const rightOn = stage !== 1;
  const stepFrac = (p * (stage === 1 ? 3 : 2)) % 1;
  const dotY = stage === 2 ? 218 - 138 * stepFrac : 80 + 138 * stepFrac;
  const superReading = stage === 1
    ? 'Tylko lewe źródło 3 A   →   3 A ↓'
    : stage === 2
      ? 'Tylko prawe źródło 1 A   →   1 A ↑'
      : 'Oba źródła razem   →   3 − 1 = 2 A ↓';
  return <>
    <Wire d="M125 218V80H517V218ZM332 80v138"/>
    <Source x={125} y={151} current={!compensate} ac={compensate}/>
    {compensate ? <>
      <Meter x={222} y={80} unit="A"/><Label x={222} y={43} color={blue}>{fmt(Math.hypot(3,4*(1-p)))} A</Label>
      <rect x="304" y="120" width="56" height="67" stroke={amber} fill={paper}/><Label x={332} y={160}>RL</Label>
      <rect x="505" y="126" width="24" height="46" fill={paper}/>
      <Wire color={amber} d="M517 126v16m-18 0h36m-36 11h36m-18 0v19"/>
      <Label x={567} y={154}>C</Label><Reading text={`Moc bierna kondensatora   ${fmt(-4*p)} var`}/>
    </>:<>
      <g opacity={leftOn ? 1 : 0.25}>
        <Source x={125} y={151} current/>
        <Label x={125} y={54} color={blue}>{leftOn ? '3 A' : 'rozwarte'}</Label>
      </g>
      <Resistor x={332} y={152} vertical/><Label x={381} y={158}>1 Ω</Label>
      <g opacity={rightOn ? 1 : 0.25}>
        <g transform="rotate(180 517 151)"><Source x={517} y={151} current/></g>
        <Label x={518} y={54} color={blue}>{rightOn ? '1 A' : 'rozwarte'}</Label>
      </g>
      <circle cx={332} cy={dotY} r="5" fill={stage === 2 ? '#ed97ab' : amber}/>
      <Reading text={superReading}/>
    </>}
  </>;
}
export function Measurement({experiment,progress:p,stage=0}:{experiment:Experiment;progress:number;stage?:number}) {
  switch(experiment) {
    case 'load': case 'ohm': case 'battery': case 'power': case 'resistor': return <Load kind={experiment} p={p}/>;
    case 'filter': case 'inductor': case 'pulse': return <Reactive kind={experiment} p={p}/>;
    case 'superposition': case 'compensation': return <Parallel p={p} compensate={experiment==='compensation'} stage={stage}/>;
    case 'transformer': return <Transformer p={p}/>;
    case 'ports': return <TwoPorts reverse={stage===1} matched={stage===2} p={p}/>;
    case 'cascade': return <>
      <Wire d="M75 80H379m83 0h128M75 211H590M312 80v52m0 23v56"/>
      <Resistor x={184} y={80}/><Wire color={amber} d="M291 132h42m-42 23h42M379 80q10-29 21 0q10-29 21 0q10-29 21 0q10-29 20 0"/>
      {[184,312,417].map((x,i)=><g key={x}><circle cx={x} cy={i===1?145:80} r={41} fill="none" stroke={amber} opacity={i===stage?0.4+0.5*Math.sin(Math.PI*p):0}/>
      <Label x={x} y={i===1?203:45}>{['R','C','L'][i]}</Label></g>)}
      <Reading text={['Spadek napięcia na oporniku','Część prądu płynie przez kondensator','Spadek napięcia na cewce'][stage]}/>
    </>;
    case 'cable': {
      const probe=542-110*p;
      return <>
        <Wire d="M105 201V102H542V201ZM105 201H542"/><Source x={105} y={152} ac/>
        <Resistor x={542} y={150} vertical/><Label x={602} y={156}>150 Ω</Label>
        <Label x={310} y={177}>Z₀ = 50 Ω</Label>
        <path d={`M${probe} 55v40l-5-8m5 8 5-8`} fill="none" stroke={amber} strokeWidth="3"/>
        <Label x={probe} y={44} color={amber}>sonda</Label>
        <Reading text={`Odległość od obciążenia   ${fmt(p/4)} λ`}/>
      </>;
    }
  }
}
