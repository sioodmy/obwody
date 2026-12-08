import {
  bars,
  circuit,
  matrix,
  plot,
  shot,
  split,
  wave,
  type Shot,
} from './storyboardTypes.ts';

export const advancedFilms: Record<string, Shot[]> = {
  macierze: [
    shot(
      'Na dwóch portach skrzynki mamy cztery zmienne, czyli dwa napięcia i dwa prądy. Dwie z nich traktujemy jako znane wymuszenie, a pozostałe dwie jako odpowiedź. Sześć różnych macierzy to po prostu sześć różnych tabelek przeliczeniowych dobranych do konkretnego zadania.',
      String.raw`\text{cztery zmienne } (U_1, I_1, U_2, I_2) \implies \text{sześć opisów}`,
      circuit('ports'),
      'Cztery wielkości na dwóch portach',
    ),
    shot(
      'Jeśli zadajesz prądy i mierzysz napięcia, korzystasz z macierzy impedancji w omach. Kiedy wygodniej podać napięcia i zmierzyć prądy, używasz jej odwrotności, czyli macierzy admitancji w simensach.',
      String.raw`\begin{bmatrix} U_1 \\ U_2 \end{bmatrix} = \mathbf{Z}\begin{bmatrix} I_1 \\ I_2 \end{bmatrix} \qquad \mathbf{Y} = \mathbf{Z}^{-1}`,
      split(
        circuit('ports'),
        matrix(['U_1', 'U_2'], ['I_1', 'I_2'], ['z_11', 'z_12', 'z_21', 'z_22']),
        'Czwórnik wejście-wyjście',
        'Macierz impedancji Z',
      ),
      'Macierz impedancji i admitancji',
    ),
    shot(
      'W macierzy hybrydowej mieszamy obie strony układu. Jako znane bierzemy prąd wejściowy oraz napięcie wyjściowe. Taki zapis świetnie opisuje tranzystory, gdzie prąd bazy steruje stroną wyjścia. Na przekątnej stoją tu kolejno omy i simensy.',
      String.raw`\begin{bmatrix} U_1 \\ I_2 \end{bmatrix} = \begin{bmatrix} h_{11} & h_{12} \\ h_{21} & h_{22} \end{bmatrix} \begin{bmatrix} I_1 \\ U_2 \end{bmatrix}`,
      split(
        circuit('ports'),
        matrix(['U_1', 'I_2'], ['I_1', 'U_2'], ['h_11', 'h_12', 'h_21', 'h_22']),
        'Mieszane wymuszenie',
        'Macierz hybrydowa H',
      ),
      'Macierz hybrydowa dla tranzystorów',
    ),
    shot(
      'Do łączenia wielu stopni jeden za drugim służy macierz łańcuchowa po prawej. Przelicza ona wielkości wyjściowe na wejściowe. Zauważ znak minus przy prądzie wyjściowym, bo prąd traktujemy teraz jako wypływający do kolejnego bloku w szeregu.',
      String.raw`\begin{bmatrix} U_1 \\ I_1 \end{bmatrix} = \begin{bmatrix} A & B \\ C & D \end{bmatrix} \begin{bmatrix} U_2 \\ -I_2 \end{bmatrix}`,
      split(
        circuit('ports'),
        matrix(['U_1', 'I_1'], ['U_2', '−I_2'], ['A', 'B', 'C', 'D']),
        'Przeliczanie wyjścia na wejście',
        'Macierz łańcuchowa T',
      ),
      'Macierz łańcuchowa do kaskad',
    ),
  ],
  'pomiary-wrot': [
    shot(
      'Jak wyznaczyć macierz zamkniętej skrzynki z dwóch pomiarów w laboratorium? W pierwszym kroku wpuszczasz w lewy port jeden amper, a prawy port zostawiasz otwarty. Woltomierz pokazuje trzy wolty na wejściu i jeden wolt na wyjściu. Masz już pierwszą kolumnę macierzy.',
      String.raw`I_1 = 1\,\text{A},\; I_2 = 0 \implies z_{11} = \frac{3}{1} = 3\,\Omega,\; z_{21} = 1\,\Omega`,
      { kind: 'measurement', experiment: 'ports', stage: 0 },
      'Test pierwszy z lewej strony',
    ),
    shot(
      'W drugim kroku zamieniamy strony. Wpuszczamy jeden amper w prawy port i rozwieramy lewy. Tym razem na wejściu mierzymy jeden wolt, a po prawej dwa wolty. Po podzieleniu przez jeden amper dostajemy drugą kolumnę macierzy impedancji.',
      String.raw`I_1 = 0,\; I_2 = 1\,\text{A} \implies z_{12} = 1\,\Omega,\; z_{22} = 2\,\Omega`,
      { kind: 'measurement', experiment: 'ports', stage: 1 },
      'Test drugi od strony wyjścia',
    ),
    shot(
      'Złóżmy wyniki do macierzy po lewej i porównajmy słupki po prawej. Wyrazy spoza głównej przekątnej są sobie równe i oba wynoszą jeden om. Oznacza to wzajemność układu, czyli przekazywanie sygnału w obie strony przebiega z tym samym oporem.',
      String.raw`z_{12} = z_{21} = 1\,\Omega \implies \text{układ wzajemny}`,
      split(
        matrix(['U_1', 'U_2'], ['I_1', 'I_2'], ['3', '1', '1', '2']),
        bars('Ω', ['z_11 (lewa)', 3], ['z_22 (prawa)', 2], ['z_12 = z_21', 1]),
        'Złożona macierz Z [Ω]',
        'Wzajemność a niesymetria',
      ),
      'Wzajemność a brak symetrii',
    ),
    shot(
      'Zauważ jednak, że wyrazy na przekątnej są różne, trzy i dwa omy. Układ jest więc wzajemny, ale nie jest symetryczny przy zamianie wtyczek. Aby przejść do macierzy admitancji po prawej, odwracamy macierz impedancji przez wyznacznik równy pięć.',
      String.raw`\mathbf{Y} = \mathbf{Z}^{-1} = \frac{1}{3\cdot 2 - 1\cdot 1}\begin{bmatrix} 2 & -1 \\ -1 & 3 \end{bmatrix} = \begin{bmatrix} 0{,}4 & -0{,}2 \\ -0{,}2 & 0{,}6 \end{bmatrix}\text{S}`,
      split(
        matrix(['U_1', 'U_2'], ['I_1', 'I_2'], ['3', '1', '1', '2']),
        matrix(['I_1', 'I_2'], ['U_1', 'U_2'], ['0,4', '−0,2', '−0,2', '0,6']),
        'Macierz Z [Ω]',
        'Odwrotna macierz Y [S]',
      ),
      'Odwrócenie macierzy do admitancji',
    ),
  ],
  struktury: [
    shot(
      'Wiele złożonych czwórników da się zwinąć do dwóch prostych kształtów po lewej, przypominających literę te lub literę pi. W układzie te mamy lewe ramię, prawe ramię oraz jedną wspólną nogę pośrodku schodzącą do dolnego drutu.',
      String.raw`\text{czwórnik wzajemny} \longrightarrow \text{zastępcze } T \text{ lub } \Pi`,
      circuit('networks'),
      'Dwa podstawowe kształty T i Π',
    ),
    shot(
      'Jak odzyskać trzy opory układu te ze zmierzonej macierzy po prawej? Kiedy drugie wyjście jest otwarte, w prawym ramieniu nie płynie prąd i nie powstaje na nim żaden spadek. Wyjściowe napięcie pochodzi wyłącznie ze wspólnej nogi, więc jej opór wynosi dokładnie trzy omy.',
      String.raw`I_2 = 0 \implies Z_m = z_{12} = z_{21} = 3\,\Omega`,
      split(
        circuit('networks'),
        matrix(['U_1', 'U_2'], ['I_1', 'I_2'], ['8', '3', '3', '5']),
        'Kształty T i Π',
        'Odczyt nogi z wyrazu z_12',
      ),
      'Odczyt wspólnej nogi z macierzy',
    ),
    shot(
      'Teraz lewe i prawe ramię obliczamy jednym odejmowaniem. Od wejścia mierzyliśmy osiem omów, w tym trzy omy ze wspólnej nogi, więc na lewe ramię zostaje pięć omów. Od wyjścia pięć minus trzy daje dwa omy w prawym ramieniu.',
      String.raw`Z_a = 8 - 3 = 5\,\Omega \qquad Z_b = 5 - 3 = 2\,\Omega`,
      split(
        circuit('networks'),
        bars('Ω', ['lewe ramię Z_a', 5], ['wspólna noga Z_m', 3], ['prawe ramię Z_b', 2]),
        'Odtworzony układ T',
        'Trzy wyliczone elementy',
      ),
      'Odtworzenie obu górnych ramion',
    ),
    shot(
      'Dla układu w kształcie litery pi najwygodniej policzyć elementy z macierzy admitancji na zwarciu, gdzie wyraz poza przekątną to minus admitancja górnej gałęzi. Natomiast elementy osobliwe, takie jak idealny transformator, zapisujemy przez prostą macierz łańcuchową po prawej.',
      String.raw`y_{12,\Pi} = -Y_s \qquad \mathbf{T}_{\text{traf}} = \begin{bmatrix} n & 0 \\ 0 & 1/n \end{bmatrix}`,
      split(
        circuit('networks'),
        matrix(['U_1', 'I_1'], ['U_2', '−I_2'], ['n', '0', '0', '1/n']),
        'Układ Π',
        'Macierz idealnego transformatora',
      ),
      'Układ pi i idealny transformator',
    ),
  ],
  obciazenie: [
    shot(
      'Idealny transformator działa jak mechaniczna przerzutka w rowerze. Podpinamy po prawej stronie odbiornik ośmiu omów przy ośmiu woltach. Ponieważ uzwojenie pierwotne ma trzy razy więcej zwojów niż wtórne, napięcie wejściowe jest trzy razy wyższe i wynosi dwadzieścia cztery wolty.',
      String.raw`\frac{U_1}{U_2} = n = 3 \implies U_1 = 3 \cdot 8 = 24\,\text{V}`,
      { kind: 'measurement', experiment: 'transformer', stage: 0 },
      'Przekładnia napięcia trzy do jednego',
    ),
    shot(
      'A co z prądem po obu stronach? Opornik ośmiu omów przy ośmiu woltach pobiera dokładnie jeden amper i osiem watów mocy. Ponieważ idealny transformator niczego nie traci na ciepło, na wejściu też pobiera osiem watów. Przy dwudziestu czterech woltach wystarcza trzy razy mniejszy prąd, czyli jedna trzecia ampera.',
      String.raw`\frac{I_1}{-I_2} = \frac{1}{n} = \frac{1}{3}\,\text{A}`,
      bars('A', ['prąd pierwotny', 1 / 3], ['prąd wtórny', 1]),
      'Przekładnia prądu w odwrotną stronę',
    ),
    shot(
      'Teraz dzielimy napięcie dwadzieścia cztery wolty przez jedną trzecią ampera od strony zasilacza. Zasilacz widzi aż siedemdziesiąt dwa omy oporu! Transformator przelicza podłączoną impedancję z kwadratem swojej przekładni zwojowej, czyli powiększa ją dziewięciokrotnie.',
      String.raw`Z_{\text{we}} = \frac{A Z_L + B}{C Z_L + D} = n^2 Z_L = 3^2 \cdot 8 = 72\,\Omega`,
      bars('Ω', ['prawdziwy opór wtórny', 8], ['widziany z wejścia', 72]),
      'Kwadrat przekładni w impedancji',
    ),
    shot(
      'W czwórnikach zawierających cewki, kondensatory i źródła sterowane sprawdzamy na końcu stabilność. Spójrz na dwie krzywe na wykresie. Niebieska wygasa łagodnie do zera, bo bieguny mają ujemną część rzeczywistą. Złota ucieka w nieskończoność, gdy biegun przeskoczy na prawo.',
      String.raw`\text{stabilność BIBO} \iff \forall_k\;\mathrm{Re}(p_k) < 0`,
      plot('t [s]', 'odpowiedź', 3, 0, 2.2, ['stabilna Re(p)<0', t => Math.exp(-1.2 * t)], ['niestabilna Re(p)>0', t => Math.min(2.2, 0.35 * Math.exp(0.8 * t))]),
      'Warunek stabilności układu',
    ),
  ],
  laczenie: [
    shot(
      'Kiedy łączysz czwórniki w kaskadę jak wagony pociągu, kolejność ustawienia ma ogromne znaczenie. Bierzemy dwa oporniki po dziesięć omów przy zasilaniu sześciu woltów. Najpierw stawiamy opornik szeregowo, a dopiero za nim poprzeczny bocznik. Prąd płynie przez pętlę i wyjście spada do trzech woltów.',
      String.raw`\text{szereg} \to \text{bocznik} \qquad U_2 = 6 \cdot \frac{10}{10 + 10} = 3\,\text{V}`,
      { kind: 'cascade', shuntFirst: false },
      'Najpierw szeregowy, potem bocznik',
    ),
    shot(
      'Teraz zamieniamy oba klocki miejscami bez zmiany wartości. Bocznik stoi przy samej baterii, a opornik szeregowy wisi na końcu przy otwartym wyjściu. Przez końcowy opornik nie płynie żaden prąd, nie ma na nim spadku i woltomierz na wyjściu mierzy pełne sześć woltów.',
      String.raw`\text{bocznik} \to \text{szereg} \qquad U_2 = 6\,\text{V}`,
      { kind: 'cascade', shuntFirst: true },
      'Odwrotna kolejność zmienia napięcie',
    ),
    shot(
      'Dokładnie tę różnicę pokazują dwie macierze łańcuchowe ustawione obok siebie. Żeby policzyć cały łańcuch, mnożysz macierze dokładnie w tej samej kolejności od źródła do odbiornika. W mnożeniu macierzy zmiana kolejności czynników daje dwa zupełnie różne wyniki.',
      String.raw`\mathbf{T}_{\text{kask}} = \mathbf{T}_{\text{sz}} \cdot \mathbf{T}_b \neq \mathbf{T}_b \cdot \mathbf{T}_{\text{sz}}`,
      split(
        matrix(['U_1', 'I_1'], ['U_2', '−I_2'], ['2', '10', '0,1', '1']),
        matrix(['U_1', 'I_1'], ['U_2', '−I_2'], ['1', '10', '0,1', '2']),
        'Szereg → bocznik',
        'Bocznik → szereg',
      ),
      'Kolejność mnożenia macierzy T',
    ),
    shot(
      'A jak dobierać właściwą macierz przy innych sposobach łączenia dwóch bloków? Spójrz na trzy schematy obok siebie. Gdy łączysz porty szeregowo, dodajesz macierze impedancji. Gdy równolegle, dodajesz macierze admitancji. Kaskada jest wyjątkiem i w niej mnożysz macierze łańcuchowe.',
      String.raw`\text{szereg: } \mathbf{Z}_1 + \mathbf{Z}_2 \qquad \text{równolegle: } \mathbf{Y}_1 + \mathbf{Y}_2 \qquad \text{kaskada: } \mathbf{T}_1 \cdot \mathbf{T}_2`,
      { kind: 'connection-types' },
      'Dobór macierzy do sposobu połączenia',
    ),
  ],
  'kaskada-rlc': [
    shot(
      'Rozwiążmy konkretny filtr trzyelementowy metodą kaskady, krojąc go na trzy proste warstwy. Pierwsza warstwa na wejściu to podświetlony szeregowy opornik o wartości jednego oma. Ponieważ jest w szeregu, prąd nie ubywa, a zmienia się tylko napięcie.',
      String.raw`\mathbf{T}_R = \begin{bmatrix} 1 & R \\ 0 & 1 \end{bmatrix} = \begin{bmatrix} 1 & 1 \\ 0 & 1 \end{bmatrix}`,
      { kind: 'measurement', experiment: 'cascade', stage: 0 },
      'Warstwa pierwsza: szeregowy opornik',
    ),
    shot(
      'Druga warstwa to poprzeczny kondensator między górnym a dolnym przewodem. Tutaj napięcie po obu stronach jest identyczne, a całkowity prąd dzieli się, żeby zasilić również prąd kondensatora. Jego admitancja przy pulsacji wynosi pół simensa urojonego.',
      String.raw`\mathbf{T}_C = \begin{bmatrix} 1 & 0 \\ Y & 1 \end{bmatrix} = \begin{bmatrix} 1 & 0 \\ j0{,}5 & 1 \end{bmatrix}`,
      { kind: 'measurement', experiment: 'cascade', stage: 1 },
      'Warstwa druga: poprzeczny kondensator',
    ),
    shot(
      'Trzecia warstwa na wyjściu to szeregowa cewka o impedancji jot dwa omy. Ponownie wpisujemy tę wartość w prawy górny róg prostej macierzy szeregowej. Na koniec mnożymy wszystkie trzy macierze dokładnie od lewej do prawej.',
      String.raw`\mathbf{T} = \mathbf{T}_R \cdot \mathbf{T}_C \cdot \mathbf{T}_L`,
      { kind: 'measurement', experiment: 'cascade', stage: 2 },
      'Warstwa trzecia: szeregowa cewka',
    ),
    shot(
      'Otrzymaliśmy gotową macierz całego filtru. Na koniec zrób szybką kontrolę przed oddaniem kartki. Pomnóż wyrazy na obu przekątnych i odejmij od siebie. Ponieważ układ nie ma źródeł sterowanych i jest wzajemny, wyznacznik musi wyjść dokładnie jeden.',
      String.raw`AD - BC = (1 + j)\cdot 0 - (j2)\cdot(j0{,}5) = 0 - (-1) = 1`,
      matrix(['U_1', 'I_1'], ['U_2', '−I_2'], ['1 + j', 'j2 Ω', 'j0,5 S', '0']),
      'Kontrola wyznacznika na końcu',
    ),
  ],
  tem: [
    shot(
      'W wolnym obwodzie na całym przewodzie panuje w danej chwili jedno napięcie. Kiedy sygnał zmienia się bardzo szybko lub kabel jest długi, nie wolno już tak zakładać. Grzbiet fali potrzebuje czasu, żeby przelecieć od źródła do odbiornika.',
      String.raw`u = u(z, t)`,
      wave(0),
      'Fala biegnąca w czasie i przestrzeni',
    ),
    shot(
      'Wewnątrz kabla współosiowego energia wędruje w formie fali poprzecznej. Niebieskie wektory pola elektrycznego oraz złote wektory pola magnetycznego stoją pod kątem prostym do siebie. Oba te pola leżą w poprzek kabla, prostopadle do kierunku ruchu sygnału.',
      String.raw`\vec{E} \perp \vec{H} \perp \text{kierunek propagacji}`,
      { kind: 'fields' },
      'Pola poprzeczne w kablu',
    ),
    shot(
      'Kiedy więc krótka ścieżka na płytce zaczyna działać jak linia długa? Spójrz na falę po lewej i wykres fazy po prawej. Przy tysiącu megaherców długość fali w laminacie ma tylko dwadzieścia centymetrów. Ścieżka pięciocentymetrowa to już ćwierć fali, więc obraca fazę aż o dziewięćdziesiąt stopni.',
      String.raw`\Delta\varphi = 360^\circ \cdot \frac{\ell}{\lambda} = 360^\circ \cdot 0{,}25 = 90^\circ`,
      split(
        wave(0),
        plot('ℓ / λ', 'Δφ [°]', 0.25, 0, 90, ['obrót fazy', x => 360 * x]),
        'Fala wzdłuż odcinka',
        'Obrót fazy z długością',
      ),
      'Kiedy ścieżka staje się linią długą',
    ),
    shot(
      'Porównaj tę samą pięciocentymetrową ścieżkę przy dwóch częstotliwościach. Przy dziesięciu megahercach faza zmienia się niecały stopień i zwykły model skupiony w zupełności wystarcza. Przy jednym gigahercu mamy już dziewięćdziesiąt stopni i musimy liczyć kabel jako linię długą.',
      String.raw`\lambda = \frac{v_p}{f} \qquad t_{\text{przelotu}} = \frac{\ell}{v_p}`,
      bars('°', ['5 cm przy 10 MHz', 0.9], ['5 cm przy 1 GHz', 90]),
      'Skala częstotliwości w praktyce',
    ),
  ],
  rlgc: [
    shot(
      'Jak opisać długi ciągły kabel przy użyciu naszych znanych elementów skupionych? Wyobraź sobie, że kroisz kabel na bardzo krótkie plasterki. W każdym takim wycinku przewód ma kawałek oporu i indukcyjności, a przez izolację między żyłami występuje pojemność oraz słaby upływ.',
      String.raw`R'\Delta z,\quad L'\Delta z,\quad G'\Delta z,\quad C'\Delta z`,
      circuit('line-cell'),
      'Krojenie kabla na cienkie plasterki',
    ),
    shot(
      'Ponieważ właściwości kabla powtarzają się co metr, podaje się parametry jednostkowe na jeden metr długości. Na przykład kabel o pojemności stu pikofaradów na metr daje na odcinku dwóch centymetrów dwa pikofarady, a na czterech centymetrach równe cztery pikofarady.',
      String.raw`C = C' \cdot \Delta z \qquad L = L' \cdot \Delta z`,
      split(
        circuit('line-cell'),
        plot('Δz [cm]', 'C [pF]', 4, 0, 4, ['C = C′ · Δz', x => x]),
        'Wycinek o długości Δz',
        'Liniowy wzrost z długością',
      ),
      'Przeliczanie na długość wycinka',
    ),
    shot(
      'Na pojedynczym plasterku po lewej zapisujemy teraz zwykłe prawa Kirchhoffa. Wzdłuż drutu spada napięcie na oporze i indukcyjności, jak pokazuje wykres opadający po prawej. Natomiast między żyłami ucieka prąd ładowania pojemności i upływność izolacji.',
      String.raw`-\frac{\partial u}{\partial z} = R'i + L'\frac{\partial i}{\partial t}`,
      split(
        circuit('line-cell'),
        plot('z [m]', 'u [V]', 2, 0, 5, ['spadek wzdłuż z', z => 5 * Math.exp(-0.5 * z)]),
        'Pętla i węzeł na Δz',
        'Spadek napięcia wzdłuż kabla',
      ),
      'Prawa Kirchhoffa na wycinku kabla',
    ),
    shot(
      'Gdy tniemy kabel na nieskończenie cienkie plasterki i przechodzimy do granicy zera, równania Kirchhoffa przechodzą w równania telegrafistów. Taki nieskończony łańcuch tycich oczek zamienia się w płynną falę widoczną po prawej.',
      String.raw`\Delta z \to 0 \implies \text{równania telegrafistów}`,
      split(
        circuit('line-cell'),
        wave(0),
        'Plasterek dąży do zera',
        'Ciągła fala biegnąca',
      ),
      'Od plasterka do ciągłej fali',
    ),
  ],
  propagacja: [
    shot(
      'Rozwiązanie równań telegrafistów to dwie fale pędzące w przeciwnych kierunkach. Śledź wzrokiem jeden grzbiet fali idący w prawo. Odległość między sąsiednimi szczytami to długość fali, a stosunek częstości do stałej fazowej daje prędkość lotu tego grzbietu.',
      String.raw`v_p = \frac{\lambda}{T} = \frac{\omega}{\beta}`,
      wave(0),
      'Prędkość fazowa fali',
    ),
    shot(
      'W prawdziwym przewodzie miedzianym z izolacją sygnał traci po drodze część energii na ciepło. Grzbiety nadal pędzą naprzód, ale z każdym metrem maleją. Złota linia przerywana pokazuje wykładniczą obwiednię zaniku opisaną stałą tłumienia alfa.',
      String.raw`U^+(z) = U^+(0)\,e^{-\alpha z}\,e^{-j\beta z}`,
      wave(0, 1.3),
      'Tłumienie fali w kablu stratnym',
    ),
    shot(
      'Spójrz jednocześnie na zanikającą falę po lewej oraz porównanie napięcia i mocy po prawej. Jeśli stała tłumienia wynosi jeden neper na metr, po jednym metrze zostaje trzydzieści siedem procent napięcia. Moc spada dwa razy szybciej w wykładniku, bo zależy od kwadratu napięcia.',
      String.raw`\frac{P(z)}{P(0)} = e^{-2\alpha z} \approx e^{-2} \approx 13{,}5\% \text{ po } 1\,\text{m}`,
      split(
        wave(0, 1.3),
        plot('z [m]', 'ułamek', 2, 0, 1, ['napięcie e^{-αz}', z => Math.exp(-z)], ['moc e^{-2αz}', z => Math.exp(-2 * z)]),
        'Fala w kablu stratnym',
        'Szybszy spadek mocy niż napięcia',
      ),
      'Zanik amplitudy a zanik mocy',
    ),
    shot(
      'W idealnym kablu bez strat znikają rezystancja i upływność. Zostaje niezwykle użyteczny wzór na impedancję falową jako pierwiastek ze stosunku indukcyjności i pojemności. To nie jest grzejący opornik, tylko stosunek napięcia do prądu w fali, równy zazwyczaj pięćdziesiąt omów.',
      String.raw`Z_0 = \sqrt{\frac{L'}{C'}} \approx 50\,\Omega \qquad v_p = \frac{1}{\sqrt{L' C'}}`,
      split(
        circuit('line-cell'),
        bars('', ['impedancja Z_0 [Ω]', 50], ['opóźnienie [ns/m]', 5]),
        'Idealne ogniwo bezstratne',
        'Typowy kabel koncentryczny',
      ),
      'Impedancja falowa kabla bez strat',
    ),
  ],
  transformacja: [
    shot(
      'Mamy kabel o impedancji falowej pięćdziesiąt omów, a na jego końcu podłączamy opornik sto pięćdziesiąt omów. Ponieważ opory nie pasują do siebie, na końcu powstaje odbicie. Z prostego ułamka wychodzi, że z powrotem wraca fala o połowie amplitudy fali padającej.',
      String.raw`\Gamma_L = \frac{150 - 50}{150 + 50} = \frac{100}{200} = 0{,}5`,
      wave(0.5),
      'Odbicie od niedopasowanego końca',
    ),
    shot(
      'Przesuńmy teraz sondę pomiarową od końca kabla w stronę nadajnika na odległość ćwierci długości fali. Fala powrotna przebyła ten odcinek tam i z powrotem, czyli łącznie pół fali więcej. Przez to jej faza obraca się o pełne sto osiemdziesiąt stopni.',
      String.raw`\Gamma(d) = \Gamma_L\,e^{-j2\beta d} \qquad \arg\Gamma\!\left(\frac{\lambda}{4}\right) = -180^\circ`,
      { kind: 'measurement', experiment: 'cable', stage: 0 },
      'Obrót fazy przy cofaniu sondy',
    ),
    shot(
      'Zobacz konsekwencję po lewej i na słupkach po prawej. Odwrócenie fazy o pół obrotu zmienia plus pół na minus pół. Dlatego generator od strony wejścia nie widzi już stu pięćdziesięciu omów, lecz zaledwie szesnaście i siedem dziesiątych oma.',
      String.raw`Z_{\text{we}}\!\left(\frac{\lambda}{4}\right) = \frac{Z_0^2}{Z_L} = \frac{50^2}{150} \approx 16{,}7\,\Omega`,
      split(
        wave(0.5),
        bars('Ω', ['obciążenie na końcu', 150], ['widziane po λ/4', 50 / 3]),
        'Węzeł i strzałka na kablu',
        'Transformacja impedancji',
      ),
      'Transformator ćwierćfalowy',
    ),
    shot(
      'Ten sam obrót o ćwierć fali zamienia stany przeciwne. Zwykłe zwarcie wygląda na początku jak całkowite rozwarcie, a rozwarcie jak zwarcie. Natomiast pełna połowa fali obraca współczynnik odbicia o cały cykl i dokładnie powtarza dowolne obciążenie z końca.',
      String.raw`Z_{\text{we}}\!\left(\frac{\lambda}{2}\right) = Z_L \qquad \text{zwarcie} \xleftrightarrow{\;\lambda/4\;} \text{rozwarcie}`,
      bars('Γ', ['na końcu kabla', 0.5], ['po λ/4', -0.5], ['po λ/2', 0.5]),
      'Powtarzanie co pół długości fali',
    ),
  ],
  wfs: [
    shot(
      'Wyobraź sobie skakankę przywiązaną do miękkiej ściany pochłaniającej cały ruch. Gdy na końcu kabla siedzi dopasowany opornik, żadna fala nie wraca. Napięcie ma w każdym punkcie kabla identyczną wysokość i współczynnik fali stojącej wynosi dokładnie jeden.',
      String.raw`\Gamma = 0 \implies \text{WFS} = 1`,
      wave(0),
      'Brak odbicia to płaska obwiednia',
    ),
    shot(
      'Kiedy jednak połowa fali wraca od obciążenia, nakłada się ona z falą idącą naprzód, tworząc fale stojące po lewej. W strzałce obie fale dodają się do półtora wolta, a ćwierć fali dalej odejmują się do pół wolta. Dzieląc te dwa słupki po prawej, dostajesz wskaźnik równy trzy.',
      String.raw`\text{WFS} = \frac{|U|_{\max}}{|U|_{\min}} = \frac{1{,}5}{0{,}5} = 3`,
      split(
        wave(0.5),
        bars('V', ['maksimum |U|_max', 1.5], ['minimum |U|_min', 0.5]),
        'Fala z odbiciem Γ = 0,5',
        'Maksima i minima napięcia',
      ),
      'Maksima i minima na linii',
    ),
    shot(
      'Co się dzieje po zwarciu końca kabla drutem? Cała fala odbija się z minusem i na samym końcu kasuje się do zera. Wzdłuż linii powstają nieruchome punkty zerowe zwane węzłami, powtarzające się regularnie co pół długości fali. Wskaźnik rośnie tu do nieskończoności.',
      String.raw`\Gamma = -1 \implies |U|_{\min} = 0 \implies \text{WFS} \to \infty`,
      wave(-1),
      'Pełna fala stojąca przy zwarciu',
    ),
    shot(
      'Z jednego pomiaru sondą po linii odczytujesz dwie bezcenne rzeczy. Po pierwsze, odstęp między sąsiednimi minimami daje dokładnie połowę długości fali. Po drugie, ze zmierzonego wskaźnika trzy natychmiast wyliczasz moduł odbicia pół oraz dwadzieścia pięć procent odbitej mocy.',
      String.raw`|\Gamma| = \frac{\text{WFS} - 1}{\text{WFS} + 1} = \frac{3 - 1}{3 + 1} = 0{,}5`,
      bars('', ['WFS', 3], ['moduł |Γ|', 0.5], ['moc odbita [%]', 25]),
      'Co odczytujesz z samego WFS',
    ),
  ],
  'fale-mocy': [
    shot(
      'Przy mikrofalach trudno mówić o jednym napięciu między dwoma punktami, bo zmienia się co centymetr. Zamiast tego rozdzielamy sygnał przy każdym porcie na falę wpadającą do wnętrza oraz falę wychodzącą na zewnątrz. Ich jednostki dobrano tak, żeby kwadrat od razu dawał waty.',
      String.raw`P^+ = |a|^2 \qquad P^- = |b|^2`,
      circuit('scattering'),
      'Fale wpadające i wychodzące',
    ),
    shot(
      'Policzmy konkretny przykład liczbami na grafie i słupkach obok. Jeśli fala padająca na port ma amplitudę dwa, a odbita jeden, podnosimy obie liczby do kwadratu. Do układu wpada więc dokładnie cztery waty mocy, a odbija się jeden wat.',
      String.raw`|a|^2 = 2^2 = 4\,\text{W} \qquad |b|^2 = 1^2 = 1\,\text{W}`,
      split(
        circuit('scattering'),
        bars('W', ['fala padająca |a|²', 4], ['fala odbita |b|²', 1]),
        'Fale przy wrotach',
        'Kwadrat amplitudy daje waty',
      ),
      'Kwadrat amplitudy fali daje waty',
    ),
    shot(
      'Ile mocy tak naprawdę weszło do układu i nie wróciło na wejście? Odejmujesz moc odbitą od mocy padającej. Od czterech watów odejmujemy jeden wat i zostają trzy waty czystej mocy netto, dokładnie tyle samo co zwykłe napięcie razy prąd.',
      String.raw`P_{\text{netto}} = |a|^2 - |b|^2 = 4 - 1 = 3\,\text{W}`,
      bars('W', ['wpada do portu', 4], ['wraca z odbicia', -1], ['przyjęta netto', 3]),
      'Bilans mocy netto w porcie',
    ),
    shot(
      'Wszystkie możliwe odbicia i przejścia w czwórniku rysuje graf fal po lewej, a porządkuje macierz rozproszenia po prawej. Fala wychodząca z pierwszego portu składa się z części odbitej na tym porcie oraz części przepuszczonej z drugiego portu.',
      String.raw`\begin{bmatrix} b_1 \\ b_2 \end{bmatrix} = \begin{bmatrix} S_{11} & S_{12} \\ S_{21} & S_{22} \end{bmatrix} \begin{bmatrix} a_1 \\ a_2 \end{bmatrix}`,
      split(
        circuit('scattering'),
        matrix(['b_1', 'b_2'], ['a_1', 'a_2'], ['S_11', 'S_12', 'S_21', 'S_22']),
        'Graf przepływu fal',
        'Macierz rozproszenia S',
      ),
      'Graf i równania macierzy rozproszenia',
    ),
  ],
  vna: [
    shot(
      'Wektorowy analizator sieci działa jak precyzyjny radar elektronika. Wysyła falę do pierwszego portu, podczas gdy drugi port kończy idealnym obciążeniem dopasowanym. Dzięki temu nic nie wraca z drugiego końca i miernik czyta pierwszą kolumnę macierzy rozproszenia.',
      String.raw`a_2 = 0 \implies S_{11},\; S_{21}`,
      { kind: 'measurement', experiment: 'ports', stage: 2 },
      'Pomiar przy dopasowanym porcie',
    ),
    shot(
      'Jak nigdy nie pomylić kolejności cyferek w indeksach macierzy rozproszenia? Zawsze czytaj zapis od prawej do lewej. Druga cyfra oznacza port, do którego wpuszczono sygnał, a pierwsza wskazuje port, na którym dokonano odczytu.',
      String.raw`S_{ij} = \left.\frac{b_i}{a_j}\right|_{a_{k \neq j}=0} \qquad (\text{od } j \text{ do } i)`,
      split(
        circuit('scattering'),
        matrix(['b_1', 'b_2'], ['a_1', 'a_2'], ['S_11', 'S_12', 'S_21', 'S_22']),
        'Drogi w grafie',
        'Drugi indeks to źródło',
      ),
      'Zasada czytania indeksów macierzy',
    ),
    shot(
      'Analizator przemiata kolejne częstotliwości i od razu rysuje obie charakterystyki filtra. Gdy niebieska transmisja spada w paśmie zaporowym, złote odbicie na wejściu rośnie dokładnie tak, żeby suma kwadratów obu wielkości w układzie bezstratnym zawsze wynosiła jeden.',
      String.raw`|S_{11}|^2 + |S_{21}|^2 = 1`,
      plot('ω / ω_g', 'moduł', 4, 0, 1, ['transmisja |S_21|', x => 1 / Math.hypot(1, x)], ['odbicie |S_11|', x => x / Math.hypot(1, x)]),
      'Bilans energii układu bezstratnego',
    ),
    shot(
      'Zwykły układ pasywny zachowuje wzajemność, czyli sygnał przechodzi w przód i wstecz z tą samą sprawnością. Wyrazy poza główną przekątną są więc równe. Przed każdym pomiarem pamiętaj o kalibracji, żeby odjąć długość kabli samego miernika.',
      String.raw`S_{21} = S_{12} \qquad (\text{układ wzajemny})`,
      split(
        circuit('scattering'),
        bars('', ['w przód |S_21|', 0.8], ['wstecz |S_12|', 0.8]),
        'Symetria przejścia',
        'Równe transmisje w obie strony',
      ),
      'Wzajemność i kalibracja miernika',
    ),
  ],
  straty: [
    shot(
      'Wyobraź sobie wiązkę światła trafiającą w przyciemnioną szybę. Na wejście pada dokładnie sto miliwatów mocy, ale dziesięć miliwatów odbija się od razu od samej szyby. Jeszcze przed wejściem do wnętrza wiemy, że do środka weszło dziewięćdziesiąt miliwatów.',
      String.raw`P_{\text{przyjęta}} = P_{\text{in}} - P_{\text{odb}} = 100 - 10 = 90\,\text{mW}`,
      bars('mW', ['padająca', 100], ['odbita', 10], ['przyjęta do środka', 90]),
      'Odbicie na wejściu układu',
    ),
    shot(
      'Na wyjściu po drugiej stronie układu miernik pokazuje już tylko czterdzieści pięć miliwatów. Gdzie zniknęła druga połowa przyjętej mocy? Zamieniła się w ciepło wewnątrz układu. Suma dziesięciu, czterdziestu pięciu i czterdziestu pięciu zamyka bilans do stu miliwatów.',
      String.raw`100 = 10 + 45 + 45\,\text{mW}`,
      bars('mW', ['odbicie', 10], ['ciepło w środku', 45], ['moc na wyjściu', 45]),
      'Podział mocy na trzy części',
    ),
    shot(
      'W kartach katalogowych te straty podaje się jako dodatnie liczby w decybelach. Straty odbiciowe porównują moc padającą z odbitą. Dziesięć procent mocy odbitej oznacza dokładnie dziesięć decybeli strat odbiciowych. Przez to odbicie na wejściu tracimy ułamek zwany stratą niedopasowania, czyli niecałe pół decybela.',
      String.raw`\text{RL} = -10\log_{10}(0{,}1) = 10\,\text{dB} \qquad \text{ML} = -10\log_{10}(0{,}9) \approx 0{,}46\,\text{dB}`,
      bars('dB', ['odbiciowe RL', 10], ['niedopasowania ML', 0.458]),
      'Straty odbiciowe i niedopasowania',
    ),
    shot(
      'Wewnątrz układu z dziewięćdziesięciu miliwatów przetrwała połowa, czyli czterdzieści pięć miliwatów. Połowa mocy to dokładnie trzy decybele strat transmisji. Po zsumowaniu niedopasowania i transmisji dostajemy całkowite straty wtrąceniowe równe około trzy i pół decybela.',
      String.raw`\text{IL} = \text{ML} + \text{TL} \approx 0{,}46 + 3{,}01 = 3{,}47\,\text{dB}`,
      bars('dB', ['niedopasowanie ML', 0.458], ['transmisja TL', 3.01], ['wtrąceniowe IL', 3.468]),
      'Straty transmisji i wtrąceniowe',
    ),
  ],
};
