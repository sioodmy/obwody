import {
  bars,
  circuit,
  matrix,
  plot,
  shot,
  split,
  vectors,
  wave,
  type Shot,
} from './storyboardTypes.ts';

export const transientsSpectrumFilms: Record<string, Shot[]> = {
  pamiec: [
    shot(
      'Dlaczego po przełączeniu wyłącznika układ nie zmienia stanu w jednej chwili? Bo kondensator pamięta napięcie jak poziom wody w wannie, a cewka pamięta prąd jak rozpędzony pociąg. Przed otwarciem klucza w dzielniku ustaliły się dwa wolty, więc tuż po otwarciu na kondensatorze nadal są dwa wolty.',
      String.raw`u_C(0^+) = u_C(0^-) = 2\,\text{V}`,
      circuit('switch'),
      'Ciągłość napięcia kondensatora',
    ),
    shot(
      'Spójrz na otwarty obwód po lewej i wykres prądu po prawej. Bateria daje sześć woltów, a na kondensatorze na starcie siedzą zapamiętane dwa wolty. Różnica czterech woltów trafia od razu na opornik dwóch kiloomów. Prąd startuje więc od dwóch miliamperów i gaśnie do zera.',
      String.raw`i(0^+) = \frac{6 - 2}{2\,\text{k}\Omega} = 2\,\text{mA} \qquad i(t) = 2\,e^{-t/\tau}\,\text{mA}`,
      split(
        circuit('switch'),
        plot('t / τ', 'i [mA]', 4, 0, 2, ['prąd ładowania', x => 2 * Math.exp(-x)]),
        'Po otwarciu klucza',
        'Spadek prądu ładowania',
      ),
      'Startowy skok prądu',
    ),
    shot(
      'A co pokazuje wykres napięcia samego kondensatora po prawej? Zaczyna dokładnie od zapamiętanych dwóch woltów, a nigdy od zera. W miarę jak napięcie zbliża się do sześciu woltów z baterii, prąd ładowania słabnie i krzywa łagodnie się wypłaszcza.',
      String.raw`u_C(t) = 6 - 4\,e^{-t/\tau}\,\text{V}`,
      split(
        circuit('switch'),
        plot('t / τ', 'u_C [V]', 4, 0, 6, ['napięcie na C', x => 6 - 4 * Math.exp(-x)]),
        'Kondensator bez klucza',
        'Ładowanie od 2 V do 6 V',
      ),
      'Ładowanie po krzywej wykładniczej',
    ),
    shot(
      'Jak szybko wygasa cały stan przejściowy? Tempo wyznacza stała czasowa równa iloczynowi pojemności i oporu widzianego z zacisków kondensatora po przełączeniu. Po jednej stałej czasowej pokonujemy sześćdziesiąt trzy procent drogi, a po pięciu stałych zmiana jest już praktycznie zakończona.',
      String.raw`\tau = R_{\text{widz}} \cdot C \qquad 5\tau \to 99{,}3\% \text{ drogi}`,
      bars('%', ['start', 0], ['po 1 τ', 63.2], ['po 3 τ', 95], ['po 5 τ', 99.3]),
      'Stała czasowa w praktyce',
    ),
  ],
  'od-pradu-do-napiecia': [
    shot(
      'Gdy znamy kształt prądu w jednej gałęzi, napięcia na elementach odczytujemy prosto z wykresu. Przez pierwszą sekundę wpuszczamy do rozładowanego kondensatora stały prąd dwóch amperów. Wpływający ładunek to po prostu pole tego prostokąta, czyli dwa razy jeden równa się dwa kulomby.',
      String.raw`\Delta q = \int_{0}^{1} i(t)\,dt = 2 \cdot 1 = 2\,\text{C}`,
      plot('t [s]', 'i [A]', 2, 0, 2.4, ['impuls prądu 2 A', t => (t < 1 ? 2 : 0)]),
      'Pole pod wykresem daje ładunek',
    ),
    shot(
      'Dla pojemności jednego farada przez pierwszą sekundę napięcie na kondensatorze rośnie równomiernie od zera do dwóch woltów. Kiedy w pierwszej sekundzie odłączamy źródło i prąd spada do zera, ładunek zostaje uwięziony. Kondensator pamięta te dwa wolty nadal.',
      String.raw`u_C(t) = u_C(0) + \frac{q(t)}{C} = 2\,\text{V dla } t \ge 1`,
      { kind: 'measurement', experiment: 'pulse', stage: 0 },
      'Pamięć kondensatora po impulsie',
    ),
    shot(
      'Porównaj na wspólnym wykresie zachowanie zwykłego opornika jednego oma i kondensatora. Napięcie na oporniku wiernie powtarza prostokątny kształt prądu i natychmiast spada do zera, gdy prąd znika. Kondensator zbiera całą przeszłość i trzyma dwa wolty.',
      String.raw`u_R(t) = R \cdot i(t) \qquad u_C(t) = \frac{1}{C} \int i(t)\,dt`,
      plot('t [s]', 'u [V]', 2, 0, 2.4, ['opornik u_R', t => (t < 1 ? 2 : 0)], ['kondensator u_C', t => 2 * Math.min(t, 1)]),
      'Opornik kontra kondensator',
    ),
    shot(
      'Cewka zachowuje się odwrotnie niż kondensator, bo nie całkuje prądu, tylko mierzy jego stromość, czyli pochodną. Jeśli prąd spada w dół po krzywej wykładniczej, jego nachylenie jest ujemne. Dlatego na początku krzywej napięcie cewki odwraca znak na ujemny i rośnie w stronę zera.',
      String.raw`u_L = L \frac{di}{dt} \qquad i(t) = e^{-2t} \implies u_L(t) = -2e^{-2t}\,\text{V}`,
      plot('t [s]', 'wartość', 2, -2.2, 1.5, ['prąd i(t)', t => Math.exp(-2 * t)], ['napięcie u_L(t)', t => -2 * Math.exp(-2 * t)]),
      'Cewka reaguje na stromość prądu',
    ),
  ],
  operator: [
    shot(
      'Przy wielu cewkach i kondensatorach zwykłe równania różniczkowe z pochodnymi robią się uciążliwe. Transformata jednostronna działa jak tłumacz pokazany pośrodku. Zamienia trudne pochodne na zwykłe mnożenie przez zmienną es, a pamięć początkową wpisuje wprost do równania.',
      String.raw`\frac{dx}{dt} \longrightarrow s\,X(s) - x(0^-)`,
      { kind: 'laplace-bridge' },
      'Most do zwykłej algebry',
    ),
    shot(
      'Zobaczmy jak w praktyce działa warunek początkowy na przykładzie kondensatora. Załóżmy, że przed włączeniem obwodu na jego okładkach czekały już zapamiętane trzy wolty. Z jakiej wysokości musi wystartować wykres po przełączeniu? Dokładnie z tych trzech woltów.',
      String.raw`u_C(0^-) = u_0 = 3\,\text{V}`,
      plot('t [s]', 'u [V]', 3, 0, 6, ['stan początkowy', () => 3]),
      'Pamięć z chwili przed startem',
    ),
    shot(
      'Teraz do tego samego kondensatora jednego farada doprowadzamy stały prąd jednego ampera. Z każdą sekundą do początkowych trzech woltów dokłada się dokładnie jeden nowy wolt. Po dwóch sekundach na zaciskach widzimy więc równe pięć woltów.',
      String.raw`u_C(t) = 3 + t\,\text{V} \qquad u_C(2\,\text{s}) = 5\,\text{V}`,
      { kind: 'capacitor', initial: 3, final: 6 },
      'Ładowanie ponad stan początkowy',
    ),
    shot(
      'Właśnie tę sumę widzisz w modelu operatorowym. Po lewej rośnie cały przebieg od trzech do pięciu woltów. Po prawej widzisz dwa składniki, czyli zapamiętane źródło startowe trzy wolty oraz dopisane po dwóch sekundach dwa wolty z płynącego prądu. Obwód rozwiązujesz jak zwykły układ prądu stałego.',
      String.raw`U_C(s) = \frac{I(s)}{sC} + \frac{u_0}{s}`,
      split(
        plot('t [s]', 'u [V]', 2, 0, 6, ['u(t) = 3 + t', t => 3 + t]),
        bars('V', ['pamięć u_0', 3], ['dopisane po 2 s', 2], ['razem u(2 s)', 5]),
        'Wykres w czasie',
        'Dwa składniki w dziedzinie s',
      ),
      'Dwa składniki modelu operatorowego',
    ),
  ],
  heaviside: [
    shot(
      'Kanciaste wykresy składamy zawsze od lewej do prawej z prostych klocków skokowych. Skok jednostkowy działa jak pstryczek równy zero przed swoją chwilą włączenia i jeden później. Na wykresie widać rampę, która startuje dopiero w pierwszej sekundzie i rośnie o jeden wolt na sekundę.',
      String.raw`r_1(t) = (t - 1) \cdot H(t - 1)`,
      plot('t [s]', 'u [V]', 4, 0, 3, ['rampa od t = 1 s', t => Math.max(0, t - 1)]),
      'Rampa opóźniona o sekundę',
    ),
    shot(
      'Pamiętaj, że raz włączony klocek działa już do końca czasu. Jak więc zatrzymać niebieski wzrost w trzeciej sekundzie, żeby wykres zrobił się poziomy? Dokładamy złoty klocek hamulcowy, który włącza się od trzeciej sekundy i spada w tym samym tempie.',
      String.raw`-r_3(t) = -(t - 3) \cdot H(t - 3)`,
      plot('t [s]', 'u [V]', 4, -1, 3, ['wzrost (+1 V/s)', t => Math.max(0, t - 1)], ['hamulec (−1 V/s)', t => -Math.max(0, t - 3)]),
      'Hamowanie wzrostu drugą rampą',
    ),
    shot(
      'Po trzeciej sekundzie niebieski składnik rośnie o jeden wolt na sekundę, a złoty opada o jeden wolt na sekundę. Ich nachylenia znoszą się do zera i gotowy wykres idzie płasko na wysokości dwóch woltów. W każdym załamaniu wpisujesz zmianę nachylenia, czyli nowe minus stare.',
      String.raw`u(t) = (t - 1)H(t - 1) - (t - 3)H(t - 3)`,
      plot('t [s]', 'u [V]', 4, 0, 3, ['suma obu ramp', t => Math.max(0, t - 1) - Math.max(0, t - 3)]),
      'Płaska półka z dwóch ramp',
    ),
    shot(
      'Mając taki zapis klocków, transformatę piszesz w pamięci, porównując kształt z przykładem zadania po prawej. Każdy skok daje jeden przez es, każda rampa daje jeden przez es do kwadratu, a każde opóźnienie dopisuje czynnik wykładniczy w liczniku.',
      String.raw`\mathcal{L}\{(t-a)H(t-a)\} = \frac{e^{-as}}{s^2} \implies U(s) = \frac{e^{-s} - e^{-3s}}{s^2}`,
      split(
        plot('t [s]', 'u [V]', 4, 0, 3, ['r_1 − r_3', t => Math.max(0, t - 1) - Math.max(0, t - 3)]),
        circuit('pulse'),
        'Prosty trapez z ramp',
        'Przykład z zadania',
      ),
      'Automatyczna transformata opóźnień',
    ),
  ],
  filtr: [
    shot(
      'Filtr działa jak korektor dźwięku, który przepuszcza niskie tony, a ścisza wysokie. W dolnoprzepustowym filtrze z opornika i kondensatora wyjście bierzemy z kondensatora. Kiedy częstotliwość jest bardzo mała, kondensator zachowuje się jak przerwa i prawie cały sygnał idzie na wyjście.',
      String.raw`|H| = \frac{1}{\sqrt{1 + (\omega RC)^2}}`,
      plot('ωRC', '|H|', 4, 0, 1, ['charakterystyka |H|', x => 1 / Math.hypot(1, x)]),
      'Korektor niskich i wysokich tonów',
    ),
    shot(
      'Gdy częstotliwość rośnie do granicy pasma, opór i reaktancja kondensatora zrównują się. Wtedy na płaszczyźnie zespolonej część rzeczywista wynosi pół, a urojona minus pół. Wzmocnienie spada do około siedmiu dziesiątych, czyli minus trzech decybeli, a wyjście spóźnia się o czterdzieści pięć stopni.',
      String.raw`H(j\omega_g) = \frac{1}{1 + j} = \frac{1}{2} - j\frac{1}{2} \qquad |H| \approx -3{,}01\,\text{dB}`,
      vectors([0.5, 0], [0, -0.5], '', ['Re', 'Im'], ['rzecz. 0,5', 'urojona −0,5', '|H| = 0,71']),
      'Częstotliwość graniczna i minus trzy decybele',
    ),
    shot(
      'Zobacz oba efekty naraz w układzie po lewej i przebiegu po prawej przy częstotliwości granicznej. Po pierwsze, złoty szczyt wyjścia jest niższy niż niebieskie wejście, co oznacza mniejszą amplitudę. Po drugie, szczyt wyjścia spóźnia się w prawo o jedną ósmą okresu, czyli o czterdzieści pięć stopni.',
      String.raw`u_2(t) = \frac{1}{\sqrt{2}} \sin\left(\omega_g t - \frac{\pi}{4}\right)`,
      { kind: 'measurement', experiment: 'filter', stage: 0 },
      'Mniejsza amplituda i opóźnienie',
    ),
    shot(
      'Jak stromo filtr odcina niechciane wysokie tony? Decyduje o tym rząd filtra, czyli liczba elementów magazynujących energię w układzie. Każdy kolejny rząd dokłada dokładnie dwadzieścia decybeli tłumienia na każdą dziesięciokrotną zmianę częstotliwości.',
      String.raw`1.\text{ rząd} \to 20\,\text{dB/dek} \qquad 3.\text{ rząd} \to 60\,\text{dB/dek}`,
      bars('dB/dek', ['filtr 1. rzędu', 20], ['filtr 2. rzędu', 40], ['filtr 3. rzędu', 60]),
      'Rząd filtra i stromość zbocza',
    ),
  ],
  'dobor-rc': [
    shot(
      'W praktyce za filtrem prawie zawsze wpinamy odbiornik równolegle z kondensatorem, jak na schemacie po lewej. Prąd dzieli się teraz między kondensator i opór obciążenia. Na wykresie po prawej złota krzywa wyraźnie przysiada poniżej niebieskiej już dla bardzo niskich częstotliwości.',
      String.raw`H(j\omega) = \frac{1}{1 + \frac{R_1}{R_2} + j\omega R_1 C}`,
      split(
        circuit('loaded-rc'),
        plot('ω / ω_0', '|H|', 3, 0, 1, ['bez odbiornika', x => 1 / Math.hypot(1, x)], ['z R_2 = R_1', x => 1 / Math.hypot(2, x)]),
        'Obciążony filtr RC',
        'Przysiad pod obciążeniem',
      ),
      'Wpływ podłączonego odbiornika',
    ),
    shot(
      'Żeby nie męczyć się ze złożonym dzieleniem liczb zespolonych, odwracamy ułamek do góry nogami i liczymy wejście przez wyjście. Teraz część rzeczywista i część urojona rozdzielają się na dwa prostopadłe boki trójkąta pokazanego po prawej.',
      String.raw`\frac{1}{H} = \left(1 + \frac{R_1}{R_2}\right) + j\omega R_1 C`,
      split(
        circuit('loaded-rc'),
        vectors([2, 0], [0, 1], '', ['1+R_1/R_2', 'ωR_1C']),
        'Schemat dzielnika RC',
        'Trójkąt prostokątny 1/H',
      ),
      'Odwrócenie ułamka na trójkąt',
    ),
    shot(
      'Załóżmy, że częstotliwość dobrano tak, że pionowy bok wynosi jeden, a na wyjściu chcemy mieć wzmocnienie równe jeden przez pierwiastek z pięciu. Wtedy przeciwprostokątna ma długość pierwiastek z pięciu. Z twierdzenia Pitagorasa podstawa trójkąta musi równać się dokładnie dwa.',
      String.raw`\left(1 + \frac{R_1}{R_2}\right)^2 + 1^2 = 5 \implies 1 + \frac{R_1}{R_2} = 2`,
      plot('R_1 / R_2', '1 / |H|', 3, 0, 5, ['odwrotność |H|', x => Math.hypot(1 + x, 1)]),
      'Twierdzenie Pitagorasa wyznacza opór',
    ),
    shot(
      'Skoro jeden plus stosunek oporów równa się dwa, to oba oporniki muszą być sobie równe. Dla takiego rozwiązania na wykresie po lewej mamy poziomą dwójkę i pionową jedynkę. Z tego trójkąta od razu odczytujemy opóźnienie fazy około dwudziestu sześciu i pół stopnia.',
      String.raw`R_2 = R_1 \qquad \varphi = -\arctan\left(\frac{1}{2}\right) \approx -26{,}6^\circ`,
      split(
        vectors([2, 0], [0, 1], '', ['Re', 'Im']),
        bars('kΩ', ['opornik R_1', 1], ['dobrany R_2', 1]),
        'Kąt fazy −26,6°',
        'Równe oporniki dają wynik',
      ),
      'Gotowy wynik i kontrola fazy',
    ),
  ],
  fourier: [
    shot(
      'Każdy powtarzający się sygnał o dowolnym kształcie da się zbudować ze zwykłych gładkich sinusoid, jak akord z czystych nut. Zaczynamy od pierwszej, podstawowej strzałki po lewej. Obraca się raz na okres i rysuje po prawej jedną łagodną falę sinusoidalną.',
      String.raw`n = 1 \qquad x_1(t) = \frac{4}{\pi}\sin(\omega_1 t)`,
      { kind: 'harmonics', from: 1, to: 1 },
      'Pierwsza nuta w akordzie',
    ),
    shot(
      'Teraz na końcu dużej strzałki zaczepiamy drugą mniejszą, trzy razy krótszą i wirującą trzy razy szybciej. Gdy zsumujemy jej wysokość z pierwszą falą po prawej, zaokrąglone szczyty fali zaczynają się wyraźnie spłaszczać, a zbocza robią się strome.',
      String.raw`\frac{4}{\pi}\left(\sin\theta + \frac{1}{3}\sin 3\theta\right)`,
      { kind: 'harmonics', from: 1, to: 2 },
      'Dodanie trzeciej harmonicznej',
    ),
    shot(
      'Dokładamy kolejno piątą, siódmą i kolejne nieparzyste harmoniczne aż do piętnastej. Zobacz, jak suma coraz wierniej zamienia się w ostry prostokąt. Tuż przy skokach zostają jednak drobne rogi zwane efektem Gibbsa, które nigdy nie znikają do zera.',
      String.raw`x(t) = \frac{4}{\pi}\sum_{k=0}^{7} \frac{\sin\big((2k+1)\theta\big)}{2k+1}`,
      { kind: 'harmonics', from: 2, to: 8 },
      'Składanie fali prostokątnej',
    ),
    shot(
      'Widmo sygnału pokazane po prawej rysuje te same sinusoidy jako pionowe słupki na osi częstotliwości. Dla prostokąta o okresie dziesięciu milisekund podstawowa częstotliwość to sto herców, a kolejne stoją na trzystu i pięciuset hercach. Kiedy przepuścisz taki sygnał przez filtr, wysokie słupki znikną i narożniki zaokrąglą się.',
      String.raw`f_1 = \frac{1}{T} = 100\,\text{Hz} \qquad f_n = n \cdot f_1`,
      split(
        plot('t [ms]', 'u [V]', 10, -1.3, 1.3, ['prostokąt 100 Hz', t => (t < 5 ? 1 : -1)]),
        bars('V', ['100 Hz', 1.27], ['300 Hz', 0.42], ['500 Hz', 0.25]),
        'Sygnał w czasie',
        'Widmo na częstotliwościach',
      ),
      'Widmo prążkowe i filtrowanie',
    ),
  ],
  wrota: [
    shot(
      'Większe układy zamykamy jak czarną skrzynkę, wystawiając na zewnątrz tylko dwie pary zacisków. Po lewej mamy wrota wejściowe, a po prawej wyjściowe. Prąd wpływający górnym przewodem pary musi w całości wracać dolnym przewodem tej samej pary.',
      String.raw`\text{wrota } 1 \longleftrightarrow \text{czwórnik} \longleftrightarrow \text{wrota } 2`,
      circuit('ports'),
      'Czarna skrzynka o dwóch portach',
    ),
    shot(
      'Jak zmierzyć jej własności w opisie admitancyjnym? Zwieramy drugie wrota drutem, dzięki czemu napięcie na wyjściu wynosi dokładnie zero. Na wejście podajemy napięcie i dzielimy oba prądy przez to napięcie. Otrzymujemy od razu pierwszą kolumnę macierzy.',
      String.raw`U_2 = 0 \implies y_{11} = \frac{I_1}{U_1}, \quad y_{21} = \frac{I_2}{U_1}`,
      split(
        circuit('ports'),
        matrix(['I_1', 'I_2'], ['U_1', 'U_2'], ['y_11', '·', 'y_21', '·']),
        'Zwarcie wyjścia U₂ = 0',
        'Pierwsza kolumna Y',
      ),
      'Pomiar admitancji na zwarciu',
    ),
    shot(
      'Przy bardzo wysokich częstotliwościach zwarcia drutem źle działają i potrafią uszkodzić układ. Zamiast tego do drugich wrót podpinamy dopasowany odbiornik, by nic się nie odbiło. Wysyłamy falę z wejścia i mierzymy, ile wróciło oraz ile przeszło na drugą stronę.',
      String.raw`a_2 = 0 \implies S_{11} = \frac{b_1}{a_1}, \quad S_{21} = \frac{b_2}{a_1}`,
      split(
        circuit('scattering'),
        matrix(['b_1', 'b_2'], ['a_1', 'a_2'], ['S_11', '·', 'S_21', '·']),
        'Fale bez odbicia z tyłu',
        'Pierwsza kolumna S',
      ),
      'Pomiar falowy przy dopasowaniu',
    ),
    shot(
      'Kiedy więc pojawia się odbicie na końcu kabla po lewej? Zawsze gdy impedancja obciążenia różni się od impedancji kabla. Z wykresu po prawej widać trzy przypadki. Dopasowanie daje zero odbicia, zwarcie odwraca znak na minus jeden, a rozwarcie odbija z plusem.',
      String.raw`\Gamma = \frac{Z_L - Z_0}{Z_L + Z_0}`,
      split(
        wave(0.5),
        bars('Γ', ['zwarcie (0 Ω)', -1], ['dopasowanie (50 Ω)', 0], ['150 Ω na 50 Ω', 0.5], ['rozwarcie (∞)', 1]),
        'Fala częściowo odbita',
        'Współczynnik odbicia Γ',
      ),
      'Współczynnik odbicia na końcu',
    ),
  ],
};
