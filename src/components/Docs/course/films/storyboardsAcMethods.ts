import {
  bars,
  circuit,
  matrix,
  plot,
  shot,
  split,
  tau,
  vectors,
  type Shot,
} from './storyboardTypes.ts';

export const acMethodsFilms: Record<string, Shot[]> = {
  wskazy: [
    shot(
      'Popatrz na strzałkę obracającą się w kółko po lewej i jej cień rysujący falę po prawej. Kiedy wskazówka kręci się ze stałą prędkością, wysokość jej czubka pływa gładko w górę i w dół. W ten sposób tworzy się zwykła sinusoida, taka jak w domowym gniazdku.',
      String.raw`u(t) = A \sin(\omega t + \varphi)`,
      { kind: 'rotation' },
      'Obrót strzałki rysuje sinusoidę',
    ),
    shot(
      'Ale w gniazdku mówimy o dwustu trzydziestu woltach, chociaż szczyt fali sięga trzystu dwudziestu pięciu woltów. Ta mniejsza liczba to wartość skuteczna. Mówi ona, jakie napięcie stałe nagrzałoby zwykłą grzałkę z dokładnie tą samą mocą co nasza fala.',
      String.raw`|\underline{U}| = \frac{A}{\sqrt{2}} \approx \frac{325\,\text{V}}{1{,}414} = 230\,\text{V}`,
      plot('t / T', 'u [V]', 1, -340, 340, ['fala (szczyt 325 V)', t => 325 * Math.sin(tau * t)], ['skuteczne 230 V', () => 230]),
      'Po co wartość skuteczna',
    ),
    shot(
      'Żeby nie dodawać za każdym razem trudnych wzorów trygonometrycznych, zamrażamy strzałki w chwili zero. Oś pozioma to część rzeczywista, a pionowa to urojona z literą jot. Mnożenie przez jot po prostu obraca strzałkę o dziewięćdziesiąt stopni w lewo.',
      String.raw`\underline{U}_1 = 3\,\text{V} \qquad \underline{U}_2 = j4\,\text{V}`,
      vectors([3, 0], [0, 4], 'V', ['Re [V]', 'Im [V]'], ['poziomo 3 V', 'pionowo j4 V', 'razem 5 V']),
      'Liczby zespolone jako strzałki',
    ),
    shot(
      'Jak dodać trzy wolty w poziomie i cztery wolty przesunięte o ćwierć okresu? Z wykresów po prawej widać, że dwa szczyty fal nie występują razem, więc suma nigdy nie wynosi siedem. Po lewej z trójkąta o bokach trzy i cztery z Pitagorasa wychodzi dokładnie pięć woltów.',
      String.raw`\underline{U} = 3 + j4\,\text{V} \qquad |\underline{U}| = \sqrt{3^2 + 4^2} = 5\,\text{V} \qquad \varphi \approx 53{,}1^\circ`,
      split(
        vectors([3, 0], [0, 4], 'V', ['Re', 'Im']),
        plot('t / T', 'u [V]', 1, -5.5, 5.5, ['3 sin', t => 3 * Math.sin(tau * t)], ['4 cos', t => 4 * Math.cos(tau * t)], ['suma (szczyt 5)', t => 3 * Math.sin(tau * t) + 4 * Math.cos(tau * t)]),
        'Wskazy na płaszczyźnie',
        'Fale w czasie',
      ),
      'Dodawanie przesuniętych fal',
    ),
  ],
  impedancja: [
    shot(
      'Spójrz na obwód z cewką po lewej i wykresy po prawej. Cewka działa jak ciężkie koło zamachowe, które stawia opór każdej zmianie ruchu. Kiedy prąd zmienia się najszybciej przy przejściu przez zero, napięcie na cewce jest najwyższe i wyprzedza prąd o dziewięćdziesiąt stopni.',
      String.raw`u_L = L \frac{di}{dt} \implies \underline{Z}_L = j\omega L`,
      { kind: 'measurement', experiment: 'inductor', stage: 0 },
      'Cewka i wyprzedzenie fazy',
    ),
    shot(
      'Kondensator działa odwrotnie, jak elastyczna membrana. Zatrzymuje prąd stały, ale przy szybkich drganiach przepuszcza coraz łatwiej, bo jego reaktancja maleje wraz z częstotliwością. Łączny uogólniony opór nazywamy impedancją. Jej część rzeczywista grzeje, a urojona magazynuje energię.',
      String.raw`\underline{Z} = R + jX \qquad \underline{Z}_C = \frac{1}{j\omega C} = \frac{-j}{\omega C}`,
      split(
        circuit('ac'),
        plot('ω', '|Z| [Ω]', 4, 0, 5, ['cewka ωL', w => w], ['kondensator 1/ωC', w => Math.min(5, 1 / Math.max(0.2, w))]),
        'Obwód R, L, C',
        'Zmiana oporu z częstością',
      ),
      'Impedancja opornika, cewki i kondensatora',
    ),
    shot(
      'Policzmy konkretny obwód szeregowy przy stałym prądzie jednego ampera. Opornik trzech omów daje spadek trzy wolty poziomo w fazie z prądem. Cewka o reaktancji dwóch omów daje spadek dwa wolty pionowo w górę. Przekątna tego trójkąta daje łączne napięcie zasilania.',
      String.raw`\underline{U} = (R + j\omega L)\,\underline{I} = (3 + j2)\,\text{V}`,
      split(
        circuit('ac'),
        vectors([3, 0], [0, 2], 'V', ['Re', 'Im']),
        'Prąd wspólny 1 A',
        'Trójkąt napięć 3 + j2',
      ),
      'Trójkąt napięć dla cewki',
    ),
    shot(
      'Teraz dwukrotnie zwiększamy częstotliwość przy tym samym prądzie. Zauważ, że opornik w ogóle nie zwraca uwagi na częstotliwość i nadal trzyma trzy wolty w poziomie. Za to cewka stawia dwa razy większy opór i jej pionowa strzałka wydłuża się do czterech woltów.',
      String.raw`X_L = \omega L \implies |\underline{U}| = \sqrt{3^2 + 4^2} = 5\,\text{V}`,
      vectors([3, 0], [0, 4], 'V', ['Re [V]', 'Im [V]'], ['na R (3 V)', 'na L (2× wyżej)', 'razem 5 V']),
      'Wpływ wzrostu częstotliwości',
    ),
  ],
  moc: [
    shot(
      'Wyobraź sobie kufel piwa jako energię w sieci przemiennej. Samo piwo na dole to moc czynna w watach, która grzeje i wykonuje prawdziwą pracę. Piana na górze to moc bierna w warach, potrzebna tylko do podtrzymania pola w cewkach. Cały kufel to moc pozorna.',
      String.raw`S = \underline{U}\,\underline{I}^* = P + jQ`,
      vectors([3, 0], [0, 4], 'VA', ['P [W]', 'Q [var]'], ['czynna P (piwo)', 'bierna Q (piana)', 'pozorna |S|']),
      'Metafora kufla piwa',
    ),
    shot(
      'Kiedy odbiornik wyciśnie ze źródła najwięcej użytecznej mocy? Mamy baterię dwunastu woltów o oporze wewnętrznym trzech omów. Jeśli podłączysz bardzo mały opór odbiornika, płynie ogromny prąd, ale prawie cała energia marnuje się na grzanie wnętrza baterii.',
      String.raw`I = \frac{12\,\text{V}}{3\,\Omega + R} \qquad P = I^2 R`,
      { kind: 'measurement', experiment: 'power', stage: 0 },
      'Za mały opór grzeje źródło',
    ),
    shot(
      'Kiedy zwiększasz opór odbiornika na wykresie po prawej, napięcie na nim rośnie, ale prąd w pętli słabnie. Ich iloczyn tworzy wyraźną górkę. Sam szczyt tej krzywej wypada dokładnie wtedy, gdy opór odbiornika zrówna się z oporem wewnętrznym źródła równym trzem omom.',
      String.raw`P = \frac{144\,R}{(3 + R)^2} \qquad P_{\max} = 12\,\text{W dla } R = 3\,\Omega`,
      split(
        circuit('sources'),
        plot('R [Ω]', 'P [W]', 12, 0, 12, ['moc odbiornika', r => (144 * r) / (3 + r) ** 2]),
        'Źródło 12 V i 3 Ω',
        'Szczyt mocy przy R = 3 Ω',
      ),
      'Szczyt krzywej mocy',
    ),
    shot(
      'W tym punkcie najlepszego dopasowania płyną dwa ampery. Odbiornik dostaje dwanaście watów, ale dokładnie tyle samo marnuje się w oporze wewnętrznym źródła, więc sprawność wynosi pięćdziesiąt procent. W prądzie przemiennym dobieramy dodatkowo przeciwne znaki reaktancji, czyli sprzężenie zespolone.',
      String.raw`\underline{Z}_{\text{obc}} = \underline{Z}_g^* \qquad P_{\max} = \frac{|E|^2}{4 R_g} = 12\,\text{W}`,
      bars('W', ['do odbiornika', 12], ['strata w źródle', 12]),
      'Sprawność i dopasowanie sprzężone',
    ),
  ],
  bilans: [
    shot(
      'Silnik pobiera trzy waty mocy czynnej, ale do wytworzenia pola magnetycznego potrzebuje dodatkowo cztery wary mocy biernej. W efekcie po kablu płynie aż pięć woltoamperów mocy pozornej. Elektrownia musi więc przesyłać prąd większy, niż wynikałoby z samej użytecznej pracy.',
      String.raw`S = 3 + j4\,\text{VA} \qquad |S| = \sqrt{3^2 + 4^2} = 5\,\text{VA}`,
      vectors([3, 0], [0, 4], 'VA', ['P [W]', 'Q [var]'], ['czynna P', 'bierna Q', 'pozorna |S|']),
      'Trójkąt mocy z nieużyteczną pianą',
    ),
    shot(
      'Jak odciążyć główny kabel bez wyłączania silnika? Podłączamy równolegle obok samego silnika kondensator. Kondensator ma ujemną moc bierną, więc działa jak lokalny bufor energii. Pusta energia krąży już tylko między silnikiem a kondensatorem tuż obok.',
      String.raw`Q_C = -\omega C |\underline{U}|^2 < 0`,
      { kind: 'measurement', experiment: 'compensation', stage: 0 },
      'Kompensacja kondensatorem przy odbiorniku',
    ),
    shot(
      'Spójrz na sumowanie wektorów po lewej i słupki po prawej. Gdy dobierzemy kondensator dający minus cztery wary, jego strzałka w dół idealnie kasuje cztery wary cewki skierowane w górę. Wypadkowa moc bierna spada do zera, a kąt fazowy znika.',
      String.raw`Q = Q_L + Q_C = 4 - 4 = 0\,\text{var} \qquad \cos\varphi = 1`,
      split(
        vectors([3, 4], [0, -4], 'VA', ['P', 'Q']),
        bars('var', ['silnik Q_L', 4], ['kondensator Q_C', -4], ['w linii Q', 0]),
        'Znoszenie strzałek',
        'Bilans mocy biernej',
      ),
      'Zniesienie mocy biernej do zera',
    ),
    shot(
      'Zobacz końcowy zysk dla przewodów zasilających. Silnik nadal dostaje swoje trzy waty i wykonuje identyczną pracę, ale prąd w długim kablu od źródła spada z pięciu do trzech amperów. Mniejszy prąd oznacza cieńsze przewody i dużo mniejsze straty grzania.',
      String.raw`|\underline{I}| = \frac{|S|}{|\underline{U}|} \qquad 5\,\text{A} \longrightarrow 3\,\text{A}`,
      bars('A', ['przed kompensacją', 5], ['po kompensacji', 3]),
      'Mniejszy prąd w linii zasilającej',
    ),
  ],
  mnw: [
    shot(
      'Zamiast liczyć wiele prądów osobno, metoda napięć węzłowych zamienia zadanie w mierzenie wysokości punktów na mapie. Wybieramy dolny przewód jako poziom morza równy zero woltów. W tym układzie zostaje nam już tylko jedna nieznana wysokość w górnym punkcie.',
      String.raw`V_{\text{masa}} = 0\,\text{V} \qquad V_A = \text{?}`,
      circuit('node'),
      'Poziom odniesienia i szukany węzeł',
    ),
    shot(
      'Spójrz na schemat po lewej i dwie proste na wykresie po prawej. Zgadujemy różne wysokości punktu górnego. Im wyżej podnosisz napięcie, tym większy niebieski prąd spływa w dół przez sześć omów. Jednocześnie złoty dopływ z baterii dwunastu woltów słabnie, a prawe źródło zawsze daje jeden amper.',
      String.raw`I_{\text{out}} = \frac{V_A}{6} \qquad I_{\text{in}} = \frac{12 - V_A}{3} + 1`,
      split(
        circuit('node'),
        plot('V_A [V]', 'I [A]', 12, 0, 5, ['odpływ V_A/6', v => v / 6], ['dopływ', v => (12 - v) / 3 + 1]),
        'Węzeł główny A',
        'Dopływ i odpływ dla próbnych V_A',
      ),
      'Porównanie dopływu i odpływu',
    ),
    shot(
      'Prawdziwe napięcie może istnieć tylko tam, gdzie niebieski odpływ idealnie równa się złotemu dopływowi. Na wykresie po prawej różnica obu prądów przecina poziom zera dokładnie przy dziesięciu woltach. Tyle właśnie wynosi szukane napięcie węzła.',
      String.raw`\frac{V_A}{6} = \frac{12 - V_A}{3} + 1 \implies V_A = 10\,\text{V}`,
      split(
        circuit('node'),
        plot('V_A [V]', 'I [A]', 12, -5, 1, ['odpływ − dopływ', v => v / 2 - 5]),
        'Równanie węzłowe',
        'Zero bilansu wypada w 10 V',
      ),
      'Punkt równowagi w dziesięciu woltach',
    ),
    shot(
      'Sprawdźmy obliczenia dla dziesięciu woltów. Z lewego źródła spływa dwie trzecie ampera, z prawego dochodzi jeden amper, a w dół odpływa dokładnie pięć trzecich ampera. A gdy między dwoma nieznanymi węzłami siedzi idealne źródło napięciowe, otaczasz je jedną wspólną bańką superwęzła.',
      String.raw`\frac{2}{3} + 1 = \frac{5}{3}\,\text{A} \qquad V_A - V_B = E`,
      split(
        circuit('node'),
        bars('A', ['z lewej (12 V)', 2 / 3], ['ze źródła 1 A', 1], ['w dół do masy', 5 / 3]),
        'Kontrola przy 10 V',
        'Pierwsze prawo Kirchhoffa',
      ),
      'Sprawdzenie wyniku i superwęzeł',
    ),
  ],
  mpo: [
    shot(
      'Wyobraź sobie dwa sąsiednie podwórka rozdzielone wspólnym płotem pośrodku. W każdym oczku puszczamy umowny prąd krążący zgodnie z ruchem wskazówek zegara. Spójrz na środkowy opornik. Lewy obieg idzie nim z góry na dół, a prawy obieg dokładnie przeciwnie, z dołu do góry.',
      String.raw`I_1 \circlearrowright \qquad I_2 \circlearrowright`,
      circuit('meshes'),
      'Dwa umowne obiegi prądów',
    ),
    shot(
      'Zobaczmy konkretne liczby dla obu obiegów. Niech lewy prąd oczkowy wynosi trzy ampery, a prawy jeden amper. Ponieważ przez środkową gałąź przechodzą w przeciwnych kierunkach, odejmujemy je od siebie. Prawdziwy prąd opornika wynosi więc dwa ampery w dół.',
      String.raw`I_w = I_1 - I_2 = 3 - 1 = 2\,\text{A}`,
      split(
        circuit('meshes'),
        bars('A', ['lewy I_1 w dół', 3], ['prawy I_2 w górę', -1], ['wypadkowy I_w', 2]),
        'Wspólny płot R_w',
        'Prąd we wspólnej gałęzi',
      ),
      'Prąd we wspólnej gałęzi',
    ),
    shot(
      'Niech wspólny opornik ma dwa omy. Wtedy na tym oporniku odkłada się spadek czterech woltów skierowany w dół. Gdy idziesz lewym obiegiem w dół zgodnie z prądem, zapisujesz spadek cztery wolty. W prawym obiegu idziesz w górę pod prąd, więc widzisz przeciwny znak minus cztery wolty.',
      String.raw`U_w = R_w (I_1 - I_2) = 2 \cdot (3 - 1) = 4\,\text{V}`,
      split(
        circuit('meshes'),
        bars('V', ['lewy obieg (w dół)', 4], ['prawy obieg (w górę)', -4]),
        'Spadek na R_w = 2 Ω',
        'Przeciwne znaki w oczkach',
      ),
      'Skąd bierze się znak minus',
    ),
    shot(
      'Gdy zawsze rysujesz wszystkie obiegi zgodnie z zegarem, układ równań układasz mechanicznie. Spójrz na macierz po prawej. Na głównej przekątnej stoją dodatnie sumy oporów każdego oczka. Poza przekątną zawsze stoi wspólny opór ze znakiem minus.',
      String.raw`\begin{bmatrix} R_1 + R_w & -R_w \\ -R_w & R_2 + R_w \end{bmatrix} \begin{bmatrix} I_1 \\ I_2 \end{bmatrix} = \begin{bmatrix} E \\ 0 \end{bmatrix}`,
      split(
        circuit('meshes'),
        matrix(['E', '0'], ['I_1', 'I_2'], ['R_1+R_w', '−R_w', '−R_w', 'R_2+R_w']),
        'Schemat dwóch oczek',
        'Symetryczna macierz MPO',
      ),
      'Mechaniczna reguła równań',
    ),
  ],
  'oczka-ze-zrodlem': [
    shot(
      'W metodzie prądów oczkowych dla prądu przemiennego zaczynamy od zamiany cewek i kondensatorów na impedancje. Jeśli na zewnętrznej krawędzi lewego oczka stoi źródło prądowe, jedno oczko rozwiązuje się samo bez żadnego równania. Tutaj pierwszy prąd to dokładnie dwa ampery w poziomie.',
      String.raw`\underline{I}_1 = 2\,\text{A} \qquad \underline{Z}_L = j2\,\Omega`,
      split(
        circuit('meshes'),
        vectors([2, 0], [0, 0], 'A', ['Re', 'Im']),
        'Źródło na brzegu oczka',
        'Znany prąd lewy 2 A',
      ),
      'Źródło prądowe daje gotowy prąd',
    ),
    shot(
      'Pozostaje zapisać tylko jedno równanie dla prawego oczka. Opornik cztery omy, kondensator minus jot dwa i cewka plus jot dwa dają w sumie dokładnie cztery omy własne. Przenosząc wpływ pierwszego prądu na prawą stronę, wyliczamy drugi prąd równy jeden amper w pionie.',
      String.raw`4\,\underline{I}_2 - j2 \cdot 2 = 0 \implies \underline{I}_2 = j\,\text{A}`,
      vectors([2, 0], [0, 1], 'A', ['Re [A]', 'Im [A]'], ['lewy I_1 = 2 A', 'prawy I_2 = j A', 'suma']),
      'Rozwiązanie prawego oczka',
    ),
    shot(
      'Teraz szukamy prawdziwego prądu płynącego z góry na dół przez środkową cewkę. Od lewego prądu musimy odjąć prawy prąd płynący do góry. Odwracamy więc złotą strzałkę pionową w dół i dostajemy strzałkę dwa minus jot ampera.',
      String.raw`\underline{I}_L = \underline{I}_1 - \underline{I}_2 = 2 - j\,\text{A}`,
      vectors([2, 0], [0, -1], 'A', ['Re [A]', 'Im [A]'], ['prąd lewy', 'minus prawy', 'w cewce I_L']),
      'Różnica wektorów we wspólnej cewce',
    ),
    shot(
      'Na koniec mnożymy prąd cewki po lewej przez jej impedancję jot dwa omy. Co robi mnożenie przez jot dwa na płaszczyźnie po prawej? Podwaja długość każdej strzałki i obraca ją o dziewięćdziesiąt stopni w lewo. Otrzymujemy napięcie dwa plus jot cztery wolty.',
      String.raw`\underline{U}_L = j2 \cdot (2 - j) = 2 + j4\,\text{V}`,
      split(
        vectors([2, 0], [0, -1], 'A', ['Re', 'Im']),
        vectors([2, 0], [0, 4], 'V', ['Re', 'Im']),
        'Prąd I_L = 2 − j A',
        'Napięcie U_L = 2 + j4 V',
      ),
      'Obrót prądu do napięcia cewki',
    ),
  ],
  superpozycja: [
    shot(
      'Zasada superpozycji pozwala rozbić trudny układ z wieloma źródłami na serię prostszych prób. W pierwszym kroku zostawiamy tylko lewe źródło trzech amperów, a prawe wyłączamy przez rozwarcie. Przez środkowy opornik jednego oma płyną wtedy trzy ampery w dół.',
      String.raw`I_1 = +3\,\text{A} \;(\downarrow)`,
      { kind: 'measurement', experiment: 'superposition', stage: 1 },
      'Krok pierwszy: tylko lewe źródło',
    ),
    shot(
      'W drugim kroku robimy dokładnie na odwrót. Wyłączamy lewe źródło przez rozwarcie i włączamy samo prawe źródło jednego ampera. Tym razem w środkowym oporniku prąd płynie do góry, czyli ma przeciwny znak minus jeden amper.',
      String.raw`I_2 = -1\,\text{A} \;(\uparrow)`,
      { kind: 'measurement', experiment: 'superposition', stage: 2 },
      'Krok drugi: tylko prawe źródło',
    ),
    shot(
      'Gdy oba źródła pracują jednocześnie, po prostu sumujemy wyniki z obu prób, pamiętając o ich znakach. Trzy ampery w dół minus jeden amper w górę dają dokładnie dwa ampery w dół.',
      String.raw`I = I_1 + I_2 = 3 + (-1) = 2\,\text{A}`,
      { kind: 'measurement', experiment: 'superposition', stage: 0 },
      'Krok trzeci: zsumowanie prądów',
    ),
    shot(
      'Uwaga na największą pułapkę egzaminacyjną! Nigdy nie dodawaj mocy policzonych z osobna, bo moc rośnie jak parabola z kwadratem prądu. Dla dwóch amperów na oporniku jednego oma prawdziwa moc wynosi cztery waty. Z dodawania dziewięciu i jednego wata wyszłoby zupełnie błędne dziesięć watów.',
      String.raw`P = (3 - 1)^2 \cdot 1 = 4\,\text{W} \neq 3^2 + 1^2 = 10\,\text{W}`,
      plot('I [A]', 'P [W]', 3, 0, 9, ['parabola mocy P = I²', i => i * i]),
      'Pułapka nieliniowej mocy',
    ),
  ],
};
