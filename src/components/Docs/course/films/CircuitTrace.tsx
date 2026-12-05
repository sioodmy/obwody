import { Figure, type FigureId } from '../Figures';

type Point = [number,number];
// Kolorowy ślad prowadzi wzrok po gałęzi, parze zacisków lub konturze oczka.
const routes: Partial<Record<FigureId, Point[][]>> = {
  node: [[[66,46],[132,46],[204,46]], [[302,92],[302,46],[204,46]], [[204,46],[204,135]]],
  divider: [[[75,50],[166,50],[252,50]], [[252,50],[252,132],[151,132]]],
  'loaded-rc': [[[56,45],[132,45],[202,45]], [[202,45],[202,82]], [[202,45],[304,45],[304,90]]],
  meshes: [[[78,60],[174,60],[174,122],[78,122],[78,60]], [[201,60],[301,60],[301,122],[201,122],[201,60]]],
  bridge: [[[116,25],[116,85]], [[285,25],[285,85]], [[116,85],[285,85]]],
  star: [[[96,37],[43,124]], [[282,37],[282,90],[229,124]]],
  sources: [[[151,50],[151,128]], [[337,50],[337,128]]],
  switch: [[[67,46],[140,46],[307,46],[307,86]], [[307,95],[307,137],[67,137]]],
  ports: [[[56,59],[125,59]], [[322,59],[255,59]]],
  networks: [[[12,52],[94,52],[94,126]], [[94,52],[178,52]]],
  'line-cell': [[[22,51],[75,51],[145,51],[219,51]], [[219,51],[219,130]], [[296,51],[296,84]]],
  scattering: [[[60,35],[316,35]], [[60,35],[316,130]], [[60,130],[316,35]], [[60,130],[316,130]]],
};

export function CircuitTrace({figure,progress}:{figure:FigureId;progress:number}) {
  const traces=routes[figure]??[];
  return <svg x="28" y="12" width="624" height="271" viewBox="0 0 380 165" className="film-schematic">
    <g opacity={0.55+0.45*Math.min(1,progress*4)}><Figure kind={figure} drawingOnly/></g>
    {traces.map((route,i)=>{
      const local=Math.min(1,Math.max(0,progress*(traces.length+0.6)-i*0.9));
      const color=['#ffcb75','#ed97ab','#98edd2','#78daee'][i];
      const opacity=local===0?0:0.65+0.35*Math.sin(local*Math.PI);
      const end=route[route.length-1];
      return <g key={i} opacity={opacity}>
        <polyline points={route.map(pt=>pt.join(',')).join(' ')} pathLength="1" fill="none" stroke={color} strokeWidth="2.5"
          strokeLinecap="round" strokeLinejoin="round" strokeDasharray="1" strokeDashoffset={1-local}/>
        <circle cx={end[0]} cy={end[1]} r={8*local} stroke={color} fill="none" opacity={local**4}/>
      </g>;
    })}
  </svg>;
}
