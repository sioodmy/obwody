import { exam, practice, type Question } from './questions';
import { courseIds } from './lessons';

type Random = () => number;
type Template = (random: Random) => Question;
const format = (n: number) => n.toLocaleString('pl-PL', { maximumFractionDigits: 3 });

function randomStream(seed: number): Random {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let bits = Math.imul(state ^ state >>> 15, state | 1);
    bits ^= bits + Math.imul(bits ^ bits >>> 7, bits | 61);
    return ((bits ^ bits >>> 14) >>> 0) / 4294967296;
  };
}

function pick<T>(r: Random, values: readonly T[]): T {
  return values[Math.floor(r()*values.length)];
}
const integer = (r: Random, min: number, max: number) => min + Math.floor(r()*(max-min+1));

function shuffle<T>(r: Random, values: readonly T[]): T[] {
  const copy = [...values];
  for (let i=copy.length-1; i>0; i--) {
    const j = integer(r,0,i);
    [copy[i],copy[j]] = [copy[j],copy[i]];
  }
  return copy;
}

function numeric(chapter: Question['chapter'], topic: string, title: string, prompt: string,
  unit: string, value: number, distractors: number[], why: string): Question {
  const values = [value, ...distractors, 2*value, value/2, value+1, value+2, value+3];
  const choices = [...new Set(values.filter(Number.isFinite).map(n => (Object.is(n,-0) ? '0' : format(n)) + ' ' + unit))].slice(0,4);
  return { chapter, topic, title, prompt, choices, correct: [0], why };
}

