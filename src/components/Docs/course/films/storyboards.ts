import type { Experiment } from './Measurement';
import type { FigureId } from '../Figures';

type Curve = [name: string, value: (x: number) => number];
export type Drawing =
  | { kind: 'measurement'; experiment: Experiment; stage?:number }
  | { kind: 'plot'; x: string; y: string; xmax: number; ymin: number; ymax: number; curves: Curve[] }
  | { kind: 'bars'; unit: string; values: [name: string, amount: number][] }
  | { kind: 'vectors'; a: [number, number]; b: [number, number]; unit: string }
  | { kind: 'matrix'; rows: [string, string]; cols: [string, string]; cells: [string, string, string, string] }
  | { kind: 'circuit'; figure: FigureId }
  | { kind: 'gate' }
  | { kind: 'capacitor'; initial:number; final:number }
  | { kind: 'harmonics'; from:number; to:number }
  | { kind: 'cascade'; shuntFirst:boolean }
  | { kind: 'rotation' }
  | { kind: 'fields' }
  | { kind: 'wave'; reflection: number; attenuation: number };

export interface Shot { caption: string; equation: string; drawing: Drawing }
const shot = (caption: string, equation: string, drawing: Drawing): Shot => ({caption, equation, drawing});
const bars = (unit: string, ...values: [string, number][]): Drawing => ({kind:'bars', unit, values});
const plot = (x:string, y:string, xmax:number, ymin:number, ymax:number, ...curves:Curve[]): Drawing => ({kind:'plot', x,y,xmax,ymin,ymax,curves});
const circuit = (figure: FigureId): Drawing => ({kind:'circuit', figure});
const vectors = (a:[number,number], b:[number,number], unit:string): Drawing => ({kind:'vectors',a,b,unit});
const matrix = (rows:[string,string],cols:[string,string],cells:[string,string,string,string]): Drawing => ({kind:'matrix',rows,cols,cells});
const wave = (reflection:number, attenuation=0): Drawing => ({kind:'wave',reflection,attenuation});
const tau = 2*Math.PI;
const sine = (x:number) => Math.sin(tau*x);
export const films: Record<string, Shot[]> = {
  ladunek: [
    shot('Wyobraź sobie, że stoisz przy kresce zaznaczonej na przewodzie. Przez ten przekrój w każdej sekundzie przepływają dwa kulomby ładunku.', 'q(t) = 2t', {kind:'gate'}),
    shot('Po trzech sekundach przepłynęło już sześć kulombów. A ile pokaże amperomierz? Wciąż dwa ampery. Mierzy przecież, jak szybko przybywa ładunku na liczniku.', 'i = Δq / Δt = 2 A', plot('t [s]','i [A]',3,0,3,['prąd',()=>2])),
    shot('Między końcami opornika są trzy wolty. Na każdy kulomb przypadają więc trzy dżule oddanej energii. Przepłynęło sześć kulombów, wydzieliło się osiemnaście dżuli ciepła.', 'W = Uq = 18 J', plot('q [C]','W [J]',6,0,18,['energia',q=>3*q])),
  ],
  topologia: [
    shot('Przyłóż palec do punktu A i prześledź przewody. Z lewej strony dopływa prąd. Z prawej dopływa następny. Którędy mogą odpłynąć?', 'Σ i = 0', circuit('node')),
    shot('Przez dolny opornik. Z lewej wpływają dwie trzecie ampera, a źródło z prawej dostarcza jeszcze jeden amper. Na dole amperomierz musi więc pokazać jedną i dwie trzecie ampera.', '⅔ + 1 = ⁵⁄₃ A', bars('A',['z lewej',2/3],['ze źródła',1],['do masy',5/3])),
    shot('Teraz obejdź lewe oczko, zaczynając od dołu. Na źródle potencjał rośnie o dwanaście woltów. Na opornikach spada kolejno o dwa i o dziesięć. Wracasz dokładnie do potencjału, od którego zaczynaliśmy.', '12 − 2 − 10 = 0 V', bars('V',['źródło',12],['opór 3 Ω',-2],['opór 6 Ω',-10])),
  ],
  modele: [
    shot('Przez opornik o rezystancji jednego oma płynie jeden amper. Co sekundę wydziela się jeden dżul ciepła. Po czterech sekundach mamy cztery dżule.', 'W = I²Rt', {kind:'measurement',experiment:'resistor',stage:0}),
    shot('A gdyby opornik zamienić na rozładowany kondensator o pojemności jednego farada? Przy tym samym prądzie co sekundę przybywa kulomb ładunku, a napięcie rośnie o wolt.', 'u = q/C', {kind:'capacitor',initial:0,final:4}),
    shot('Przyjrzyj się teraz energii kondensatora. Każdy kolejny kulomb trzeba przenieść przy wyższym napięciu. Stąd ten łuk na wykresie. Dwukrotny wzrost napięcia oznacza czterokrotny wzrost energii.', 'W = ½Cu²', plot('u [V]','W [J]',4,0,8,['pole elektryczne',u=>u*u/2])),
  ],
  dzielniki: [
    shot('Mamy źródło sześciu woltów i dwa oporniki połączone szeregowo. Górny ma jeden kiloom, dolny dwa kiloomy. Przez oba płynie ten sam prąd.', 'R₁ = 1 kΩ     R₂ = 2 kΩ', circuit('divider')),
    shot('Jak podzieli się napięcie? Na dolnym oporniku spadek będzie dwa razy większy. Z sześciu woltów dwa przypadną na górny opornik, a cztery na dolny.', 'U₂ = I R₂ = 4 V', bars('V',['na R₁',2],['na R₂',4],['zasilanie',6])),
    shot('Do dolnego opornika dołączmy równolegle drugi taki sam. Razem mają teraz jeden kiloom, tyle co górne ramię. Woltomierz na wyjściu pokaże już tylko trzy wolty.', '2 kΩ ∥ 2 kΩ = 1 kΩ', bars('V',['bez obciążenia',4],['z obciążeniem',3])),
  ],
  gwiazda: [
    shot('Zakryj oporniki kartką i zostaw na widoku tylko trzy zaciski. Czy po pomiarze oporu między zaciskami poznasz, czy pod kartką jest trójkąt, czy gwiazda?', 'Δ ↔ Y', circuit('star')),
    shot('W trójkącie każdy bok ma sześć omów. Między dwoma zaciskami prąd ma dwie drogi. Jedna prowadzi przez pojedynczy opornik, druga przez dwa pozostałe. Omomierz pokaże cztery omy.', '6 Ω ∥ 12 Ω = 4 Ω', bars('Ω',['bok',6],['dwa boki',12],['między A i B',4])),
    shot('Zastąpmy trójkąt gwiazdą. Między tymi samymi zaciskami są teraz dwa ramiona połączone szeregowo. Jeżeli każde ma dwa omy, wynik się zgadza. Tak samo będzie dla obu pozostałych par.', '2 Ω + 2 Ω = 4 Ω', bars('Ω',['ramię A',2],['ramię B',2],['między A i B',4])),
  ],
  zrodla: [
    shot('Na zaciskach nieobciążonego źródła mierzysz sześć woltów. Podłączasz odbiornik i napięcie maleje. W tym przykładzie spada o dwa wolty na każdy amper pobieranego prądu.', 'U = 6 − 2I', plot('I [A]','U [V]',3,0,6,['charakterystyka',i=>6-2*i])),
    shot('Możemy to narysować na dwa sposoby. Po lewej mamy źródło sześciu woltów z opornikiem szeregowym. Po prawej źródło trzech amperów z takim samym opornikiem, tym razem włączonym równolegle.', 'E = 6 V     J = 3 A     Rg = 2 Ω', circuit('sources')),
    shot('Podłącz cztery omy. Odbiornik potrzebuje czterech woltów na każdy amper. Jego prosta przecina charakterystykę źródła przy jednym amperze. W obu układach woltomierz pokaże cztery wolty.', '6 − 2I = 4I', {kind:'measurement',experiment:'load',stage:0}),
  ],
  mostek: [
    shot('Czy przez opornik w środku mostka zawsze płynie prąd? Sprawdź najpierw, jakie napięcia względem dolnej szyny panują na jego końcach.', 'U_AB = V_A − V_B', circuit('bridge')),
    shot('Po lewej mamy jeden kiloom u góry i dwa na dole. Po prawej odpowiednio dwa i cztery. Przy zasilaniu sześciu woltów na każdym z dolnych oporników odkładają się cztery wolty.', '6 · 2/3 = 6 · 4/6', bars('V',['punkt A',4],['punkt B',4],['różnica',0])),
    shot('Oba końce środkowego opornika mają więc ten sam potencjał. Prąd w tej gałęzi wynosi zero. Oporniki po prawej są dwa razy większe, ale stosunek rezystancji jest taki sam jak po lewej.', 'R₁/R₂ = R₃/R₄', bars('',['lewy stosunek',0.5],['prawy stosunek',0.5])),
  ],
  'pomiar-zrodla': [
    shot('Mierzysz napięcie akumulatora bez obciążenia. Sześć woltów. Czy z tego pomiaru można już przewidzieć, ile pokaże woltomierz po włączeniu lampki?', 'U(0) = 6 V', bars('V',['rozwarcie',6])),
    shot('Potrzebujemy drugiego pomiaru. Gdy odbiornik pobiera dwa ampery, napięcie spada do pięciu woltów. Ten brakujący wolt przypada na opór wewnętrzny akumulatora. Jeden wolt podzielony przez dwa ampery daje pół oma.', 'Rg = (6 − 5) / 2 = 0,5 Ω', {kind:'measurement',experiment:'battery',stage:0}),
    shot('Mamy już model akumulatora. Jeżeli pobierzemy cztery ampery, spadek wewnętrzny wyniesie dwa wolty. Na zaciskach pozostaną cztery.', 'U(4 A) = 4 V', plot('I [A]','U [V]',4,0,6,['model',i=>6-i/2])),
  ],
  wskazy: [
    shot('Spójrz na koniec obracającej się strzałki. Raz jest wysoko, raz nisko. Zapisuj jego wysokość w kolejnych chwilach, a na ekranie pojawi się sinusoida.', 'u(t) = A sin(ωt + φ)', {kind:'rotation'}),
    shot('Teraz wyobraź sobie dwie takie strzałki obracające się z jednakową prędkością. Kąt między nimi się nie zmienia. Zatrzymajmy je i zaznaczmy wartości skuteczne napięć. Trzy wolty w poziomie, cztery w pionie.', 'U₁ = 3 V     U₂ = j4 V', vectors([3,0],[0,4],'V')),
    shot('Jak je dodać? Przesuń drugą strzałkę na koniec pierwszej. Od początku do końca jest teraz pięć woltów. Kierunek wypadkowej strzałki wyznacza fazę napięcia.', '|3 + j4| = 5 V', vectors([3,0],[0,4],'V')),
  ],
  impedancja: [
    shot('Popatrz na prąd płynący przez cewkę. Gdy rośnie najszybciej, akurat przechodzi przez zero. Co w tej samej chwili dzieje się z napięciem? Osiąga maksimum.', 'u_L = L · di/dt', {kind:'measurement',experiment:'inductor',stage:0}),
    shot('Wskaz prądu połóżmy poziomo. Napięcie na oporniku ma ten sam kierunek, a napięcie na cewce wyprzedza prąd o ćwierć okresu. Dlatego jego wskaz rysujemy pionowo w górę.', 'U = (R + jωL) I', vectors([3,0],[0,2],'V')),
    shot('Zwiększmy częstotliwość dwukrotnie, zachowując tę samą wartość skuteczną prądu. Na oporniku nadal mamy trzy wolty. Na cewce zamiast dwóch są już cztery. Widać, jak obraca się przekątna.', 'X_L = ωL', vectors([3,0],[0,4],'V')),
  ],
  moc: [
    shot('Kiedy odbiornik dostanie najwięcej mocy? Źródło ma dwanaście woltów i trzy omy oporu wewnętrznego. Przy małym oporze odbiornika płynie spory prąd, ale prawie całe napięcie odkłada się wewnątrz źródła.', 'I = 12 / (3 + R)', {kind:'measurement',experiment:'power',stage:0}),
    shot('Zwiększajmy opór odbiornika. Napięcie na nim rośnie, prąd maleje. Ich iloczyn osiąga maksimum pośrodku tej zależności, dokładnie przy trzech omach.', 'P = 144R / (3 + R)²', plot('R [Ω]','P [W]',12,0,12,['moc odbiornika',r=>144*r/(3+r)**2])),
    shot('W tym punkcie płyną dwa ampery. Dwanaście watów wydziela się w odbiorniku i drugie dwanaście wewnątrz źródła. Przy zasilaniu sinusoidalnym trzeba jeszcze dobrać obciążenie tak, by reaktancje się znosiły.', 'Zobc = Zg*', bars('W',['odbiornik',12],['źródło wewnątrz',12])),
  ],
  bilans: [
    shot('Czy można zmniejszyć prąd pobierany ze źródła, a nadal dostarczać odbiornikowi tę samą moc czynną? Tutaj trzy waty i cztery wary tworzą trójkąt. Jego przeciwprostokątna ma pięć woltoamperów.', 'S = 3 + j4 VA', vectors([3,0],[0,4],'VA')),
    shot('Dołączmy kondensator równolegle do odbiornika. Jego moc bierna ma przeciwny znak. Kiedy osiągnie minus cztery wary, pionowa składowa wypadkowej zniknie.', 'Q = 4 − 4 = 0 var', {kind:'measurement',experiment:'compensation',stage:0}),
    shot('Na zaciskach nadal jest jeden wolt napięcia skutecznego. Odbiornik nadal pobiera trzy waty. Amperomierz przy źródle pokazuje już jednak trzy ampery zamiast pięciu.', '|I| = |S| / |U|', bars('A',['przed kompensacją',5],['po kompensacji',3])),
  ],
  mnw: [
    shot('Jak znaleźć napięcie w punkcie A? Na próbę wybierz dowolną wartość. Możesz już obliczyć, ile prądu wpłynęłoby do węzła i ile by z niego wypłynęło.', 'V_A = ?', circuit('node')),
    shot('Zwiększaj napięcie w punkcie A. Przez dolny opornik odpływa coraz więcej prądu, a przez lewy dopływa coraz mniej. Źródło po prawej przez cały czas dostarcza jeden amper.', 'I_out = V/6     I_in = (12 − V)/3 + 1', plot('V_A [V]','I [A]',12,0,5,['odpływ',v=>v/6],['dopływ',v=>(12-v)/3+1])),
    shot('Przy dziesięciu woltach obie krzywe się przecinają. Dopływa dokładnie tyle prądu, ile odpływa. Rozwiązując równanie węzła, szukamy właśnie tego punktu przecięcia.', 'I_out − I_in = 0', plot('V_A [V]','różnica [A]',12,-5,1,['bilans',v=>v/2-5])),
  ],
  mpo: [
    shot('Obejdź oba oczka zgodnie z ruchem wskazówek zegara. Popatrz na środkowy opornik. W lewym oczku przechodzisz przez niego w dół, a w prawym w górę.', 'I₁ ↻     I₂ ↻', circuit('meshes')),
    shot('Prąd lewego oczka wynosi trzy ampery, prawego jeden. We wspólnej gałęzi ich zwroty są przeciwne. Przez opornik płynie więc różnica, czyli dwa ampery w dół.', 'I_w = I₁ − I₂', bars('A',['lewe oczko',3],['prawe, w dół',-1],['gałąź wspólna',2])),
    shot('Opornik ma dwa omy. Idąc w dół, napotkasz spadek napięcia o cztery wolty. Idąc w górę, napotkasz wzrost o cztery wolty. Stąd przeciwne znaki w równaniach obu oczek.', 'U_w = 2 · (3 − 1) V', bars('V',['lewy obieg',4],['prawy obieg',-4])),
  ],
  'oczka-ze-zrodlem': [
    shot('W lewej gałęzi mamy źródło prądowe. Znamy więc pierwszy prąd oczkowy. Jego wskaz ma dwa ampery i leży poziomo. Z równania prawego oczka otrzymaliśmy jeden amper w pionie.', 'I₁ = 2 A     I₂ = j A', vectors([2,0],[0,1],'A')),
    shot('We wspólnej cewce strzałki obiegów są zwrócone przeciwnie. Odwróć pionowy wskaz i dodaj go do poziomego. Tak otrzymasz prąd cewki liczony w dół.', 'I_L = 2 − j A', vectors([2,0],[0,-1],'A')),
    shot('Reaktancja cewki ma dwa omy. Żeby z prądu dostać napięcie, wydłuż wskaz dwukrotnie i obróć go o dziewięćdziesiąt stopni w lewo. Koniec trafi na współrzędne dwa i cztery.', 'U_L = j2 · (2 − j) = 2 + j4 V', vectors([2,0],[0,4],'V')),
  ],
  superpozycja: [
    shot('Zostaw w obwodzie tylko pierwsze wymuszenie. Przez opornik płyną trzy ampery w dół. Gdy działa tylko drugie wymuszenie, płynie jeden amper w górę.', 'I₁ = 3 A     I₂ = −1 A', bars('A',['źródło 1',3],['źródło 2',-1])),
    shot('A kiedy działają oba? W obwodzie liniowym możemy dodać prądy z uwzględnieniem zwrotu. Trzy ampery w dół i jeden w górę dają razem dwa ampery w dół.', 'I = I₁ + I₂', {kind:'measurement',experiment:'superposition',stage:0}),
    shot('Dopiero teraz policz moc. Rezystancja wynosi jeden om, prąd dwa ampery, więc wydzielają się cztery waty. Dodanie mocy z dwóch osobnych prób dałoby zupełnie inny wynik.', 'P = (3 − 1)² · 1 Ω = 4 W', plot('I [A]','P [W]',3,0,9,['moc',i=>i*i])),
  ],
  pamiec: [
    shot('Tuż przed otwarciem klucza na kondensatorze są dwa wolty. Otwieramy klucz. Źródło nadal ma sześć woltów, a napięcie na okładkach przez tę pierwszą chwilę pozostaje takie jak przedtem.', 'u_C(0⁺) = 2 V', circuit('switch')),
    shot('Na szeregowym oporniku zostają zatem cztery wolty. Przy dwóch kiloomach daje to początkowo dwa miliampery. W miarę ładowania kondensatora napięcie na oporniku maleje, więc prąd też maleje.', 'i(t) = 2 exp(−t/τ) mA', plot('t / τ','i [mA]',4,0,2,['prąd',x=>2*Math.exp(-x)])),
    shot('Spójrz teraz na napięcie kondensatora. Zaczyna od dwóch woltów i coraz wolniej zbliża się do sześciu. Pierwszą wartość znamy z chwili przed przełączeniem, drugą wyznacza źródło.', 'u_C(t) = 6 − 4 exp(−t/τ) V', plot('t / τ','u [V]',4,0,6,['napięcie',x=>6-4*Math.exp(-x)])),
  ],
  'od-pradu-do-napiecia': [
    shot('Przez sekundę ładujemy rozładowany kondensator prądem dwóch amperów. Ile ładunku dopłynie do okładki? Dwa kulomby. Na wykresie to pole pod prostokątem.', 'Δq = ∫ i dt', plot('t [s]','i [A]',2,0,2.4,['prąd',t=>t<1?2:0])),
    shot('Pojemność wynosi jeden farad, więc w ciągu tej sekundy napięcie rośnie do dwóch woltów. Odłączamy źródło prądu. Ładunek zostaje na okładkach i napięcie utrzymuje się na osiągniętym poziomie.', 'u_C(t) = q(t) / C', {kind:'measurement',experiment:'pulse',stage:0}),
    shot('Przepuść taki sam impuls przez opornik o rezystancji jednego oma. W chwili wyłączenia napięcie na oporniku od razu spada do zera. Na kondensatorze nadal można zmierzyć dwa wolty.', 'u_R(t) = R i(t)', plot('t [s]','u [V]',2,0,2.4,['opornik',t=>t<1?2:0],['kondensator',t=>2*Math.min(t,1)])),
  ],
  operator: [
    shot('Zanim włączymy źródło prądu, woltomierz już pokazuje trzy wolty. Kondensator o pojemności jednego farada jest naładowany. Od jakiej wysokości trzeba więc zacząć wykres?', 'u₀ = 3 V', plot('t [s]','u [V]',3,0,6,['stan początkowy',()=>3])),
    shot('Od trzech woltów. Teraz do okładki dopływa jeden amper. W każdej sekundzie napięcie wzrasta o jeden wolt ponad wartość początkową.', 'u(t) = 3 + t', {kind:'capacitor',initial:3,final:6}),
    shot('We wzorze operatorowym widać oba składniki. Pierwszy odpowiada za ładunek, który dopłynął po włączeniu źródła. Drugi uwzględnia wcześniejsze trzy wolty. Po dwóch sekundach na kondensatorze jest już pięć woltów.', 'U(s) = I(s)/(sC) + u₀/s', bars('V',['pamięć po 2 s',3],['od prądu po 2 s',2],['razem po 2 s',5])),
  ],
  heaviside: [
    shot('Przez pierwszą sekundę napięcie wynosi zero. Potem zaczyna rosnąć o wolt na sekundę. Zobacz, skąd rusza prosta. Czas narastania liczymy dopiero od pierwszej sekundy.', 'r₁(t) = (t − 1) H(t − 1)', plot('t [s]','u [V]',4,0,3,['rampa',t=>Math.max(0,t-1)])),
    shot('Jak zatrzymać ten wzrost w trzeciej sekundzie? Dodajmy drugi przebieg, który właśnie wtedy zaczyna opadać o wolt na sekundę.', '−r₃(t) = −(t − 3) H(t − 3)', plot('t [s]','u [V]',4,-1,3,['pierwsza',t=>Math.max(0,t-1)],['druga',t=>-Math.max(0,t-3)])),
    shot('Od trzeciej sekundy jeden składnik rośnie dokładnie tak szybko, jak drugi maleje. Suma pozostaje na wysokości dwóch woltów. W transformacie każde opóźnienie poznasz po osobnym czynniku wykładniczym.', 'U(s) = (exp(−s) − exp(−3s)) / s²', plot('t [s]','u [V]',4,0,3,['suma',t=>Math.max(0,t-1)-Math.max(0,t-3)])),
  ],
  filtr: [
    shot('Podaj sinusoidę na opornik i kondensator połączone szeregowo. Mierz napięcie na kondensatorze. Przy małej częstotliwości jest ono prawie takie jak napięcie wejściowe.', '|H| = 1 / √(1 + x²)     x = ωRC', plot('ωRC','|H|',4,0,1,['wzmocnienie',x=>1/Math.hypot(1,x)])),
    shot('Zwiększ częstotliwość, aż moduł impedancji kondensatora zrówna się z rezystancją opornika. Z jednego wolta na wejściu zostaje wtedy około siedmiu dziesiątych wolta na wyjściu. Faza przesuwa się o minus czterdzieści pięć stopni.', 'H = ½ − j½', vectors([0.5,0],[0,-0.5],'V')),
    shot('Nałóż na siebie oba przebiegi. Niższy wierzchołek oznacza mniejszą amplitudę. A to, że pojawia się później? To właśnie opóźnienie fazowe.', 'u₂ = |H| sin(ωt − π/4)', {kind:'measurement',experiment:'filter',stage:0}),
  ],
  'dobor-rc': [
    shot('Do wyjścia filtra podłączamy odbiornik. Wcześniej cały prąd z opornika szeregowego płynął do kondensatora. Teraz część popłynie przez odbiornik. Jak zmieni się napięcie wyjściowe?', '1/H = 1 + R₁/R₂ + jωR₁C', circuit('loaded-rc')),
    shot('Wygodnie odwrócić iloraz napięć i narysować wynik jako wskaz. Dobierzmy częstotliwość tak, by pionowa składowa miała długość jeden. Zmieniając opór odbiornika, przesuwamy koniec wskazu w poziomie.', 'ωR₁C = 1', vectors([2,0],[0,1],'')),
    shot('Szukamy wskazu o długości równej pierwiastkowi z pięciu. Skoro wysokość trójkąta wynosi jeden, jego podstawa musi mieć dwa. Po podstawieniu do wzoru otrzymujemy dwa jednakowe opory.', '2² + 1² = 5     R₂ = R₁', plot('R₁ / R₂','1 / |H|',3,0,5,['długość',x=>Math.hypot(1+x,1)])),
  ],
  fourier: [
    shot('Co wspólnego ma obrót koła z prostokątnym przebiegiem napięcia? Popatrz na koniec strzałki. Gdy zapisujemy tylko jego wysokość, na ekranie powstaje sinusoida.', 'n = 1', {kind:'harmonics',from:1,to:1}),
    shot('Na końcu dużej strzałki zaczepmy drugą. Jest trzy razy krótsza, za to obraca się trzy razy szybciej. Tam, gdzie pierwsza sinusoida miała zaokrąglony wierzchołek, suma zaczyna się wypłaszczać.', 'sin θ + ⅓ sin 3θ     × 4/π', {kind:'harmonics',from:1,to:2}),
    shot('Dołóżmy piątą, siódmą i kolejne nieparzyste harmoniczne. Zbocze coraz bardziej przypomina skok. Tuż obok zostaje niewielkie przeregulowanie, skupione na coraz węższym odcinku.', 'n = 1, 3, 5, …, 15', {kind:'harmonics',from:2,to:8}),
  ],
  wrota: [
    shot('Do wejścia filtra podłącz generator, a do wyjścia odbiornik. Masz dwie pary zacisków, czyli dwoje wrót. Przy każdej parze możesz zmierzyć napięcie i prąd.', 'port 1 ↔ port 2', circuit('ports')),
    shot('Jak z tych pomiarów dostać pierwszą kolumnę macierzy admitancji? Zewrzyj wyjście i przyłóż znane napięcie do wejścia. Każdy z dwóch zmierzonych prądów podziel przez to napięcie.', 'U₂ = 0', matrix(['I₁','I₂'],['U₁','U₂'],['y₁₁','·','y₂₁','·'])),
    shot('Przy pomiarze falowym zmienia się zakończenie wyjścia. Podłączamy dopasowany odbiornik i wysyłamy falę od strony wejścia. Osobno mierzymy, ile wróciło, a ile dotarło do wyjścia.', 'a₂ = 0', matrix(['b₁','b₂'],['a₁','a₂'],['S₁₁','·','S₂₁','·'])),
  ],
  macierze: [
    shot('Mamy cztery wielkości do opisania. Dwa napięcia i dwa prądy. Jeżeli narzucimy prądy, z macierzy impedancji obliczymy oba napięcia.', 'U = ZI', matrix(['U₁','U₂'],['I₁','I₂'],['z₁₁','z₁₂','z₂₁','z₂₂'])),
    shot('A jeśli łatwiej ustawić napięcia i zmierzyć prądy? Wtedy przydaje się macierz admitancji. Gdy macierz impedancji jest odwracalna, wystarczy obliczyć jej odwrotność.', 'I = YU     Y = Z⁻¹', matrix(['I₁','I₂'],['U₁','U₂'],['y₁₁','y₁₂','y₂₁','y₂₂'])),
    shot('Można też ustalić prąd na wejściu i napięcie na wyjściu. Pozostałe dwie wielkości obliczymy z macierzy hybrydowej. Wybór opisu zależy więc od tego, co wiemy o wrotach.', '[U₁, I₂]ᵀ = H [I₁, U₂]ᵀ', matrix(['U₁','I₂'],['I₁','U₂'],['h₁₁','h₁₂','h₂₁','h₂₂'])),
  ],
  'pomiary-wrot': [
    shot('Do pierwszych wrót doprowadź jeden amper, a drugie zostaw rozwarte. Woltomierze pokazują trzy wolty na wejściu i jeden na wyjściu. Po podzieleniu przez amper dostajemy trzy omy i jeden om. To pierwsza kolumna.', 'I₁ = 1 A     I₂ = 0', {kind:'measurement',experiment:'ports',stage:0}),
    shot('Przenieś źródło prądu na drugą stronę. Teraz rozwarte są pierwsze wrota. Na nich zmierzysz jeden wolt, na drugich dwa. W ten sposób uzupełniasz drugą kolumnę.', 'I₁ = 0     I₂ = 1 A', {kind:'measurement',experiment:'ports',stage:1}),
    shot('Zwróć uwagę na dwie jedynki poza przekątną. Po zamianie miejsca pobudzenia i pomiaru dostaliśmy ten sam wynik. To wzajemność. Natomiast opory widziane z obu stron są różne.', 'z₁₂ = z₂₁     z₁₁ ≠ z₂₂', bars('Ω',['wejście 1',3],['wejście 2',2],['wzajemna',1])),
  ],
  struktury: [
    shot('Na lewym rysunku trzy oporniki układają się w literę T. Zostaw wyjście rozwarte i popatrz na prawe ramię. Prąd nim nie płynie, więc spadek napięcia na tym ramieniu wynosi zero.', 'z₂₁ = Zm', circuit('networks')),
    shot('Woltomierz na wyjściu mierzy zatem napięcie środkowego ramienia. Po podzieleniu przez prąd wejściowy otrzymujemy trzy omy. Właśnie tyle ma wspólny opornik.', 'Z w omach', matrix(['U₁','U₂'],['I₁','I₂'],['8','3','3','5'])),
    shot('Od strony wejścia zmierzyliśmy osiem omów. Po odjęciu wspólnych trzech zostaje pięć w lewym ramieniu. Z drugiej strony miernik pokazał pięć omów, więc prawe ramię ma dwa.', 'Za = 8 − 3     Zb = 5 − 3', bars('Ω',['lewe',5],['wspólne',3],['prawe',2])),
  ],
  obciazenie: [
    shot('Do uzwojenia wtórnego podłączamy osiem omów. Na oporniku mierzymy osiem woltów. Uzwojenie pierwotne ma trzy razy więcej zwojów, więc po stronie źródła mierzymy dwadzieścia cztery wolty.', 'U₁/U₂ = 3', {kind:'measurement',experiment:'transformer',stage:0}),
    shot('A co z prądem? Po stronie wtórnej płynie jeden amper, czyli odbiornik pobiera osiem watów. Idealny transformator pobiera te same osiem watów na wejściu. Przy wyższym napięciu wystarczy jedna trzecia ampera.', '|I₁| / |I₂| = ⅓', bars('A',['pierwotne',1/3],['wtórne',1])),
    shot('Teraz spójrz od strony źródła. Dwadzieścia cztery wolty podzielone przez jedną trzecią ampera dają siedemdziesiąt dwa omy. Przekładnia jest trzykrotna, a opór wzrósł aż dziewięciokrotnie.', 'Zwe = n² ZL', bars('Ω',['obciążenie',8],['widziane na wejściu',72])),
  ],
  laczenie: [
    shot('Weźmy dwa oporniki po dziesięć omów. Jeden włączamy szeregowo, drugi między wyjście a dolny przewód. Nawet przy rozwartych zaciskach wyjścia prąd ma zamkniętą drogę. Z sześciu woltów zostają trzy.', 'szereg → bocznik', {kind:'cascade',shuntFirst:false}),
    shot('Zamieńmy kolejność stopni. Bocznik jest teraz przy samym źródle. Przez ostatni opornik nie płynie prąd, więc nie odkłada się na nim napięcie. Na wyjściu mamy pełne sześć woltów.', 'bocznik → szereg', {kind:'cascade',shuntFirst:true}),
    shot('Wróćmy do pierwszego układu. Przy rozwartym wyjściu napięcie wejściowe jest dwa razy większe od wyjściowego. Stąd dwójka w lewym górnym rogu macierzy. Kolejność stopni ma znaczenie także przy mnożeniu ich macierzy.', 'T = Tsz · Tb', matrix(['U₁','I₁'],['U₂','−I₂'],['2','10 Ω','0,1 S','1'])),
  ],
  'kaskada-rlc': [
    shot('Przejdźmy od wejścia ku wyjściu. Najpierw trafiamy na szeregowy opornik. Po obu jego stronach płynie ten sam prąd, a różnica napięć jest równa spadkowi na oporniku.', 'stopień 1 · opornik', {kind:'measurement',experiment:'cascade',stage:0}),
    shot('Dalej mamy odgałęzienie z kondensatorem. Napięcie po obu stronach tego stopnia jest jednakowe. Prąd się rozdziela. Do prądu płynącego dalej trzeba doliczyć ten, który płynie przez kondensator.', 'stopień 2 · kondensator', {kind:'measurement',experiment:'cascade',stage:1}),
    shot('Na końcu jest szeregowa cewka. Ponownie zmienia się napięcie, a prąd pozostaje wspólny. Mnożymy macierze w takiej kolejności, w jakiej napotkaliśmy elementy. Otrzymujemy opis całego czwórnika.', 'T = TR TC TL', matrix(['U₁','I₁'],['U₂','−I₂'],['1 + j','j2 Ω','j0,5 S','0'])),
  ],
  tem: [
    shot('Na schemacie krótki przewód zwykle traktujemy jak jeden węzeł. A co zobaczymy w długim kablu? Grzbiet fali najpierw mija jeden przekrój, a dopiero po chwili następny.', 'u = u(z,t)', wave(0)),
    shot('W fali poprzecznej pole elektryczne i pole magnetyczne są prostopadłe do siebie. Oba leżą w płaszczyźnie przekroju kabla. Energia płynie wzdłuż kabla, prostopadle do tej płaszczyzny.', 'E ⟂ H ⟂ kierunek propagacji', {kind:'fields'}),
    shot('Przesuń sondę o ćwierć długości fali. Faza zmieni się o dziewięćdziesiąt stopni. Tam, gdzie jedna sonda właśnie pokazuje maksimum napięcia, druga może w tej samej chwili wskazywać zero.', 'Δφ = 360° · ℓ/λ', plot('ℓ / λ','Δφ [°]',0.25,0,90,['przesunięcie',x=>360*x])),
  ],
  rlgc: [
    shot('Weźmy dwa centymetry kabla. Przewody mają opór i indukcyjność. Między nimi występuje pojemność, a przez niedoskonałą izolację może płynąć niewielki prąd upływu.', 'R′Δz, L′Δz, G′Δz, C′Δz', circuit('line-cell')),
    shot('Kabel ma sto pikofaradów pojemności na metr. Na nasze dwa centymetry przypadają więc dwa pikofarady. Na cztery centymetry przypadną cztery. Tak przeliczamy parametry podane na jednostkę długości.', 'C = C′ Δz', plot('Δz [cm]','C [pF]',4,0,4,['pojemność',x=>x])),
    shot('Złóżmy kabel z takich krótkich odcinków. Każdy ładuje pojemność następnego. Im drobniejszy podział, tym dokładniej ten łańcuch elementów opisuje falę biegnącą wzdłuż przewodów.', 'Δz → 0', wave(0)),
  ],
  propagacja: [
    shot('Wybierz jeden grzbiet fali i śledź go wzrokiem. W ciągu jednego okresu przebywa odległość równą długości fali. Dzieląc tę drogę przez czas, dostajesz prędkość fazową.', 'vₚ = λ / T', wave(0)),
    shot('Co zmieni się w kablu ze stratami? Grzbiety nadal przesuwają się do przodu, lecz z każdym metrem są niższe. Przerywana obwiednia pokazuje, jak maleje amplituda.', 'U⁺(z) = U⁺(0) exp(−αz) exp(−jβz)', wave(0,1.3)),
    shot('Przy tłumieniu jednego nepera na metr po pierwszym metrze pozostaje około trzydziestu siedmiu procent początkowej amplitudy. Mocy ubywa jeszcze szybciej. Jej wartość jest proporcjonalna do kwadratu amplitudy przy rzeczywistej impedancji falowej.', 'P(z) / P(0) = exp(−2αz)', plot('z [m]','względem wejścia',2,0,1,['amplituda',z=>Math.exp(-z)],['moc',z=>Math.exp(-2*z)])),
  ],
  transformacja: [
    shot('Kabel ma impedancję falową pięćdziesięciu omów, a na końcu włączamy sto pięćdziesiąt omów. Obciążenie odbija część fali. Amplituda odbitego napięcia wynosi połowę amplitudy fali padającej.', 'ΓL = (150 − 50)/(150 + 50) = ½', wave(0.5)),
    shot('Cofnij sondę w stronę źródła o ćwierć długości fali. Odbicie ma do przebycia dodatkową drogę tam i z powrotem. Względem fali padającej uzbiera się pół obrotu fazy.', 'arg Γ(d) = −2βd', {kind:'measurement',experiment:'cable',stage:0}),
    shot('W tym miejscu współczynnik odbicia wynosi już minus jedna druga. Z ilorazu napięcia i prądu wychodzi niespełna siedemnaście omów. Opornik na końcu nadal ma sto pięćdziesiąt omów. Zmieniło się miejsce pomiaru.', 'Zwe = Z₀²/ZL ≈ 16,7 Ω', bars('Ω',['na końcu',150],['ćwierć fali wcześniej',50/3])),
  ],
  wfs: [
    shot('Przesuwaj sondę wzdłuż bezstratnego kabla zakończonego dopasowanym odbiornikiem. Fala biegnie, a miernik amplitudy wszędzie pokazuje tyle samo. Nic nie wraca od obciążenia.', 'Γ = 0     WFS = 1', wave(0)),
    shot('Teraz wraca fala o połowę mniejsza od padającej. W jednym miejscu napięcia się dodają, ćwierć długości fali dalej częściowo się znoszą. Podziel największy odczyt przez najmniejszy. Wychodzi trzy.', 'Γ = ½     WFS = 1,5 / 0,5 = 3', wave(0.5)),
    shot('Zewrzyj koniec kabla. Napięcie odbite zmienia znak, więc na samym zwarciu suma zawsze wynosi zero. To węzeł fali stojącej. Następny znajdziesz pół długości fali dalej.', 'Γ = −1     WFS → ∞', wave(-1)),
  ],
  'fale-mocy': [
    shot('Na każdym porcie rozróżniamy falę padającą i wychodzącą. Wygodnie dobrać skalę ich amplitud tak, żeby po podniesieniu do kwadratu od razu dostać moc w watach.', 'P⁺ = |a|²     P⁻ = |b|²', circuit('scattering')),
    shot('Sprawdźmy to na liczbach. Amplituda fali padającej wynosi dwa, odbitej jeden. Po podniesieniu do kwadratu mamy cztery waty w stronę układu i jeden wat z powrotem.', '2² = 4     1² = 1', bars('W',['padająca',4],['odbita',1])),
    shot('Ile mocy układ rzeczywiście przyjął? Od czterech watów odejmujemy jeden. Te trzy waty mogą zostać przekazane dalej albo rozproszyć się wewnątrz układu.', 'Pnetto = |a|² − |b|²', bars('W',['wpływa',4],['wraca',-1],['netto',3])),
  ],
  vna: [
    shot('Analizator wysyła sygnał do pierwszych wrót. Drugie kończymy dopasowanym obciążeniem. Mierzymy falę odbitą na wejściu i falę docierającą do wyjścia. Te dwa pomiary dają pierwszą kolumnę macierzy.', 'a₂ = 0', {kind:'measurement',experiment:'ports',stage:2}),
    shot('Teraz pobudzamy drugie wrota i dopasowujemy pierwsze. Tak powstaje druga kolumna. Jak czytać indeksy? Drugi wskazuje port, z którego wysłano sygnał, a pierwszy port, na którym dokonano odczytu.', 'a₁ = 0', matrix(['b₁','b₂'],['a₁','a₂'],['S₁₁','S₁₂','S₂₁','S₂₂'])),
    shot('Analizator powtarza ten pomiar przy kolejnych częstotliwościach. Spójrz na wykres bezstratnego filtra. Kiedy mniej mocy dociera do wyjścia, odpowiednio więcej wraca do źródła.', '|S₁₁|² + |S₂₁|² = 1', plot('ω / ωg','moduł',4,0,1,['transmisja',x=>1/Math.hypot(1,x)],['odbicie',x=>x/Math.hypot(1,x)])),
  ],
  straty: [
    shot('Na wejście pada sto miliwatów. Dziesięć wraca w kierunku źródła. Zanim zajrzymy do środka układu, możemy więc powiedzieć, że przyjął dziewięćdziesiąt miliwatów.', 'Pprzyjęta = 100 − 10 mW', bars('mW',['padająca',100],['odbita',10],['przyjęta',90])),
    shot('Na wyjściu mierzymy czterdzieści pięć miliwatów. Gdzie się podziała reszta? Drugie czterdzieści pięć rozproszyło się wewnątrz. Dziesięć odbitych miliwatów odliczyliśmy już na wejściu.', '100 = 10 + 45 + 45 mW', bars('mW',['odbicie',10],['straty wewnętrzne',45],['wyjście',45])),
    shot('W decybelach łatwo połączyć oba efekty. Na niedopasowanie przypada niecałe pół decybela, a na stratę połowy przyjętej mocy około trzech decybeli. Razem daje to niecałe trzy i pół decybela strat wtrąceniowych.', 'IL = ML + TL ≈ 3,47 dB', bars('dB',['niedopasowanie',0.458],['transmisja',3.01],['wtrącenie',3.468])),
  ],
};
