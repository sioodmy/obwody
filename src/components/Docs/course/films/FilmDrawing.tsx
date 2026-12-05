import { memo, useId, useMemo } from 'react';
import { ChargeGate, Capacitor, Harmonics, Cascade } from './Experiments';
import { Measurement } from './Measurement';
import { CircuitTrace } from './CircuitTrace';
import type { Drawing } from './storyboards';

const ink = '#f1eadb', blue = '#78daee', gold = '#ffcb75', rose = '#ed97ab';
const colors = [blue,gold,rose];
const clamp = (x:number) => Math.min(1,Math.max(0,x));
const ease = (x:number) => { const t=clamp(x); return t*t*(3-2*t); };
const number = new Intl.NumberFormat('pl-PL',{maximumFractionDigits:2});
const fmt = (x:number) => number.format(Math.abs(x)<0.00001?0:x);
const tau = 2*Math.PI;
function points(fn:(u:number)=>[number,number], n=192) {
  return Array.from({length:n+1},(_,i)=>fn(i/n).map(v=>v.toFixed(2)).join(',')).join(' ');
}
function Tag({x,y,text,color=ink,anchor='middle'}:{x:number;y:number;text:string;color?:string;anchor?:'middle'|'end'|'start'}) {
  return <text x={x} y={y} fill={color} textAnchor={anchor}>{text}</text>;
}

function Arrow({x,y,dx,dy,color}:{x:number;y:number;dx:number;dy:number;color:string}) {
  const length=Math.hypot(dx,dy);
  if (length<0.5) return null;
  const tip=Math.min(13,length/2);
  return <g transform={`translate(${x} ${y}) rotate(${Math.atan2(dy,dx)*180/Math.PI})`}>
    <path d={`M0 0 H${length-tip/2}`} stroke={color} strokeWidth="4" strokeLinecap="round"/>
    <path d={`M${length} 0 l${-tip} ${-tip/2} v${tip} Z`} fill={color}/>
  </g>;
}

type Variant<K extends Drawing['kind']> = Extract<Drawing,{kind:K}>;
function Plot({d,p}:{d:Variant<'plot'>;p:number}) {
  const clip=useId();
  const left=74, right=630, top=49, bottom=226;
  const y=(v:number)=>bottom-(v-d.ymin)/(d.ymax-d.ymin)*(bottom-top);
  const traces=useMemo(()=>d.curves.map(([,f])=>points(u=>[left+(right-left)*u,y(f(u*d.xmax))])),[d]);
  const u=ease(p);
  const end=left+(right-left)*u;
  return <>
    <defs><clipPath id={clip}><rect x={left-2} y={top-5} width={end-left+4} height={bottom-top+10}/></clipPath></defs>
    {[0,0.5,1].map(f=><g key={f}><line className="film-gridline" x1={left} x2={right} y1={top+(bottom-top)*f} y2={top+(bottom-top)*f}/>
      <Tag x={left-10} y={top+(bottom-top)*f+5} text={fmt(d.ymax-(d.ymax-d.ymin)*f)} anchor="end"/></g>)}
    <path className="film-axis" d={`M${left} ${top}V${bottom} M${left} ${y(0)}H${right}`}/>
    <Tag x={left} y={28} text={d.y} anchor="start"/><Tag x={right} y={251} text={fmt(d.xmax)} anchor="end"/><Tag x={(left+right)/2} y={253} text={d.x}/>
    <line x1={end} x2={end} y1={top} y2={bottom} stroke={ink} opacity=".22" strokeDasharray="3 5"/>
    {d.curves.map(([name,f],i)=><g key={name}>
      <polyline clipPath={`url(#${clip})`} points={traces[i]} fill="none" stroke={colors[i]} strokeWidth="3.5" strokeLinejoin="round"/>
      <circle cx={end} cy={y(f(u*d.xmax))} r="5" fill={colors[i]}/>
      <Tag x={left+i*185} y={289} text={'●  '+name} color={colors[i]} anchor="start"/>
    </g>)}
  </>;
}

