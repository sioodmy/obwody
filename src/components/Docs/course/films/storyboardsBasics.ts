import {
  bars,
  circuit,
  plot,
  shot,
  split,
  type Shot,
} from './storyboardTypes.ts';

export const basicsFilms: Record<string, Shot[]> = {
  'wstep-obwod': [
    shot(
      'Wyobraź sobie zamkniętą pętlę rur wypełnioną wodą. Pompa po lewej nie tworzy wody z niczego, tylko wytwarza ciśnienie i pcha ją w kółko. Zwężenie rury hamuje ten ruch. Po prawej widzisz dokładnie to samo w elektryce. Bateria daje napięcie, prąd płynie przewodem, a opornik go ogranicza.',
      String.raw`\text{pompa} \leftrightarrow U_0 \qquad \text{strumień} \leftrightarrow I \qquad \text{zwężenie} \leftrightarrow R`,
      { kind: 'hydraulic' },
      'Metafora z wodą',
    ),
    shot(
      'Dlaczego przewód musi tworzyć zamknięte koło? Spójrz na górny odcinek rury i przewodu, kiedy otwieramy zawór oraz wyłącznik. Woda i elektrony nie mogą płynąć dalej i ruch staje w całej pętli naraz. W rozwartym obwodzie prąd zawsze wynosi zero.',
      String.raw`\text{pętla otwarta} \implies I = 0\,\text{A}`,
      { kind: 'hydraulic', broken: true },
      'Dlaczego pętla musi być zamknięta',
    ),
    shot(
      'Policzmy konkretny przykład z prawa Ohma. Bateria ma dokładnie dziewięć woltów, a w pętli siedzi pojedynczy opornik o wartości trzech omów. Dzielimy napięcie dziewięć woltów przez opór trzy omy. Na amperomierzu od razu pojawia się prąd równy trzy ampery.',
      String.raw`I = \frac{U}{R} = \frac{9\,\text{V}}{3\,\Omega} = 3\,\text{A}`,
      { kind: 'measurement', experiment: 'ohm', stage: 0 },
      'Prawo Ohma na przykładzie',
    ),
    shot(
      'A co się stanie, jeśli przy tym samym zasilaniu dziewięciu woltów wstawisz większy opornik? Spójrz na wykres po prawej. Gdy podwajasz opór z trzech na sześć omów, prąd spada o połowę do półtora ampera. Odwrotność oporu nazywamy konduktancją i mierzymy w simensach.',
      String.raw`G = \frac{1}{R} \qquad I(6\,\Omega) = \frac{9\,\text{V}}{6\,\Omega} = 1{,}5\,\text{A}`,
      split(
        circuit('divider'),
        plot('R [Ω]', 'I [A]', 9, 0, 4.5, ['prąd dla 9 V', r => (r < 2 ? 4.5 : 9 / r)]),
        'Obwód z opornikami',
        'Spadek prądu przy wzroście R',
      ),
      'Konduktancja i zależność od oporu',
    ),
  ],
  ladunek: [
    shot(
      'Każdy kawałek miedzi jest pełen ruchomych elektronów. Popatrz na zielony przekrój pośrodku drutu. Przez tę linię co sekundę przepływają dokładnie dwa kulomby ładunku elektrycznego. Ładunek nie znika ani nie powstaje z niczego, tylko wędruje w zamkniętej pętli.',
      String.raw`q(t) = 2t\,\text{C}`,
      { kind: 'gate' },
      'Przepływ ładunku przez przekrój',
    ),
    shot(
      'Czym więc różni się prąd od ładunku? Ładunek to liczba kulombów, które już minęły bramkę, więc niebieska linia rośnie stale w górę. Prąd to prędkość tego ruchu, czyli liczba kulombów na sekundę. Dlatego złota linia prądu pozostaje płaska na wysokości dwóch amperów.',
      String.raw`i = \frac{dq}{dt} = 2\,\text{A} \qquad q(3\,\text{s}) = 6\,\text{C}`,
      plot('t [s]', 'wartość', 3, 0, 6.5, ['ładunek q [C]', t => 2 * t], ['prąd i [A]', () => 2]),
      'Prąd jako szybkość przepływu',
    ),
    shot(
      'Napięcie działa jak różnica wysokości między końcami elementu po lewej. Jeśli między zaciskami panuje różnica trzech woltów, każdy kulomb oddaje trzy dżule energii. Kiedy więc przepłynie sześć kulombów, wykres po prawej dobija dokładnie do osiemnastu dżuli.',
      String.raw`U_{AB} = V_A - V_B = 3\,\text{V} \qquad W = U \cdot q = 18\,\text{J}`,
      split(
        circuit('arrows'),
        plot('q [C]', 'W [J]', 6, 0, 18, ['energia W = 3·q', q => 3 * q]),
        'Zaciski A i B',
        'Przekazana energia',
      ),
      'Potencjał, napięcie i energia',
    ),
    shot(
      'Skąd wiedzieć, kiedy w prawie Ohma postawić plus, a kiedy minus? Zapamiętaj prostą zasadę. Grot strzałki napięcia zawsze pokazuje zacisk uznany za plus. Po lewej prąd wchodzi do plusa, strzałki patrzą przeciwnie i mamy zwykły plus. Po prawej patrzą zgodnie, więc pojawia się minus.',
      String.raw`\text{przeciwne: } U = +R \cdot i \qquad \text{zgodne: } U = -R \cdot i`,
      { kind: 'arrows-compare' },
      'Strzałkowanie prądu i napięcia',
    ),
  ],
  topologia: [
    shot(
      'Zanim zaczniesz cokolwiek liczyć, prześledź palcem przewody na schemacie. Każdy ciągły kawałek drutu bez elementów po drodze tworzy jeden węzeł. Wszystkie kropki na takim drucie leżą na dokładnie jednym potencjale, czyli na tej samej wysokości elektrycznej.',
      String.raw`\text{węzeł} = \text{wspólny potencjał na ciągłym przewodzie}`,
      circuit('node'),
      'Węzły i gałęzie schematu',
    ),
    shot(
      'Spójrz teraz na górny węzeł po lewej oraz słupki jego prądów po prawej. To działa jak rondo uliczne bez parkingu. Z lewej dopływają dwie trzecie ampera, a z prawego źródła dokładnie jeden amper. Dolnym opornikiem musi więc odpłynąć cała suma, czyli pięć trzecich ampera.',
      String.raw`\frac{2}{3}\,\text{A} + 1\,\text{A} = \frac{5}{3}\,\text{A}`,
      split(
        circuit('node'),
        bars('A', ['z lewej gałęzi', 2 / 3], ['ze źródła', 1], ['w dół do masy', 5 / 3]),
        'Węzeł główny A',
        'Bilans prądów (KCL)',
      ),
      'Pierwsze prawo Kirchhoffa',
    ),
    shot(
      'Drugie prawo Kirchhoffa to spacer w kółko po górach wokół lewego oczka. Zaczynasz na dole przy masie zero woltów. Bateria podnosi Cię o dwanaście woltów. Potem na pierwszym oporniku schodzisz o dwa wolty, a na środkowym o dziesięć woltów. Wracasz dokładnie na zero.',
      String.raw`12\,\text{V} - 2\,\text{V} - 10\,\text{V} = 0\,\text{V}`,
      split(
        circuit('node'),
        bars('V', ['wzrost na baterii', 12], ['spadek na 3 Ω', -2], ['spadek na 6 Ω', -10]),
        'Lewa pętla zamknięta',
        'Bilans napięć (KVL)',
      ),
      'Drugie prawo Kirchhoffa',
    ),
    shot(
      'Na koniec rozróżnij dwa stany skrajne, bo mylą się najczęściej. Zwarcie po lewej to idealny drut, który przepuszcza dwa ampery prądu przy zerowym napięciu. Rozwarcie po prawej to przerwa w przewodzie, gdzie prąd wynosi zero, ale na końcach wisi pełne sześć woltów.',
      String.raw`\text{zwarcie: } U = 0\,\text{V} \qquad \text{rozwarcie: } I = 0\,\text{A}`,
      { kind: 'short-open' },
      'Zwarcie kontra rozwarcie',
    ),
  ],
  modele: [
    shot(
      'W teorii obwodów druty traktujemy jako idealne i bez strat. Całą fizykę zamykamy w trzech czystych elementach. Pierwszym jest opornik, który nie potrafi gromadzić energii, tylko bezpowrotnie zamienia prąd na ciepło. Przy jednym omie i jednym amperze po czterech sekundach grzeje czterema dżulami.',
      String.raw`W_R = I^2 \cdot R \cdot t = 1^2 \cdot 1 \cdot 4 = 4\,\text{J}`,
      { kind: 'measurement', experiment: 'resistor', stage: 0 },
      'Rezystor i nieodwracalne ciepło',
    ),
    shot(
      'Drugim elementem jest kondensator, działający jak elastyczna membrana między okładkami. Nie marnuje energii w ciepło, lecz przechowuje ładunek w polu elektrycznym. Gdy wpuszczasz stały prąd jednego ampera do pojemności jednego farada, napięcie rośnie równo o jeden wolt w każdej sekundzie.',
      String.raw`i_C = C \frac{du}{dt} \qquad u = \frac{q}{C}`,
      { kind: 'capacitor', initial: 0, final: 4 },
      'Kondensator jako magazyn ładunku',
    ),
    shot(
      'Dlaczego zmagazynowana energia nie rośnie liniowo, tylko tworzy parabolę? Każdy kolejny kulomb trzeba dopchnąć pod coraz większe napięcie na okładkach. Dlatego podwojenie napięcia z dwóch do czterech woltów zwiększa energię aż czterokrotnie, z dwóch do ośmiu dżuli.',
      String.raw`W_C = \frac{1}{2} C u^2 \qquad W_L = \frac{1}{2} L i^2`,
      plot('u [V]', 'W [J]', 4, 0, 8, ['energia W = ½Cu²', u => (u * u) / 2]),
      'Energia w polu elektrycznym i magnetycznym',
    ),
    shot(
      'Podstawowe modele tworzą układ es el es, czyli skupiony, liniowy i stacjonarny. Skupiony znaczy mały wobec długości fali. Liniowy daje prostą proporcjonalność napięcia do prądu, jak na wykresie po prawej. Stacjonarny zachowuje stałe wartości w czasie.',
      String.raw`\text{SLS: Skupione} \cdot \text{Liniowe} \cdot \text{Stacjonarne}`,
      split(
        circuit('ac'),
        plot('I [A]', 'U [V]', 4, 0, 12, ['prosta U = 3·I', i => 3 * i]),
        'Elementy skupione',
        'Liniowość daje proporcję',
      ),
      'Model skupiony, liniowy i stacjonarny',
    ),
  ],
  dzielniki: [
    shot(
      'Spójrz na prosty szeregowy łańcuch z baterią sześciu woltów i dwoma opornikami. Górny ma jeden kiloom, a dolny dwa kiloomy. Prąd nie ma tu żadnego rozwidlenia po drodze, więc przez oba opory płynie dokładnie ten sam prąd dwóch miliamperów.',
      String.raw`R_z = R_1 + R_2 = 1 + 2 = 3\,\text{k}\Omega \qquad I = \frac{6\,\text{V}}{3\,\text{k}\Omega} = 2\,\text{mA}`,
      circuit('divider'),
      'Połączenie szeregowe w dzielniku',
    ),
    shot(
      'Jak sześć woltów dzieli się między te dwa oporniki? Prąd jest wspólny, więc większy opór zabiera proporcjonalnie większą część napięcia. Spójrz na słupki po prawej. Górny bierze dwa wolty, a dwa razy większy dolny opornik dostaje aż cztery wolty.',
      String.raw`U_2 = U \frac{R_2}{R_1 + R_2} = 6 \cdot \frac{2}{3} = 4\,\text{V}`,
      split(
        circuit('divider'),
        bars('V', ['górny opornik 1 kΩ', 2], ['wyjście 2 kΩ', 4], ['razem bateria', 6]),
        'Dzielnik napięcia',
        'Podział 6 V w proporcji 1 do 2',
      ),
      'Zasada dzielnika napięcia',
    ),
    shot(
      'Uwaga na częsty błąd studentów! Do zacisków wyjściowych podłączamy teraz odbiornik o oporze dwóch kiloomów. Tworzy on drugi pas ruchu równolegle do dolnego opornika. Dwa równe opory po dwa kiloomy połączone równolegle dają razem tylko jeden kiloom.',
      String.raw`R_{2z} = 2\,\text{k}\Omega \parallel 2\,\text{k}\Omega = \frac{2 \cdot 2}{2 + 2} = 1\,\text{k}\Omega`,
      split(
        circuit('divider'),
        bars('kΩ', ['samo dolne ramię', 2], ['z odbiornikiem 2 kΩ', 1]),
        'Dolne ramię obciążone',
        'Opór dolny spada o połowę',
      ),
      'Połączenie równoległe obciążenia',
    ),
    shot(
      'Zobacz na wykresie po prawej, co dzieje się z napięciem wyjścia, gdy zmieniasz odbiornik. Im mniejszy opór podłączysz, tym mocniej spada dolne ramię i napięcie przysiada. Dla odbiornika dwa kiloomy oba ramiona dzielnika mają po jednym kiloomie, więc na wyjściu zostają tylko trzy wolty.',
      String.raw`U_{\text{wy}} = 6 \cdot \frac{1}{1 + 1} = 3\,\text{V} \qquad I_1 = I \frac{R_2}{R_1 + R_2}`,
      split(
        circuit('divider'),
        plot('R_obc [kΩ]', 'U_wy [V]', 10, 0, 4.5, ['napięcie wyjścia', r => (6 * ((2 * r) / (2 + r))) / (1 + (2 * r) / (2 + r))]),
        'Obciążony dzielnik',
        'Przysiad napięcia wyjściowego',
      ),
      'Spadek napięcia pod obciążeniem',
    ),
  ],
  gwiazda: [
    shot(
      'Czasem trzy oporniki tworzą trójkąt i nie widać ani jednego zwykłego połączenia szeregowego lub równoległego. Wtedy w myślach zakrywamy środek kartką i zamieniamy trójkąt na gwiazdę o trzech ramionach zbiegających się pośrodku. Z zewnątrz oba układy zachowują się identycznie.',
      String.raw`\text{trójkąt } (\Delta) \longleftrightarrow \text{gwiazda } (Y)`,
      circuit('star'),
      'Zamiana trójkąta w gwiazdę',
    ),
    shot(
      'Sprawdźmy tę równoważność na konkretnych liczbach. Niech każdy bok trójkąta ma sześć omów. Co zmierzy omomierz podpięty do dwóch zacisków trójkąta? Prąd dzieli się między jeden bok sześć omów oraz dwa pozostałe boki połączone szeregowo o oporze dwanaście omów. Równolegle dają dokładnie cztery omy.',
      String.raw`6\,\Omega \parallel (6 + 6)\,\Omega = \frac{6 \cdot 12}{6 + 12} = 4\,\Omega`,
      split(
        circuit('star'),
        bars('Ω', ['jeden bok', 6], ['dwa boki szeregowo', 12], ['opór między parami', 4]),
        'Trójkąt o bokach 6 Ω',
        'Dwie równoległe drogi',
      ),
      'Pomiar na bokach trójkąta',
    ),
    shot(
      'Teraz zamieniamy ten trójkąt na gwiazdę. Dla jednakowych oporów każde ramię gwiazdy jest trzy razy mniejsze od boku trójkąta, więc wynosi dokładnie dwa omy. Między dowolnymi dwoma zaciskami prąd idzie teraz przez dwa takie ramiona szeregowo. Dwa plus dwa znów daje równe cztery omy.',
      String.raw`R_Y = \frac{R_\Delta}{3} = 2\,\Omega \qquad 2\,\Omega + 2\,\Omega = 4\,\Omega`,
      split(
        circuit('star'),
        bars('Ω', ['ramię pierwsze', 2], ['ramię drugie', 2], ['szeregowo razem', 4]),
        'Gwiazda o ramionach 2 Ω',
        'Suma dwóch ramion',
      ),
      'Sprawdzenie na ramionach gwiazdy',
    ),
    shot(
      'Podobna sztuczka rozwiązuje nieskończoną drabinkę po lewej. Odczepiasz pierwszy człon o oporze jeden om i sześć omów, a reszta dalej jest identyczną nieskończoną drabinką o tym samym oporze. Spójrz na wykres po prawej. Już po czterech ogniwach opór zbiega niemal dokładnie do trzech omów.',
      String.raw`X = 1 + (6 \parallel X) \implies X = 3\,\Omega`,
      split(
        circuit('ladder'),
        plot('liczba ogniw n', 'R_we [Ω]', 8, 0, 8, [
          'zbieżność do 3 Ω',
          n => {
            const calc = (m: number) => {
              let r = 7;
              for (let k = 1; k < m; k++) r = 1 + (6 * r) / (6 + r);
              return r;
            };
            const lo = Math.max(1, Math.floor(n));
            const hi = Math.min(8, Math.ceil(n));
            const f = n - lo;
            return calc(lo) * (1 - f) + calc(hi) * f;
          },
        ]),
        'Drabinka R = 1 Ω, 6R = 6 Ω',
        'Zbieżność oporu wejściowego',
      ),
      'Nieskończona drabinka oporów',
    ),
  ],
  zrodla: [
    shot(
      'Prawdziwy zasilacz nigdy nie trzyma idealnie stałego napięcia pod dużym obciążeniem. Gdy nic nie podłączysz, woltomierz mierzy sześć woltów. Kiedy prąd rośnie, część napięcia gubi się na oporze wewnętrznym dwóch omów. Wykres po prawej opada więc w dół po linii prostej.',
      String.raw`U = E - I \cdot R_g = 6 - 2I`,
      split(
        circuit('sources'),
        plot('I [A]', 'U [V]', 3, 0, 6, ['napięcie U(I)', i => 6 - 2 * i]),
        'Źródło rzeczywiste',
        'Spadek napięcia pod prądem',
      ),
      'Spadek napięcia źródła rzeczywistego',
    ),
    shot(
      'To samo źródło rzeczywiste ma dwa bliźniacze modele narysowane na schemacie. Po lewej jest bateria sześciu woltów z szeregowym oporem dwóch omów. Po prawej mamy źródło prądowe trzech amperów z tym samym oporem włączonym równolegle. Odbiornik na zaciskach nie zauważy żadnej różnicy.',
      String.raw`E = 6\,\text{V} \qquad J = \frac{E}{R_g} = \frac{6}{2} = 3\,\text{A} \qquad R_g = 2\,\Omega`,
      circuit('sources'),
      'Równoważność Thévenina i Nortona',
    ),
    shot(
      'Podłączmy teraz konkretny odbiornik cztery omy i sprawdźmy wynik w układzie. Cały opór pętli to dwa plus cztery, czyli sześć omów. Przez obwód płynie dokładnie jeden amper, a na odbiorniku zostają cztery wolty.',
      String.raw`I = \frac{6\,\text{V}}{2\,\Omega + 4\,\Omega} = 1\,\text{A} \qquad U = 1 \cdot 4 = 4\,\text{V}`,
      { kind: 'measurement', experiment: 'load', stage: 0 },
      'Punkt pracy z odbiornikiem',
    ),
    shot(
      'Jak szybko wyznaczyć opór zastępczy złożonej sieci widzianej z zacisków? Wyłączasz wszystkie źródła niezależne w środku. Źródło napięciowe zamieniasz na zwykły drut zwarcia, a prądowe na przerwę rozwarcia. Jeśli w obwodzie są jeszcze źródła sterowane, zostawiasz je włączone.',
      String.raw`E = 0 \to \text{zwarcie} \qquad J = 0 \to \text{rozwarcie}`,
      { kind: 'source-turnoff' },
      'Wyłączanie źródeł niezależnych',
    ),
  ],
  mostek: [
    shot(
      'Wyobraź sobie dwie równoległe klatki schodowe od parteru do dachu, połączone w połowie wysokości poziomym korytarzem. Taki właśnie jest układ mostka. Prąd popłynie środkowym opornikiem tylko wtedy, gdy punkty na obu końcach znajdą się na różnych wysokościach napięcia.',
      String.raw`U_{AB} = V_A - V_B`,
      circuit('bridge'),
      'Mostek jak dwie klatki schodowe',
    ),
    shot(
      'Policzmy konkretny przykład przy zasilaniu sześciu woltów. W lewym pionie mamy jeden kiloom u góry i dwa u dołu, więc punkt lewy leży na czterech woltach. W prawym pionie są dwa i cztery kiloomy, co daje dokładnie tę samą wysokość czterech woltów.',
      String.raw`V_A = 6 \cdot \frac{2}{3} = 4\,\text{V} \qquad V_B = 6 \cdot \frac{4}{6} = 4\,\text{V}`,
      split(
        circuit('bridge'),
        bars('V', ['lewy węzeł V_A', 4], ['prawy węzeł V_B', 4], ['różnica U_AB', 0]),
        'Dwa dzielniki obok siebie',
        'Równe potencjały po 4 V',
      ),
      'Równe potencjały w środku',
    ),
    shot(
      'Skoro oba końce środkowego opornika mają identyczny potencjał czterech woltów, napięcie na nim wynosi zero. Lewym pionem płyną dwa miliampery, a prawym jeden miliamper. Przez poprzeczną gałąź w środku nie płynie więc żaden prąd.',
      String.raw`U_{AB} = 0\,\text{V} \implies I_{AB} = 0\,\text{mA}`,
      split(
        circuit('bridge'),
        bars('mA', ['prąd lewego pionu', 2], ['prąd prawego pionu', 1], ['prąd w środku', 0]),
        'Brak różnicy napięć',
        'Prąd w środku równy zero',
      ),
      'Zero prądu w poprzecznym oporniku',
    ),
    shot(
      'Kiedy mostek jest w idealnej równowadze? Wystarczy sprawdzić iloczyn oporów leżących naprzeciw siebie na krzyż. W naszym przykładzie jeden kiloom razy cztery daje cztery, i dokładnie tyle samo daje dwa razy dwa. Możesz wtedy śmiało usunąć środkowy opornik z dalszych rachunków.',
      String.raw`R_1 \cdot R_4 = R_2 \cdot R_3 \qquad 1 \cdot 4 = 2 \cdot 2`,
      split(
        circuit('bridge'),
        bars('kΩ²', ['przekątna R_1 · R_4', 4], ['przekątna R_2 · R_3', 4]),
        'Oporniki po przekątnych',
        'Iloczyn na krzyż jest równy',
      ),
      'Szybki warunek równowagi',
    ),
  ],
  'pomiar-zrodla': [
    shot(
      'Jak zmierzyć parametry zamkniętej baterii bez rozbierania obudowy? Robimy dwa proste testy na jej zaciskach. W pierwszym kroku odłączamy wszystko i mierzymy na pusto. Woltomierz pokazuje równe sześć woltów, co od razu zdradza siłę elektromotoryczną baterii.',
      String.raw`E = U(0) = 6\,\text{V}`,
      split(
        circuit('sources'),
        bars('V', ['bieg jałowy (0 A)', 6], ['pod obciążeniem (2 A)', 5]),
        'Zaciski źródła A i B',
        'Dwa pomiary napięcia',
      ),
      'Pierwszy pomiar na biegu jałowym',
    ),
    shot(
      'W drugim kroku podłączamy obciążenie, które pobiera dwa ampery. Napięcie na zaciskach spada z sześciu do pięciu woltów. Brakujący jeden wolt zniknął na oporze wewnętrznym przy prądzie dwóch amperów. Dzielimy jeden przez dwa i znamy opór wewnętrzny równy pół oma.',
      String.raw`R_g = \frac{6 - 5}{2} = 0{,}5\,\Omega`,
      { kind: 'measurement', experiment: 'battery', stage: 0 },
      'Drugi pomiar pod obciążeniem',
    ),
    shot(
      'Mając wyznaczone sześć woltów i pół oma, mamy gotowy przepis na dowolne obciążenie, co pokazuje wykres po prawej. Jeśli odbiornik pobierze cztery ampery, na oporze wewnętrznym uciekną dwa wolty, więc na zaciskach baterii zostaną równe cztery wolty.',
      String.raw`U(I) = 6 - 0{,}5 \cdot I \qquad U(4\,\text{A}) = 4\,\text{V}`,
      split(
        circuit('sources'),
        plot('I [A]', 'U [V]', 6, 0, 6, ['charakterystyka U(I)', i => 6 - 0.5 * i]),
        'Gotowy model źródła',
        'Przewidywanie dla 4 A',
      ),
      'Przewidywanie dla dowolnego prądu',
    ),
    shot(
      'A co jeśli przez przypadek zewrzesz akumulator grubym drutem? Całe sześć woltów spadnie wyłącznie na małym oporze wewnętrznym pół oma. Dzieląc sześć przez pół, dostajesz potężny prąd zwarcia równy dwunastu amperom. Dlatego zwarcie potrafi momentalnie rozgrzać przewody.',
      String.raw`I_{\text{zw}} = \frac{E}{R_g} = \frac{6\,\text{V}}{0{,}5\,\Omega} = 12\,\text{A}`,
      bars('A', ['test pod obciążeniem', 2], ['większy odbiór', 4], ['prąd zwarcia', 12]),
      'Prąd zwarcia akumulatora',
    ),
  ],
};
