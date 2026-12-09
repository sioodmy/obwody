import type { Chapter, Topic } from '../lessons';

export const powerBalance: Topic = {
  id: 'bilans',
  title: 'Bilans mocy, sprawność i kompensacja',
  metaphor:
    'Wyobraź sobie ciężarówkę wożącą cegły i puste palety między magazynem a budową. Cegły to moc czynna P – to one budują dom. Puste palety jeżdżące bez sensu tam i z powrotem to moc bierna Q – nikt z nich nie korzysta, ale ciężarówka (czyli kable i transformator) musi je wozić, więc niepotrzebnie się grzeje. Kompensacja równoległa polega na postawieniu przy budowie lokalnego składziku palet (kondensatora), żeby puste palety nie musiały kursować aż z elektrowni.',
  text: [
    'Twierdzenie Tellegena łączy oba prawa Kirchhoffa w jedną elegancką zasadę księgowości energetycznej: w całym obwodzie w każdej chwili suma wszystkich mocy chwilowych wynosi zero (przy konwencji odbiornikowej na każdej gałęzi). Tyle, ile jedne elementy oddają, dokładnie tyle samo inne pobierają lub magazynują. W stanie sinusoidalnym ustalonym osobno bilansują się moce czynne P oraz osobno moce bierne Q.',
    'Większość urządzeń w przemyśle i w domu (silniki, transformatory, zasilacze) ma charakter indukcyjny – oprócz pożytecznej pracy (moc czynna P w watach) potrzebują też energii do budowania pola magnetycznego (dodatnia moc bierna Q > 0 w warach). Ta dodatkowa moc krąży tam i z powrotem między źródłem a odbiornikiem, zwiększając całkowity prąd w przewodach.',
    'Jak odciążyć linię zasilającą? Podłączasz równolegle do odbiornika kondensator. Kondensator ma ujemną moc bierną (Q_C = −ωC|U|² < 0), więc staje się lokalnym magazynem energii i znosi dodatnią moc bierną cewki. Kiedy dobierzesz C tak, aby Q_C = −Q_{odb}, wypadkowa moc bierna widziana ze źródła spada do zera (cos φ = 1). Prąd w samym silniku nadal jest taki sam, ale prąd płynący kablem od źródła wyraźnie spada!',
    'Warto też odróżnić kompensację równoległą od szeregowej oraz sprawność od maksymalnej mocy. Przy kompensacji szeregowej zmieniasz prąd samego odbiornika i zwiększasz oddawaną mu moc czynną. Natomiast sprawność η = R_{obc}/(R_g + R_{obc}) rośnie wraz ze wzrostem oporu odbiornika: gdy dobierasz odbiornik na maksymalną moc (R_{obc} = R_g), sprawność wynosi dokładnie 50% (połowa energii grzeje sam generator).',
  ],
  formula: String.raw`\sum_k \underline U_k\,\underline I_k^*=0,\qquad Q_C=-\omega C|U|^2,\qquad \eta=\frac{R_{obc}}{R_g+R_{obc}}`,
  formulaNotes: [
    '∑ U_k I_k^* = 0 – bilans mocy zespolonej (twierdzenie Tellegena): sumy wszystkich mocy czynnych P oraz wszystkich mocy biernych Q w obwodzie są równe zero.',
    'Q_C = −ωC|U|² [var] – moc bierna równoległego kondensatora przy napięciu skutecznym |U| i pulsacji ω; minus oznacza oddawanie mocy biernej o charakterze pojemnościowym.',
    'η – sprawność energetyczna zasilania przy dopasowanym lub dowolnym obciążeniu rezystancyjnym R_{obc}.',
  ],
  tip: 'Po kompensacji równoległej napięcie na zaciskach źródła idealnego się nie zmienia, więc sam odbiornik dostaje dokładnie tę samą moc czynną P i ten sam prąd co wcześniej. Zmniejsza się wyłącznie prąd w przewodzie zasilającym od strony źródła!',
  problem:
    'Przy napięciu skutecznym 100 V i pulsacji ω = 1000 rad/s silnik pobiera 300 W mocy czynnej oraz 400 var mocy biernej indukcyjnej. Dobierz równoległy kondensator do pełnej kompensacji (cos φ = 1) i porównaj prąd pobierany ze źródła przed i po dołączeniu kondensatora.',
  steps: [
    'Przed kompensacją moc pozorna odbiornika wynosi |S| = √(P² + Q²) = √(300² + 400²) = 500 VA. Stąd prąd pobierany ze źródła to I = |S| / |U| = 500 VA / 100 V = 5 A.',
    'Aby skasować +400 var mocy biernej, potrzebujemy kondensatora o mocy Q_C = −400 var. Ze wzoru −ωC|U|² = −400 wyliczamy C = 400 / (1000 · 100²) = 400 / 10 000 000 = 0,00004 F = 40 µF.',
    'Po dołączeniu kondensatora wypadkowe Q = 400 − 400 = 0 var, więc ze źródła pobierana jest tylko moc czynna 300 W przy cos φ = 1.',
    'Prąd w kablu od źródła spada więc do I′ = 300 W / 100 V = 3 A (choć w samym silniku dalej płynie 5 A – brakujące 4 A prądu biernego krążą już tylko lokalnie między silnikiem a kondensatorem).',
  ],
};