function Bars({d,p}:{d:Variant<'bars'>;p:number}) {
  const max=Math.max(1,...d.values.map(([,v])=>Math.abs(v)));
  const signed=d.values.some(([,v])=>v<0);
  const origin=signed?406:238, width=signed?170:318;
  return <>
    <path className="film-axis" d={`M${origin} 38V254`}/>
    {d.values.map(([label,value],i)=>{
      const y=144+(i-(d.values.length-1)/2)*70;
      const t=ease((p-i*0.16)/(1-(d.values.length-1)*0.16));
      const size=width*value/max*t;
      return <g key={label}>
        <Tag x={212} y={y+6} text={label} anchor="end"/>
        <rect x={origin+Math.min(0,size)} y={y-10} width={Math.abs(size)} height={20} rx={4} fill={colors[i]}/>
        <circle cx={origin+size} cy={y} r={3} fill={ink}/>
        <Tag x={650} y={y+6} anchor="end" text={fmt(value*t)+' '+d.unit} color={colors[i]}/>
      </g>;
    })}
  </>;
}

function Vectors({d,p}:{d:Variant<'vectors'>;p:number}) {
  const [ax,ay]=d.a, [bx,by]=d.b;
  const neg=Math.min(0,ay,ay+by), pos=Math.max(0,ay,ay+by);
  const scale=Math.min(76,170/(pos-neg||1),340/(Math.abs(ax)+Math.abs(bx)||1));
  const ox=228, oy=150+(pos+neg)*scale/2;
  const t1=ease(p/0.4), t2=ease((p-0.18)/0.55), sum=ease((p-0.55)/0.45);
  return <>
    <path className="film-axis" d={`M85 ${oy}H603 M${ox} 31V264`}/>
    <Tag x={601} y={oy+23} text="Re"/><Tag x={ox-14} y={35} text="Im" anchor="end"/>
    <Arrow x={ox} y={oy} dx={ax*scale*t1} dy={-ay*scale*t1} color={blue}/>
    <Arrow x={ox+ax*scale*t1} y={oy-ay*scale*t1} dx={bx*scale*t2} dy={-by*scale*t2} color={gold}/>
    <Arrow x={ox} y={oy} dx={(ax+bx)*scale*sum} dy={-(ay+by)*scale*sum} color={rose}/>
    <Tag x={350} y={287} text={`Re = ${fmt(ax+bx)}     Im = ${fmt(ay+by)}     |z| = ${fmt(Math.hypot(ax+bx,ay+by))} ${d.unit}`} color={rose}/>
  </>;
}

function Matrix({d,p}:{d:Variant<'matrix'>;p:number}) {
  return <>
    {d.cols.map((label,j)=><Tag key={label} x={285+j*156} y={48} text={label} color={colors[j]}/>)}
    <path className="film-axis" d="M222 68h-15v157h15m279-157h15v157h-15"/>
    {d.rows.map((label,i)=><Tag key={label} x={177} y={119+i*80} text={label} anchor="end"/>)}
    {d.cells.map((cell,k)=>{
      const col=k%2, row=Math.floor(k/2), x=285+col*156, y=113+row*80;
      const reveal=ease((p-(col*2+row)*0.17)/0.42);
      return <g key={k} opacity={reveal} transform={`translate(0 ${(1-reveal)*16})`}>
        <rect x={x-64} y={y-30} width={128} height={60} rx={5} fill={colors[col]} opacity=".09"/>
        <text x={x} y={y+8} fill={colors[col]} textAnchor="middle" className="film-matrix-cell">{cell}</text>
      </g>;
    })}
  </>;
}

