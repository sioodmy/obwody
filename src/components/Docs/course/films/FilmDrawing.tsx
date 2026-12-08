import { memo, useId, useMemo, type ReactNode } from 'react';
import { renderSvgMath } from '../CourseText';
import {
  ChargeGate, Capacitor, Harmonics, Cascade, HydraulicLoop, ArrowsCompare,
  ShortOpenCompare, SourceTurnOff, LaplaceBridge, ConnectionTypes,
} from './Experiments';
import { Measurement } from './Measurement';
import { CircuitTrace } from './CircuitTrace';
import type { Drawing } from './storyboardTypes';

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
function Tag({x,y,text,color=ink,anchor='middle',size}:{x:number;y:number;text:string;color?:string;anchor?:'middle'|'end'|'start';size?:number}) {
  return <text x={x} y={y} fill={color} textAnchor={anchor} fontSize={size}>{renderSvgMath(text)}</text>;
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
function Plot({d,p,compact=false}:{d:Variant<'plot'>;p:number;compact?:boolean}) {
  const clip=useId();
  const left=compact?48:74, right=compact?324:630, top=compact?38:49, bottom=compact?198:226;
  const y=(v:number)=>bottom-(v-d.ymin)/(d.ymax-d.ymin)*(bottom-top);
  const traces=useMemo(()=>d.curves.map(([,f])=>points(u=>[left+(right-left)*u,y(f(u*d.xmax))])),[d,left,right,top,bottom]);
  const u=ease(p);
  const end=left+(right-left)*u;
  const fontSize = compact ? 13 : undefined;
  return <>
    <defs><clipPath id={clip}><rect x={left-2} y={top-5} width={end-left+4} height={bottom-top+10}/></clipPath></defs>
    {[0,0.5,1].map(f=><g key={f}><line className="film-gridline" x1={left} x2={right} y1={top+(bottom-top)*f} y2={top+(bottom-top)*f}/>
      <Tag x={left-8} y={top+(bottom-top)*f+4} text={fmt(d.ymax-(d.ymax-d.ymin)*f)} anchor="end" size={fontSize}/></g>)}
    <path className="film-axis" d={`M${left} ${top}V${bottom} M${left} ${y(0)}H${right}`}/>
    <Tag x={compact?12:left} y={compact?22:28} text={d.y} anchor="start" size={fontSize}/>
    <Tag x={right} y={compact?bottom+21:251} text={fmt(d.xmax)} anchor="end" size={fontSize}/>
    <Tag x={(left+right)/2} y={compact?bottom+21:253} text={d.x} size={fontSize}/>
    <line x1={end} x2={end} y1={top} y2={bottom} stroke={ink} opacity=".22" strokeDasharray="3 5"/>
    {d.curves.map(([name,f],i)=>{
      const lx = compact ? (i % 2 === 0 ? 16 : 178) : left + i * 185;
      const ly = compact ? (i < 2 ? 256 : 278) : 289;
      return <g key={name}>
        <polyline clipPath={`url(#${clip})`} points={traces[i]} fill="none" stroke={colors[i]} strokeWidth={compact?3:3.5} strokeLinejoin="round"/>
        <circle cx={end} cy={y(f(u*d.xmax))} r={compact?4.2:5} fill={colors[i]}/>
        <Tag x={lx} y={ly} text={'●  '+name} color={colors[i]} anchor="start" size={fontSize}/>
      </g>;
    })}
  </>;
}

function Bars({d,p,compact=false}:{d:Variant<'bars'>;p:number;compact?:boolean}) {
  const max=Math.max(1,...d.values.map(([,v])=>Math.abs(v)));
  const signed=d.values.some(([,v])=>v<0);
  if (compact) {
    const n = d.values.length;
    const step = n >= 4 ? 62 : 76;
    const origin = signed ? 170 : 16;
    const width = signed ? 148 : 306;
    return <>
      <path className="film-axis" d={`M${origin} 24V276`}/>
      {d.values.map(([label,value],i)=>{
        const yc = 148 + (i - (n - 1) / 2) * step;
        const t = ease((p - i * 0.14) / (1 - Math.max(0, n - 1) * 0.14));
        const size = width * value / max * t;
        const valText = d.unit ? `${fmt(value * t)} ${d.unit}` : fmt(value * t);
        return <g key={label}>
          <Tag x={16} y={yc - 9} text={label} anchor="start" size={14}/>
          <Tag x={324} y={yc - 9} text={valText} anchor="end" color={colors[i % colors.length]} size={14}/>
          <rect x={origin + Math.min(0, size)} y={yc} width={Math.abs(size)} height={15} rx={4} fill={colors[i % colors.length]}/>
          <circle cx={origin + size} cy={yc + 7.5} r={2.8} fill={ink}/>
        </g>;
      })}
    </>;
  }
  const origin=signed?406:238, width=signed?170:318;
  return <>
    <path className="film-axis" d={`M${origin} 38V254`}/>
    {d.values.map(([label,value],i)=>{
      const y=144+(i-(d.values.length-1)/2)*70;
      const t=ease((p-i*0.16)/(1-Math.max(0,d.values.length-1)*0.16));
      const size=width*value/max*t;
      const valText = d.unit ? `${fmt(value*t)} ${d.unit}` : fmt(value*t);
      return <g key={label}>
        <Tag x={212} y={y+6} text={label} anchor="end"/>
        <rect x={origin+Math.min(0,size)} y={y-10} width={Math.abs(size)} height={20} rx={4} fill={colors[i%colors.length]}/>
        <circle cx={origin+size} cy={y} r={3} fill={ink}/>
        <Tag x={650} y={y+6} anchor="end" text={valText} color={colors[i%colors.length]}/>
      </g>;
    })}
  </>;
}

function Vectors({d,p,compact=false}:{d:Variant<'vectors'>;p:number;compact?:boolean}) {
  const [ax,ay]=d.a, [bx,by]=d.b;
  const minX=Math.min(0,ax,ax+bx), maxX=Math.max(0,ax,ax+bx);
  const minY=Math.min(0,ay,ay+by), maxY=Math.max(0,ay,ay+by);
  const t1=ease(p/0.4), t2=ease((p-0.18)/0.55), sum=ease((p-0.55)/0.45);
  const axX = d.axes?.[0] ?? 'Re', axY = d.axes?.[1] ?? 'Im';
  if (compact) {
    const scale = Math.min(62, 236 / (maxX - minX || 1), 160 / (maxY - minY || 1));
    const ox = 172 - ((minX + maxX) * scale) / 2;
    const oy = 132 + ((minY + maxY) * scale) / 2;
    const unitPart = d.unit ? ` ${d.unit}` : '';
    const summary = `${axX} = ${fmt(ax+bx)}  ·  ${axY} = ${fmt(ay+by)}  ·  |w| = ${fmt(Math.hypot(ax+bx,ay+by))}${unitPart}`;
    return <>
      <path className="film-axis" d={`M24 ${oy}H318 M${ox} 34V228`}/>
      <Tag x={320} y={oy+18} text={axX} anchor="end" size={12.5}/>
      <Tag x={ox-8} y={36} text={axY} anchor="end" size={12.5}/>
      <Arrow x={ox} y={oy} dx={ax*scale*t1} dy={-ay*scale*t1} color={blue}/>
      <Arrow x={ox+ax*scale*t1} y={oy-ay*scale*t1} dx={bx*scale*t2} dy={-by*scale*t2} color={gold}/>
      <Arrow x={ox} y={oy} dx={(ax+bx)*scale*sum} dy={-(ay+by)*scale*sum} color={rose}/>
      {d.labels && d.labels.map((label,i)=><Tag key={label} x={326} y={32+i*19} text={'● '+label} color={colors[i]} anchor="end" size={11.5}/>)}
      <Tag x={170} y={266} text={summary} color={rose} size={13}/>
    </>;
  }
  const scale=Math.min(76,170/(maxY-minY||1),340/(Math.abs(ax)+Math.abs(bx)||1));
  const ox=228, oy=150+(maxY+minY)*scale/2;
  const summary = d.axes
    ? `${axX} = ${fmt(ax+bx)}     ${axY} = ${fmt(ay+by)}     wypadkowa = ${fmt(Math.hypot(ax+bx,ay+by))} ${d.unit}`.trim()
    : `Re = ${fmt(ax+bx)}     Im = ${fmt(ay+by)}     |z| = ${fmt(Math.hypot(ax+bx,ay+by))} ${d.unit}`.trim();
  return <>
    <path className="film-axis" d={`M85 ${oy}H603 M${ox} 31V264`}/>
    <Tag x={601} y={oy+23} text={axX}/><Tag x={ox-14} y={35} text={axY} anchor="end"/>
    <Arrow x={ox} y={oy} dx={ax*scale*t1} dy={-ay*scale*t1} color={blue}/>
    <Arrow x={ox+ax*scale*t1} y={oy-ay*scale*t1} dx={bx*scale*t2} dy={-by*scale*t2} color={gold}/>
    <Arrow x={ox} y={oy} dx={(ax+bx)*scale*sum} dy={-(ay+by)*scale*sum} color={rose}/>
    {d.labels && d.labels.map((label,i)=><Tag key={label} x={662} y={40+i*24} text={'●  '+label} color={colors[i]} anchor="end"/>)}
    <Tag x={350} y={287} text={summary} color={rose}/>
  </>;
}

function Matrix({d,p,compact=false}:{d:Variant<'matrix'>;p:number;compact?:boolean}) {
  if (compact) {
    return <>
      {d.cols.map((label,j)=><Tag key={label} x={148+j*106} y={44} text={label} color={colors[j]} size={15}/>)}
      <path className="film-axis" d="M100 62h-12v156h12m198-156h12v156h-12"/>
      {d.rows.map((label,i)=><Tag key={label} x={74} y={108+i*76} text={label} anchor="end" size={15}/>)}
      {d.cells.map((cell,k)=>{
        const col=k%2, row=Math.floor(k/2), x=148+col*106, y=102+row*76;
        const reveal=ease((p-(col*2+row)*0.17)/0.42);
        return <g key={k} opacity={reveal} transform={`translate(0 ${(1-reveal)*14})`}>
          <rect x={x-44} y={y-25} width={88} height={50} rx={5} fill={colors[col]} opacity=".09"/>
          <text x={x} y={y+6} fill={colors[col]} textAnchor="middle" className="film-matrix-cell"
            fontSize={cell.length>5?15:19}>{renderSvgMath(cell)}</text>
        </g>;
      })}
    </>;
  }
  return <>
    {d.cols.map((label,j)=><Tag key={label} x={285+j*156} y={48} text={label} color={colors[j]}/>)}
    <path className="film-axis" d="M222 68h-15v157h15m279-157h15v157h-15"/>
    {d.rows.map((label,i)=><Tag key={label} x={177} y={119+i*80} text={label} anchor="end"/>)}
    {d.cells.map((cell,k)=>{
      const col=k%2, row=Math.floor(k/2), x=285+col*156, y=113+row*80;
      const reveal=ease((p-(col*2+row)*0.17)/0.42);
      return <g key={k} opacity={reveal} transform={`translate(0 ${(1-reveal)*16})`}>
        <rect x={x-64} y={y-30} width={128} height={60} rx={5} fill={colors[col]} opacity=".09"/>
        <text x={x} y={y+8} fill={colors[col]} textAnchor="middle" className="film-matrix-cell"
          fontSize={cell.length>6?19:25}>{renderSvgMath(cell)}</text>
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

function Wave({d,p,compact=false}:{d:Variant<'wave'>;p:number;compact?:boolean}) {
  // Oś biegnie ku obciążeniu przy x=1. Faza obu fal jest tam zgodna dla Γ > 0.
  const at=tau*p*2;
  const x0=compact?18:65, span=compact?302:548, cy=compact?142:140, amp=compact?42:47;
  const envelope=(x:number)=>Math.hypot((1+d.reflection)*Math.cos(tau*x),(1-d.reflection)*Math.sin(tau*x))*Math.exp(-d.attenuation*x);
  const trace=(sign:number)=>points(x=>[x0+span*x,cy-sign*envelope(x)*amp]);
  const field=points(x=>[x0+span*x,cy-amp*Math.exp(-d.attenuation*x)*(Math.sin(at-tau*x)+d.reflection*Math.sin(at+tau*x))]);
  return <>
    <path className="film-axis" d={`M${x0} ${cy}H${x0+span+12}M${x0+span} ${compact?40:32}V${compact?242:248}`}/>
    {[-1,1].map(s=><polyline key={s} points={trace(s)} fill="none" stroke={gold} strokeDasharray="5 6" opacity=".8"/>)}
    <polyline points={field} fill="none" stroke={blue} strokeWidth={compact?3.2:4}/>
    <Tag x={x0} y={compact?266:273} text="źródło" anchor="start" size={compact?13:undefined}/>
    <Tag x={x0+span} y={compact?266:273} text="obciążenie" anchor="end" size={compact?13:undefined}/>
    <Tag x={x0+span/2} y={compact?266:273} text={compact?'λ':'odcinek długości λ'} size={compact?13:undefined}/>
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

function renderArt(d:Drawing, p:number, compact=false): ReactNode {
  switch(d.kind) {
    case 'measurement': return <Measurement experiment={d.experiment} stage={d.stage} progress={p}/>;
    case 'plot': return <Plot d={d} p={p} compact={compact}/>;
    case 'bars': return <Bars d={d} p={p} compact={compact}/>;
    case 'vectors': return <Vectors d={d} p={p} compact={compact}/>;
    case 'matrix': return <Matrix d={d} p={p} compact={compact}/>;
    case 'gate': return <ChargeGate progress={p}/>;
    case 'capacitor': return <Capacitor progress={p} initial={d.initial} final={d.final}/>;
    case 'harmonics': return <Harmonics progress={p} from={d.from} to={d.to}/>;
    case 'cascade': return <Cascade progress={p} shuntFirst={d.shuntFirst}/>;
    case 'rotation': return <Rotation p={p}/>;
    case 'wave': return <Wave d={d} p={p} compact={compact}/>;
    case 'fields': return <Fields p={p}/>;
    case 'circuit': return <CircuitTrace figure={d.figure} progress={p} compact={compact}/>;
    case 'hydraulic': return <HydraulicLoop progress={p} broken={d.broken}/>;
    case 'arrows-compare': return <ArrowsCompare progress={p}/>;
    case 'short-open': return <ShortOpenCompare progress={p}/>;
    case 'source-turnoff': return <SourceTurnOff progress={p}/>;
    case 'laplace-bridge': return <LaplaceBridge progress={p}/>;
    case 'connection-types': return <ConnectionTypes progress={p}/>;
    case 'split':
      return <>
        {d.leftTitle && <Tag x={168} y={18} text={d.leftTitle} color="#a7c4d4" size={14}/>}
        {d.rightTitle && <Tag x={512} y={18} text={d.rightTitle} color="#ffda92" size={14}/>}
        <svg x={4} y={24} width={328} height={280} viewBox="0 0 340 290" overflow="visible">
          {renderArt(d.left, p, true)}
        </svg>
        <line x1={340} y1={22} x2={340} y2={296} stroke="#2c3e4c" strokeDasharray="4 5"/>
        <svg x={348} y={24} width={328} height={280} viewBox="0 0 340 290" overflow="visible">
          {renderArt(d.right, p, true)}
        </svg>
      </>;
  }
}

export const FilmDrawing=memo(function FilmDrawing({drawing:d,progress:p}:{drawing:Drawing;progress:number}) {
  return <svg className="film-art" viewBox="0 0 680 309" aria-hidden="true">{renderArt(d, p)}</svg>;
});