export const acAndMethodsChapters: Chapter[] = [
  {
    id: 'kurs-ac',
    title: 'Sinusoidy, wskazy i moc',
    intro: 'W prądzie przemiennym wszystko drga kilkadziesiąt razy na sekundę. Zobaczysz, jak sprytna sztuczka ze wskazami (liczbami zespolonymi) zamienia falujące sinusy na zwykłą geometrię i dodawanie strzałek.',
    topics: [
      {
        id: 'wskazy',
        title: 'Jak zamienić sinusoidę na wskaz RMS',
        metaphor:
          'Wyobraź sobie wskazówkę zegara, która kręci się ze stałą prędkością w ciemnym pokoju, a na jej końcu świeci mała żarówka. Jeśli rzucisz cień tej żarówki na pionową ścianę, cień będzie płynnie wędrował w górę i w dół – dokładnie tak rysuje się sinusoida. Zamiast śledzić cały falujący cień, łatwiej zatrzymać klatkę w chwili startu i zapisać jedną nieruchomą strzałkę: jej długość i kąt.',
        text: [
          'W gniazdku w domu masz prąd przemienny (AC): napięcie nie jest stałe jak w baterii, tylko faluje w rytm funkcji sinus – 50 razy na sekundę rośnie, spada do zera, zmienia kierunek na przeciwny i wraca. Kiedy podasz taką sinusoidę na układ złożony z R, L i C, po krótkiej chwili rozruchu każdy prąd i każde napięcie w układzie też stają się sinusoidami o tej samej częstotliwości f (i pulsacji ω = 2πf), różniącymi się jedynie wysokością (amplitudą) i przesunięciem w czasie (fazą).',
          'Do wygodnego liczenia używamy wartości skutecznej (RMS). Co to znaczy po ludzku? Gdy mówimy, że w gniazdku jest 230 V, mamy na myśli właśnie wartość skuteczną – czyli takie stałe napięcie DC, które grzałoby czajnik z dokładnie tą samą mocą co nasze falujące napięcie AC. Szczyt (amplituda) w gniazdku jest większy aż √2 raza i sięga około 325 V. Jeśli więc w zadaniu masz u(t) = A sin(ωt + φ), to wskaz skuteczny ma długość A/√2 i kąt φ.',
          'Żeby zapisać długość i kąt jedną liczbą, stosujemy liczby zespolone z jednostką urojoną j (gdzie j² = −1 – w elektrotechnice używamy litery j, żeby nie myliła się z prądem i). Oś pozioma na wykresie wskazowym to część rzeczywista (Re), a pionowa to część urojona (Im). Pomnożenie dowolnego wskazu przez j oznacza po prostu obrót strzałki o +90° (w lewo, przeciwnie do wskazówek zegara). Dlatego kosinus przepisujemy na sinus przesunięty o +90°: cos(x) = sin(x + 90°), czyli w bazie sinusowej pojawia się j.',
          'Dlaczego wskazy są tak genialne? Bo zamiast dodawać do siebie dwie przesunięte sinusoidy za pomocą długich wzorów trygonometrycznych, dodajesz po prostu współrzędne strzałek: części rzeczywiste osobno i części urojone osobno (czyli rysujesz jedną strzałkę na końcu drugiej). Na samym końcu odczytujesz długość wynikowej strzałki √(a² + b²) oraz jej kąt i błyskawicznie wracasz do funkcji czasu.',
        ],
        formula: String.raw`\underline U=\frac{A}{\sqrt2}(\cos\varphi+j\sin\varphi)=\frac{A}{\sqrt2}e^{j\varphi},\qquad u(t)=\sqrt2\,|\underline U|\sin(\omega t+\arg\underline U)`,
        formulaNotes: [
          'A [V] – amplituda szczytowa sinusoidy; A/√2 to wartość skuteczna RMS (długość wskazu).',
          'ω = 2πf [rad/s] – pulsacja, czyli prędkość kątowa kręcącej się wskazówki (dla sieci f = 50 Hz jest to około 314 rad/s).',
          'φ [rad lub °] – faza początkowa, czyli kąt strzałki w chwili startu t = 0.',
          'e^{jφ} = cos φ + j sin φ – zapis wykładniczy wskazujący kąt obrotu o φ.',
        ],
        tip: 'Nigdy nie dodawaj samych wartości skutecznych wprost! Napięcie 3 V oraz j4 V nie daje 7 V, tylko tworzą boki trójkąta prostokątnego o przekątnej √(3² + 4²) = 5 V. Zawsze też zamień najpierw wszystkie kosinusy na sinusy (dodając +90° do fazy), zanim zaczniesz dodawać wskazy.',
        problem:
          'W jednym oczku spadki napięć na dwóch elementach opisano wskazami skutecznymi 3 V oraz j4 V przy pulsacji ω = 100 rad/s. Jak wygląda napięcie zasilające jako funkcja czasu u(t)?',
        steps: [
          'Dodajemy oba wskazy jak wektory – część rzeczywistą (poziomą) i urojoną (pionową): U = 3 + j4 V.',
          'Obliczamy długość (moduł) wypadkowego wskazu z twierdzenia Pitagorasa: |U| = √(3² + 4²) = √25 = 5 V (wartość skuteczna RMS).',
          'Wyznaczamy kąt fazy: φ = arctan(4 / 3) ≈ 53,13° (w pierwszej ćwiartce, bo obie współrzędne są dodatnie).',
          'Przeliczamy wartość skuteczną z powrotem na amplitudę szczytową (mnożymy przez √2) i wpisujemy do sinusa: u(t) = 5√2 · sin(100t + 53,13°) V.',
        ],
      },
      {
        id: 'impedancja',
        title: 'Od pochodnej do impedancji R, L i C',
        metaphor:
          'Impedancja to „opór w wersji AC”, który oprócz hamowania prądu potrafi też przesunąć go w czasie. Rezystor jest posłuszny (prąd i napięcie idą krok w krok). Cewka zachowuje się jak ciężkie koło zamachowe – im szybciej próbujesz kręcić prądem tam i z powrotem, tym mocniej stawia opór (dlatego jej impedancja rośnie z częstotliwością). Kondensator jest jak rozciągliwa gumowa membrana w rurze – prąd stały zatrzymuje zupełnie, ale szybkie drgania bez problemu przenosi na drugą stronę.',
        text: [
          'W poprzednim rozdziale cewka miała pochodną di/dt, a kondensator całkę lub du/dt. Gdy jednak prąd i napięcie są sinusoidami, dzieje się mały matematyczny cud: pochodna sinusa to kosinus, czyli po prostu ten sam sinus obrócony o +90° i pomnożony przez prędkość kręcenia ω! W języku wskazów oznacza to zwykłe pomnożenie liczby zespolonej przez jω. Całkowanie to operacja odwrotna, więc odpowiada dzieleniu przez jω.',
          'Dzięki temu dla prądu sinusoidalnego zarówno cewka, jak i kondensator zaczynają spełniać zwykłe prawo Ohma w wersji zespolonej: U = Z · I. Liczbę zespoloną Z = R + jX nazywamy impedancją i mierzymy w omach [Ω]. Część rzeczywista R to zwykła rezystancja (grzeje), a część urojona X to reaktancja (nie grzeje, tylko magazynuje energię i przesuwa fazę).',
          'Dla opornika Z_R = R (brak przesunięcia fazy). Dla cewki Z_L = jωL – tutaj X > 0, prąd spóźnia się za napięciem o 90° (napięcie wyprzedza prąd, bo najpierw trzeba „pchnąć” koło zamachowe, żeby prąd ruszył). Dla kondensatora Z_C = 1/(jωC) = −j/(ωC) – tutaj X < 0, prąd wyprzedza napięcie o 90° (najpierw musi napłynąć ładunek, żeby urosło napięcie na okładkach). Odwrotność impedancji to admitancja Y = 1/Z = G + jB w simensach [S], gdzie B to susceptancja.',
          'Jak liczyć z tymi ułamkami? Dokładnie tak samo jak w obwodach DC (szeregowo dodajesz Z, równolegle dodajesz Y albo stosujesz iloczyn przez sumę i dzielniki), tylko na liczbach zespolonych! Gdy dzielisz przez liczbę zespoloną a + jb, pomnóż licznik i mianownik przez jej sprzężenie a − jb, żeby na dole zostało czyste, rzeczywiste a² + b².',
        ],
        formula: String.raw`Z_R=R,\quad Z_L=j\omega L,\quad Z_C=\frac{1}{j\omega C}=\frac{-j}{\omega C},\quad Y=\frac{1}{R+jX}=\frac{R-jX}{R^2+X^2}`,
        formulaNotes: [
          'Z = R + jX [Ω] – impedancja zespolona: R (rezystancja) odpowiada za straty ciepła, X (reaktancja) za przesunięcie fazy.',
          'Z_L = jωL [Ω] – impedancja cewki rośnie wraz z pulsacją ω; na schemacie ma dodatni znak (+j).',
          'Z_C = 1/(jωC) = −j/(ωC) [Ω] – impedancja kondensatora maleje wraz ze wzrostem ω; pamiętaj, że 1/j = −j!',
          'Y = G + jB [S] – admitancja zespolona (odwrotność impedancji), szczególnie wygodna przy połączeniach równoległych.',
        ],
        tip: 'Nie zaokrąglaj wyników do modułu i kąta w połowie zadania! Najpierw policz całą sieć na wygodnej postaci algebraicznej (a + jb), a dopiero z samego końcowego wyniku policz długość i kąt.',
        problem:
          'Kondensator C = 1 F włączono szeregowo z równoległą parą złożoną z opornika R = 2 Ω i cewki L = 2 H. Źródło ma wskaz E = 4 V oraz pulsację ω = 1 rad/s. Wyznacz wskaz napięcia na kondensatorze Z_C (w kierunku spadku) oraz wskaz prądu w oporniku R.',
        steps: [
          'Najpierw zamieniamy wszystkie elementy na impedancje dla ω = 1 rad/s: Z_C = 1/(j · 1 · 1) = −j Ω, Z_L = j · 1 · 2 = j2 Ω, a R = 2 Ω.',
          'Liczymy impedancję równoległej pary R ∥ Z_L ze wzoru iloczyn przez sumę: Z_p = (2 · j2) / (2 + j2) = j4 / (2 + j2). Dzielimy licznik i mianownik przez 2: j2 / (1 + j). Mnożymy górę i dół przez sprzężenie (1 − j): j2(1 − j) / (1² + 1²) = (2 + j2) / 2 = 1 + j Ω.',
          'Dodajemy szeregowy kondensator: Z_{całk} = Z_C + Z_p = −j + (1 + j) = 1 Ω! Składowe urojone zniosły się do zera (rezonans!).',
          'Cały prąd źródła wynosi I = E / Z_{całk} = 4 V / 1 Ω = 4 A. Na kondensatorze odkłada się U_C = I · Z_C = 4 · (−j) = −j4 V.',
          'Na parze równoległej odkłada się U_p = I · Z_p = 4 · (1 + j) = 4 + j4 V. Stąd w samym oporniku 2 Ω płynie prąd I_R = U_p / 2 = 2 + j2 A. Kontrola KVL: −j4 + (4 + j4) = 4 V.',
        ],
      },
      {
        id: 'moc',
        title: 'Moc zespolona i dopasowanie odbiornika',
        metaphor:
          'Wyobraź sobie duży kufel piwa. Samo piwo w środku to moc czynna P (w watach) – to ono gasi pragnienie, czyli wykonuje prawdziwą pracę: świeci żarówką, grzeje wodę albo kręci wałem silnika. Piana na górze to moc bierna Q (w warach) – jest potrzebna do powstania kufla (pola magnetycznego w cewce), ale sama niczego nie napoi. Wysokość całego kufla z pianą to moc pozorna |S| (w woltoamperach), a współczynnik mocy cos φ mówi, jaką część kufla stanowi samo piwo.',
        text: [
          'W obwodzie prądu stałego sprawa była prosta: moc to zwykłe P = U · I. Przy sinusoidach prąd i napięcie mogą być jednak przesunięte w fazie o kąt φ, więc w jednej ćwierci okresu energia płynie do odbiornika, a w następnej częściowo wraca do źródła. Żeby nie rozbijać wszystkiego na trzy osobne wzory, elektrotechnicy łączą oba zjawiska w jedną liczbę zespoloną: moc pozorną (zespoloną) S = U · I* = P + jQ.',
          'Dlaczego we wzorze pojawia się gwiazdka przy prądzie (I*, czyli sprzężenie zespolone oznaczające zmianę znaku przy j)? Dzięki temu kąt wyniku wynosi dokładnie φ = arg U − arg I. Jeśli kąt wyjdzie dodatni (napięcie wyprzedza prąd, jak na cewce), to część urojona Q jest dodatnia (moc bierna indukcyjna). Jeśli prąd wyprzedza napięcie (kondensator), to Q wychodzi ujemne (moc bierna pojemnościowa). Część rzeczywista P = |U||I| cos φ to zawsze średnia moc czynna zamieniana na ciepło lub pracę mechaniczną.',
          'Drugie kluczowe pytanie egzaminacyjne brzmi: jaki odbiornik Z_{obc} podłączyć do źródła o napięciu Thévenina E_Th i impedancji wewnętrznej Z_g = R_g + jX_g (przy R_g > 0), aby wyciągnąć ze źródła absolutnie największą możliwą moc czynną? Najpierw trzeba „skasować” część urojoną źródła, czyli dobrać przeciwną reaktancję (−jX_g) – bo wtedy napięcie i prąd wracają do jednej fazy. Następnie dobieramy taką samą rezystancję (R_{obc} = R_g).',
          'Razem daje to elegancki warunek dopasowania: Z_{obc} = Z_g* (impedancja sprzężona z impedancją źródła!). Wtedy całe jX znika, prąd płynie I = E_Th / (2R_g), a maksymalna moc czynna, jaką da się wycisnąć ze źródła (tzw. moc dysponowana), wynosi P_{max} = |E_Th|² / (4R_g).',
        ],
        formula: String.raw`S=\underline U\,\underline I^*=P+jQ,\qquad Z_{obc}=Z_g^*,\qquad P_{max}=\frac{|E_{Th}|^2}{4R_g}`,
        formulaNotes: [
          'S = P + jQ [VA] – moc zespolona; jej długość |S| = √(P² + Q²) to moc pozorna [VA], a P/|S| = cos φ to współczynnik mocy.',
          'P [W] – moc czynna (prawdziwa praca i ciepło); Q [var] – moc bierna (energia krążąca między źródłem a polem L lub C).',
          'Z_{obc} = Z_g* – dopasowanie sprzężone: ta sama część rzeczywista R_g i przeciwny znak części urojonej X_g.',
          'P_{max} = |E_Th|² / (4R_g) [W] – maksymalna moc czynna możliwa do odebrania z danego generatora E_Th, Z_g.',
        ],
        tip: 'Gdy w pytaniu pytają o admitancję dopasowanego odbiornika Y_{obc}, pamiętaj o dwóch krokach: najpierw sprzęgasz impedancję źródła Z_{obc} = Z_g*, a potem dopiero ją odwracasz (Y_{obc} = 1 / Z_{obc}). Również zauważ, że jeśli w źródle jest −j4 Ω (pojemnościowe), to dopasowany odbiornik ma +j4 Ω (indukcyjny)!',
        problem:
          'Źródło zastępcze ma wskaz skuteczny E_Th = 12 V RMS oraz impedancję wewnętrzną Z_g = 3 − j4 Ω. Podaj impedancję i admitancję idealnie dopasowanego odbiornika oraz maksymalną moc czynną, jaką ten odbiornik odbierze.',
        steps: [
          'Szukamy sprzężenia impedancji źródła (zmieniamy znak przy j): Z_{obc} = Z_g* = 3 + j4 Ω. Ponieważ znak przy j jest dodatni, dopasowany odbiornik ma charakter indukcyjny.',
          'Przeliczamy Z_{obc} na admitancję, mnożąc górę i dół przez sprzężenie (3 − j4): Y_{obc} = 1 / (3 + j4) = (3 − j4) / (3² + 4²) = (3 − j4) / 25 = 0,12 − j0,16 S.',
          'Gdy podłączymy 3 + j4 Ω do źródła 3 − j4 Ω, części urojone znoszą się dokładnie do zera: Z_{całk} = (3 − j4) + (3 + j4) = 6 Ω.',
          'W obwodzie płynie prąd I = 12 V / 6 Ω = 2 A RMS. Na oporze odbiornika (3 Ω) wydziela się maksymalna moc czynna P_{max} = I² · R_{obc} = 2² · 3 = 12 W (ze wzoru: 12² / (4 · 3) = 144 / 12 = 12 W).',
        ],
      },
      powerBalance,
    ],
  },
  {
    id: 'kurs-metody',
    title: 'Równania węzłów i oczek',
    intro: 'Gdy sieć przypomina gęstą pajęczynę i nie da się jej złożyć ze zwykłych połączeń szeregowych i równoległych, wkraczają dwie uniwersalne metody. Zobaczysz, jak w kilku pewnych ruchach ułożyć z nich prosty układ równań.',
    topics: [
      {
        id: 'mnw',
        title: 'MNW: jedno napięcie na węzeł',
        metaphor:
          'Wyobraź sobie tworzenie mapy wysokościowej pagórków. Najpierw wybierasz jeden punkt jako poziom morza (0 metrów – w obwodzie to nasza masa 0 V). Potem zamiast opisywać każde zbocze z osobna, podajesz tylko wysokość każdego szczytu (potencjał węzła). Znając wysokości wszystkich szczytów, różnicę między dowolnymi dwoma punktami i spływającą między nimi wodę policzysz w sekundę.',
        text: [
          'Metoda napięć węzłowych (MNW), zwana też metodą potencjałów węzłowych, szuka potencjałów na węzłach zamiast prądów w każdej gałęzi z osobna. Najpierw wybierasz dowolny węzeł (najlepiej ten, do którego zbiega się najwięcej przewodów lub dolna szyna zasilania) i ogłaszasz go masą o potencjale 0 V.',
          'Dla każdego pozostałego węzła o nieznanym potencjale (nazwijmy go V_A) zapisujesz I prawo Kirchhoffa w bardzo schematyczny sposób: sumujesz prądy wypływające z A wszystkimi gałęziami i przyrównujesz do sumy prądów wstrzykiwanych do A przez źródła prądowe. Skoro prąd przez zwykły opornik R między węzłem A i sąsiednim węzłem k płynie w stronę niższego potencjału, zapisujesz go jako (V_A − V_k) / R (albo w AC jako (V_A − V_k) · Y_{Ak}).',
          'A co zrobić, jeśli do obwodu wpięte jest idealne źródło napięciowe E? Mamy dwie proste sytuacje. Jeśli jeden koniec źródła dotyka masy 0 V, to wiesz od razu bez żadnych równań, że na drugim końcu potencjał wynosi dokładnie V_A = +E (albo −E, zależnie od tego, gdzie jest plus).',
          'Jeśli natomiast idealne źródło napięciowe siedzi między dwoma NIEZNANYMI węzłami A i B, nie znamy prądu płynącego przez samo źródło. Wtedy oba węzły otaczamy wyobrażoną bańką zwaną superwęzłem: zapisujemy jedno równanie bilansu KCL dla wszystkich przewodów wychodzących na zewnątrz całej bańki, a jako drugie równanie dopisujemy sztywną różnicę potencjałów narzuconą przez źródło, czyli V_A − V_B = E.',
        ],
        formula: String.raw`\sum_{k} (V_A-V_k)Y_{Ak}= I_{\rm wstrzykiwany}`,
        formulaNotes: [
          'V_A [V] – szukany potencjał węzła A względem przyjętego węzła odniesienia (masy 0 V).',
          '(V_A − V_k) · Y_{Ak} [A] – prąd wypływający z węzła A w stronę sąsiada k przez gałąź o konduktancji 1/R (w DC) lub admitancji Y (w AC).',
          'I_{wstrzykiwany} [A] – suma prądów ze źródeł prądowych, których strzałka celuje bezpośrednio DO węzła A (jeśli strzałka wychodzi z A, wpisujesz ją z minusem).',
        ],
        tip: 'Wybór masy (0 V) w innym miejscu zmienia wartości wszystkich potencjałów o tę samą stałą (jak zmiana poziomu odniesienia wysokości), ale różnice między nimi – czyli napięcia na elementach i prądy – nigdy się nie zmieniają!',
        problem:
          'Węzeł A połączono z masą (0 V) przez opornik 6 Ω oraz z węzłem o znanym potencjale +12 V przez opornik 3 Ω. Dodatkowo idealne źródło prądowe wstrzykuje bezpośrednio do węzła A prąd 1 A. Wyznacz potencjał V_A.',
        steps: [
          'Ustawiamy przy węźle A dwa odpływy przez opory: w dół do masy płynie (V_A − 0) / 6, a w lewo do węzła +12 V płynie (V_A − 12) / 3.',
          'Do węzła A źródło prądowe wstrzykuje +1 A, więc zapisujemy bilans (odpływy = dopływy): V_A / 6 + (V_A − 12) / 3 = 1.',
          'Żeby pozbyć się ułamków, mnożymy całe równanie obustronnie przez 6: V_A + 2(V_A − 12) = 6, czyli 3V_A − 24 = 6.',
          'Stąd 3V_A = 30, czyli V_A = 10 V. Sprawdźmy sens fizyczny: do węzła 10 V z wyższego węzła +12 V dopływa (12 − 10)/3 = 2/3 A, źródło dodaje 1 A, a razem przez dolny opór 6 Ω spływa do masy 10/6 = 5/3 A. Idealnie: 2/3 + 1 = 5/3 A!',
        ],
      },
      {
        id: 'mpo',
        title: 'MPO: prąd wspólnej gałęzi',
        metaphor:
          'Wyobraź sobie dwa sąsiednie podwórka oddzielone wspólnym płotem. Na lewym podwórku dzieci biegają w kółko zgodnie z ruchem wskazówek zegara, a na prawym też zgodnie z ruchem wskazówek zegara. Kiedy oba dzieciaki biegną obok siebie wzdłuż wspólnego płotu w środku, biegną w przeciwnych kierunkach! Dlatego prąd w środkowej gałęzi zawsze jest różnicą prądów obu oczek.',
        text: [
          'Metoda prądów oczkowych (MPO) jest idealna do płaskich schematów z wieloma źródłami napięciowymi. W każdym osobnym „okienku” schematu rysujemy wyobrażoną pętlę prądu oczkowego (najwygodniej wszystkie przyjąć zgodnie z ruchem wskazówek zegara – wtedy równania układają się niemal mechanicznie i trudno pomylić znaki).',
          'Jeśli jakaś gałąź leży na zewnętrznej krawędzi schematu i należy tylko do jednego oczka, płynie przez nią po prostu prąd tego oczka. Jeśli natomiast opornik lub cewka stoją na granicy między dwoma oczkami, przechodzą przez nie dwa prądy oczkowe naraz – i przy jednakowym kierunku krążenia zawsze płyną przez tę wspólną gałąź naprzeciw siebie. W równaniu lewego oczka spadek na wspólnym elemencie wynosi Z_w(I₁ − I₂), a w prawym Z_w(I₂ − I₁).',
          'Dzięki przyjęciu jednego kierunku krążenia (zawsze w prawo, czyli jak wskazówki zegara) równanie dla każdego oczka piszesz z automatu: (suma wszystkich oporów wokół oczka) · (własny prąd) MINUS (opór wspólny) · (prąd sąsiada) = suma sił elektromotorycznych popychających prąd w kierunku obiegu (czyli przechodzisz przez źródło od minusa do plusa, zgodnie ze strzałką źródła napięcia).',
          'A co, gdy w oczku stoi idealne źródło prądowe albo cewka i kondensator? Gdy źródło prądowe leży na zewnętrznym brzegu, daje gotowy prąd tego oczka (I_k = ±J), a gdy siedzi na granicy między dwoma oczkami, wymusza różnicę ich prądów i tworzy superoczko. Natomiast cewki i kondensatory przy prądzie sinusoidalnym zamieniasz na impedancje z jednostką j i liczysz dokładnie według tego samego schematu – pełny przykład „od zera” zobaczysz w kolejnej lekcji.',
        ],
        formula: String.raw`(Z_1+Z_w)I_1-Z_w I_2=E_1`,
        formulaNotes: [
          'Z₁ + Z_w [Ω] – tzw. impedancja własna oczka, czyli suma wszystkich oporów/impedancji leżących na obwodzie pierwszego oczka.',
          '−Z_w [Ω] – impedancja wspólna (wzajemna); ma znak minus wtedy, gdy oba sąsiednie prądy oczkowe krążą w tę samą stronę (np. zgodnie z ruchem zegara).',
          'E₁ [V] – suma źródeł napięcia w pierwszym oczku, które w wybranym kierunku obiegu popychają prąd (od minusa do plusa).',
        ],
        tip: 'Gdy wszystkie prądy oczkowe rysujesz zgodnie z ruchem zegara, macierz oporów jest zawsze symetryczna i ma dodatnie liczby na głównej przekątnej oraz minusy (lub zera) poza przekątną. Jeśli wyszedł Ci gdzieś plus poza przekątną przy zgodnych obiegach – zatrzymaj się i sprawdź znak!',
        problem:
          'Dwa sąsiednie oczka dzielą wspólny opornik R_w = 2 Ω. Lewe oczko ma dodatkowo opornik 4 Ω oraz źródło 8 V popychające prąd w górę zgodnie z ruchem zegara. Prawe oczko ma dodatkowo opornik 2 Ω (bez własnych źródeł). Oblicz prąd płynący wspólnym opornikiem R_w w dół.',
        steps: [
          'W lewym oczku całkowity opór po obwodzie to 4 Ω + 2 Ω = 6 Ω, a wspólny z prawym to 2 Ω. Równanie lewego oczka: 6I₁ − 2I₂ = 8.',
          'W prawym oczku całkowity opór po obwodzie to 2 Ω + 2 Ω = 4 Ω, brak źródeł daje 0 po prawej stronie: −2I₁ + 4I₂ = 0.',
          'Z drugiego równania wyznaczamy od razu 4I₂ = 2I₁, czyli I₁ = 2I₂. Podstawiamy to do pierwszego równania: 6(2I₂) − 2I₂ = 8, czyli 10I₂ = 8, skąd I₂ = 0,8 A oraz I₁ = 1,6 A.',
          'Przez środkowy opornik R_w prąd I₁ płynie w dół, a I₂ w górę. Zatem prąd wypadkowy w dół wynosi I₁ − I₂ = 1,6 A − 0,8 A = 0,8 A. Sprawdzenie lewego oczka: 4 · 1,6 + 2 · 0,8 = 6,4 + 1,6 = 8 V!',
        ],
      },
      {
        id: 'oczka-ze-zrodlem',
        title: 'MPO w AC: skąd to j, cewki i superoczko',
        metaphor:
          'Skąd w ogóle w zadaniach z cewką i kondensatorem biorą się liczby zespolone z „j”? W obwodzie AC wszystkie prądy i napięcia to falujące sinusoidy – jedna fala może mieć szczyt teraz, a druga ćwierć okresu wcześniej (o 90°). Zwykła liczba na osi nie potrafi zapisać jednocześnie wysokości fali i jej przesunięcia w czasie, więc zamiast jednej liczby używamy strzałki na płaszczyźnie (x, y). Całe to straszne „j” to nie żadna czarna magia, tylko pionowa oś wykresu – znak mówiący „obróć strzałkę o 90° w lewo”.',
        text: [
          'Kiedy na schemacie widzisz e(t) = √2·sin(10t) albo i₁(t) = 3√2·sin(10t + π/2), nie liczysz równań różniczkowych na sinusach, tylko robisz prostą zamianę na wskazy RMS. Dzielisz amplitudę przed sinusem przez √2 (bo w AC liczymy wartości skuteczne) i patrzysz na kąt po „10t”: brak kąta (0°) to strzałka poziomo w prawo (zwykła liczba, np. E = 1 V, I₂ = 4 A), a kąt +π/2 (+90°) obraca strzałkę pionowo w górę, więc dopisujesz „j” (I₁ = j3 A).',
          'A dlaczego cewka L i kondensator C też dostają „j”? Cewka reaguje na zmianę prądu (u_L = L · di/dt). Pochodna sinusa to kosinus, czyli ten sam sinus przesunięty o +90° i przemnożony przez prędkość kręcenia ω = 10 rad/s. Dlatego cewka staje się zwykłym „opornikiem zespolonym” Z_L = jωL (z plusem!). Kondensator działa odwrotnie (całkuje prąd), więc opóźnia o −90° i ma Z_C = 1/(jωC) = −j/(ωC). Pamiętaj: 1/j zawsze daje −j, a j · j = j² = −1 (dwa obroty o 90° to obrót o 180°, czyli minus).',
          'Gdy już wszystkie cewki i kondensatory są liczbami typu j6 Ω czy −j0,5 Ω, układasz MPO dokładnie tak samo jak w prądzie stałym! Idealne źródło prądowe na zewnętrznym brzegu oczka daje Ci od razu prąd tego oczka (np. I_{II} = −I₁, jeśli strzałka źródła idzie pod prąd naszego obiegu zegarowego).',
          'Co jednak, gdy źródło prądowe stoi w środku, między dwoma oczkami (jak i₂ między oczkami III i IV)? Wtedy nie znasz napięcia na tym źródle, więc NIE wolno pisać zwykłego równania KVL przez gałąź ze źródłem. Zamiast tego robisz dwa proste ruchy: (1) odczytujesz różnicę prądów obu oczek przy tym źródle (np. I_{III} − I_{IV} = I₂) oraz (2) łączysz oba sąsiednie oczka w jedno duże superoczko, obchodząc je dookoła zewnętrznym płotem i omijając środkowe źródło prądowe.',
        ],
        formula: String.raw`A\sqrt{2}\sin(\omega t+\varphi)\mapsto A(\cos\varphi+j\sin\varphi),\quad Z_L=j\omega L,\quad Z_C=\frac{-j}{\omega C},\quad j^2=-1`,
        formulaNotes: [
          'A [A lub V] – wartość skuteczna RMS (amplituda podzielona przez √2); faza φ = 0° leży poziomo (Re), a φ = +90° pionowo w górę (+j).',
          'Z_L = jωL [Ω] – cewka zamieniona na impedancję; ma +j, bo napięcie na cewce wyprzedza prąd o 90°.',
          'Z_C = 1/(jωC) = −j/(ωC) [Ω] – kondensator zamieniony na impedancję; ma −j, bo 1/j = −j (napięcie spóźnia się za prądem o 90°).',
          'j² = −1 – najważniejsza zasada rachunków: zawsze gdy w mnożeniu wyjdzie j · j (np. j6 · j3), zamieniasz j² na −1 (czyli j6 · j3 = −18!).',
        ],
        tip: 'Nie próbuj wyobrażać sobie „prądu urojonego” jako czegoś nierealnego. Część rzeczywista i część z „j” to tylko dwie współrzędne (pozioma i pionowa) jednej kręcącej się wskazówki. Na samym końcu i tak robisz Pitagorasa √(Re² + Im²), żeby dostać prawdziwy rozmiar prądu, oraz arctan(Im/Re), żeby odczytać kąt przesunięcia w czasie.',
        problem:
          'Dwa oczka obchodzisz zgodnie z ruchem zegara. W lewym oczku na zewnętrznej krawędzi stoi źródło prądowe wymuszające I₁ = 2 A w górę (zgodnie z obiegiem). Wspólna gałąź to cewka Z_L = j2 Ω. Prawe oczko ma dodatkowo R = 4 Ω i kondensator Z_C = −j2 Ω (bez własnych źródeł). Oblicz wskaz prądu I₂ oraz napięcie na cewce z plusem u góry.',
        steps: [
          'Ponieważ I₁ leży na brzegu z idealnym źródłem prądowym, nie piszemy dla lewego oczka równania KVL: od razu mamy I₁ = 2 A.',
          'W prawym oczku sumujemy wszystkie impedancje po jego obwodzie: R + Z_C + Z_L = 4 − j2 + j2 = 4 Ω (cewka i kondensator zniosły się w tym szczególnym przykładzie).',
          'Zapisujemy równanie prawego oczka: 4I₂ − Z_L · I₁ = 0, czyli 4I₂ − j2 · 2 = 0. Przenosimy: 4I₂ = j4, więc I₂ = j A.',
          'Prąd przez wspólną cewkę w dół wynosi I_L = I₁ − I₂ = 2 − j A. Mnożymy przez Z_L = j2 Ω: U_L = j2 · (2 − j) = j4 − 2j² = 2 + j4 V (pamiętając, że j² = −1, więc −2j² = +2!).',
        ],
      },
      {
        id: 'superpozycja',
        title: 'Superpozycja wymuszeń',
        metaphor:
          'Wyobraź sobie pokój, w którym stoją dwa niezależne głośniki: jeden gra linię basu, drugi melodię. Jeśli system akustyczny nie zniekształca dźwięku (jest liniowy), możesz najpierw posłuchać samego basu, potem samej melodii, a na końcu dodać oba wrażenia do siebie – dostaniesz dokładnie tę samą falę dźwiękową, co przy obu grających naraz. Ale uwaga: nie wolno dodawać w ten sposób mocy grzania albo prądu na elementach nieliniowych!',
        text: [
          'Zasada superpozycji działa w każdym układzie liniowym i mówi rzecz niezwykle ułatwiającą życie: jeśli w obwodzie pracuje kilka niezależnych źródeł, możesz policzyć prądy i napięcia od KAŻDEGO źródła z osobna (wyłączając na ten czas wszystkie pozostałe źródła niezależne), a na koniec po prostu dodać uzyskane wyniki do siebie.',
          'Jak wyłączyć pozostałe źródła niezależne? Dokładnie tak samo jak przy twierdzeniu Thévenina: wyzerowanie źródła napięciowego (E = 0 V) oznacza zastąpienie go zwykłym przewodem (zwarciem), a wyzerowanie źródła prądowego (J = 0 A) oznacza wycięcie jego gałęzi (rozwarciem). Natomiast ewentualne źródła sterowane muszą zostać włączone w każdym kroku, bo należą do wewnętrznych zależności układu.',
          'Bardzo ważna uwaga o znakach: przed obliczeniami przyjmij jedną ustaloną strzałkę dla szukanego prądu lub napięcia i trzymaj się jej we wszystkich krokach! Jeśli w pierwszym kroku wyszło +3 A zgodnie ze strzałką, a w drugim prąd popłynął pod prąd (−1 A), to suma wynosi 3 + (−1) = 2 A.',
          'Superpozycja jest też niezastąpiona wtedy, gdy w jednym obwodzie mieszają się różne częstotliwości (na przykład bateria DC i sygnał 50 Hz naraz). Ponieważ jedna liczba zespolona może opisywać tylko jedną częstotliwość, nie da się ich policzyć jedną impedancją! Zamiast tego liczysz układ osobno dla DC (ω = 0, gdzie cewka to zwarcie, a kondensator to rozwarcie), osobno dla AC przy ω = 2π·50 i na koniec dodajesz do siebie gotowe przebiegi w czasie.',
        ],
        formula: String.raw`i(t)=\sum_k i_k(t),\qquad p_R(t)=R\left(\sum_k i_k(t)\right)^2`,
        formulaNotes: [
          'i_k(t) [A] – składowy prąd wywołany działaniem wyłącznie k-tego źródła niezależnego (gdy reszta niezależnych źródeł jest wyzerowana).',
          'p_R(t) = R · i²(t) [W] – moc chwilowa zależy od kwadratu całkowitego prądu, więc NIE spełnia zasady superpozycji! Najpierw dodaj prądy, a dopiero potem podnieś sumę do kwadratu.',
        ],
        tip: 'Klasyczna pułapka egzaminacyjna: policzono moce P₁ i P₂ od dwóch źródeł osobno i próbowano je dodać (P₁ + P₂). To niemal zawsze błąd! Ponieważ (a + b)² ≠ a² + b², najpierw dodajesz prądy i₁ + i₂ (lub napięcia u₁ + u₂), a moc liczysz dopiero z całkowitego wyniku. (Wyjątek: średnia moc z różnych częstotliwości w jednym okresie faktycznie się sumuje).',
        problem:
          'W obwodzie liniowym dwa niezależne źródła stałe działające osobno wywołują w oporniku 5 Ω prądy I₁ = 3 A oraz I₂ = −1 A (mierzone względem tej samej strzałki). Jaka moc wydziela się na oporniku i ile ciepła powstanie w ciągu 1 sekundy, gdy oba źródła działają razem?',
        steps: [
          'Dodajemy prądy cząstkowe z zachowaniem ich znaków: I = I₁ + I₂ = 3 A + (−1 A) = 2 A.',
          'Dopiero teraz z całkowitego prądu obliczamy moc na oporniku 5 Ω: P = R · I² = 5 Ω · (2 A)² = 5 · 4 = 20 W.',
          'W ciągu 1 sekundy wydzieli się więc W = 20 W · 1 s = 20 J ciepła. Zauważ, jak wielki byłby błąd przy bezmyślnym dodaniu osobnych mocy: 5·3² + 5·(−1)² = 45 + 5 = 50 W zamiast prawdziwych 20 W!',
        ],
      },
    ],
  },
];
