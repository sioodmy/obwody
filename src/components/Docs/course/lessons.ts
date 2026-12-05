import { advancedChapters, battery, bridge, powerBalance } from './advancedLessons';

export interface Topic {
  id: string;
  title: string;
  text: string[];
  formula: string;
  problem: string;
  steps: string[];
}

export interface Chapter {
  id: CourseId;
  title: string;
  intro: string;
  topics: Topic[];
}

export const courseIds = ['kurs-podstawy', 'kurs-sieci', 'kurs-ac', 'kurs-metody', 'kurs-komutacja', 'kurs-widmo', 'kurs-czworniki', 'kurs-linie', 'kurs-rozproszenie'] as const;
export type CourseId = typeof courseIds[number];

export const chapters: Chapter[] = [
  {
    id: 'kurs-podstawy', title: 'Jak czytać schemat', intro: 'Zacznij od dwóch punktów na przewodzie. Nauczysz się odczytywać napięcie, wybierać zwrot prądu i sprawdzać, dokąd trafia energia.',
    topics: [
      {
        id: 'ladunek', title: 'Ładunek, potencjał i strzałki',
        text: ['Ładunki występują w dwóch znakach. Jednoimienne odpychają się, różnoimienne przyciągają, a suma ładunków w układzie izolowanym jest stała. Prąd mówi, ile ładunku przechodzi przez przekrój przewodu w sekundę. Jego umowny zwrot odpowiada ruchowi dodatnich ładunków. Elektrony w metalu dryfują w przeciwną stronę. Pole pod wykresem prądu daje przeniesiony ładunek.',
          'Jeden amper oznacza transport jednego kulomba na sekundę. Potencjał to energia potencjalna przypadająca na jednostkę ładunku względem wybranego zera. Woltomierz mierzy różnicę potencjałów. Dla U_AB czerwony przewód przyłóż do A, czarny do B. Strzałka napięcia od B do A wskazuje przyjęty plus. Ujemny odczyt oznacza, że potencjał B jest wyższy.',
          'Dla pojedynczego ładunku punktowego Q w próżni i zera w nieskończoności potencjał w odległości r wynosi kQ/r. Ładunek próbny q ma tam energię qV. Gdy przemieszcza się z A do B, pole wykonuje pracę q(V_A − V_B).',
          'W konwencji odbiornikowej prąd wpływa do zacisku oznaczonego plusem. Iloczyn p = ui jest wtedy mocą pobieraną. Ujemna moc oznacza oddawanie energii. W konwencji źródłowej prąd wypływa z plusa i ui opisuje moc oddawaną.'],
        formula: String.raw`i=\frac{dq}{dt},\quad U_{AB}=V_A-V_B,\quad 1\,\mathrm V=1\,\mathrm{J/C}`,
        problem: 'A ma potencjał 2 V, B ma 5 V. Przez 4 s prąd 0,5 A wpływa do A i wypływa z B. Ile energii pobiera dwójnik?',
        steps: ['Napięcie liczone od przyjętego minusa do plusa wynosi 2 − 5 = −3 V.', 'W ciągu 4 s przepływa 2 C. Moc pobierana wynosi −3 · 0,5 = −1,5 W.', 'Energia pobrana wynosi −6 J. Dwójnik dostarczył do otoczenia 6 J.'],
      },
      {
        id: 'topologia', title: 'Węzły, gałęzie i dwa bilanse Kirchhoffa',
        text: ['Prześledź palcem idealny przewód aż do elementu. Wszystkie punkty tego przewodu tworzą jeden węzeł i mają ten sam potencjał. Gałąź łączy dwa węzły. W szeregu elementów bez rozgałęzienia wszędzie płynie ten sam prąd. Oczko to pętla płaskiego schematu, która nie otacza innej pętli.',
          'W węźle ładunek się bilansuje. Zapisz sumę prądów wpływających po lewej, a wypływających po prawej (I prawo Kirchhoffa, KCL). Obchodząc zamkniętą drogę, wracasz do początkowego potencjału. Wzrosty i spadki napięć muszą się znieść (II prawo, KVL).',
          'Na zwarciu napięcie wynosi zero, a prąd ustala reszta obwodu. Przy rozwarciu prąd wynosi zero, ale pomiędzy zaciskami może występować napięcie. Dla rezystora prawo Ohma wiąże oba pomiary. Konduktancja G = 1/R wyrażona w simensach [S] mówi, ile amperów popłynie przy 1 V.'],
        formula: String.raw`\sum i_{\rm in}=\sum i_{\rm out},\qquad \sum_{\rm pętla}\Delta V=0,\qquad u_R=Ri_R`,
        problem: 'Źródło 9 V zasila rezystor 3 Ω, za którym są dwie gałęzie równoległe. Na każdej z nich jest 6 V. Jedna pobiera 0,25 A. Ile płynie drugą?',
        steps: ['Na szeregowym rezystorze zostaje 9 − 6 = 3 V.', 'Przed rozgałęzieniem płynie 3 V / 3 Ω = 1 A.', 'W drugiej gałęzi płynie 1 − 0,25 = 0,75 A.'],
      },
      {
        id: 'modele', title: 'Co ukrywa symbol elementu',
        text: ['Rezystor rozprasza energię w postaci ciepła. Kondensator gromadzi ją w polu elektrycznym, cewka w magnetycznym. Wszystkie trzy elementy są pasywne. Źródło może dostarczać energię, np. kosztem reakcji chemicznej w baterii.',
          'SLS oznacza układ skupiony, liniowy i stacjonarny. W modelu skupionym droga sygnału jest krótka w porównaniu z długością fali. Pomijamy czas propagacji w przewodach (przybliżenie quasi-stacjonarne). Długi kabel wymaga modelu rozłożonego, w którym napięcie zależy również od miejsca.',
          'Liniowość pozwala skalować i dodawać odpowiedzi na wymuszenia przy zerowych warunkach początkowych. Dioda o zakrzywionej charakterystyce prądowo-napięciowej jest nieliniowa. Stacjonarność oznacza stałe właściwości w czasie. Rezystor o stałym R pozostaje stacjonarny także wtedy, gdy podasz na niego sinusoidę.',
          'Dwójnik ma dwa zaciski. Trójnik ma trzy (np. tranzystor). W czwórniku wyróżniamy dwie pary zacisków, czyli wrota wejściowe i wyjściowe. W każdej parze prąd wpływający jednym zaciskiem wypływa drugim. Wielowrotnik uogólnia ten opis na więcej par.'],
        formula: String.raw`p_R=Ri^2,\qquad W_C=\tfrac12 Cu^2,\qquad W_L=\tfrac12 Li^2`,
        problem: 'Rezystor 10 Ω przez 2 s przewodzi 0,2 A. Kondensator 20 mF ma napięcie 2 V. Gdzie i ile energii znajdziesz?',
        steps: ['Na rezystorze wydziela się 10 · 0,2² = 0,4 W, czyli w tym czasie 0,8 J ciepła.', 'W polu kondensatora jest 0,020 · 2² / 2 = 0,040 J. Tę energię można odzyskać przy rozładowaniu.'],
      },
    ],
  },
  {
    id: 'kurs-sieci', title: 'Sieci rezystorów i źródła', intro: 'Zastąp fragment obwodu prostszym modelem tak, aby pomiar na jego zaciskach dał ten sam wynik.',
    topics: [
      {
        id: 'dzielniki', title: 'Szereg, połączenie równoległe i dzielniki',
        text: ['W szeregu przez oba rezystory płynie I = U/(R₁ + R₂). Pomnóż ten prąd przez dolny opór R₂, aby dostać napięcie wyjścia. Po dołączeniu odbiornika do wyjścia dolne ramię zastępujesz przez R₂ ∥ R_obc.',
          'Gałęzie równoległe muszą łączyć tę samą parę węzłów. Mają wspólne napięcie, więc większy prąd płynie przez mniejszy opór. Wypadkowa konduktancja jest sumą konduktancji. W dzielniku prądu z dwoma rezystorami w liczniku pojawia się opór drugiej gałęzi.'],
        formula: String.raw`R_1\parallel R_2=\frac{R_1R_2}{R_1+R_2},\quad U_2=U\frac{R_2}{R_1+R_2},\quad I_1=I\frac{R_2}{R_1+R_2}`,
        problem: 'Źródło 12 V zasila dzielnik 2 kΩ + 4 kΩ. Ile pokaże woltomierz na dolnym oporze 4 kΩ przed dołączeniem obciążenia 4 kΩ i po nim?',
        steps: ['Bez obciążenia przez oba opory płynie 12/6 = 2 mA. Na dole jest 8 V.', 'Dołączenie 4 kΩ zmienia dolne ramię na 4 ∥ 4 = 2 kΩ. Teraz napięcie dzieli się po połowie, do 6 V.', 'Prąd 3 mA rozpływa się na dwie równe części po 1,5 mA.'],
      },
      {
        id: 'gwiazda', title: 'Trójkąt, gwiazda i nieskończona drabinka',
        text: ['Gdy trzy rezystory tworzą trójkąt między A, B i C, można zastąpić je trzema ramionami do wspólnego środka. Opór ramienia przy A to iloczyn dwóch boków dotykających A podzielony przez sumę wszystkich boków. Obróć litery cyklicznie dla B i C. W odwrotną stronę dla boku AB dzielisz sumę iloczynów par ramion przez ramię naprzeciw boku, czyli C.',
          'W drabince nieskończonej zakryj pierwsze ogniwo. Jeśli pozostała sieć wygląda tak samo jak cała, wpisz w jej miejsce nieznany opór X. Odczytaj połączenie od zacisków. Rezystor szeregowy przed pierwszym rozgałęzieniem i rezystor poprzeczny przy samym wejściu prowadzą do różnych równań.'],
        formula: String.raw`R_A=\frac{R_{AB}R_{CA}}{R_{AB}+R_{BC}+R_{CA}},\quad R_{AB}=R_A+R_B+\frac{R_A R_B}{R_C}`,
        problem: 'W drabince każde ogniwo zaczyna się od 2 Ω w szeregu, po nim odchodzi do dolnej szyny 12 Ω. Ile wynosi opór między wejściem i dolną szyną?',
        steps: ['Po pierwszych 2 Ω prąd może płynąć przez 12 Ω lub przez całą pozostałą drabinkę X. Stąd X = 2 + 12X/(12 + X).', 'Po wymnożeniu X² − 2X − 24 = 0, czyli (X − 6)(X + 4) = 0. Pasywna sieć ma dodatni opór, więc X = 6 Ω.', 'Kontrola po przesunięciu zacisków za pierwszy rezystor: widzisz 12 ∥ 6 = 4 Ω. Dodaj początkowe 2 Ω, a odzyskasz 6 Ω.'],
      },
      {
        id: 'zrodla', title: 'Źródła rzeczywiste, sterowane i zastępcze',
        text: ['Idealne źródło napięciowe narzuca napięcie i ma zerową impedancję wewnętrzną. Idealne prądowe narzuca prąd i ma zerową admitancję wewnętrzną. Na wykresie U w funkcji I pierwsze daje prostą poziomą, drugie pionową. W szeregu sumujesz napięcia źródeł ze znakami, równolegle sumujesz prądy. Dwa różne idealne napięcia wymuszone na tych samych zaciskach są sprzeczne. Analogiczny konflikt występuje dla różnych prądów w jednej gałęzi szeregowej.',
          'W połączeniu mieszanym idealne źródło prądowe w szeregu z napięciowym nadal narzuca prąd gałęzi. Przy połączeniu równoległym napięcie na zaciskach narzuca źródło napięciowe. Wewnętrzny podział mocy może się zmienić mimo tej samej charakterystyki zewnętrznej.',
          'Źródło rzeczywiste opisuje prosta U = E − IRg, gdzie I wypływa do odbiornika. Model Thévenina ma napięcie rozwarcia E i szeregowy Rg. Model Nortona ma prąd zwarcia J = E/Rg i ten sam Rg równolegle. Strzałka J wewnątrz modelu biegnie ku dodatniemu zaciskowi E.',
          'Aby znaleźć Rg, wyzeruj niezależne źródła: napięciowe zastąp zwarciem, prądowe rozwarciem. Źródła sterowane pozostaw czynne i przyłóż źródło próbne do zacisków. Rg = U_pr/I_pr dla prądu wpływającego do badanej sieci. Cztery typy sterowania to U = kUₓ, I = kIₓ, U = rIₓ oraz I = gUₓ. Źródło sterowane napięciowo o g = 2 mS przy napięciu sterującym 3 V wymusza 6 mA. Współczynniki r i g mają jednostki Ω i S. W AC tę samą zamianę wykonujesz na wskazach i impedancjach.'],
        formula: String.raw`E_{Th}=U_{\rm roz},\quad J_N=I_{\rm zw},\quad E_{Th}=J_N R_g`,
        problem: 'Dwie równoległe gałęzie mają źródła 12 V z 6 Ω oraz 6 V z 3 Ω, plusami ku górnej szynie. Do szyn dołączono obciążenie 2 Ω. Ile wynosi napięcie?',
        steps: ['Zamień każdą gałąź na Nortona. Oba źródła wstrzykują po 2 A w górną szynę.', 'Opór wewnętrzny 6 ∥ 3 = 2 Ω. Po dołączeniu obciążenia wypadkowy opór wynosi 2 ∥ 2 = 1 Ω.', 'Napięcie na szynach to 4 A · 1 Ω = 4 V. Przez obciążenie płyną 2 A.'],
      },
      bridge, battery,
    ],
  },
  {
    id: 'kurs-ac', title: 'Sinusoidy, wskazy i moc', intro: 'Od przebiegu czasowego przejdziesz do jednej liczby zespolonej. Jej długość i kąt pozwolą odtworzyć wynik w czasie.',
    topics: [
      {
        id: 'wskazy', title: 'Jak zamienić sinusoidę na wskaz RMS',
        text: ['Po wygaśnięciu składowej przejściowej stabilny układ liniowy i stacjonarny odpowiada na sinusoidę sinusoidą o tej samej częstotliwości. Zmienia amplitudę i fazę. Dla DC odpowiedź ustalona jest stała. Dla sumy sinusoid stosuj tę regułę oddzielnie do każdej.',
          'W zapisie zespolonym j² = −1. Czynnik exp(jφ) oznacza obrót o kąt φ. Wartość skuteczna prądu daje takie samo średnie grzanie rezystora jak równy jej prąd stały. Przyjmijmy bazę sinusową. Dla u(t) = A sin(ωt + φ) wskaz ma długość skuteczną A/√2 i kąt φ. Pulsacja ω = 2πf, gdzie f mierzy się w Hz. Kosinus przepisz jako sinus z fazą większą o 90°. Przed dodawaniem zapisuj wskazy we wspólnej bazie.',
          'Na wykresie wskazowym oś pozioma to część rzeczywista, pionowa to urojona. Wskaz a + jb ma długość √(a² + b²) i kąt wyznaczony z obu współrzędnych. Aby dodać wskazy, przenieś początek drugiego na koniec pierwszego. Wypadkowa łączy początek pierwszego z końcem drugiego.'],
        formula: String.raw`\underline U=\frac{A}{\sqrt2}(\cos\varphi+j\sin\varphi),\qquad u(t)=\sqrt2\,|\underline U|\sin(\omega t+\arg\underline U)`,
        problem: 'W jednym oczku spadki mają wskazy skuteczne 3 V oraz j4 V przy ω = 100 rad/s. Odtwórz napięcie źródła jako funkcję czasu.',
        steps: ['Dodaj współrzędne: U = 3 + j4 V. Długość wynosi 5 V, kąt arctan(4/3) ≈ 53,13°.', 'Wróć do amplitudy szczytowej: u(t) = 5√2 sin(100t + 53,13°) V. Suma samych długości dałaby błędne 7 V RMS.'],
      },
      {
        id: 'impedancja', title: 'Od pochodnej do impedancji R, L i C',
        text: ['Pochodna sinusoidy obraca wskaz o +90° i mnoży długość przez ω. W zapisie zespolonym wystarczy pomnożyć przez jω. Całkowanie składowej sinusoidalnej odpowiada dzieleniu przez jω. Z u_L = L di/dt oraz i_C = C du/dt dostajesz trzy impedancje poniżej.',
          'Z = U/I = R + jX ma jednostkę Ω. X to reaktancja. Dla cewki X jest dodatnie i napięcie wyprzedza prąd. W kondensatorze X jest ujemne i prąd wyprzedza napięcie. W rezystorze są w fazie. Admitancja Y = 1/Z = G + jB ma jednostkę S, a B nazywamy susceptancją.',
          'Aby podzielić przez a + jb, pomnóż licznik i mianownik przez a − jb. Na dole zostanie rzeczywiste a² + b². Szeregowo dodawaj impedancje, równolegle admitancje. Dzielniki działają tak samo jak przy DC, lecz działania wykonujesz na liczbach zespolonych. Dopiero na końcu policz moduł lub kąt.'],
        formula: String.raw`Z_R=R,\quad Z_L=j\omega L,\quad Z_C=\frac{1}{j\omega C},\quad Y=\frac{R-jX}{R^2+X^2}`,
        problem: 'Kondensator 1 F jest w szeregu z równoległą parą R = 2 Ω i L = 2 H. Wskaz źródła E = 4 V, ω = 1 rad/s. Wyznacz napięcie kondensatora w kierunku spadku i prąd rezystora.',
        steps: ['Z_C = −j Ω, Z_L = 2j Ω. Para ma Z_p = (2 · 2j)/(2 + 2j) = 1 + j Ω.', 'Cały obwód ma Z = −j + 1 + j = 1 Ω. Płynie I = 4 A. Na kondensatorze U_C = I Z_C = −4j V.', 'Na parze równoległej U_p = I Z_p = 4 + 4j V. W samym rezystorze I_R = U_p/2 = 2 + 2j A.', 'Kontrola KVL: −4j + (4 + 4j) = 4 V.'],
      },
      {
        id: 'moc', title: 'Moc zespolona i dopasowanie odbiornika',
        text: ['Dla wskazów skutecznych i konwencji odbiornikowej moc zespolona S = UI* ma część rzeczywistą P (moc czynna w W) oraz urojoną Q (moc bierna w var). Gwiazdka oznacza sprzężenie prądu. Moduł |S| to moc pozorna w VA, a P/|S| to współczynnik mocy dla sinusoid.',
          'Aby odebrać największą moc czynną od źródła o impedancji Rg + jXg, skasuj reaktancję i dobierz rezystancję obciążenia równą Rg > 0. Wynik dotyczy swobodnego doboru zespolonego obciążenia. Dla sinusoid P = |U||I| cos φ oraz Q = |U||I| sin φ, gdzie φ = arg U − arg I. Przy pytaniu o admitancję musisz jeszcze odwrócić otrzymane Z.'],
        formula: String.raw`S=\underline U\,\underline I^*=P+jQ,\quad Z_{obc}=Z_g^*,\quad P_{max}=\frac{|E_{Th}|^2}{4R_g}`,
        problem: 'Źródło ma E_Th = 12 V RMS oraz Zg = 3 − j4 Ω. Podaj admitancję dopasowanego odbiornika i odbieraną moc.',
        steps: ['Z_obc = 3 + j4 Ω. Dodatnia reaktancja oznacza charakter indukcyjny.', 'Y_obc = (3 − j4)/25 = 0,12 − j0,16 S.', 'Łączna impedancja to 6 Ω. Prąd 2 A wydziela w odbiorniku 2² · 3 = 12 W.'],
      },
      powerBalance,
    ],
  },
  {
    id: 'kurs-metody', title: 'Równania węzłów i oczek', intro: 'Ten sam obwód możesz opisać potencjałami albo prądami oczkowymi. W obu metodach zacznij od zaznaczenia zwrotów na schemacie.',
    topics: [
      {
        id: 'mnw', title: 'MNW: jedno napięcie na węzeł',
        text: ['W metodzie napięć (potencjałów) węzłowych wybierz dowolny węzeł odniesienia i przypisz mu 0 V. Inne węzły mogą mieć potencjał ujemny. Dla każdej gałęzi od badanego węzła A do B zapisz prąd (V_A − V_B)/R, a potem zastosuj KCL.',
          'Jeśli źródło napięciowe łączy A z masą, od razu znasz V_A = ±E. Jeśli łączy dwa nieznane węzły, obejmij je wspólnym konturem (superwęzeł), zbilansuj prądy na zewnątrz konturu i dopisz różnicę potencjałów narzuconą przez źródło. Dla AC zastąp 1/R przez admitancję Y.'],
        formula: String.raw`\sum_k (V_A-V_k)Y_{Ak}= I_{\rm wstrzykiwany}`,
        problem: 'Węzeł A połączono z masą przez 6 Ω i z węzłem +12 V przez 3 Ω. Idealne źródło wstrzykuje do A dodatkowy 1 A. Znajdź V_A.',
        steps: ['Sumujesz prądy wypływające przez opory: V_A/6 + (V_A − 12)/3 = 1.', 'Pomnóż przez 6: 3V_A − 24 = 6. Otrzymujesz 10 V.', 'W stronę +12 V wychodzi −2/3 A. To rzeczywisty dopływ 2/3 A, więc do masy odpływa 1 + 2/3 A.'],
      },
      {
        id: 'mpo', title: 'MPO: prąd wspólnej gałęzi',
        text: ['Na płaskim schemacie wybierz dla każdego oczka strzałkę, np. zgodną z ruchem wskazówek zegara. W gałęzi należącej do jednego oczka płynie jego prąd oczkowy. Wspólny element dwa tak wybrane prądy przechodzą przeciwnie. Jego spadek w pierwszym oczku to Z_w(I₁ − I₂).',
          'W równaniu KVL współczynnik przy własnym prądzie to suma impedancji oczka. Przy prądzie sąsiada wpisz minus wspólną impedancję (dla obu obiegów zgodnych z ruchem zegara). Idealne źródło prądowe na brzegu ustala prąd oczkowy. Między oczkami ustala ich różnicę. Obejdź wtedy obie pętle razem, pomijając gałąź źródła, i dodaj równanie tej różnicy.'],
        formula: String.raw`(Z_1+Z_w)I_1-Z_w I_2=E_1`,
        problem: 'Dwa oczka mają wspólny opór 2 Ω. Lewe ma też 4 Ω i źródło dające wzrost 8 V w kierunku obiegu. Prawe ma dodatkowe 2 Ω. Oba obiegi są zgodne z ruchem zegara. Jaki prąd płynie wspólnym oporem w kierunku lewego obiegu?',
        steps: ['Lewe oczko daje 6I₁ − 2I₂ = 8. Prawe daje −2I₁ + 4I₂ = 0.', 'Z drugiego równania I₁ = 2I₂. Podstaw do pierwszego: 10I₂ = 8, więc I₂ = 0,8 A, I₁ = 1,6 A.', 'Prąd wspólnej gałęzi to I₁ − I₂ = 0,8 A. Kontrola napięć w lewym oczku: 4 · 1,6 + 2 · 0,8 = 8 V.'],
      },
      {
        id: 'oczka-ze-zrodlem', title: 'Źródło prądowe w oczku AC',
        text: ['Gdy na rysunku występują R, L i C, najpierw przepisz elementy na impedancje przy zadanej pulsacji. Źródło prądowe na zewnętrznym boku narzuca jeden z prądów oczkowych. W sąsiednim oczku możesz dzięki temu od razu napisać jedno równanie z jedną niewiadomą.',
          'Przy obliczaniu napięcia na wspólnej cewce zaznacz plus na zacisku, do którego wpływa wybrany prąd gałęzi. Zmiana kolejności odejmowania prądów albo odwrócenie zwrotu napięcia zmienia znak wyniku.'],
        formula: String.raw`(R+Z_C+Z_L)I_2-Z_L I_1=E_2,\qquad U_L=Z_L(I_1-I_2)`,
        problem: 'Dwa sąsiednie oczka obchodzisz zgodnie z ruchem zegara. Źródło na lewej krawędzi narzuca I₁ = 2 A. Wspólna gałąź to cewka o Z_L = j2 Ω. Prawe oczko ma ponadto R = 4 Ω i Z_C = −j2 Ω, bez własnego źródła napięcia. Oblicz I₂ i napięcie górnego zacisku cewki względem dolnego.',
        steps: ['W prawym obiegu idziesz przez cewkę do góry. Spadek to j2(I₂ − I₁), więc (4 − j2)I₂ + j2(I₂ − 2) = 0.', 'Po uproszczeniu 4I₂ = j4, czyli I₂ = j A.', 'Do górnego zacisku cewki wpływa prąd I₁ − I₂ = 2 − j A. Szukany spadek w dół wynosi j2(2 − j) = 2 + j4 V.'],
      },
      {
        id: 'superpozycja', title: 'Superpozycja wymuszeń',
        text: ['Dla układu liniowego policz odpowiedź od każdego niezależnego źródła osobno, zerując pozostałe niezależne źródła. Zachowaj jeden zwrot szukanego prądu we wszystkich obliczeniach. Źródła sterowane działają w każdym kroku.',
          'Dodawaj napięcia i prądy. Moc zależy od ich iloczynu, więc oblicz ją po złożeniu odpowiedzi. Przy różnych częstotliwościach przelicz każdą składową w jej własnej pulsacji i zsumuj przebiegi w czasie.'],
        formula: String.raw`i(t)=\sum_k i_k(t),\qquad p_R(t)=R\left(\sum_k i_k(t)\right)^2`,
        problem: 'Dwa źródła osobno wywołują w rezystorze 5 Ω prądy stałe 3 A i −1 A względem tej samej strzałki. Ile ciepła wydziela się w sekundę?',
        steps: ['Razem prąd wynosi 3 − 1 = 2 A.', 'Moc to 5 · 2² = 20 W. W sekundę wydzieli się 20 J. Dodanie osobnych mocy dałoby błędne 50 W.'],
      },
    ],
  },
  {
    id: 'kurs-komutacja', title: 'Przełączanie i transformata Laplace’a', intro: 'Rozdziel chwilę przed przełączeniem, chwilę po nim i dalszy przebieg. To trzy różne pytania o ten sam obwód.',
    topics: [
      {
        id: 'pamiec', title: 'Co pamiętają kondensator i cewka',
        text: ['Ładunek na dodatniej okładce idealnego kondensatora wynosi q = Cu. Prąd dopisuje ładunek na okładkach kondensatora. Przy stałym prądzie napięcie rośnie liniowo. Napięcie na cewce zmienia jej prąd analogicznie. Zmiana u_C wymaga pola pod wykresem i_C, a zmiana i_L wymaga pola pod wykresem u_L. Przy skończonych wymuszeniach w nieskończenie krótkim czasie to pole zanika.',
          'Najpierw narysuj układ dla 0⁻. Jeżeli długo działało zasilanie stałe i układ osiągnął równowagę, zastąp C rozwarciem, L zwarciem. Odczytaj u_C i i_L. Przerysuj położenie klucza dla 0⁺ i przenieś te dwie wartości z zachowaniem biegunowości. Prąd kondensatora i napięcie cewki mogą się zmienić skokowo.',
          'W obwodzie pierwszego rzędu ze stałym wymuszeniem odchylenie od wartości końcowej zanika jak exp(−t/τ). Dla kondensatora τ = R_widz C, dla cewki τ = L/R_widz. Opór widziany z zacisków elementu wyznacz po przełączeniu przy wyzerowanych źródłach niezależnych.'],
        formula: String.raw`u_C(t)=u_C(0)+\frac1C\int_0^t i_C(v)\,dv,\quad i_L(t)=i_L(0)+\frac1L\int_0^t u_L(v)\,dv`,
        problem: 'Źródło 12 V przez 2 kΩ zasila równoległe C = 1 mF i R₀ = 1 kΩ. Po długim czasie odłączasz tylko R₀. Wyznacz u_C(0⁺), i_C(0⁺) i u_C(t).',
        steps: ['Przed przełączeniem dzielnik daje 12 · 1/(2 + 1) = 4 V. Początkowe napięcie po przełączeniu również wynosi 4 V.', 'Prąd ładowania na początku to (12 − 4)/2000 = 4 mA. Na końcu u_C = 12 V.', 'Stała czasowa to 2000 · 0,001 = 2 s. Dla t ≥ 0 otrzymujesz u_C(t) = 12 − 8 exp(−t/2) V.'],
      },
      {
        id: 'od-pradu-do-napiecia', title: 'Jak narysować napięcie z zadanego prądu',
        text: ['W obwodzie szeregowym znasz prąd każdego elementu. Dla R przeskaluj wysokość wykresu prądu przez R. Dla L odczytaj nachylenie prądu i pomnóż przez L. Dla C dodaj do napięcia początkowego pole pod wykresem prądu podzielone przez C. Na końcu dodaj spadki zgodnie z KVL.',
          'Zacznij od prostego RC. Gdy i = 1 A, R = 1 Ω, C = 1 F i u_C(0) = 0, po prawej stronie chwili włączenia u_R = 1 V, u_C = t V dla czasu w sekundach. Całe napięcie rośnie od 1 V z nachyleniem 1 V/s. Dla RL kształt napięcia zależy natomiast od tego, jak szybko zmienia się prąd.'],
        formula: String.raw`u_{RL}(t)=Ri(t)+L\frac{di(t)}{dt},\quad u_{RC}(t)=Ri(t)+u_C(0)+\frac1C\int_0^t i(v)\,dv`,
        problem: 'Szeregowa gałąź 1 Ω i 1 H przewodzi prąd i(t) = exp(−2|t|) A, gdzie czas podano w sekundach. Narysuj spadek napięcia po obu stronach t = 0.',
        steps: ['Dla t < 0 prąd rośnie jak exp(2t). Pochodna wynosi 2 exp(2t), więc u = 3 exp(2t) V. Wykres dochodzi z lewej do +3 V.', 'Dla t > 0 prąd maleje jak exp(−2t). Pochodna wynosi −2 exp(−2t), więc u = −exp(−2t) V. Wykres zaczyna się od −1 V i zbliża do zera od dołu.', 'Prąd przy t = 0 jest ciągły. Skok napięcia o −4 V wynika ze skoku nachylenia prądu, więc nie wymaga impulsu napięciowego.'],
      },
      {
        id: 'operator', title: 'Modele operatorowe z energią początkową',
        text: ['Transformata jednostronna zamienia pochodną x na sX(s) − x(0⁻). Zawsze oznacz prąd wpływający do plusa napięcia. Dwa równania poniżej kodują zarówno impedancję operatorową, jak i źródło od energii początkowej.',
          'Cewka ma szeregowo sL i składnik napięciowy −L i₀ liczony jako spadek zgodnie z prądem. Po rozwiązaniu względem I otrzymasz równoległe źródło i₀/s zgodne ze strzałką prądu. Kondensator ma równoległą admitancję sC i źródło −C u₀ w konwencji prądu wpływającego do plusa. Szeregowo ma impedancję 1/(sC) i źródło u₀/s z plusem na początkowo dodatniej okładce.'],
        formula: String.raw`U_L=sL I_L-Li_0,\qquad I_C=sC U_C-Cu_0`,
        problem: 'Cewka 2 H z prądem początkowym 3 A rozładowuje się przez 4 Ω w zamkniętej pętli. Jaki jest prąd?',
        steps: ['Zapisz KVL w kierunku prądu początkowego: 4I + 2sI − 6 = 0.', 'I(s) = 3/(s + 2). Para transformat 1/(s + a) ↔ exp(−at) daje i(t) = 3 exp(−2t) A dla t ≥ 0.', 'Dla t = 0 wynik to 3 A, dla dużego t prąd zanika. Stała czasowa L/R = 0,5 s zgadza się z wykładnikiem.'],
      },
      {
        id: 'heaviside', title: 'Z wykresu do skoków, ramp i opóźnień',
        text: ['Czytaj wykres od lewej do prawej. W chwili a pionowy skok o b dodaje bH(t−a). Zmiana nachylenia o m dodaje m(t−a)H(t−a). H to skok jednostkowy. Patrz na zmianę nachylenia: przejście z +2 do −1 wymaga dodania rampy o nachyleniu −3.',
          'Przesunięcie całego kształtu w prawo o a sekund mnoży jego transformatę przez exp(−as). Skok daje mianownik s, rampa daje s². Na końcu sprawdź każdy przedział oraz wartość po ostatnim załamaniu.'],
        formula: String.raw`\mathcal L\{H(t-a)\}=\frac{e^{-as}}{s},\quad\mathcal L\{(t-a)H(t-a)\}=\frac{e^{-as}}{s^2}`,
        problem: 'Prąd jest zerowy przed 0, od 0 do 2 s rośnie od 0 do 4 A, do 3 s pozostaje stały, po czym spada do zera. Zapisz i(t) i I(s).',
        steps: ['Start od rampy +2. Po 2 s dodaj rampę −2, aby zatrzymać wzrost. Po 3 s odejmij skok 4 A.', 'i(t) = 2tH(t) − 2(t−2)H(t−2) − 4H(t−3). Po 3 s zostaje 2t − 2(t−2) − 4 = 0.', 'I(s) = 2/s² − 2 exp(−2s)/s² − 4 exp(−3s)/s.'],
      },
    ],
  },
  {
    id: 'kurs-widmo', title: 'Filtry, widmo i czwórniki', intro: 'Sprawdź, co układ robi z pojedynczą sinusoidą, a potem wykorzystaj tę odpowiedź do analizy całego sygnału okresowego.',
    topics: [
      {
        id: 'filtr', title: 'Transmitancja, pasmo i rząd filtra',
        text: ['Transmitancja zespolona H(jω) to stosunek wskazu odpowiedzi do wskazu pobudzenia przy danej pulsacji. Dla napięć moduł mówi, ile razy zmieni się amplituda, a argument o ile przesunie się faza. Zmieniając ω, otrzymasz charakterystykę amplitudową i fazową. Na płaszczyźnie zespolonej końce wskazów H(jω) tworzą charakterystykę amplitudowo-fazową.',
          'W filtrze RC dolnoprzepustowym rezystor jest w szeregu, a wyjście mierzymy na kondensatorze. Przy małej częstotliwości kondensator pobiera mały prąd, więc mały jest spadek na R. Przy dużej częstotliwości maleje |Z_C| i wyjście słabnie. Zamiana wyjścia na rezystor daje filtr górnoprzepustowy.',
          'W paśmie przepustowym ograniczamy dopuszczalne tłumienie, w zaporowym wymagamy jego minimalnej wartości. Pomiędzy nimi leży pasmo przejściowe. Rząd filtra wymiernego to liczba biegunów z krotnościami po skróceniu transmitancji. Dla dolnoprzepustowego filtra bez zer każdy biegun dodaje asymptotycznie 20 dB/dekadę spadku. Węższe przejście przy tych samych wymaganiach zwykle wymaga wyższego rzędu.',
          'Projekt często zaczyna się od znormalizowanego prototypu dolnoprzepustowego (typowo ωg = 1 rad/s). Skalowanie częstotliwości i impedancji daje wymagane wartości elementów. Transformacje częstotliwości pozwalają uzyskać także filtry górnoprzepustowe, pasmowoprzepustowe i pasmowozaporowe.'],
        formula: String.raw`H(j\omega)=\frac{Z_C}{R+Z_C}=\frac{1}{1+j\omega RC},\quad f_g=\frac{1}{2\pi RC}`,
        problem: 'Chcesz uzyskać |H| = 1/√2 przy ω = 500 rad/s. Masz C = 2 µF. Dobierz R i podaj fazę.',
        steps: ['|H| = 1/√(1 + (ωRC)²). Warunek 1/√2 daje ωRC = 1.', 'R = 1/(500 · 0,000002) = 1000 Ω.', 'H = 1/(1 + j) = 0,5 − 0,5j. Faza wynosi −45°, a wzmocnienie około −3,01 dB.'],
      },
      {
        id: 'dobor-rc', title: 'Dobór obciążenia z modułu transmitancji',
        text: ['W filtrze RC odbiornik dołączony równolegle do kondensatora pobiera część prądu. Przy stałym napięciu wejścia U₁ i zadanej pulsacji można dobrać opór odbiornika tak, żeby uzyskać żądane napięcie wyjścia. Oznacz szeregowy rezystor przez R₁, a równoległy odbiornik przez R₂.',
          'Z prawa Kirchhoffa (U₁ − U₂)/R₁ = U₂(1/R₂ + jωC). Po podzieleniu przez U₂ rzeczywista i urojona część odwrotności transmitancji tworzą przyprostokątne trójkąta. Ich długości pozwalają wyznaczyć moduł bez szukania fazy.'],
        formula: String.raw`H=\frac{1}{1+R_1/R_2+j\omega R_1 C},\qquad |H|^{-2}=(1+R_1/R_2)^2+(\omega R_1 C)^2`,
        problem: 'Przy R₁ = 1 kΩ, C = 1 µF i ω = 1000 rad/s dobierz R₂ tak, aby |U₂/U₁| = 1/√5.',
        steps: ['Iloczyn ωR₁C = 1. Warunek modułu daje (1 + R₁/R₂)² = 5 − 1 = 4.', 'Dla dodatnich rezystancji wybierz dodatni pierwiastek. Wtedy R₁/R₂ = 1, czyli R₂ = 1 kΩ.', 'Kontrola fazy: H = 1/(2 + j) = 0,4 − j0,2. Wyjście jest opóźnione o około 26,6°.'],
      },
      {
        id: 'fourier', title: 'Szereg Fouriera i widmo liniowe',
        text: ['Przebieg okresowy o okresie T można opisać składową stałą i sumą sinusoid o częstotliwościach n/T. Wykres czasowy pokazuje wartość w kolejnych chwilach. Widmo przypisuje częstotliwościom harmonicznych ich amplitudy i fazy. Składowa stała to średnia po okresie.',
          'Dla symetrycznego prostokąta ±1 z dodatnią połówką na początku okresu pojawiają się tylko nieparzyste sinusy. Ich amplitudy maleją jak 1/n. Aby ograniczyć pasmo, wybierasz najwyższą zachowaną harmoniczną. Odtworzony kształt zaokrągla zbocza i może przekraczać poziom prostokąta w pobliżu skoku.',
          'W liniowym filtrze pomnóż wskaz każdej harmonicznej przez H(jnω₁). Odpowiedź czasową zbuduj ponownie z otrzymanych amplitud i faz.'],
        formula: String.raw`x(t)=a_0+\sum_{n=1}^{\infty} A_n\sin(n\omega_1 t+\varphi_n),\qquad \omega_1=2\pi/T`,
        problem: 'Prostokąt symetryczny ma T = 10 ms. Idealny filtr przepuszcza częstotliwości do 550 Hz. Które linie widma pozostaną?',
        steps: ['f₁ = 1/0,010 = 100 Hz. W symetrycznym prostokącie bez składowej stałej linie leżą na 100, 300, 500, 700… Hz.', 'W paśmie pozostają trzy sinusoidy: harmoniczne nr 1, 3 i 5. Numer ostatniej harmonicznej jest większy niż liczba składników.'],
      },
      {
        id: 'wrota', title: 'Parametry czwórnika i współczynnik odbicia',
        text: ['Czwórnik liniowy bez niezależnych źródeł wewnętrznych możesz opisać zależnością między napięciami i prądami obu wrót. Parametry własne opisują sam czwórnik w zadanej częstotliwości. Mierzona impedancja wejściowa zwykle zależy również od obciążenia na wyjściu.',
          'W opisie admitancyjnym I₁ = y₁₁U₁ + y₁₂U₂ oraz I₂ = y₂₁U₁ + y₂₂U₂, przy prądach skierowanych do wrót. Aby zmierzyć y₂₁, zewrzyj wyjście (U₂ = 0) i podziel I₂ przez U₁. Przy równoległym połączeniu obu par wrót odpowiadające sobie napięcia są wspólne, a prądy się sumują. Dlatego dodajesz macierze Y.',
          'Na końcu linii porównujesz falę odbitą z padającą. Dla rzeczywistej dodatniej impedancji charakterystycznej Z₀ i pasywnego obciążenia moduł Γ jest od 0 do 1. Dopasowanie Z_L = Z₀ usuwa odbicie. Przy zwarciu Γ = −1 (odwrócenie napięcia), przy rozwarciu Γ = +1.'],
        formula: String.raw`\mathbf I=\mathbf Y\mathbf U,\qquad \Gamma=\frac{Z_L-Z_0}{Z_L+Z_0}`,
        problem: 'Linia 50 Ω kończy się oporem 150 Ω. Pada fala napięciowa 2 V. Jaka fala wraca i jakie napięcie powstaje na końcu?',
        steps: ['Γ = (150 − 50)/(150 + 50) = 0,5. Wraca fala o napięciu +1 V.', 'Napięcie na obciążeniu jest sumą fali padającej i odbitej, czyli 3 V. Udział mocy odbitej wynosi |Γ|² = 25%.'],
      },
    ],
  },
  ...advancedChapters,
];
