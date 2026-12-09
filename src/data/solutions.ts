export const solutions = {
  'rlc-sinus': {
    title: 'Moc odbiornika w obwodzie RLC',
    question: 'Jaką moc czynną pobiera rezystor 4 Ω połączony równolegle z kondensatorem? Wyznacz napięcie na tej parze metodą symboliczną.',
    working: String.raw`Źródło ma napięcie skuteczne 10 V i fazę zerową. Dla pulsacji 2 rad/s, indukcyjności 1 H i pojemności 0,25 F impedancje wynoszą
=Z_L=j\omega L=2j\,\Omega,\qquad Z_C=(j\omega C)^{-1}=-2j\,\Omega
Napięcie na obu gałęziach jest jednakowe. Sumujemy ich admitancje i odwracamy wynik.
=Z_p=(1/4+j/2)^{-1}=(0{,}8-1{,}6j)\,\Omega
Rezystor 2 Ω i cewka przewodzą cały prąd źródła.
=Z=R_1+Z_L+Z_p=(2{,}8+0{,}4j)\,\Omega
=I=E/Z=10/(2{,}8+0{,}4j)=(3{,}5-0{,}5j)\,\mathrm A
=U=IZ_p=(3{,}5-0{,}5j)(0{,}8-1{,}6j)=(2-6j)\,\mathrm V
Dla rezystora moc czynna zależy od kwadratu wartości skutecznej napięcia.
=P=|U|^2/R_2=(2^2+6^2)/4=10\,\mathrm W`,
  },
  'siec-rezystorow': {
    title: 'Redukcja sieci sześciu rezystorów',
    question: 'Wyznacz rezystancję między zaciskami A i B jako funkcję R, a następnie oblicz jej wartość dla R = 15 Ω.',
    working: String.raw`Cztery pierwsze rezystory mają po R, dwa ostatnie po 2R. Zacznij od prawej strony. R₅ i R₆ mają wspólne oba węzły, więc przy tym samym napięciu ich prądy się dodają.
=R_{56}=\frac{R_5 R_6}{R_5+R_6}=\frac{(2R)^2}{4R}=R
Prąd płynący przez R₄ rozdziela się dopiero za nim. Prawa gałąź ma więc rezystancję
=R_p=R_4+R_{56}=2R
R₃ łączy te same dwa węzły co prawa gałąź. Na wejściu i na powrocie cały prąd płynie odpowiednio przez R₁ i R₂.
=R_m=\frac{R_3R_p}{R_3+R_p}=\frac{2R^2}{3R}=\frac{2R}{3}
=R_{AB}=R_1+R_m+R_2=\frac{8R}{3}=\frac{8\cdot15}{3}\,\Omega=40\,\Omega`,
  },
  'mostek': {
    title: 'Mostek przed i po zamknięciu klucza',
    question: 'O ile zmniejszy się rezystancja wejściowa mostka, gdy połączymy środki jego gałęzi idealnym kluczem?',
    working: String.raw`Przy otwartym kluczu lewa ścieżka zawiera R₁ i R₂, a prawa R₄ i R₃. W każdej parze płynie wspólny prąd.
=R_l=(3+3)\,\Omega=6\,\Omega,\qquad R_p=(6+2)\,\Omega=8\,\Omega
=R_{\rm otw}=\frac{R_lR_p}{R_l+R_p}=\frac{6\cdot8}{6+8}\,\Omega=\frac{24}{7}\,\Omega
Po zamknięciu klucza oba środki stają się jednym węzłem. Od A do tego węzła prowadzą równolegle R₁ i R₄, a dalej do B równolegle R₂ i R₃.
=R_{\rm zam}=\left(\frac{3\cdot6}{3+6}+\frac{3\cdot2}{3+2}\right)\Omega=\frac{16}{5}\,\Omega
=\Delta R=R_{\rm otw}-R_{\rm zam}=\frac{120-112}{35}\,\Omega\approx0{,}229\,\Omega`,
  },
  'zamiana-zrodel': {
    title: 'Dwa zasilania jednego odbiornika',
    question: 'Oblicz prąd płynący w dół przez R₃ = 6 kΩ. Zastąp lewą gałąź równoważnym źródłem napięciowym.',
    working: String.raw`Źródło 12 mA z równoległym R₁ = 2 kΩ daje napięcie jałowe 24 V. Szeregowe źródło 6 V jest skierowane przeciwnie, a R₂ = 4 kΩ zwiększa rezystancję szeregową.
=E_l=JR_1-E_1=(12\cdot2-6)\,\mathrm V=18\,\mathrm V
=R_l=R_1+R_2=6\,\mathrm{k}\Omega
Prawa gałąź dostarcza 9 V przez 3 kΩ. Oznacz napięcie górnego końca odbiornika przez U. Suma prądów dopływających z obu stron jest prądem odbiornika.
=\frac{E_l-U}{R_l}+\frac{E_2-U}{R_4}=\frac{U}{R_3}
=U=\frac{E_l/R_l+E_2/R_4}{1/R_l+1/R_4+1/R_3}=\frac{18/6+9/3}{1/6+1/3+1/6}\,\mathrm V=9\,\mathrm V
=I_3=U/R_3=9\,\mathrm V/(6\,\mathrm{k}\Omega)=1{,}5\,\mathrm{mA}`,
  },
  'wskazy': {
    title: 'Suma napięć przesuniętych o ćwierć okresu',
    question: 'Sygnały 6√2 sin(100t) V i 8√2 cos(100t) V dodają się szeregowo. Wyznacz wartość skuteczną, fazę i przebieg napięcia wypadkowego.',
    working: String.raw`Jako odniesienie wybieramy sinus. Cosinus wyprzedza go o π/2. Po podzieleniu amplitud przez √2 otrzymujemy wskazy skuteczne.
=U_a=6e^{j0}\,\mathrm V,\qquad U_b=8e^{j\pi/2}\,\mathrm V=8j\,\mathrm V
=U=U_a+U_b=(6+8j)\,\mathrm V
Składowe są prostopadłe. Długość wskazu liczymy z twierdzenia Pitagorasa, a kąt z proporcji obu składowych w pierwszej ćwiartce.
=|U|=\sqrt{6^2+8^2}=10\,\mathrm V,\qquad \varphi=\arctan(8/6)\approx53{,}13^\circ
Wracając do czasu, mnożymy wartość skuteczną przez √2. Faza pozostaje taka sama.
=u(t)=\sqrt2\,|U|\sin(100t+\varphi)\approx10\sqrt2\sin(100t+0{,}9273)\,\mathrm V`,
  },
  'harmoniczne': {
    title: 'Superpozycja trzech częstotliwości',
    question: 'Które źródła kształtują napięcie na rezystorze ⅔ Ω? Złóż odpowiedzi dla pulsacji 1, 2 i 3 rad/s w jeden przebieg.',
    working: String.raw`Kondensator 1 F łączy środkowy węzeł z lewym źródłem napięcia, cewka 1 H z prawym. Dla każdej pulsacji prąd wpływający do węzła przez te gałęzie wypływa przez rezystor. Używamy wskazów skutecznych w konwencji sinusowej.
=(U-E_1)j\omega C+(U-E_2)/(j\omega L)+U/R=0
=U=\frac{j\omega C E_1+E_2/(j\omega L)}{1/R+j\omega C+1/(j\omega L)}
Dla pierwszej harmonicznej lewe źródło ma 6 V RMS, prawe zastępujemy zwarciem.
=U_1=\frac{6j}{1{,}5+j-j}=4j\,\mathrm V
Dla drugiej harmonicznej zwieramy lewe źródło. Prawe ma amplitudę 6 V i fazę π/4.
=E_2=(6/\sqrt2)e^{j\pi/4}=(3+3j)\,\mathrm V
=U_2=\frac{(3+3j)/(2j)}{1{,}5+2j-j/2}=-j\,\mathrm V
Przy trzeciej pulsacji oba źródła napięcia są zwarciami. Źródło prądowe między nimi ma oba końce na potencjale odniesienia, więc U₃ = 0. Dodajemy przebiegi w czasie.
=u_R(t)=\sqrt2\,[4\cos(t)-\cos(2t)]\,\mathrm V`,
  },
  'dopasowanie': {
    title: 'Dopasowanie mocy ze źródłem sterowanym',
    question: 'Jaką impedancję dołączyć do A–B, aby odebrać największą moc czynną? Wyznacz równoważnik Thévenina przy pulsacji 2 rad/s.',
    working: String.raw`Szeregowe R₁ i C mają impedancję Zₛ. Gałęzie R₂ i L mają łączną admitancję Yₚ. Napięcie źródła w konwencji sinusowej wynosi
=Z_s=1+1/(j\cdot2\cdot0{,}5)=(1-j)\,\Omega,\quad Y_p=1/4+1/(4j)=(1-j)/4\;\mathrm S
=E=(8/\sqrt2)e^{j\pi/4}=(4+4j)\,\mathrm V
Niech I płynie od źródła przez R₁ do A. Strzałka prądu kondensatora wskazuje przeciwnie, więc źródło sterowane doprowadza do A dodatkowe I/2. Przy napięciu U prąd do obciążenia wynosi
=I_o=\tfrac32(E-U)/Z_s-Y_pU=I_N-Y_gU
=I_N=\tfrac32 E/Z_s=6j\,\mathrm A,\qquad Y_g=\tfrac{3}{2Z_s}+Y_p=(1+0{,}5j)\,\mathrm S
Odwracamy admitancję. Przy rozwartych zaciskach prąd obciążenia jest zerowy.
=Z_g=1/Y_g=(0{,}8-0{,}4j)\,\Omega,\quad E_g=I_N Z_g=(2{,}4+4{,}8j)\,\mathrm V
Moc obciążenia to kwadrat prądu razy jego rezystancja. Reaktancje powinny się znosić. Wtedy maksimum względem rezystancji wypada przy równości obu rezystancji, ponieważ (Rₒ + Rg)² ≥ 4RₒRg.
=Z_o=Z_g^*=(0{,}8+0{,}4j)\,\Omega
=P_{\max}=\frac{|E_g|^2}{4\,\Re Z_g}=\frac{2{,}4^2+4{,}8^2}{4\cdot0{,}8}=9\,\mathrm W`,
  },
  'oczka': {
    title: 'Prąd we wspólnej gałęzi dwóch oczek',
    question: 'Dwa źródła stałe zasilają rezystor R₂ z przeciwnych stron. Oblicz jego prąd metodą prądów oczkowych (MPO) i sprawdź bilans w węźle.',
    working: String.raw`Przyjmij oba prądy oczkowe zgodnie z ruchem wskazówek zegara. W R₂ lewy prąd płynie w dół, prawy w górę. Sumujemy spadki napięć wzdłuż każdego oczka.
=(R_1+R_2)I_a-R_2I_b=E_1,\qquad -R_2I_a+(R_2+R_3)I_b=-E_3
Dla R₁ = 2 Ω, R₂ = R₃ = 1 Ω oraz źródeł 19 V i 3 V otrzymujemy dwa równania (prądy w amperach).
=3I_a-I_b=19,\qquad -I_a+2I_b=-3
Mnożymy pierwsze równanie przez dwa i dodajemy do drugiego. Wyrazy z prawym prądem się redukują.
=5I_a=38-3=35,\qquad I_a=7\,\mathrm A,\qquad I_b=(3\cdot7-19)\,\mathrm A=2\,\mathrm A
=I_{R_2}=I_a-I_b=(7-2)\,\mathrm A=5\,\mathrm A
Węzeł nad R₂ ma 5 V. Z lewej wpływa (19 − 5)/2 = 7 A, z prawej strony odpływa (5 − 3)/1 = 2 A. Pozostałe 5 A płynie w dół przez R₂.`,
  },
  'oczka-ac-superoczko': {
    title: 'MPO w AC: 4 oczka, cewka, kondensator i superoczko',
    question: 'Oblicz prąd iₘ(t) płynący w dół przez cewkę L metodą prądów oczkowych (ω = 10 rad/s).',
    working: String.raw`Zamieniamy sygnały na wskazy skuteczne RMS (dzielimy amplitudę przez √2) i elementy reaktywne na impedancje dla ω = 10 rad/s.
=E=1\,\mathrm V,\quad I_1=j3\,\mathrm A,\quad I_2=4\,\mathrm A,\quad Z_L=j6\,\Omega,\quad Z_C=-j0{,}5\,\Omega
Przyjmujemy wszystkie cztery prądy oczkowe zgodnie z ruchem zegara. Źródło i₁ na prawej krawędzi od razu narzuca I₂ oczkowe, a wewnętrzne źródło i₂ między oczkami III i IV wymusza różnicę I₃ − I₄ = I₂.
=I_{II}=-I_1=-j3\,\mathrm A,\qquad I_{III}=I_{IV}+4
Zapisujemy KVL dla oczka I oraz dla superoczka III+IV (omijając gałąź ze źródłem i₂):
=(2+j6)I_I-j6\,I_{II}-2\,I_{III}=1\quad\Rightarrow\quad (2+j6)I_I-2\,I_{IV}=27
=(I_{IV}+4)+2(I_{IV}+4-I_I)+(I_{IV}+j3)-j0{,}5\,I_{IV}=0\quad\Rightarrow\quad -2\,I_I+(4-j0{,}5)I_{IV}=-12-j3
Po podstawieniu I₄ z drugiego równania i pomnożeniu przez (4 − j0,5) dostajemy (7 + j23)I₁ = 84 − j19,5:
=I_I=\frac{(84-j19{,}5)(7-j23)}{7^2+23^2}\approx(0{,}241-j3{,}579)\,\mathrm A
=I_m=I_I-I_{II}\approx(0{,}241-j0{,}579)\,\mathrm A\approx0{,}627\angle-67{,}4^\circ\,\mathrm A
=i_m(t)\approx0{,}627\sqrt2\sin(10t-67{,}4^\circ)\,\mathrm A\approx0{,}887\sin(10t-1{,}176)\,\mathrm A`,
  },
  'wezly-ac': {
    title: 'Napięcie węzłowe w sieci z cewką i kondensatorem',
    question: 'Wyznacz metodą napięć węzłowych (MNW) napięcie na R₂. Oba źródła pracują w fazie przy pulsacji 1 rad/s.',
    working: String.raw`Lewy węzeł ma znane napięcie E = 4 V RMS. Oznacz napięcie nad R₂ przez U, a nad źródłem prądu przez V. Do prawego węzła wpływa J = 2 A RMS. Oba rezystory mają po 1 Ω, kondensator 1 F, a cewka 2 H.
=Y_C=j\omega C=j\,\mathrm S,\qquad Y_L=1/(j\omega L)=-j/2\,\mathrm S
Zapisz bilans prądów wypływających ze środkowego i prawego węzła, używając wartości w SI.
=j(U-E)+U-(j/2)(U-V)=0
=(V-E)-(j/2)(V-U)=J
Po zebraniu wyrazów macierz ma na przekątnej 1 + j/2 i 1 − j/2, a poza nią j/2. Wyznacznik i licznik dla U wynoszą
=D=(1+j/2)(1-j/2)-(j/2)^2=3/2
=D_U=jE(1-j/2)-(j/2)(E+J)=2+j
=U=D_U/D=(4+2j)/3\;\mathrm V
Moduł wskazu wynosi √20/3 V, a faza arctan(1/2). Po zamianie wartości skutecznej na amplitudę dostajemy
=u_{R_2}(t)=\frac{\sqrt{40}}{3}\sin\!\left(t+\arctan(1/2)\right)\mathrm V`,
  },
  'opoznienie': {
    title: 'Odwrotna transformata Laplace’a z opóźnieniem',
    question: 'Odtwórz sygnał o transformacie F(s) = 6 exp(−2s) / [(s + 1)(s + 4)]. Kiedy sygnał osiągnie maksimum?',
    working: String.raw`Odłóżmy czynnik opóźniający i rozłóżmy pozostałą część na ułamki proste.
=H(s)=\frac{A}{s+1}+\frac{B}{s+4},\qquad 6=A(s+4)+B(s+1)
Dla s = −1 otrzymujemy 6 = 3A, a dla s = −4 mamy 6 = −3B. Każdy biegun daje jeden zanikający wykładnik.
=h(t)=2(e^{-t}-e^{-4t})\,1(t)
Mnożenie przez exp(−2s) przesuwa cały przebieg o 2 s. Przed tą chwilą sygnał jest zerowy.
=f(t)=2\left(e^{-(t-2)}-e^{-4(t-2)}\right)1(t-2)
Dla τ = t − 2 > 0 szukamy zera pochodnej. Pochodna jest dodatnia tuż po rozpoczęciu przebiegu, a po tym zerze staje się ujemna.
=h'(\tau)=2(-e^{-\tau}+4e^{-4\tau})=0\quad\Rightarrow\quad e^{3\tau}=4
=t_{\max}=2+\frac{\ln4}{3}\approx2{,}462\,\mathrm s`,
  },
  'skok-rlc': {
    title: 'Napięcie cewki po włączeniu zasilania',
    question: 'Przyłączamy 6 V do obwodu RLC bez energii początkowej. Wyprowadź napięcie cewki i sprawdź je tuż po zamknięciu klucza.',
    working: String.raw`Oba rezystory mają po 1 Ω, cewka 1 H, kondensator 1 F. Za R₁ prąd rozdziela się między cewkę i szeregową gałąź R₂–C. Przy zerowych warunkach początkowych ich łączna admitancja w dziedzinie Laplace’a wynosi
=Y_p(s)=1/(sL)+1/(R_2+1/(sC))=1/s+s/(s+1)
Transformata skoku zasilania to 6/s. Napięcie cewki jest napięciem całej pary równoległej. Z bilansu prądów przez R₁ i obciążenie mamy
=(6/s-U_L)/R_1=Y_p U_L
=U_L(s)=\frac{6/s}{1+R_1Y_p}=\frac{6(s+1)}{2s^2+2s+1}
Uzupełniamy kwadrat w mianowniku i dzielimy licznik na części odpowiadające cosinusowi i sinusowi.
=U_L(s)=3\,\frac{(s+1/2)+1/2}{(s+1/2)^2+(1/2)^2}
=u_L(t)=3e^{-t/2}\big[\cos(t/2)+\sin(t/2)\big]\,\mathrm V,\quad t\ge0
W chwili 0⁺ prąd cewki i napięcie kondensatora są zerowe. Dzielnik z dwóch równych rezystorów daje 3 V. Po zaniku stanu przejściowego idealna cewka ma napięcie 0 V.`,
  },
  'komutacja': {
    title: 'Przełączenie z napięcia stałego na wykładnicze',
    question: 'Po długim zasilaniu napięciem 9 V przełącznik dołącza źródło 4 exp(−t) V. Wyprowadź napięcie kondensatora dla t ≥ 0.',
    working: String.raw`Przed przełączeniem cewka 1 H stanowi zwarcie, a kondensator 1 F jest rozwarty. R₂ = 2 Ω i R₁ = 1 Ω tworzą dzielnik. Prąd i liczymy od źródła przez cewkę do węzła kondensatora.
=i(0^-)=9/(2+1)=3\,\mathrm A,\qquad u(0^-)=R_1 i(0^-)=3\,\mathrm V
Obie wielkości są ciągłe w chwili przełączenia. Wartości w SI dają z prawa Kirchhoffa i = u + u′, więc u′(0⁺) = 3 − 3 = 0. Z równania napięciowego eliminujemy i.
=e=2i+i'+u\quad\Rightarrow\quad u''+3u'+3u=4e^{-t}
Podstawienie uₚ = K exp(−t) daje (1 − 3 + 3)K = 4. Pierwiastki równania jednorodnego i postać rozwiązania są więc następujące.
=r_{1,2}=(-3\pm j\sqrt3)/2,\qquad b=\sqrt3/2
=u(t)=4e^{-t}+e^{-3t/2}(A\cos bt+B\sin bt)
=u(0)=4+A=3,\qquad u'(0)=-4-3A/2+bB=0
Stąd A = −1 i B = 5/√3. Napięcie zanika wraz z wymuszeniem.
=u_C(t)=\left[4e^{-t}+e^{-3t/2}\left(-\cos bt+\tfrac5{\sqrt3}\sin bt\right)\right]\mathrm V`,
  },
  'impuls-cewek': {
    title: 'Impuls napięcia po odłączeniu dwóch cewek',
    question: 'Rozwarcie klucza odcina źródło 12 V od dwóch równoległych gałęzi RL. Oblicz pole impulsu napięcia w punkcie A i przebieg po rozłączeniu.',
    working: String.raw`Prądy odniesienia płyną od A przez cewki do wspólnego powrotu. Przed rozłączeniem idealne cewki przewodzą prąd stały. Otrzymujemy i₁ = 12/3 = 4 A oraz i₂ = 12/4 = 3 A.
Po otwarciu klucza suma prądów musi być zerowa. Niech K oznacza całkę z napięcia przez chwilę komutacji. Obydwie cewki doznają tego samego impulsu, bo skończone spadki na rezystorach mają zerową całkę w tej chwili.
=L_k\Delta i_k=K,\qquad 0=i_1(0^-)+i_2(0^-)+K(1/L_1+1/L_2)
=K=-\frac{4+3}{1/1+1/2}=-\frac{14}{3}\,\mathrm{V\,s}
=i_1(0^+)=4-14/3=-2/3\,\mathrm A,\quad i_2(0^+)=2/3\,\mathrm A
Dalej prądy są przeciwne. Napięcia obu gałęzi są równe, więc dla prądu i₁ powstaje równanie swobodnego zaniku w zamkniętej pętli.
=(L_1+L_2)i_1'+(R_1+R_2)i_1=0\quad\Rightarrow\quad i_1(t)=-\tfrac23 e^{-7t/3}\,\mathrm A
Dla t > 0 mamy u = L₁i₁′ + R₁i₁ = (3 − 7/3)i₁. Razem z impulsem przebieg od chwili otwarcia wynosi (t w sekundach)
=u_A(t)=-\tfrac{14}{3}\,\mathrm{V\,s}\,\delta(t)-\tfrac49 e^{-7t/3}\,1(t)\,\mathrm V`,
  },
  'impuls-rc': {
    title: 'Ładowanie kondensatora krótkim impulsem',
    question: 'Kondensator ma początkowo 2 V. Wyznacz jego napięcie podczas impulsu 12 V o długości 4 s oraz po powrocie źródła do zera.',
    working: String.raw`Przez rezystor 2 Ω i kondensator 1 F płynie ten sam prąd. Napięcie kondensatora spełnia równanie pierwszego rzędu.
=i=C\,du/dt=(E-u)/R,\qquad \tau=RC=2\,\mathrm s
Na każdym odcinku napięcie źródła E jest stałe. Różnica u − E zanika wykładniczo. Całkując od początku odcinka t₀, dostajemy
=\frac{d(u-E)}{u-E}=-\frac{dt}{\tau}\quad\Rightarrow\quad u(t)=E+[u(t_0)-E]e^{-(t-t_0)/\tau}
Dla pierwszych czterech sekund podstawiamy E = 12 V, t₀ = 0 i u(0) = 2 V.
=u_C(t)=(12-10e^{-t/2})\,\mathrm V,\quad 0\le t<4
=u_C(4^-)=(12-10e^{-2})\,\mathrm V\approx10{,}647\,\mathrm V
Napięcie jest ciągłe na zboczu opadającym. Ta wartość staje się nowym warunkiem początkowym przy E = 0 i t₀ = 4 s.
=u_C(t)=(12-10e^{-2})e^{-(t-4)/2}\,\mathrm V,\quad t\ge4`,
  },
};
