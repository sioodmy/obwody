import type { Chapter } from '../lessons';

export const transientsAndSpectrumChapters: Chapter[] = [
  {
    id: 'kurs-komutacja',
    title: 'Przełączanie i transformata Laplace’a',
    intro: 'Gdy w obwodzie nagle przełączasz wyłącznik (komutacja), cewki i kondensatory nie potrafią zmienić się z dnia na dzień. Zobaczysz, co układ pamięta tuż po przełączeniu i jak transformata Laplace’a zamienia trudne równania różniczkowe w zwykłą algebrę.',
    topics: [
      {
        id: 'pamiec',
        title: 'Co pamiętają kondensator i cewka',
        metaphor:
          'Kondensator zachowuje się jak wanna z wodą: nie możesz w ułamku sekundy zmienić w niej poziomu wody (napięcia), bo wymagałoby to nieskończenie silnego strumienia z kranu. Cewka działa jak ciężki rozpędzony pociąg: nawet gdy nagle wciśniesz hamulec albo odetniesz prąd, pociąg nie zatrzyma się w zerowym czasie – w pierwszej chwili nadal toczy się z tą samą prędkością (tym samym prądem).',
        text: [
          'Kluczowym pojęciem w stanach nieustalonych (przejściowych) jest rozdzielenie dwóch sąsiednich chwil przy przełączeniu w t = 0: tuż przed przełączeniem (oznaczamy jako t = 0⁻) oraz tuż po przełączeniu (t = 0⁺). Kondensator pamięta swoje napięcie u_C, a cewka pamięta swój prąd i_L. Przy zwykłych skończonych napięciach i prądach w obwodzie obowiązuje żelazna zasada ciągłości: u_C(0⁺) = u_C(0⁻) oraz i_L(0⁺) = i_L(0⁻). Natomiast prąd kondensatora i_C oraz napięcie na cewce u_L jak najbardziej mogą skoczyć natychmiast!',
          'Skąd wziąć wartości przed przełączeniem (0⁻)? Rysujesz schemat z kluczem w starym położeniu. Jeżeli w treści zadania jest napisane, że układ był podłączony od dawna do zasilania stałego (osiągnął stan ustalony DC), to w chwili 0⁻ prądy i napięcia już się nie zmieniają. Skoro nic się nie zmienia, przez kondensator nie płynie żaden prąd (zastępujesz go rozwarciem), a na cewce nie ma napięcia (zastępujesz ją zwarciem). Z tak uproszczonego rysunku wyliczasz u_C(0⁻) oraz i_L(0⁻).',
          'Następnie rysujesz układ dla chwili 0⁺ z kluczem w nowym położeniu. Na kondensatorze wpisujesz zapamiętane u_C(0⁺) (jakby w tej pierwszej milisekundzie był baterią o takim napięciu), a w cewkę wpisujesz zapamiętany prąd i_L(0⁺) (jakby w tej chwili była źródłem prądowym). Z tego rysunku odczytasz początkowy prąd ładowania lub napięcie tuż po kliknięciu wyłącznika.',
          'W najprostszych obwodach pierwszego rzędu (z jednym kondensatorem albo jedną cewką) przy stałym zasilaniu przejście od wartości początkowej do nowej wartości końcowej przebiega zawsze po gładkiej krzywej wykładniczej exp(−t/τ). Tempo zmian wyznacza stała czasowa τ: dla kondensatora τ = R_{widz} · C, a dla cewki τ = L / R_{widz}, gdzie R_{widz} to opór widziany z zacisków tego elementu po przełączeniu (przy wyłączonych źródłach niezależnych). Po czasie równym jednej stałej τ układ pokonuje 63% drogi do nowego stanu, a po 5τ uznajemy przejście za zakończone.',
        ],
        formula: String.raw`u_C(0^+)=u_C(0^-),\qquad i_L(0^+)=i_L(0^-),\qquad \tau_C=R_{\rm widz}C,\qquad \tau_L=\frac{L}{R_{\rm widz}}`,
        formulaNotes: [
          'u_C(0⁺) = u_C(0⁻) [V] – ciągłość napięcia na kondensatorze w chwili przełączenia (w t = 0⁻ przy DC ustalonym traktuj C jak rozwarcie).',
          'i_L(0⁺) = i_L(0⁻) [A] – ciągłość prądu w cewce (w t = 0⁻ przy DC ustalonym traktuj L jak zwarcie).',
          'τ [s] – stała czasowa układu mówiąca, jak szybko wygasa stan przejściowy; im większe R_{widz} · C lub L / R_{widz}, tym dłużej trwa proces.',
        ],
        tip: 'Częsty błąd przy liczeniu stałej czasowej τ: do wzoru R_{widz} · C albo L / R_{widz} bierzemy opór widziany przez element PO przełączeniu klucza (czyli w nowym obwodzie), a nie przed przełączeniem! Jeśli klucz odłączył jakiś opornik, ten opornik nie wchodzi już do τ.',
        problem:
          'Źródło 12 V przez szeregowy opór R = 2 kΩ zasila równoległy kondensator C = 1 mF i opornik R₀ = 1 kΩ. Układ długo pozostawał w tym stanie, po czym w t = 0 odłączamy opornik R₀. Wyznacz początkowe napięcie u_C(0⁺), początkowy prąd ładowania i_C(0⁺) oraz wzór na u_C(t) dla t ≥ 0.',
        steps: [
          'W stanie ustalonym przed przełączeniem (t = 0⁻) kondensator C jest rozwarciem. Mamy więc zwykły dzielnik napięcia z R = 2 kΩ i R₀ = 1 kΩ zasilany z 12 V: u_C(0⁻) = 12 V · 1 / (2 + 1) = 4 V.',
          'Z zasady ciągłości natychmiast po odłączeniu R₀ napięcie na kondensatorze nadal wynosi u_C(0⁺) = 4 V.',
          'Po odłączeniu R₀ zostaje prosta pętla: źródło 12 V, opornik 2 kΩ i kondensator (na którym chwilowo jest 4 V). Zatem w pierwszej chwili na oporniku 2 kΩ odkłada się 12 − 4 = 8 V, co daje prąd ładowania i_C(0⁺) = 8 V / 2 kΩ = 4 mA.',
          'Po bardzo długim czasie kondensator naładuje się do pełnego napięcia źródła u_C(∞) = 12 V. Opór widziany przez C po przełączeniu to tylko 2 kΩ, więc stała czasowa wynosi τ = R · C = 2000 Ω · 0,001 F = 2 s. Stąd wzór łączący start (4 V) z metą (12 V): u_C(t) = 12 − (12 − 4)exp(−t/2) = 12 − 8 exp(−t/2) V.',
        ],
      },
      {
        id: 'od-pradu-do-napiecia',
        title: 'Jak narysować napięcie z zadanego prądu',
        metaphor:
          'Gdy znasz wykres prądu w pojedynczym szeregowym przewodzie, odtworzenie wykresu napięcia na elementach przypomina jazdę samochodem na podstawie wykresu prędkości: rezystor daje po prostu przeskalowaną kopię kształtu, cewka patrzy na to, jak ostro wykres idzie pod górę lub w dół (nachylenie = pochodna), a kondensator sumuje całą przejechaną dotąd drogę (pole pod wykresem = całka).',
        text: [
          'W zadaniach z początkowych wykładów bardzo często dostajesz gotowy wzór lub rysunek prądu i(t) płynącego przez prosty szereg dwóch elementów (R i C albo R i L) i masz wyznaczyć oraz narysować napięcie u(t). Ponieważ elementy połączone są szeregowo, w każdym z nich płynie ten sam prąd i(t), a całkowite napięcie to po prostu suma dwóch spadków z II prawa Kirchhoffa: u(t) = u_R(t) + u_C(t) lub u_R(t) + u_L(t).',
          'Najłatwiejszy jest opornik: jego napięcie u_R(t) = R · i(t) ma dokładnie taki sam kształt jak prąd, tylko przeskalowany przez wartość R. Kondensator wymaga policzenia pola pod wykresem prądu od chwili początkowej: u_C(t) = u_C(0) + (1/C) ∫ i(τ) dτ. Jeśli przez kondensator o pojemności C płynie stały prąd I, to napięcie na nim rośnie jak prosta linia pod górę o wzorze (I/C) · t (dokładnie tak wygląda pierwsze przykładowe zadanie z Wykładu 1).',
          'Cewka zachowuje się odwrotnie niż kondensator – nie obchodzi jej pole pod wykresem, tylko stromość (pochodna) prądu: u_L(t) = L · di(t)/dt. Gdy prąd jest stały i nie zmienia się (płaski odcinek), jego nachylenie wynosi zero, więc napięcie na cewce znika. Gdy prąd ostro rośnie w górę, na cewce pojawia się dodatnie napięcie; gdy prąd maleje, napięcie na cewce staje się ujemne!',
          'W drugim zadaniu z Wykładu 1 mamy ładną funkcję z wartością bezwzględną: i(t) = exp(−2|t|) dla szeregowych R = 1 Ω i L = 1 H. Wartość bezwzględna oznacza dwa różne przedziały: dla t < 0 prąd rośnie jak exp(+2t), a dla t > 0 opada jak exp(−2t). W samym punkcie t = 0 wykres prądu ma ostry dzióbek (zmienia nachylenie z rosnącego na malejące), przez co napięcie na cewce – a więc i całe napięcie u(t) – wykonuje w chwili t = 0 gwałtowny skok w dół!',
        ],
        formula: String.raw`u_{RC}(t)=Ri(t)+u_C(0)+\frac{1}{C}\int_{0}^{t}i(v)\,dv,\qquad u_{RL}(t)=Ri(t)+L\frac{di(t)}{dt}`,
        formulaNotes: [
          'u_R(t) = R · i(t) – spadek na oporniku zawsze powtarza kształt wykresu prądu.',
          'u_C(t) = u_C(0) + (1/C) ∫ i(v) dv – napięcie na kondensatorze rośnie tam, gdzie prąd jest dodatni, i nie zmienia się (jest stałe), gdy prąd spada do zera.',
          'u_L(t) = L · di(t)/dt – napięcie na cewce jest proporcjonalne do stromości wykresu prądu (pochodnej); ostrze na wykresie prądu oznacza skok napięcia na cewce.',
        ],
        tip: 'Uwaga na częsty błąd w notatkach do drugiego przykładu z Wykładu 1! Dla t < 0 funkcja i(t) = exp(2t) ma pochodną +2 exp(2t), więc po dodaniu samego i(t) dostajemy u(t) = 1 · exp(2t) + 2 · exp(2t) = 3 exp(2t) V (a nie 1/exp(−2t) + ... z podwójnym minusem). Dla t > 0 jest u(t) = exp(−2t) − 2 exp(−2t) = −exp(−2t) V.',
        problem:
          'Szeregowa gałąź złożona z opornika R = 1 Ω i cewki L = 1 H przewodzi prąd i(t) = exp(−2|t|) A na całej osi czasu od −∞ do +∞. Oblicz wzór napięcia u(t) i opisz jego wykres po obu stronach t = 0.',
        steps: [
          'Rozbijamy czas na dwa przedziały, żeby pozbyć się wartości bezwzględnej |t|: dla t < 0 jest |t| = −t, więc i(t) = exp(2t); dla t > 0 jest |t| = t, więc i(t) = exp(−2t).',
          'W lewym przedziale (t < 0): spadek na R to u_R(t) = 1 · exp(2t), a pochodna prądu daje u_L(t) = 1 · d/dt[exp(2t)] = 2 exp(2t). Razem u(t) = 3 exp(2t) V – wykres rośnie wykładniczo od zera i tuż przed t = 0 osiąga +3 V.',
          'W prawym przedziale (t > 0): spadek na R to u_R(t) = exp(−2t), a pochodna daje u_L(t) = 1 · d/dt[exp(−2t)] = −2 exp(−2t). Razem u(t) = exp(−2t) − 2 exp(−2t) = −exp(−2t) V.',
          'Zatem w t = 0 wykres prądu jest ciągły (dochodzi do 1 A i łamie się w dół), ale wykres napięcia wykonuje skok o −4 V: z +3 V tuż przed zerem do −1 V tuż po zerze, a następnie dąży do zera od dołu.',
        ],
      },
      {
        id: 'operator',
        title: 'Modele operatorowe z energią początkową',
        metaphor:
          'Transformata Laplace’a działa jak genialny tłumacz symultaniczny. Zamiast męczyć się z równaniami różniczkowymi i całkowymi w świecie czasu t, tłumaczysz cały obwód na prostszy „język s”. W języku s pochodne zamieniają się w zwykłe mnożenie przez s, całki w dzielenie przez s, a wszystkie kondensatory i cewki rozwiązujesz dokładnie tak samo jak zwykłe oporniki w DC. Na końcu tłumaczysz wynik z powrotem na czas t.',
        text: [
          'Przy dużych obwodach z wieloma cewkami i kondensatorami układanie równań różniczkowych staje się koszmarem. Transformata jednostronna Laplace’a rozwiązuje ten problem jednym ruchem: zamienia dowolną funkcję czasu f(t) dla t ≥ 0 na funkcję zmiennej s, zwaną obrazem F(s). Najważniejsza zasada mówi, że pochodna dx/dt zamienia się w sX(s) − x(0⁻). Zobacz, jakie to potężne: zniknęły wszystkie pochodne, a pamięć elementu z chwili 0⁻ wskoczyła od razu do równania!',
          'Gdy zastosujemy tę zasadę do cewki (u_L = L di_L/dt), dostajemy U_L(s) = sL · I_L(s) − L · i₀ (gdzie i₀ = i_L(0⁻) to prąd początkowy płynący zgodnie ze strzałką prądu do plusa). Na schemacie operatorowym cewka staje się więc zwykłą impedancją sL połączoną szeregowo z małym źródłem napięciowym L · i₀ skierowanym ZGODNIE z prądem początkowym (dlatego w równaniu ma znak minus przy spadku). Jeśli wolisz postać równoległą, rozwiąż to równanie względem I_L(s): otrzymasz impedancję sL równolegle ze źródłem prądowym i₀/s skierowanym tak jak prąd początkowy.',
          'Analogicznie robimy z kondensatorem (i_C = C du_C/dt): transformacja daje I_C(s) = sC · U_C(s) − C · u₀ (gdzie u₀ = u_C(0⁻) to początkowe napięcie z plusem na górnej okładce). Po przekształceniu względem U_C(s) dostajesz model szeregowy: impedancję 1/(sC) szeregowo ze źródłem napięciowym u₀/s, którego plus leży dokładnie na tej okładce, która na początku była dodatnia.',
          'Kiedy masz już taki schemat zastępczy z elementami R, sL, 1/(sC) oraz źródłami od warunków początkowych, stosujesz zwykłe prawa Ohma, dzielniki, MNW lub MPO, wyznaczasz szukane I(s) albo U(s), a na końcu odwracasz wynik z tablicy transformat (często rozkładając ułamek na ułamki proste).',
        ],
        formula: String.raw`U_L(s)=sL I_L(s)-L i_0,\qquad I_C(s)=sC U_C(s)-C u_0,\qquad U_C(s)=\frac{1}{sC}I_C(s)+\frac{u_0}{s}`,
        formulaNotes: [
          'sL [Ω] – impedancja operatorowa cewki; składnik −L i₀ uwzględnia energię magnetyczną zgromadzoną przed t = 0.',
          '1/(sC) [Ω] – impedancja operatorowa kondensatora; źródło szeregowe +u₀/s pamięta początkowe naładowanie kondensatora.',
          'i₀ = i_L(0⁻) oraz u₀ = u_C(0⁻) – wartości początkowe wzięte sprzed przełączenia (w konwencji odbiornikowej: prąd i₀ wpływa do plusa napięcia).',
        ],
        tip: 'Najwięcej punktów na kolokwiach ucieka przez zwrot źródła początkowego! Zapamiętaj prostą intuicję: naładowany kondensator pcha prąd z tej okładki, która była dodatnia (więc plus źródła u₀/s stawiasz na dodatniej okładce). Cewka z prądem i₀ chce ten prąd podtrzymać w tę samą stronę (więc źródło L i₀ lub i₀/s celuje zgodnie ze strzałką początkowego prądu).',
        problem:
          'Cewka o indukcyjności L = 2 H ma początkowy prąd i₀ = 3 A i rozładowuje się w zamkniętej pętli przez opornik R = 4 Ω (bez żadnych innych źródeł). Wyznacz przebieg prądu i(t) dla t ≥ 0 metodą operatorową.',
        steps: [
          'Rysujemy model operatorowy cewki w kierunku krążenia prądu początkowego: impedancja szeregowa sL = 2s oraz źródło napięciowe od warunku początkowego L · i₀ = 2 · 3 = 6 V, które pomaga popychać prąd w tę samą stronę.',
          'Zapisujemy II prawo Kirchhoffa dla tej pętli: spadek na oporniku 4I(s) plus spadek na impedancji cewki 2sI(s) minus źródło początkowe 6 = 0, czyli (4 + 2s)I(s) = 6.',
          'Wyznaczamy obraz prądu: I(s) = 6 / (2s + 4) = 3 / (s + 2).',
          'Z podstawowej pary transformat Laplace’a wiemy, że 1 / (s + a) odpowiada w czasie funkcji exp(−at). Zatem i(t) = 3 exp(−2t) A dla t ≥ 0. Kontrola: dla t = 0 daje 3 A, a stała czasowa L/R = 2/4 = 0,5 s zgadza się z wykładnikiem −2t = −t/0,5.',
        ],
      },
      {
        id: 'heaviside',
        title: 'Z wykresu do skoków, ramp i opóźnień',
        metaphor:
          'Budowanie wykresu za pomocą funkcji Heaviside’a przypomina składanie trasy z klocków Lego idąc od lewej do prawej. Każdy punkt załamania na osi czasu to moment, w którym dokładamy nowy klocek: albo pionowy skok (pstryczek włączający stałą wysokość), albo rampę (pochylnię zmieniającą kąt wspinania). Co najważniejsze, raz dołożony klocek działa już do końca czasu, więc żeby zatrzymać wzrost, musisz później dołożyć drugi klocek o przeciwnym nachyleniu!',
        text: [
          'Często w zadaniach z transformaty Laplace’a przebieg źródła podany jest jako rysunek łamanej złożonej z odcinków poziomych i ukośnych, a nie jako gotowy wzór. Do zapisania takiego rysunku używamy dwóch klocków bazowych: skoku jednostkowego H(t) (oznaczanego też 1(t) lub u(t)), który przed t = 0 wynosi 0, a od t = 0 włącza się na wartość 1, oraz rampy t · H(t), która od t = 0 rośnie liniowo z nachyleniem 1 na sekundę.',
          'Jeśli chcesz włączyć skok albo rampę dopiero w późniejszej chwili a (na przykład w 2. sekundzie), po prostu przesuwasz czas o a: skok w chwili a o wysokości b zapisujesz jako b · H(t − a), a zmianę nachylenia w chwili a o wartość m zapisujesz jako m · (t − a) · H(t − a). Bardzo ważna uwaga: m to ZMIANA nachylenia (nowe nachylenie minus stare nachylenie)! Jeśli linia pięła się w górę (+2 na sekundę), a potem ma opadać (−1 na sekundę), musisz dołożyć rampę o nachyleniu (−1) − (+2) = −3!',
          'Gdy cały wykres zapiszesz już jako sumę takich klocków od lewej do prawej, przejście do dziedziny s (Laplace’a) jest automatyczne dzięki twierdzeniu o przesunięciu: każda funkcja opóźniona o a sekund dostaje w transformacie mnożnik exp(−as). Skok H(t − a) zamienia się w exp(−as)/s, a rampa (t − a)H(t − a) zamienia się w exp(−as)/s².',
          'Na sam koniec zawsze sprawdź swój wzór dla t większego od ostatniego punktu załamania na rysunku (tam, gdzie wykres zwykle wraca do zera). Jeśli po opuszczeniu symboli H(...) wszystkie wyrazy redukują się dokładnie do zera (lub do końcowej wysokości z wykresu), masz 100% pewności, że wszystkie nachylenia i skoki zostały dobrane bezbłędnie.',
        ],
        formula: String.raw`\mathcal L\{H(t-a)\}=\frac{e^{-as}}{s},\qquad \mathcal L\{(t-a)H(t-a)\}=\frac{e^{-as}}{s^2}`,
        formulaNotes: [
          'H(t − a) – funkcja skokowa (Heaviside’a) przesunięta na chwilę t = a: jest równa 0 dla t < a oraz 1 dla t ≥ a.',
          '(t − a) H(t − a) – funkcja rampy zaczynająca się w t = a od zera i rosnąca po tym punkcie z nachyleniem +1 na sekundę.',
          'exp(−as) – charakterystyczny czynnik opóźnienia w dziedzinie s; natychmiast zdradza, w której sekundzie a włączył się dany klocek.',
          'Zapamiętaj potęgę w mianowniku: skok daje 1/s, a rampa daje 1/s².',
        ],
        tip: 'Gdy na wykresie w jednym punkcie łamie się nachylenie i jednocześnie jest pionowy skok (albo tylko jedno z nich), rozpatruj je osobno: zmiana wartości bez pochylenia to H(t − a), a zmiana samego kąta linii ciągłej to (t − a)H(t − a).',
        problem:
          'Prąd i(t) jest zerowy przed t = 0. Od 0 do 2 s rośnie jednostajnie od 0 do 4 A, od 2 s do 3 s utrzymuje stałą wartość 4 A, a w t = 3 s spada pionowo do zera i pozostaje zerowy. Zapisz i(t) i wyznacz transformatę I(s).',
        steps: [
          'Idziemy od lewej do prawej. W t = 0 wykres jest ciągły na wysokości 0, ale zaczyna rosnąć z nachyleniem 4 A / 2 s = +2 A/s. Pierwszy klocek to rampa: 2t · H(t).',
          'W t = 2 s nachylenie zmienia się z +2 A/s na 0 A/s (linia robi się płaska). Zmiana nachylenia wynosi 0 − 2 = −2 A/s, więc dokładamy rampę −2(t − 2)H(t − 2).',
          'W t = 3 s wykres spada pionowo z 4 A do 0 A (skok o −4 A) przy braku dalszego nachylenia (dalej jest płasko na zerze, czyli 0 − 0 = 0). Dokładamy sam skok: −4H(t − 3). Razem: i(t) = 2tH(t) − 2(t − 2)H(t − 2) − 4H(t − 3).',
          'Szybkie sprawdzenie dla t > 3: 2t − 2(t − 2) − 4 = 2t − 2t + 4 − 4 = 0! Wszystko się zgadza. Zamieniamy każdy klocek na Laplace’a: I(s) = 2/s² − 2 exp(−2s)/s² − 4 exp(−3s)/s.',
        ],
      },
    ],
  },
  {
    id: 'kurs-widmo',
    title: 'Filtry, widmo i czwórniki',
    intro: 'Dźwięk i sygnały cyfrowe to tak naprawdę mieszanki wielu prostych sinusoid naraz. Zobaczysz, jak filtry przepuszczają jedne częstotliwości, a tłumią inne, jak rozłożyć dowolny sygnał okresowy na widmo i jak opisać czarną skrzynkę o dwóch parach zacisków.',
    topics: [
      {
        id: 'filtr',
        title: 'Transmitancja, pasmo i rząd filtra',
        metaphor:
          'Filtr elektryczny działa dokładnie tak samo jak korektor dźwięku (equalizer) w odtwarzaczu muzyki: kiedy podbijasz albo wycinasz basy lub soprany, dla niskich tonów ustawiasz jedną głośność, a dla wysokich inną. Transmitancja H(jω) to właśnie wykres pokazujący, ile razy układ ścisza lub wzmacnia każdą kolejną częstotliwość.',
        text: [
          'Transmitancja zespolona H(jω) to iloraz wskazu napięcia wyjściowego do wejściowego przy zadanej pulsacji ω (w stanie sinusoidalnym ustalonym). Ponieważ to liczba zespolona, niesie w jednym zapisie dwie informacje: jej długość (moduł |H(jω)|) mówi, ile razy zmieniła się wysokość sygnału (charakterystyka amplitudowa), a jej kąt (arg H(jω)) pokazuje, o ile stopni wyjście opóźniło się względem wejścia (charakterystyka fazowa). Jeśli narysujesz końce wektorów H(jω) dla wszystkich ω na płaszczyźnie zespolonej, powstaje krzywa zwana charakterystyką amplitudowo-fazową.',
          'Najprostszy filtr dolnoprzepustowy powstaje z dzielnika złożonego z szeregowego opornika R i kondensatora C, gdy wyjście mierzymy na kondensatorze. Przy niskich częstotliwościach kondensator zachowuje się prawie jak przerwa (ma bardzo dużą impedancję), więc prawie całe napięcie trafia na wyjście. Gdy częstotliwość rośnie, impedancja kondensatora 1/(jωC) maleje – coraz łatwiej zwiera on sygnał do masy i na wyjściu zostaje coraz mniej (wysokie tony są wycięte). Jeśli zamienisz miejsca wyjścia i zmierzysz napięcie na oporniku, dostaniesz filtr górnoprzepustowy.',
          'Pasmo przepustowe to zakres częstotliwości, które filtr przepuszcza prawie bez strat; pasmo zaporowe to zakres, który mocno tłumi; między nimi leży pasmo przejściowe. Granicę pasma (częstotliwość graniczną f_g) zwykle wyznacza się tam, gdzie amplituda spada do 1/√2 ≈ 0,707 wartości maksymalnej (co w skali decybelowej odpowiada −3 dB, czyli połowie mocy).',
          'O tym, jak stromo filtr odcina niechciane częstotliwości, mówi jego rząd – równy liczbie biegunów w mianowniku skróconej transmitancji operatorowej H(s) (z uwzględnieniem krotności). W prostym filtrze dolnoprzepustowym bez zer każdy rząd dodaje 20 dB spadku na każdą dziesięciokrotną zmianę częstotliwości (dekadę). Dlatego projektanci zaczynają od znormalizowanego „prototypu” o granicy ω_g = 1 rad/s, a potem przez proste skalowanie częstotliwości i oporów dopasowują go do wybranej częstotliwości oraz typu filtra.',
        ],
        formula: String.raw`H(j\omega)=\frac{Z_C}{R+Z_C}=\frac{1}{1+j\omega RC},\qquad f_g=\frac{1}{2\pi RC},\qquad |H(j\omega_g)|=\frac{1}{\sqrt2}\approx -3{,}01\;\mathrm{dB}`,
        formulaNotes: [
          'H(jω) = U_{wy}/U_{we} – transmitancja widmowa: bezwymiarowy stosunek napięcia wyjściowego do wejściowego.',
          'f_g = 1/(2πRC) [Hz] (czyli ω_g = 1/(RC) [rad/s]) – częstotliwość graniczna, przy której opór R i moduł impedancji kondensatora 1/(ωC) stają się sobie równe.',
          '|H| = 1/√(1 + (ωRC)²) – moduł wzmocnienia; dla ωRC = 1 wynosi dokładnie 1/√2.',
          'Rząd filtra = liczba biegunów mianownika H(s); im wyższy rząd, tym ostrzejsze przejście między pasmem przepustowym a zaporowym.',
        ],
        tip: 'Uważaj na różnicę między f [Hz] a ω [rad/s] w prototypach filtrów! Prototyp o biegunie w s = −1 ma granicę ω_g = 1 rad/s (czyli f_g = 1/(2π) Hz ≈ 0,159 Hz), a nie 1 Hz. Zawsze sprawdzaj jednostki w danych zadania.',
        problem:
          'W dolnoprzepustowym filtrze RC z kondensatorem C = 2 µF chcesz uzyskać spadek amplitudy dokładnie do |H| = 1/√2 przy pulsacji ω = 500 rad/s. Jaki opornik R musisz wybrać i jakie będzie przesunięcie fazowe wyjścia przy tej pulsacji?',
        steps: [
          'Moduł transmitancji wynosi |H| = 1 / √(1 + (ωRC)²). Warunek |H| = 1/√2 zachodzi wtedy, gdy pod pierwiastkiem stoi 1 + 1 = 2, czyli gdy ωRC = 1.',
          'Przeliczamy C = 2 µF = 2 · 10⁻⁶ F = 0,000002 F i wyznaczamy opór: R = 1 / (ω · C) = 1 / (500 · 0,000002) = 1 / 0,001 = 1000 Ω (1 kΩ).',
          'Podstawiamy ωRC = 1 do transmitancji zespolonej: H = 1 / (1 + j1) = (1 − j) / (1² + 1²) = 0,5 − j0,5.',
          'Kąt takiej liczby w czwartej ćwiartce to arctan(−0,5 / 0,5) = −45°. Wyjście jest więc opóźnione o 45° względem wejścia, a w decybelach wzmocnienie wynosi 20 log₁₀(1/√2) ≈ −3,01 dB.',
        ],
      },
      {
        id: 'dobor-rc',
        title: 'Dobór obciążenia z modułu transmitancji',
        metaphor:
          'Gdy do wyjścia kranu (naszego filtra RC) podłączysz drugi wąż (odbiornik R₂), część wody zamiast pompować zbiornik wyjściowy odpływa przez ten nowy wąż. Z tego powodu napięcie na wyjściu spada jeszcze mocniej, ale za to cały układ można rozwiązać jednym rzutem oka z twierdzenia Pitagorasa.',
        text: [
          'W idealnym filtrze RC z poprzedniego tematu nikt nie pobierał prądu z kondensatora. W prawdziwym układzie do wyjścia niemal zawsze podłączony jest kolejny stopień albo odbiornik o rezystancji R₂, wpięty równolegle do kondensatora C. Teraz część prądu płynącego przez szeregowy opornik R₁ ucieka przez odbiornik R₂, a reszta ładuje kondensator C.',
          'Zamiast męczyć się ze skomplikowanym dzieleniem równoległej impedancji C ∥ R₂ przez całą resztę, odwróćmy sytuację do góry nogami i spójrzmy na odwrotność transmitancji: U₁ / U₂ = 1 / H. Z I prawa Kirchhoffa przy węźle wyjściowym prąd dopływający z R₁ musi zasilić R₂ i C: (U₁ − U₂)/R₁ = U₂(1/R₂ + jωC).',
          'Po pomnożeniu obu stron przez R₁ i podzieleniu przez U₂ dostajemy zaskakująco prosty zapis: U₁/U₂ = (1 + R₁/R₂) + jωR₁C. Zobacz, jak czysto rozdzieliły się części: część rzeczywista to po prostu (1 + R₁/R₂), a część urojona to ωR₁C!',
          'Moduł tej liczby zespolonej to długość przeciwprostokątnej zwykłego trójkąta prostokątnego o przyprostokątnych (1 + R₁/R₂) oraz ωR₁C. Dzięki temu, jeśli znasz żądany stosunek amplitud |U₂/U₁|, podnosisz jego odwrotność do kwadratu i z twierdzenia Pitagorasa błyskawicznie wyznaczasz potrzebną wartość R₂ – bez liczenia fazy po drodze.',
        ],
        formula: String.raw`H=\frac{1}{1+R_1/R_2+j\omega R_1 C},\qquad |H|^{-2}=\left(1+\frac{R_1}{R_2}\right)^2+(\omega R_1 C)^2`,
        formulaNotes: [
          'R₁ [Ω] – szeregowy opornik od strony wejścia; R₂ [Ω] – równoległy opornik obciążenia po stronie wyjścia.',
          '1 + R₁/R₂ – część rzeczywista odwrotności transmitancji (wyznacza dzielnik w stanie stałym przy ω = 0).',
          'ωR₁C – część urojona odwrotności transmitancji; obie tworzą przyprostokątne trójkąta o przeciwprostokątnej 1/|H|.',
        ],
        tip: 'Zapamiętaj ten trik z odwróceniem transmitancji na 1/H! W wielu zadaniach dzielnikowych zamiast liczyć (Z_C ∥ R₂) / (R₁ + Z_C ∥ R₂), napisz od razu U₁/U₂ = 1 + R₁ · Y_{wy} – oszczędzisz pięć linijek ułamków piętrowych i unikniesz błędów rachunkowych.',
        problem:
          'W obciążonym filtrze RC masz R₁ = 1 kΩ, C = 1 µF i pulsację ω = 1000 rad/s. Dobierz rezystancję odbiornika R₂ tak, aby amplituda na wyjściu była dokładnie √5 razy mniejsza niż na wejściu (czyli |U₂/U₁| = 1/√5).',
        steps: [
          'Liczymy najpierw część urojoną: ω · R₁ · C = 1000 · 1000 Ω · 10⁻⁶ F = 1.',
          'Odwrotność modułu wynosi 1 / |H| = √5, więc jej kwadrat to 5. Z twierdzenia Pitagorasa: (1 + R₁/R₂)² + 1² = 5, czyli (1 + R₁/R₂)² = 4.',
          'Ponieważ zwykłe rezystancje są dodatnie, wartość 1 + R₁/R₂ musi być dodatnia i równa 2. Stąd R₁ / R₂ = 1, czyli R₂ = R₁ = 1 kΩ.',
          'Kontrola wyniku: H = 1 / (1 + 1 + j1) = 1 / (2 + j) = (2 − j)/5 = 0,4 − j0,2. Moduł wynosi √(0,4² + 0,2²) = √0,20 = 1/√5, a wyjście jest opóźnione o arctan(0,2/0,4) ≈ 26,6°.',
        ],
      },
      {
        id: 'fourier',
        title: 'Szereg Fouriera i widmo liniowe',
        metaphor:
          'Szereg Fouriera jest jak ucho dobrego muzyka albo przepis na zupę. Kiedy słyszysz akord na pianinie albo widzisz kanciasty prostokątny sygnał zegarowy w komputerze, w rzeczywistości patrzysz na gotową zupę zmiksowaną z wielu czystych tonów (sinusoid). Szereg Fouriera rozkłada ten sygnał z powrotem na pojedyncze składniki: ile trzeba dodać podstawowej częstotliwości, ile potrójnej, a ile pięciokrotnej, żeby odtworzyć dokładnie ten sam kształt.',
        text: [
          'Każdy rozsądny sygnał okresowy o okresie T (powtarzający się co T sekund, jak prostokąt, trójkąt czy piła) da się zapisać jako sumę składowej stałej (czyli zwykłej średniej wysokości sygnału po całym okresie) oraz nieskończonej listy czystych sinusoid zwanych harmonicznymi. Pierwsza harmoniczna (podstawowa) powtarza się z częstotliwością f₁ = 1/T, druga ma 2f₁, trzecia 3f₁ i tak dalej.',
          'Zamiast rysować sygnał na osi czasu, możemy narysować jego widmo: na osi poziomej ustawiamy częstotliwości kolejnych harmonicznych (f₁, 2f₁, 3f₁...), a w górę stawiamy słupki o wysokości równej ich amplitudom (i osobno kąty faz). Ponieważ w sygnale okresowym występują tylko wielokrotności f₁, wykres składa się z pojedynczych kresek – dlatego nazywamy je widmem liniowym (prążkowym).',
          'Spójrzmy na klasyczny przykład: symetryczny przebieg prostokątny ±1 (pół okresu na +1, drugie pół na −1), którego średnia wynosi 0. Zawiera on WYŁĄCZNIE nieparzyste harmoniczne (1, 3, 5, 7...), a ich amplitudy maleją jak 1/n (czyli 3. harmoniczna jest trzy razy mniejsza od 1., piąta pięć razy mniejsza itd.). Kiedy w realnym układzie obetniemy wysokie harmoniczne filtrem, ostre pionowe krawędzie prostokąta zaokrąglają się, a tuż przy skokach pojawia się drobne falowanie z lekkim przeregulowaniem (tzw. efekt Gibbsa).',
          'Po co rozbijamy sygnał na szereg Fouriera w teorii obwodów? Bo układ liniowy potrafimy bardzo łatwo policzyć dla pojedynczej sinusoidy za pomocą transmitancji H(jω)! Wystarczy pomnożyć wskaz każdej kolejnej harmonicznej przez wartość transmitancji w jej własnej częstotliwości H(j · nω₁), a potem złożyć przepuszczone sinusoidy z powrotem w odpowiedź czasową.',
        ],
        formula: String.raw`x(t)=a_0+\sum_{n=1}^{\infty} A_n\sin(n\omega_1 t+\varphi_n),\qquad f_1=\frac{1}{T},\qquad \omega_1=2\pi f_1`,
        formulaNotes: [
          'a₀ – składowa stała (średnia arytmetyczna sygnału po jednym pełnym okresie T; w symetrycznym sygnale ±1 wynosi 0).',
          'f₁ = 1/T [Hz] – częstotliwość podstawowa (pierwszej harmonicznej).',
          'n – numer harmonicznej; n-ta harmoniczna ma częstotliwość n · f₁, amplitudę A_n i fazę φ_n.',
        ],
        tip: 'Rozróżniaj „numer najwyższej harmonicznej” od „liczby harmonicznych”! W symetrycznym prostokącie nie ma harmonicznych parzystych (2, 4, 6...). Jeśli w paśmie mieszczą się trzy linie widma, to są to harmoniczne nr 1, 3 i 5 – czyli najwyższa ma numer 5, a nie 3!',
        problem:
          'Symetryczny przebieg prostokątny ±1 V ma okres T = 10 ms. Przepuszczamy go przez idealny filtr dolnoprzepustowy, który bez strat puszcza wszystko do 550 Hz, a powyżej zupełnie wycina. Które linie widma przejdą przez filtr?',
        steps: [
          'Zamieniamy okres na sekundy: T = 10 ms = 0,010 s. Obliczamy częstotliwość podstawową (pierwszej harmonicznej): f₁ = 1 / 0,010 s = 100 Hz.',
          'Symetryczny prostokąt nie ma składowej stałej ani parzystych harmonicznych – jego widmo ma prążki tylko dla nieparzystych wielokrotności f₁, czyli na: 100 Hz (n=1), 300 Hz (n=3), 500 Hz (n=5), 700 Hz (n=7)...',
          'Filtr przepuszcza częstotliwości do 550 Hz. Prążki 100 Hz, 300 Hz i 500 Hz mieszczą się poniżej 550 Hz, a prążek 700 Hz zostaje już wycięty.',
          'Przez filtr przejdą zatem trzy sinusoidy: harmoniczne o numerach 1, 3 i 5.',
        ],
      },
      {
        id: 'wrota',
        title: 'Parametry czwórnika i współczynnik odbicia',
        metaphor:
          'Czwórnik to zamknięta czarna skrzynka (na przykład wzmacniacz albo filtr), do której wchodzą dwa kable wejściowe i wychodzą dwa kable wyjściowe. Nie zaglądasz do środka – mierzysz tylko prądy i napięcia na tych dwóch parach drzwiczek („wrót”). A jeśli sygnał biegnie bardzo długim kablem i na końcu napotyka niedopasowany odbiornik, część fali odbija się i wraca jak echo w długim korytarzu.',
        text: [
          'Wiele układów elektronicznych (wzmacniacze, filtry, tłumiki, transformatory) ma jedną parę zacisków wejściowych (wrota 1) i jedną parę wyjściowych (wrota 2). Taki układ nazywamy czwórnikiem lub dwuwrotnikiem. Aby dwie końcówki tworzyły wrota, prąd wpływający jednym zaciskiem tej pary musi w całości wypływać drugim zaciskiem tej samej pary.',
          'Jeśli w środku czwórnika nie ma niezależnych źródeł zasilania, jego zachowanie na zewnątrz opisujemy kilkoma stałymi liczbami (parametrami własnymi czwórnika przy danej częstotliwości). Jednym z najwygodniejszych opisów jest macierz admitancyjna Y: I₁ = y₁₁U₁ + y₁₂U₂ oraz I₂ = y₂₁U₁ + y₂₂U₂ (przy prądach skierowanych do wnętrza obu wrót). Jak zmierzyć parametr y₂₁? Wystarczy zewrzeć wyjście (U₂ = 0, więc człon z U₂ znika!) i podzielić zmierzony prąd wyjściowy I₂ przez przyłożone napięcie wejściowe U₁. Kiedy połączysz dwa czwórniki równolegle po obu stronach, ich napięcia są wspólne, a prądy się dodają – dlatego macierz całości to zwykła suma Y_a + Y_b.',
          'Ten rozdział kończy też pierwszy kontakt z bardzo ważnym pojęciem z dalszej części kursu – odbiciem fali na końcu linii transmisyjnej (długiego kabla o impedancji falowej Z₀). Gdy fala napięcia pędzi kablem Z₀ i dociera do odbiornika o oporze Z_L, tylko część fali wchodzi w odbiornik, a reszta potrafi się odbić i wrócić z powrotem do źródła.',
          'Stosunek fali odbitej do fali padającej opisuje współczynnik odbicia Γ = (Z_L − Z₀)/(Z_L + Z₀). Dla typowego pasywnego opornika jego wartość bezwzględna |Γ| mieści się między 0 a 1. Idealne dopasowanie (Z_L = Z₀) daje Γ = 0 (zero odbicia – cała energia wchodzi w odbiornik). Na rozwarciu (Z_L → ∞) jest Γ = +1, a na zwarciu (Z_L = 0) jest Γ = −1 (fala odbita odwraca swój znak, żeby suma napięć na zwarciu wyniosła dokładnie zero!).',
        ],
        formula: String.raw`\begin{pmatrix}I_1\\I_2\end{pmatrix}=\begin{pmatrix}y_{11}&y_{12}\\y_{21}&y_{22}\end{pmatrix}\begin{pmatrix}U_1\\U_2\end{pmatrix},\qquad \Gamma=\frac{Z_L-Z_0}{Z_L+Z_0}`,
        formulaNotes: [
          'y_{ij} [S] – parametry admitancyjne czwórnika; pierwsza cyfra mówi, co mierzysz (prąd w porcie i), druga mówi, gdzie przykładasz napięcie (port j przy zwartym drugim porcie).',
          'Γ – napięciowy współczynnik odbicia na końcu linii o impedancji Z₀ zakończonej obciążeniem Z_L.',
          '|Γ|² – ułamek mocy fali padającej, który odbija się i marnuje wracając do nadajnika (np. dla Γ = 0,5 wraca 0,5² = 25% mocy!).',
        ],
        tip: 'Zapamiętaj dwa skrajne odbicia na końcu kabla: zwarcie (Z_L = 0) daje Γ = −1 (napięcie odbija się z minusem, żeby skasować napięcie na zwarciu do zera), a rozwarcie (Z_L = ∞) daje Γ = +1 (fala napięcia odbija się z plusem i na końcu podwaja napięcie).',
        problem:
          'Linia transmisyjna o impedancji falowej Z₀ = 50 Ω kończy się opornikiem Z_L = 150 Ω. Do końca linii dociera fala napięcia o amplitudzie 2 V. Jaka fala odbije się z powrotem, jakie całkowite napięcie powstanie na końcu kabla i jaki procent mocy wróci?',
        steps: [
          'Obliczamy współczynnik odbicia ze wzoru: Γ = (Z_L − Z₀) / (Z_L + Z₀) = (150 − 50) / (150 + 50) = 100 / 200 = +0,5.',
          'Fala odbita stanowi połowę fali padającej z tym samym znakiem: U⁻ = Γ · U⁺ = 0,5 · 2 V = +1 V.',
          'Całkowite napięcie na oporniku końcowym to suma fali padającej (2 V) i odbitej (+1 V), czyli razem 3 V.',
          'Udział mocy odbitej to kwadrat modułu Γ: |Γ|² = 0,5² = 0,25, czyli 25% mocy wraca w stronę źródła (pozostałe 75% trafia do opornika 150 Ω).',
        ],
      },
    ],
  },
];