function Rotation({p}:{p:number}) {
  const angle=tau*p*2, x=136+76*Math.cos(angle), y=143-76*Math.sin(angle);
  const sinTrace=points(u=>[279+315*u*p,143-76*Math.sin(u*angle)]);
  return <>
    <circle cx="136" cy="143" r="76" className="film-axis"/>
    <path d="M44 143h180M136 50v186M279 143H606" className="film-axis"/>
    <Arrow x={136} y={143} dx={x-136} dy={y-143} color={blue}/>
    <path d={`M${x} ${y}H${279+315*p}`} stroke={gold} strokeDasharray="4 5" opacity=".8"/>
    <polyline points={sinTrace} fill="none" stroke={gold} strokeWidth="3.5"/>
    <circle cx={279+315*p} cy={y} r="5" fill={gold}/>
    <Tag x={136} y={271} text="obrót" color={blue}/><Tag x={437} y={271} text="rzut na oś pionową" color={gold}/>
  </>;
}

function Wave({d,p}:{d:Variant<'wave'>;p:number}) {
  // Oś biegnie ku obciążeniu przy x=1. Faza obu fal jest tam zgodna dla Γ > 0.
  const at=tau*p*2;
  const envelope=(x:number)=>Math.hypot((1+d.reflection)*Math.cos(tau*x),(1-d.reflection)*Math.sin(tau*x))*Math.exp(-d.attenuation*x);
  const trace=(sign:number)=>points(x=>[65+548*x,140-sign*envelope(x)*47]);
  const field=points(x=>[65+548*x,140-47*Math.exp(-d.attenuation*x)*(Math.sin(at-tau*x)+d.reflection*Math.sin(at+tau*x))]);
  return <>
    <path className="film-axis" d="M65 140H626M613 32V248"/>
    {[-1,1].map(s=><polyline key={s} points={trace(s)} fill="none" stroke={gold} strokeDasharray="5 6" opacity=".8"/>)}
    <polyline points={field} fill="none" stroke={blue} strokeWidth="4"/>
    <Tag x={65} y={273} text="źródło" anchor="start"/><Tag x={613} y={273} text="obciążenie" anchor="end"/>
    <Tag x={336} y={273} text="odcinek długości λ"/>
  </>;
}

function Fields({p}:{p:number}) {
  return <>
    <path className="film-axis" d="M76 217L611 95"/>
    {Array.from({length:15},(_,i)=>{
      const u=i/14, x=91+490*u, y=216-114*u, a=Math.sin(tau*(2*p-u));
      return <g key={i}><Arrow x={x} y={y} dx={0} dy={-64*a} color={blue}/>
        <Arrow x={x} y={y} dx={-31*a} dy={-19*a} color={gold}/></g>;
    })}
    <Tag x={178} y={278} text="E · pole elektryczne" color={blue}/>
    <Tag x={479} y={278} text="H · pole magnetyczne" color={gold}/>
  </>;
}

export const FilmDrawing=memo(function FilmDrawing({drawing:d,progress:p}:{drawing:Drawing;progress:number}) {
  let art;
  switch(d.kind) {
    case 'measurement': art=<Measurement experiment={d.experiment} stage={d.stage} progress={p}/>; break;
    case 'plot': art=<Plot d={d} p={p}/>; break;
    case 'bars': art=<Bars d={d} p={p}/>; break;
    case 'vectors': art=<Vectors d={d} p={p}/>; break;
    case 'matrix': art=<Matrix d={d} p={p}/>; break;
    case 'gate': art=<ChargeGate progress={p}/>; break;
    case 'capacitor': art=<Capacitor progress={p} initial={d.initial} final={d.final}/>; break;
    case 'harmonics': art=<Harmonics progress={p} from={d.from} to={d.to}/>; break;
    case 'cascade': art=<Cascade progress={p} shuntFirst={d.shuntFirst}/>; break;
    case 'rotation': art=<Rotation p={p}/>; break;
    case 'wave': art=<Wave d={d} p={p}/>; break;
    case 'fields': art=<Fields p={p}/>; break;
    case 'circuit': art=<CircuitTrace figure={d.figure} progress={p}/>; break;
  }
  return <svg className="film-art" viewBox="0 0 680 309" aria-hidden="true">{art}</svg>;
});