const templates: Template[] = [
  r => {
    const circuit = {
      shuntFirst: r()<0.5, mirrored: r()<0.5, voltage: integer(r,4,24),
      r1: integer(r,2,12), r2: integer(r,2,12), r3: integer(r,2,12),
    };
    const { r1,r2,r3,voltage,shuntFirst } = circuit;
    const parallel = r2*r3/(r2+r3);
    const resistance = shuntFirst ? r1*(r2+r3)/(r1+r2+r3) : r1+parallel;
    const sourceCurrent = voltage/resistance;
    const branchCurrent = shuntFirst ? voltage/(r2+r3) : sourceCurrent*parallel/r3;
    const measurements = [
      {ask:'opór widziany przez źródło', value:resistance, unit:'Ω', wrong:[r1+r2+r3,parallel,r1+1/(1/r2+1/r3),r1*(r2+r3)/(r1+r2+r3)]},
      {ask:'prąd wypływający z dodatniego zacisku źródła', value:sourceCurrent, unit:'A', wrong:[voltage/(r1+r2+r3),branchCurrent,voltage/r1]},
      {ask:'wartość prądu przez R₃', value:branchCurrent, unit:'A', wrong:[sourceCurrent,voltage/r3,voltage/(r1+r2+r3)]},
      {ask:'wartość napięcia na R₃', value:branchCurrent*r3, unit:'V', wrong:[voltage,sourceCurrent*r3,voltage*r3/(r1+r2+r3)]},
    ];
    const target = pick(r, measurements);
    const reduction = shuntFirst ? 'R₁ ∥ (R₂ + R₃)' : 'R₁ + (R₂ ∥ R₃)';
    const branchRule = shuntFirst ? 'I₃ = E/(R₂ + R₃)' : 'I₃ = Iźr · R₂/(R₂ + R₃)';
    const question = numeric('kurs-sieci','dzielniki','Pomiar w sieci trzech rezystorów',
      `Przy idealnym źródle oblicz ${target.ask} dla obwodu na rysunku.`,
      target.unit,target.value,target.wrong,
      `Od zacisków źródła widać ${reduction} ≈ ${format(resistance)} Ω. Iźr = E/Rz ≈ ${format(sourceCurrent)} A. W trzecim oporze ${branchRule} ≈ ${format(branchCurrent)} A, więc U₃ ≈ ${format(branchCurrent*r3)} V.`);
    return {...question, circuit};
  },
  r => {
    const i = integer(r,2,12), t = integer(r,3,20), reverse = r()<0.5;
    const q = (reverse ? -1 : 1)*i*t;
    return numeric('kurs-podstawy','ladunek','Ładunek przez przekrój',
      `Przez ${t} ms płynie ${i} mA ${reverse ? 'przeciwnie do' : 'zgodnie ze'} zwrotem odniesienia. Oblicz ładunek ze znakiem.`,
      'µC', q, [-q,i/t,t/i], `Całka stałego prądu to i · Δt. Iloczyn mA i ms daje µC, więc q = ${q} µC.`);
  },
  r => {
    const i = integer(r,1,6), a = integer(r,2,9), b = integer(r,2,9), into = r()<0.5;
    const v = (into ? 1 : -1)*(a+b);
    return numeric('kurs-podstawy','ladunek','Kierunek przekazywania energii',
      `Względem masy zacisk A ma +${a} V, a B ma −${b} V. Prąd ${i} A wpływa do ${into?'A':'B'}. Jaką moc pobiera dwójnik?`,
      'W', v*i, [-v*i,(a-b)*i,v/i], `Zacisk o wyższym potencjale to A. W konwencji odbiornikowej napięcie liczone od zacisku, do którego wpływa prąd, wynosi ${v} V. P = ${v} · ${i} W.`);
  },
  r => {
    const resist = integer(r,2,15), shunt = r()<0.5;
    const q = numeric('kurs-sieci','gwiazda','Pierwsze ogniwo drabinki',
      `Nieskończona drabinka ma R = ${resist} Ω. Wyznacz opór widziany między A i B na rysunku.`,
      'Ω', (shunt?2:3)*resist, [(shunt?3:2)*resist,6*resist,7*resist],
      shunt ? `X = 6R ∥ (R + X). Po wymnożeniu (X − 2R)(X + 3R) = 0. Dodatni opór to ${2*resist} Ω.`
        : `X = R + (6R ∥ X). Daje to (X − 3R)(X + 2R) = 0. Dodatni opór to ${3*resist} Ω.`);
    return {...q, figure:'ladder', shuntFirst:shunt};
  },
  r => {
    const a=integer(r,1,8), b=integer(r,1,8), k=integer(r,2,5);
    const q=numeric('kurs-sieci','mostek','Równoważenie mostka',
      `Na rysunku R₁ = ${a} kΩ, R₂ = ${b} kΩ, R₃ = ${a*k} kΩ. Dobierz R₄ dla zerowego prądu A–B.`,
      'kΩ', b*k, [a*k/b,b/k,a*b], `Z równości napięć dzielników R₄/R₂ = R₃/R₁ = ${k}. Stąd R₄ = ${k*b} kΩ.`);
    return {...q,figure:'bridge'};
  },
  r => {
    const e=integer(r,5,20), rw=integer(r,1,6), load=integer(r,2,12);
    const current=e/(rw+load), askCurrent=r()<0.5;
    return numeric('kurs-sieci','pomiar-zrodla','Obciążenie modelu Thévenina',
      `Napięcie rozwarcia wynosi ${e} V, opór wewnętrzny ${rw} Ω. Podłączasz ${load} Ω. ${askCurrent?'Jaki prąd pobiera odbiornik?':'Jakie napięcie pozostaje na zaciskach?'}`,
      askCurrent?'A':'V', askCurrent?current:current*load, askCurrent?[e/load,e/rw,current*2]:[e,current*rw,e*load/rw],
      `Opory są szeregowe. I = ${e}/(${rw} + ${load}) ≈ ${format(current)} A. U odbiornika = E · R/(Rg + R) ≈ ${format(current*load)} V.`);
  },
  r => {
    const x=integer(r,2,12), w=pick(r,[100,200,500,1000]), inductive=r()<0.5;
    const component=inductive?1000*x/w:1e6/(w*x);
    return numeric('kurs-ac','impedancja','Dobór elementu reaktywnego',
      `Przy ω = ${w} rad/s odbiornik ma reaktancję ${inductive?'−':'+'}${x} Ω. Jaką ${inductive?'indukcyjność':'pojemność'} dołączyć szeregowo, aby ją skompensować?`,
      inductive?'mH':'µF',component,[component*10,component/10,component*2],
      inductive?`Potrzeba X_L = +${x} Ω. L = X_L/ω ≈ ${format(component)} mH.`:`Potrzeba X_C = −${x} Ω. C = 1/(ω|X_C|) ≈ ${format(component)} µF.`);
  },
  r => {
    const rg=integer(r,2,10), e=integer(r,4,18), x=integer(r,1,12), sign=r()<0.5?1:-1;
    return numeric('kurs-ac','moc','Moc dysponowana generatora',
      `E = ${e} V RMS, Zg = (${rg} ${sign>0?'+':'−'} j${x}) Ω. Jaką moc czynną pobiera odbiornik dobrany na maksimum?`,
      'W',e*e/(4*rg),[e*e/rg,e*e/(2*rg),e*e/(4*Math.hypot(rg,x))],
      `Obciążenie ${rg} ${sign>0?'−':'+'} j${x} Ω znosi reaktancję. I = E/(2Rg), więc P = E²/(4Rg) ≈ ${format(e*e/(4*rg))} W.`);
  },
  r => {
    const a=integer(r,1,8), b=integer(r,1,8), e=integer(r,3,20), j=integer(r,1,4)*(r()<0.5?-1:1);
    const v=(e/a+j)/(1/a+1/b);
    return numeric('kurs-metody','mnw','Potencjał węzła ze źródłem prądu',
      `A łączy się z +${e} V przez ${a} Ω oraz z masą przez ${b} Ω. Źródło prądu ${j>0?'wstrzykuje do A':'odbiera z A'} ${Math.abs(j)} A. Wyznacz V_A.`,
      'V',v,[(e/a-j)/(1/a+1/b),e*b/(a+b),e+j*b],
      `KCL daje (V_A − ${e})/${a} + V_A/${b} = ${j}. Stąd V_A ≈ ${format(v)} V.`);
  },
  r => {
    const a=integer(r,2,7), b=integer(r,2,7), w=integer(r,1,6), e=integer(r,6,24);
    const det=a*b+a*w+b*w, i1=e*(b+w)/det, i2=e*w/det;
    const which=pick(r,['I₁','I₂','prąd w dół przez Rw']);
    const q=numeric('kurs-metody','mpo','Prądy dwóch oczek',
      `R₁ = ${a} Ω, R₂ = ${b} Ω, Rw = ${w} Ω, E = ${e} V. Oblicz ${which} dla obiegów zaznaczonych na rysunku.`,
      'A',which==='I₁'?i1:which==='I₂'?i2:i1-i2,[i1,i2,i1-i2,i1+i2,e/(a+b)],
      `Równania: ${a+w}I₁ − ${w}I₂ = ${e} oraz −${w}I₁ + ${b+w}I₂ = 0. I₁ ≈ ${format(i1)} A, I₂ ≈ ${format(i2)} A. W dół przez wspólny opór płynie I₁ − I₂ ≈ ${format(i1-i2)} A.`);
    return {...q,figure:'meshes'};
  },
  r => {
    const a=integer(r,1,8), b=integer(r,1,8), e=integer(r,4,18), c=integer(r,1,9);
    const u=e*b/(a+b), askU=r()<0.5;
    const q=numeric('kurs-komutacja','pamiec','Otwarcie klucza po długim czasie',
      `K był długo zamknięty. E = ${e} V, R = ${a} kΩ, R₀ = ${b} kΩ, C = ${c} µF. Po otwarciu klucza oblicz ${askU?'u_C(0⁺)':'stałą czasową'}.`,
      askU?'V':'ms',askU?u:a*c,askU?[e,e*a/(a+b),0]:[b*c,(a+b)*c,a*b*c/(a+b)],
      `Przed otwarciem napięcie ustala dzielnik, więc u_C(0⁺) = E R₀/(R + R₀) ≈ ${format(u)} V. Po odłączeniu R₀ kondensator widzi R. Stała czasowa RC = ${a*c} ms.`);
    return {...q,figure:'switch'};
  },
  r => {
    const l=integer(r,2,9), u=integer(r,2,12), t=integer(r,1,7), i=integer(r,1,5), sign=r()<0.5?-1:1;
    const final=i+sign*u*t/l;
    return numeric('kurs-komutacja','pamiec','Prąd cewki po impulsie',
      `Cewka ${l} mH ma początkowy prąd ${i} A. W konwencji odbiornikowej podajesz ${sign*u} V na ${t} ms. Ile wyniesie prąd na końcu impulsu?`,
      'A',final,[i-sign*u*t/l,sign*u*t/l,i+sign*u/l],
      `Δi = uΔt/L = ${sign*u} · ${t}/${l} A. Dodaj początkowe ${i} A, otrzymując ${format(final)} A.`);
  },
  r => {
    const f=pick(r,[25,40,50,80,100,125,200]), n=integer(r,2,8), odd=2*n-1;
    return numeric('kurs-widmo','fourier','Ostatnia harmoniczna prostokąta',
      `Symetryczny prostokąt ±1 V ma okres ${format(1000/f)} ms. Filtr przepuszcza pierwsze ${n} niezerowych harmonicznych. Jaka jest częstotliwość najwyższej?`,
      'Hz',f*odd,[f*n,2*f*n,f*(odd+2)], `f₁ = 1/T = ${f} Hz. Kolejne numery są nieparzyste, więc ostatni to 2 · ${n} − 1 = ${odd}. Wynik to ${f*odd} Hz.`);
  },
  r => {
    const a=integer(r,1,10), c=pick(r,[10,20,50,100]), lp=r()<0.5;
    return numeric('kurs-widmo','filtr','Częstotliwość graniczna RC',
      `Szeregowe R = ${a} kΩ i C = ${c} nF tworzą nieobciążony dzielnik. Wyjście mierzysz na ${lp?'kondensatorze':'rezystorze'}. Przy jakiej częstotliwości moduł transmitancji wynosi 1/√2?`,
      'kHz',1000/(2*Math.PI*a*c),[1000/(a*c),1000*Math.PI/(a*c),100/(2*Math.PI*a*c)],
      `Wyjście na ${lp?'C daje filtr dolnoprzepustowy':'R daje filtr górnoprzepustowy'}. Granica przypada przy |Z_C| = R, czyli f = 1/(2πRC) ≈ ${format(1000/(2*Math.PI*a*c))} kHz.`);
  },
  r => {
    const n=integer(r,2,8), z=integer(r,2,16), reverse=r()<0.5, factor=reverse?1/n:n;
    return numeric('kurs-czworniki','obciazenie','Transformator widziany z drugiej strony',
      `Idealny transformator ma N₁/N₂ = ${n}. Rezystor ${z} Ω dołączono do uzwojenia ${reverse?'1':'2'}. Jaki opór zmierzysz od strony uzwojenia ${reverse?'2':'1'}?`,
      'Ω',z*factor**2,[z/factor**2,z*factor,z/factor], `Przekładnia od strony pomiaru to ${reverse?'1/'+n:n}. Pomnóż ${z} Ω przez kwadrat tej przekładni. Wynik ≈ ${format(z*factor**2)} Ω.`);
  },
  r => {
    const a=integer(r,1,10), b=integer(r,1,10), m=integer(r,1,9), index=pick(r,['z₁₁','z₂₂','z₂₁']);
    const z=index==='z₁₁'?a+m:index==='z₂₂'?b+m:m;
    return numeric('kurs-czworniki','struktury','Pomiar czwórnika T',
      `Ramiona szeregowe czwórnika T mają ${a} Ω od portu 1 i ${b} Ω od portu 2. Ramię wspólne ma ${m} Ω. Oblicz ${index} przy obu prądach skierowanych do wrót.`,
      'Ω',z,[a+b+m,a,b,m,a+b], `Przy rozwarciu drugich wrót impedancja własna obejmuje ramię wejściowe i wspólne. Napięcie przeniesione na rozwarte wrota jest spadkiem na ramieniu wspólnym. Stąd z₁₁ = ${a+m} Ω, z₂₂ = ${b+m} Ω, z₂₁ = ${m} Ω.`);
  },
  r => {
    const z=pick(r,[25,50,75,100]), ratio=pick(r,[0.25,0.5,2,3,4]), quarter=r()<0.5;
    return numeric('kurs-linie','transformacja','Impedancja odcinka kabla',
      `Bezstratny kabel ${z} Ω ma długość ${quarter?'λ/4':'λ/2'} i obciążenie ${z*ratio} Ω. Jaką impedancję widzi generator?`,
      'Ω',quarter?z/ratio:z*ratio,[z/ratio,z*ratio,z,z+z*ratio],quarter?`Odcinek ćwierćfalowy daje Z₀²/ZL = ${z}²/${z*ratio} Ω.`:`Po pół fali impedancja powtarza obciążenie, więc Zwe = ${z*ratio} Ω.`);
  },
  r => {
    const v=pick(r,[150,180,200,240]), d=integer(r,2,25), echo=r()<0.5;
    return numeric('kurs-linie','propagacja','Czas propagacji',
      `Linia o długości ${d} m jest rozwarta. Prędkość wynosi ${v} mln m/s. Po jakim czasie ${echo?'pierwsze odbicie wróci do generatora':'zbocze po raz pierwszy dotrze do odbiornika'}?`,
      'ns',(echo?2:1)*d*1000/v,[d*1000/v,2*d*1000/v,d*500/v,d*4000/v],
      `Droga wynosi ${echo?2*d:d} m. Dzieląc ją przez prędkość i przeliczając sekundy na ns, otrzymasz ${format((echo?2:1)*d*1000/v)} ns.`);
  },
  r => {
    const gamma=pick(r,[0.1,0.2,0.25,0.4,0.5,0.6,0.75]), amp=integer(r,2,8), askPower=r()<0.5;
    const max=amp*(1+gamma), min=amp*(1-gamma);
    return numeric('kurs-linie','wfs','Pomiar obwiedni',
      `Na bezstratnej linii 50 Ω sonda napięciowa podaje maksimum ${format(max)} V i minimum ${format(min)} V. ${askPower?'Jaki procent mocy padającej ulega odbiciu?':'Ile wynosi moduł współczynnika odbicia?'}`,
      askPower?'%':'',askPower?100*gamma**2:gamma,askPower?[100*gamma,100*(1-gamma**2),50*gamma]:[max/min,gamma**2,min/max],
      `|Γ| = (Umax − Umin)/(Umax + Umin) = ${format(gamma)}. Udział mocy odbitej to |Γ|² · 100% = ${format(100*gamma**2)}%.`);
  },
  r => {
    const port=pick(r,[1,2]), other=3-port, a=integer(r,2,12), gain=pick(r,[0.1,0.2,0.25,0.5,0.75]);
    return numeric('kurs-rozproszenie','vna','Odczyt transmisji na VNA',
      `Pobudzono port ${port} falą o module ${a} √W. Z dopasowanego portu ${other} wychodzi fala o module ${format(a*gain)} √W. Ile wynosi moduł S${other}${port} w dB?`,
      'dB',20*Math.log10(gain),[10*Math.log10(gain),-20*Math.log10(gain),gain],
      `|S${other}${port}| = |b${other}|/|a${port}| = ${format(gain)}. Skala amplitudowa daje 20 log₁₀|S| ≈ ${format(20*Math.log10(gain))} dB.`);
  },
  r => {
    const pin=pick(r,[100,200,400,500]), refl=pick(r,[0.01,0.04,0.09,0.16,0.25]), gain=pick(r,[0.2,0.4,0.5,0.6,0.8]);
    const out=pin*gain**2, loss=pin*(1-refl)-out, askLoss=r()<0.5;
    return numeric('kurs-rozproszenie','straty','Bilans mocy dwuwrotnika',
      `Na wejście pada ${pin} mW. Przy dopasowanym wyjściu |S₁₁| = ${format(Math.sqrt(refl))}, |S₂₁| = ${format(gain)}. Ile mocy ${askLoss?'traci się wewnątrz':'dociera do odbiornika'}?`,
      'mW',askLoss?loss:out,[pin*refl,pin*(1-refl),pin*gain,loss,out],
      `Pr = Pin|S₁₁|² = ${format(pin*refl)} mW. Pout = Pin|S₂₁|² = ${format(out)} mW. Po odjęciu obu składników od Pin zostaje ${format(loss)} mW strat.`);
  },
];

// Każdy arkusz obejmuje wszystkie działy. Dodatkowe rodziny losujemy bez zwracania.
export function generateExam(seed: number): Question[] {
  const r = randomStream(seed);
  const candidates = shuffle(r,templates.map(create => create(r)));
  const core = courseIds.map(id => candidates.find(q => q.chapter === id)!);
  const extra = candidates.filter(q => !core.includes(q)).slice(0,3);
  const theory = shuffle(r,[...exam,...practice]).slice(0,3);
  return shuffle(r,[...core,...extra,...theory]).map(q => {
    const order = shuffle(r,q.choices.map((_,i) => i));
    return {...q, choices:order.map(i=>q.choices[i]), correct:order.flatMap((original,i)=>q.correct.includes(original)?[i]:[])};
  });
}
