import type { Chapter } from '../lessons';

export const twoPortsAndLinesChapters: Chapter[] = [
  {
    id: 'kurs-czworniki',
    title: 'Czwórniki i ich łączenie',
    intro: 'Większość realnych urządzeń to czarne skrzynki z wejściem i wyjściem. Nauczysz się opisywać je wygodnymi macierzami, przekładać na proste schematy zastępcze i składać całe łańcuchy wzmacniaczy lub filtrów.',
    topics: [
      {
        id: 'macierze',
        title: 'Sześć postaci równań czwórnika',
        metaphor:
          'Masz cztery liczby opisujące czarną skrzynkę: dwa napięcia (U₁, U₂) i dwa prądy (I₁, I₂). Sześć różnych macierzy czwórnika to po prostu sześć różnych tabelek przeliczeniowych – jak sześć ustawień w kalkulatorze. Nie wybierasz jednej „najlepszej”, tylko tę, która na wejściu przyjmuje akurat te dwie wielkości, które znasz lub łatwiej Ci zmierzyć.',
        text: [
          'Na zewnątrz czwórnika (dwuwrotnika) mamy cztery wielkości: U₁ i I₁ na wejściu oraz U₂ i I₂ na wyjściu. W standardowej konwencji oba napięcia wskazują od dolnego do górnego zacisku, a oba prądy I₁ i I₂ wpływają do wnętrza górnymi zaciskami. Jeśli w środku nie ma niezależnych źródeł zasilania i układ jest liniowy, wystarczy znać dwie z tych czterech wielkości, żeby obliczyć dwie pozostałe – jest dokładnie sześć sposobów wybrania pary po lewej i po prawej stronie równania.',
          'Macierz impedancyjna Z z pary prądów (I₁, I₂) wylicza oba napięcia (U₁, U₂) – jej wszystkie cztery współczynniki mają jednostkę oma [Ω]. Macierz admitancyjna Y robi dokładnie na odwrót: z obu napięć wylicza oba prądy, a jej wyrazy mierzymy w simensach [S]. Jeśli dany układ pozwala na oba opisy, to Y = Z⁻¹.',
          'Macierz hybrydowa H miesza po jednej wielkości z każdej strony: z prądu wejścia I₁ i napięcia wyjścia U₂ wylicza napięcie wejścia U₁ i prąd wyjścia I₂ (dlatego często opisuje tranzystor!). W pierwszym równaniu h₁₁ ma jednostkę oma [Ω], a h₁₂ jest bezwymiarowe (napięcie przez napięcie); w drugim równaniu h₂₁ jest bezwymiarowe (prąd przez prąd), a h₂₂ ma jednostkę simensa [S]. Macierz odwrotna hybrydowa G zamienia tylko kolejność wejścia i wyjścia (G = H⁻¹).',
          'Szósta para to macierz łańcuchowa T (nazywana też macierzą ABCD) oraz jej odwrotność T⁻¹. Ona jest wyjątkowa, bo po jednej stronie równania stawia CAŁE wejście (U₁, I₁), a po drugiej CAŁE wyjście (U₂, −I₂). Skąd minus przy I₂? Ponieważ przy łączeniu klocków jeden za drugim prąd wychodzący z pierwszego pudełka staje się prądem wchodzącym do następnego – więc wygodniej patrzeć na prąd wypływający do odbiornika (−I₂).',
        ],
        formula: String.raw`\binom{U_1}{I_1}=\begin{bmatrix}A&B\\C&D\end{bmatrix}\binom{U_2}{-I_2},\qquad \binom{U_1}{I_2}=\begin{bmatrix}h_{11}&h_{12}\\h_{21}&h_{22}\end{bmatrix}\binom{I_1}{U_2}`,
        formulaNotes: [
          'A (bezwymiarowy) – odwrotność wzmocnienia napięciowego bez obciążenia (U₁/U₂ przy I₂ = 0).',
          'B [Ω] – impedancja przeniesienia przy zwartym wyjściu (U₁/(−I₂) przy U₂ = 0).',
          'C [S] – admitancja przeniesienia przy rozwartym wyjściu (I₁/U₂ przy I₂ = 0).',
          'D (bezwymiarowy) – odwrotność wzmocnienia prądowego na zwarciu (I₁/(−I₂) przy U₂ = 0).',
        ],
        tip: 'Nie dla każdego czwórnika istnieją wszystkie sześć macierzy! Na przykład sam szeregowy opornik nie ma macierzy Z (bo nie można wymusić osobno dwóch różnych prądów I₁ i I₂ w jednym kawałku drutu), a idealny przewód łączący wejście z wyjściem nie ma ani Z, ani Y – za to oba mają piękną, prostą macierz łańcuchową T!',
        problem:
          'Czwórnik składa się z samego opornika 20 Ω włączonego w górnej gałęzi między wejściem a wyjściem (dolne zaciski łączy ciągły drut). Zapisz jego macierz łańcuchową T (ABCD).',
        steps: [
          'Ponieważ nie ma żadnego odgałęzienia w dół, cały prąd wchodzący na górze (I₁) musi wypłynąć prawym górnym zaciskiem do obciążenia (−I₂). Zatem I₁ = 0 · U₂ + 1 · (−I₂), co daje C = 0 S oraz D = 1.',
          'Z II prawa Kirchhoffa napięcie na wejściu U₁ jest sumą napięcia na wyjściu U₂ oraz spadku na szeregowym oporniku 20 Ω wywołanego przez prąd (−I₂): U₁ = 1 · U₂ + 20 Ω · (−I₂).',
          'Odczytujemy oba współczynniki pierwszego wiersza: A = 1 oraz B = 20 Ω.',
          'Ostatecznie macierz łańcuchowa T = [[1, 20 Ω], [0 S, 1]]. Zauważ, jak prosty jest ten zapis, mimo że dla tego samego opornika macierz Z w ogóle nie istnieje!',
        ],
      },
      {
        id: 'pomiary-wrot',
        title: 'Rozwarcie, zwarcie i przeliczanie parametrów',
        metaphor:
          'Wyobraź sobie, że masz wycenić zawartość zamkniętej walizki tylko z dwóch testów na zewnątrz. W teście na rozwarciu zakręcasz wyjście (prąd wyjścia = 0) i patrzysz, jakie pojawia się napięcie. W teście na zwarciu zwierasz wyjście drutem (napięcie wyjścia = 0) i mierzysz, jaki prąd popłynie. Z tych czterech odczytów wypełniasz całą tabelkę macierzy jak krzyżówkę.',
        text: [
          'Każdą kolumnę macierzy Z albo Y dostajesz z osobnego prostego doświadczenia, w którym wyłączasz jedną z dwóch zmiennych po prawej stronie równania. Dla macierzy Z (gdzie U = Z · I) rozwierasz drugie wrota (I₂ = 0), podajesz znany prąd I₁ na pierwsze i mierzysz oba napięcia: z₁₁ = U₁/I₁ oraz z₂₁ = U₂/I₁ – gotowa pierwsza kolumna! Potem rozwierasz pierwsze wrota (I₁ = 0), podajesz I₂ na drugie i dostajesz z₁₂ oraz z₂₂. Zapamiętaj kolejność indeksów: pierwszy indeks mówi, GDZIE mierzysz odpowiedź, a drugi – GDZIE podałeś wymuszenie.',
          'Dla macierzy admitancyjnej Y (gdzie I = Y · U) zamiast rozwierać, ZWIERASZ przeciwne wrota (żeby ich napięcie wynosiło 0) i mierzysz prądy. Dla H pierwszą kolumnę mierzysz przy zwartym wyjściu (U₂ = 0), a drugą przy rozwartym wejściu (I₁ = 0). Dla macierzy T pierwszą kolumnę wyznaczasz na rozwartym wyjściu (A = U₁/U₂, C = I₁/U₂), a drugą na zwartym wyjściu (B = U₁/(−I₂), D = I₁/(−I₂)).',
          'Jeśli masz już jedną macierz (na przykład Z), to przejście do innej (na przykład H lub Y) jest czystą algebrą ze szkoły średniej: rozwiązujesz jedno z dwóch równań względem nowej zmiennej i podstawiasz do drugiego. Na przykład dla macierzy Y = Z⁻¹ odwracasz macierz 2×2 (o ile jej wyznacznik det(Z) ≠ 0). Dla H wyliczasz z drugiego równania Z prąd I₂ = (U₂ − z₂₁I₁)/z₂₂ i wstawiasz do pierwszego, dostając h₁₁ = det(Z)/z₂₂, h₁₂ = z₁₂/z₂₂, h₂₁ = −z₂₁/z₂₂ oraz h₂₂ = 1/z₂₂ (przy z₂₂ ≠ 0).',
          'Na koniec dwie piękne cechy ułatwiające życie na egzaminie. Czwórnik jest wzajemny (odwracalny – nie ma w środku wzmacniaczy ani źródeł sterowanych psujących równowagę), jeśli zamiana miejscami nadajnika i odbiornika daje tę samą odpowiedź wzajemną: wtedy z₁₂ = z₂₁, y₁₂ = y₂₁, h₁₂ = −h₂₁ oraz wyznacznik AD − BC = 1. Czwórnik jest ponadto symetryczny (taki sam z obu stron, jakbyś odwrócił go tyłem do przodu), gdy dodatkowo jego oba parametry własne są równe: z₁₁ = z₂₂, y₁₁ = y₂₂ lub A = D.',
        ],
        formula: String.raw`Y=Z^{-1}=\frac{1}{z_{11}z_{22}-z_{12}z_{21}}\begin{bmatrix}z_{22}&-z_{12}\\-z_{21}&z_{11}\end{bmatrix},\qquad \text{wzajemność: }z_{12}=z_{21}\iff AD-BC=1`,
        formulaNotes: [
          'z₁₁z₂₂ − z₁₂z₂₁ = det(Z) [Ω²] – wyznacznik macierzy Z; jeśli wynosi zero, macierzy Z nie da się odwrócić na Y.',
          'Indeksy parametru x_{ij}: i = numer portu, w którym mierzysz odpowiedź; j = numer portu, który pobudzasz.',
          'Wzajemność (z₁₂ = z₂₁ lub AD − BC = 1): układ zachowuje się tak samo w obie strony dla przekazywania sygnału między wejściem a wyjściem (brak źródeł sterowanych i elementów typu żyrator/izolator).',
          'Symetria (z₁₁ = z₂₂ lub A = D): wrota 1 i 2 są od zewnątrz nie do odróżnienia.',
        ],
        tip: 'Czwórnik może być wzajemny (AD − BC = 1), ale NIEsymetryczny (A ≠ D) – tak zachowuje się choćby zwykły dzielnik niesymetryczny złożony z oporu 10 Ω i 20 Ω! Aby sprawdzić oba warunki na kolokwium, najpierw sprawdź wzajemność (czy przekątna poboczna jest równa lub czy det(T) = 1), a osobno sprawdź równość z₁₁ = z₂₂ (albo A = D).',
        problem:
          'Pomiar czwórnika dał dwie kolumny macierzy Z: (3, 1) Ω oraz (1, 2) Ω (czyli z₁₁ = 3 Ω, z₂₁ = 1 Ω, z₁₂ = 1 Ω, z₂₂ = 2 Ω). Czy ten czwórnik jest wzajemny i czy jest symetryczny? Oblicz element y₂₁ jego macierzy admitancyjnej.',
        steps: [
          'Sprawdzamy wzajemność: z₁₂ = 1 Ω oraz z₂₁ = 1 Ω. Są sobie równe, więc czwórnik JEST wzajemny.',
          'Sprawdzamy symetrię: z₁₁ = 3 Ω, ale z₂₂ = 2 Ω. Skoro opór widziany od portu 1 jest inny niż od portu 2, czwórnik NIE JEST symetryczny.',
          'Żeby przejść do Y = Z⁻¹, liczymy wyznacznik macierzy Z: det(Z) = z₁₁z₂₂ − z₁₂z₂₁ = 3 · 2 − 1 · 1 = 5 Ω². Jest różny od zera, więc Y istnieje.',
          'Ze wzoru na macierz odwrotną w drugim wierszu i pierwszej kolumnie stoi −z₂₁ / det(Z) = −1 / 5 = −0,2 S. Zauważ ujemny znak – przy dodatnim napięciu U₁ na zwartym wyjściu prąd I₂ wypływa z czwórnika (przeciwnie do strzałki skierowanej do wnętrza).',
        ],
      },
      {
        id: 'struktury',
        title: 'Schematy T, Π, Γ i czwórniki osobliwe',
        metaphor:
          'W budownictwie niemal każdy most składa się z prostych belek i słupów. W teorii czwórników takimi podstawowymi klockami są litery T, Π i Γ – po ich kształcie od razu poznasz, która gałąź siedzi na górze, a która schodzi w dół do wspólnej szyny. A idealny transformator działa dokładnie jak przerzutka rowerowa: zmienia prędkość (napięcie) w jedną stronę, a siłę nacisku na pedały (prąd) w drugą – tak, by iloczyn mocy pozostał ten sam.',
        text: [
          'Każdy czwórnik wzajemny da się złożyć z trzech podstawowych elementów w kształcie litery T lub litery Π (pi). W układzie T mamy dwa ramiona górne (Z_a po lewej i Z_b po prawej) oraz jedną wspólną nogę poprzeczną Z_m schodzącą w dół. Gdy rozewrzesz wyjście (I₂ = 0), w prawym ramieniu Z_b nie płynie żaden prąd, więc od wejścia widzisz z₁₁ = Z_a + Z_m, a na rozwartym wyjściu mierzysz po prostu napięcie ze wspólnej nogi: z₂₁ = Z_m! Analogicznie przy zasileniu od drugiej strony z₂₂ = Z_b + Z_m. To najwygodniejszy kształt do macierzy Z.',
          'Układ Π (pi) składa się z jednej górnej gałęzi szeregowej Z_s (lub admitancji Y_s) oraz dwóch nóg poprzecznych Z₁ i Z₂ po obu bokach. Najprościej opisać go przez macierz Y: kiedy zewrzesz wyjście (U₂ = 0), noga Z₂ zostaje zwarta i nie bierze prądu, więc y₁₁ = 1/Z₁ + Y_s, a prąd wpływający do zwartego wyjścia płynie tylko przez górną gałąź w lewo, skąd y₂₁ = y₁₂ = −Y_s. Układ Γ (gamma) to po prostu zubożona wersja T lub Π z tylko jedną gałęzią szeregową i jedną poprzeczną.',
          'W teorii spotkasz też tzw. czwórniki osobliwe, które nie mają pełnego zestawu macierzy Z czy Y, ale pięknie opisuje je macierz łańcuchowa T. Najprostszy to idealny łącznik (kawałek równoległych drutów: U₁ = U₂, I₁ = −I₂, czyli T = [[1, 0], [0, 1]]) oraz łącznik skrzyżowany (crossover – przewody zamienione miejscami na krzyż, co daje minus przy A i D).',
          'Najważniejszym osobliwym czwórnikiem jest idealny transformator o przekładni zwojowej n = N₁/N₂ (przy zgodnych kropkach początków uzwojeń). Podnosi on lub obniża napięcie dokładnie jak stosunek zwojów: U₁ = n · U₂, a ponieważ nie traci energii, prąd zmienia się odwrotnie: I₁ = (−I₂)/n. Stąd jego macierz łańcuchowa ma A = n, D = 1/n, B = C = 0. Kiedy podłączysz na wyjściu opór Z_L, to od strony wejścia zobaczysz U₁/I₁ = (n U₂)/(−I₂/n) = n² Z_L – impedancja rośnie z KWADRATEM przekładni!',
        ],
        formula: String.raw`Z_T=\begin{bmatrix}Z_a+Z_m&Z_m\\Z_m&Z_b+Z_m\end{bmatrix},\qquad y_{12,\Pi}=y_{21,\Pi}=-Y_{\rm szereg},\qquad T_{\rm traf}=\begin{bmatrix}n&0\\0&1/n\end{bmatrix}`,
        formulaNotes: [
          'Z_T – macierz impedancji czwórnika T: element poza przekątną (z₁₂ = z₂₁) to od razu wspólna noga Z_m.',
          'Y_{szereg} = 1/Z_s [S] – admitancja górnej gałęzi w układzie Π; z minusem daje od razu wyrazy y₁₂ i y₂₁.',
          'n = N₁/N₂ – przekładnia idealnego transformatora; pamiętaj, że impedancję przenosi zawsze przez n².',
        ],
        tip: 'Zapamiętaj na całe życie regułę dla idealnego transformatora: napięcie idzie razy n, prąd idzie przez n, a impedancja idzie razy n²! Jeśli przekładnia wynosi n = 3, to 8 Ω na wtórnym wygląda z przodu jak 9 · 8 = 72 Ω.',
        problem:
          'Pomiar wzajemnego czwórnika dał macierz impedancyjną: z₁₁ = 8 Ω, z₁₂ = z₂₁ = 3 Ω oraz z₂₂ = 5 Ω. Zbuduj równoważny schemat w kształcie litery T (podaj opory lewego ramienia Z_a, wspólnej nogi Z_m i prawego ramienia Z_b).',
        steps: [
          'Ze wzoru na macierz Z układu T od razu odczytujemy opór wspólnej nogi (to wyraz poza przekątną): Z_m = z₁₂ = 3 Ω.',
          'Przy rozwartym wyjściu widzimy od wejścia sumę lewego ramienia i wspólnej nogi: z₁₁ = Z_a + Z_m = 8 Ω. Odejmujemy nogę: Z_a = 8 Ω − 3 Ω = 5 Ω.',
          'Od strony wyjścia z₂₂ = Z_b + Z_m = 5 Ω, więc prawe ramię ma Z_b = 5 Ω − 3 Ω = 2 Ω.',
          'Kontrola: lewe ramię 5 Ω, wspólna noga 3 Ω, prawe ramię 2 Ω. Rzeczywiście 5 + 3 = 8 Ω od lewej oraz 2 + 3 = 5 Ω od prawej.',
        ],
      },
      {
        id: 'obciazenie',
        title: 'Impedancja wejściowa i transmitancja pod obciążeniem',
        metaphor:
          'Pomyśl o wzmacniaczu z głośnikiem. Dopóki nie podłączysz głośnika (wyjście rozwarte), wzmacniacz daje pełne napięcie bez żadnego wysiłku. Ale gdy podepniesz konkretny głośnik Z_L, zaczyna płynąć prąd – obciąża on układ i zmienia zarówno to, jak „ciężko” ma generator na wejściu (Z_{we}), jak i samo napięcie wyjściowe. Z kolei stabilność BIBO przypomina kulkę w misce: po lekkim popchnięciu (ograniczonym sygnale) kulka wraca na dno, zamiast stoczyć się w przepaść.',
        text: [
          'Gdy w czwórniku zamiast samych oporników siedzą także cewki sL oraz kondensatory 1/(sC) (przy zerowej energii początkowej), wszystkie parametry macierzy Z, Y czy T stają się funkcjami zmiennej s (albo jω dla sinusoidy). Pozwala nam to wyznaczać transmitancję operatorową układu – czyli stosunek transformaty odpowiedzi na wyjściu do transformaty pobudzenia na wejściu.',
          'Dla takiego układu musimy pilnować stabilności BIBO (Bounded Input – Bounded Output, czyli „ograniczone wejście daje ograniczone wyjście”). Kiedy układ nigdy nie wybuchnie do nieskończoności przy rozsądnym sygnale? Wtedy i tylko wtedy, gdy wszystkie bieguny właściwej transmitancji wymiernej (pierwiastki jej mianownika po skróceniu) leżą w lewej otwartej półpłaszczyźnie zespolonej s (czyli ich część rzeczywista jest ściśle ujemna: Re(s) < 0, co oznacza wygasające w czasie czynniki e^{−at}).',
          'Jak bardzo łatwo policzyć, co widzi generator na wejściu czwórnika, kiedy do wyjścia przykręcisz dowolny odbiornik Z_L? Wystarczy dopisać do równań macierzy łańcuchowej T jedno proste prawo Ohma dla obciążenia: U₂ = Z_L · (−I₂) (bo prąd −I₂ wpływa do odbiornika Z_L). Wstawiasz to w miejsce U₂ do obu wierszy macierzy T: dostajesz U₁ = (AZ_L + B)(−I₂) oraz I₁ = (CZ_L + D)(−I₂).',
          'Teraz dzielisz pierwsze równanie przez drugie (nieznany prąd −I₂ skraca się sam!) i masz gotowy uniwersalny wzór na impedancję wejściową: Z_{we} = (AZ_L + B)/(CZ_L + D). Natomiast z samego pierwszego równania dostajesz od razu transmitancję napięciową pod obciążeniem: U₂/U₁ = Z_L/(AZ_L + B). Zauważ skrajne przypadki: gdy wyjście jest rozwarte (Z_L → ∞), dostajesz U₂/U₁ = 1/A oraz Z_{we} = A/C; na zwarciu (Z_L = 0) masz Z_{we} = B/D.',
        ],
        formula: String.raw`Z_{we}=\frac{AZ_L+B}{CZ_L+D},\qquad \frac{U_2}{U_1}=\frac{Z_L}{AZ_L+B},\qquad \text{stabilność BIBO}\iff \forall_k\;\mathrm{Re}(p_k)<0`,
        formulaNotes: [
          'Z_{we} [Ω] – impedancja, jaką widzi źródło patrząc w wejście czwórnika zamkniętego z tyłu obciążeniem Z_L.',
          'U₂/U₁ – transmitancja napięciowa pod obciążeniem Z_L; przy braku obciążenia (Z_L → ∞) upraszcza się po prostu do 1/A.',
          'Re(p_k) < 0 – warunek stabilności BIBO: każdy biegun p_k musi mieć ujemną część rzeczywistą (leżeć na lewo od osi urojonej na płaszczyźnie s).',
        ],
        tip: 'Gdy podstawisz idealny transformator (A = n, D = 1/n, B = 0, C = 0) do uniwersalnego wzoru na Z_{we}, dostajesz od razu (n Z_L + 0) / (0 + 1/n) = n² Z_L! Jeden wzór załatwia i zwykłe czwórniki, i transformatory.',
        problem:
          'Idealny transformator o przekładni zwojowej n = N₁/N₂ = 3 obciążono na wyjściu opornikiem Z_L = 8 Ω. Korzystając z macierzy łańcuchowej T, oblicz impedancję wejściową widzianą przez generator oraz stosunek napięć U₂/U₁.',
        steps: [
          'Dla idealnego transformatora o przekładni n = 3 parametry macierzy łańcuchowej wynoszą A = 3, D = 1/3 oraz B = 0, C = 0.',
          'Podstawiamy te wartości oraz Z_L = 8 Ω do wzoru na impedancję wejściową: Z_{we} = (3 · 8 + 0) / (0 · 8 + 1/3) = 24 / (1/3) = 24 · 3 = 72 Ω.',
          'Obliczamy stosunek napięć: U₂ / U₁ = Z_L / (A Z_L + B) = 8 / (3 · 8 + 0) = 8 / 24 = 1/3.',
          'Sprawdzenie intuicyjne: napięcie wtórne jest 3 razy mniejsze od pierwotnego, a opór 8 Ω przeniesiony na stronę pierwotną rośnie n² = 9 razy, czyli do 72 Ω.',
        ],
      },
      {
        id: 'laczenie',
        title: 'Szereg, połączenie równoległe, mieszane i kaskada',
        metaphor:
          'Łączenie czwórników działa jak podpinanie przyczep albo wagonów. Gdy łączysz dwa wagony w pociąg (jeden za drugim – kaskadowo), mnożysz ich macierze T w dokładnej kolejności od lokomotywy (źródła) do końca. Pamiętaj jednak, że kolejność wagonów w układzie ma znaczenie: najpierw hamulec, potem silnik to nie to samo, co najpierw silnik, potem hamulec!',
        text: [
          'Zamiast analizować wielki schemat jednym ogromnym układem równań, lepiej pociąć go na małe, znane czwórniki i połączyć ich gotowe macierze. Sposób łączenia zawsze sprawdzasz osobno po stronie wejścia i po stronie wyjścia – zasada jest prosta: tam, gdzie elementy mają wspólny prąd (połączenie szeregowe), dodajesz napięcia; tam, gdzie mają wspólne napięcie (połączenie równoległe), dodajesz prądy.',
          'Dlatego przy szeregowym połączeniu obu par wrót (ten sam prąd I₁ i I₂ w obu pudełkach) dodajesz macierze impedancyjne: Z = Z_a + Z_b. Przy równoległym połączeniu obu stron (wspólne U₁ i U₂) dodajesz macierze admitancyjne: Y = Y_a + Y_b. Jeśli wejścia połączono szeregowo (wspólny prąd I₁), a wyjścia równolegle (wspólne napięcie U₂), wspólną parę zmiennych ma w sobie macierz H – więc dodajesz H_a + H_b! W połączeniu odwrotnym (równoległe wejście, szeregowe wyjście) dodajesz macierze G.',
          'Jedna bardzo ważna uwaga praktyczna: przy połączeniach szeregowych, równoległych i mieszanych oba czwórniki muszą zachować tzw. warunek wrót (prąd wchodzący górnym zaciskiem musi wychodzić dolnym zaciskiem tego samego czwórnika). Czasami połączenie dolnych przewodów bez transformatora izolującego robi niechciane zwarcie wewnętrznej gałęzi i wtedy zwykłe dodanie macierzy nie zadziała.',
          'Najczęstsze w praktyce jest jednak połączenie kaskadowe (łańcuchowe): wyjście pierwszego stopnia zasila wprost wejście drugiego (U_{2,pierwszego} = U_{1,drugiego} oraz −I_{2,pierwszego} = I_{1,drugiego}). Wtedy zmienne ze środka znikają same, a macierz łańcuchowa całości to iloczyn macierzy w kolejności od generatora do odbiornika: T = T₁ · T₂. Ponieważ mnożenie macierzy nie jest przemienne (T₁T₂ ≠ T₂T₁), zamiana kolejności stopni zmienia zachowanie układu!',
        ],
        formula: String.raw`T_{\rm kaskady}=T_1\cdot T_2,\qquad T_{\rm szereg}(Z)=\begin{bmatrix}1&Z\\0&1\end{bmatrix},\qquad T_{\rm bocznik}(Y)=\begin{bmatrix}1&0\\Y&1\end{bmatrix}`,
        formulaNotes: [
          'T_{kaskady} = T₁ · T₂ – mnożenie macierzy dokładnie w takiej kolejności, w jakiej sygnał przechodzi ze źródła do obciążenia.',
          'T_{szereg}(Z) – macierz łańcuchowa pojedynczej gałęzi górnej o impedancji Z (brak odgałęzienia w dół: C = 0).',
          'T_{bocznik}(Y) – macierz łańcuchowa pojedynczej gałęzi poprzecznej (bocznika) o admitancji Y (brak spadku napięcia w górnym przewodzie: B = 0).',
        ],
        tip: 'Zapamiętaj na pamięć te dwie małe macierze klocków T_{szereg} i T_{bocznik}: obie mają jedynki na przekątnej! Szeregowy element Z wstawia swoje Z w prawy górny róg (B = Z), a bocznik Y wstawia swoje Y w lewy dolny róg (C = Y). Z tych dwóch klocków złożysz niemal każdy układ drabinkowy!',
        problem:
          'Masz dwa proste stopnie: opornik szeregowy 10 Ω (T_{sz}) oraz bocznik poprzeczny 0,1 S (czyli też 10 Ω, T_b). Najpierw połącz je w kolejności: najpierw szeregowy 10 Ω, potem bocznik 0,1 S. Jakie będzie napięcie na rozwartym wyjściu przy U₁ = 6 V? A co wyjdzie po odwróceniu kolejności (najpierw bocznik, potem szeregowy)?',
        steps: [
          'W pierwszej kolejności (szereg → bocznik) mnożymy T = T_{sz} · T_b = [[1, 10], [0, 1]] · [[1, 0], [0,1, 1]]. Górny lewy wyraz to A = 1·1 + 10·0,1 = 1 + 1 = 2 (cała macierz ma A=2, B=10 Ω, C=0,1 S, D=1).',
          'Przy rozwartym wyjściu (I₂ = 0) wzór U₁ = A U₂ daje U₂ = U₁ / A = 6 V / 2 = 3 V. (Zgadza się też ze zwykłego dzielnika 10 Ω i 10 Ω!).',
          'Teraz odwracamy kolejność (bocznik → szereg): T′ = T_b · T_{sz} = [[1, 0], [0,1, 1]] · [[1, 10], [0, 1]] = [[1, 10], [0,1, 2]]. Teraz A′ = 1!',
          'Dlaczego A′ = 1 i wyjście dostaje pełne U₂ = 6 V / 1 = 6 V? Ponieważ bocznik wisi przy samym źródle i nie zmienia jego napięcia, a przez końcowy szeregowy opór 10 Ω przy rozwartym wyjściu nie płynie żaden prąd, więc nie ma na nim spadku napięcia!',
        ],
      },
      {
        id: 'kaskada-rlc',
        title: 'Macierz łańcuchowa sieci RLC z pomiaru i z kaskady',
        metaphor:
          'Rozwiązanie całego czwórnika R–C–L przypomina krojenie kanapki na trzy warstwy: najpierw warstwa szeregowego rezystora, potem poprzeczna warstwa kondensatora i na koniec szeregowa warstwa cewki. Zamiast walczyć ze wszystkimi trzema elementami naraz, mnożysz trzy gotowe macierze 2×2 i od razu masz wszystkie cztery liczby A, B, C, D.',
        text: [
          'Zobaczmy, jak błyskawicznie działa mnożenie macierzy klocków dla bardzo częstego na egzaminach czwórnika typu T złożonego kolejno z: szeregowego rezystora R, poprzecznego kondensatora C oraz szeregowej cewki L (przy ustalonej pulsacji ω). Najpierw przeliczamy elementy na impedancję lub admitancję: bocznik C ma admitancję Y = jωC, a cewka ma impedancję Z = jωL.',
          'Idąc od wejścia ku wyjściu, zapisujemy trzy małe macierze i mnożymy je po kolei: T = T_{szereg}(R) · T_{bocznik}(Y) · T_{szereg}(Z). Pierwsze dwa klocki dają [[1, R], [0, 1]] · [[1, 0], [Y, 1]] = [[1 + RY, R], [Y, 1]]. Po domnożeniu z prawej strony ostatniej macierzy [[1, Z], [0, 1]] dostajemy gotową macierz całego czwórnika!',
          'Dobry inżynier nigdy nie wierzy bezmyślnie w mnożenie macierzy – zawsze robi błyskawiczną kontrolę z rysunku! Jak sprawdzić pierwszą kolumnę (A i C), czyli stan rozwarcia wyjścia (I₂ = 0)? Gdy wyjście jest rozwarte, przez końcową cewkę Z nie płynie żaden prąd! Zatem napięcie wyjściowe U₂ jest dokładnie takie samo jak napięcie na kondensatorze. Wtedy prąd kondensatora wynosi I₁ = Y U₂ (stąd C_{łańc} = Y), a napięcie wejściowe to U₁ = U₂ + R I₁ = (1 + RY) U₂ (stąd A = 1 + RY).',
          'A jak sprawdzić wyznacznik na koniec? Ponieważ każdy z trzech elementów jest bierny i wzajemny, cały czwórnik też musi być wzajemny, czyli zawsze musi zachodzić AD − BC = 1!',
        ],
        formula: String.raw`T=\begin{bmatrix}1&R\\0&1\end{bmatrix}\begin{bmatrix}1&0\\Y&1\end{bmatrix}\begin{bmatrix}1&Z\\0&1\end{bmatrix}=\begin{bmatrix}1+RY & R+(1+RY)Z\\ Y & 1+YZ\end{bmatrix}`,
        formulaNotes: [
          'R [Ω] – opór szeregowego rezystora na wejściu; Y = jωC [S] – admitancja poprzecznego kondensatora; Z = jωL [Ω] – impedancja szeregowej cewki na wyjściu.',
          'A = 1 + RY oraz C = Y – wynikają z tego, że przy rozwartym wyjściu cewka Z nie przewodzi prądu i nie wpływa na A ani na C.',
          'D = 1 + YZ oraz B = R + (1 + RY)Z – opisują zachowanie czwórnika, gdy z wyjścia płynie prąd (na przykład na zwarciu).',
        ],
        tip: 'Zawsze po wymnożeniu macierzy T sprawdź wyznacznik AD − BC. Dla dowolnego układu ze zwykłych elementów R, L, C wyznacznik MUSI wyjść równy dokładnie 1! Jeśli wyszło coś innego, w mnożeniu macierzy wkradła się literówka.',
        problem:
          'W układzie R–C–L po kolei od wejścia występują: szeregowy rezystor R = 2 Ω, poprzeczny kondensator C = 0,25 F i szeregowa cewka L = 1 H. Pulsacja wynosi ω = 2 rad/s. Wyznacz macierz T i sprawdź warunek wzajemności.',
        steps: [
          'Przeliczamy C i L przy ω = 2 rad/s: admitancja kondensatora to Y = jωC = j · 2 · 0,25 = j0,5 S, a impedancja cewki to Z = jωL = j · 2 · 1 = j2 Ω.',
          'Obliczamy pierwszą parę wyrazów: A = 1 + R · Y = 1 + 2 · (j0,5) = 1 + j, oraz wyraz w lewym dolnym rogu: C_{łańc} = Y = j0,5 S.',
          'Obliczamy prawą kolumnę: D = 1 + Y · Z = 1 + (j0,5) · (j2) = 1 + j² = 1 − 1 = 0! Z kolei B = R + A · Z = 2 + (1 + j) · (j2) = 2 + j2 + 2j² = 2 + j2 − 2 = j2 Ω.',
          'Sprawdzamy warunek wzajemności AD − BC = (1 + j) · 0 − (j2) · (j0,5) = 0 − j² = +1. Zgadza się co do joty! (Zwróć uwagę, że A = 1 + j różni się od D = 0, bo układ ma R z lewej i L z prawej – jest więc wzajemny, ale niesymetryczny).',
        ],
      },
    ],
  },
  {
    id: 'kurs-linie',
    title: 'Linie transmisyjne i fale stojące',
    intro: 'Gdy sygnał pędzi niezwykle szybko albo przewód ma wiele metrów, prąd na jednym końcu kabla nie wie jeszcze, co dzieje się na drugim końcu. Wchodzimy w świat fal wędrujących wzdłuż kabli i odbić na obciążeniu.',
    topics: [
      {
        id: 'tem',
        title: 'Od elementu skupionego do fali TEM',
        metaphor:
          'Wyobraź sobie bardzo długą linę przywiązaną daleko na drugim końcu sali. Jeśli poruszysz nią powoli (raz na 5 sekund), cała lina unosi się i opada jako jedna całość – jak element skupiony. Ale gdy machniesz ręką bardzo szybko, na linie powstaje wyraźna fala, która biegnie do przodu i dociera na koniec dopiero po chwili. Długi lub szybki kabel zachowuje się dokładnie tak samo: w tej samej sekundzie na początku kabla może być szczyt napięcia, a kawałek dalej – zero lub minus!',
        text: [
          'Skąd wiemy, kiedy stary model skupiony przestaje wystarczać i musimy przejść do linii długiej (o stałych rozłożonych)? Musimy porównać długość przewodu ℓ z długością fali λ sygnału w tym kablu (λ = v_p / f, gdzie v_p to prędkość rozchodzenia się fali w materiale izolacji kabla, zwykle około dwie trzecie prędkości światła). Gdy przewód zajmuje mniej niż ułamek procenta długości fali (faza Δφ = 2πℓ/λ jest malutka), napięcie w całym przewodzie jest praktycznie takie samo. Gdy długość przewodu zbliża się do jednej dziesiątej długości fali lub więcej (albo dla impulsów czas przelotu przez kabel staje się porównywalny z czasem narastania zbocza), musisz uwzględnić położenie na kablu z.',
          'W typowym kablu (na przykład kablu koncentrycznym do telewizora czy internetu) sygnał wędruje jako fala TEM (Transverse Electromagnetic – poprzeczna elektromagnetyczna). Oznacza to, że zarówno linie pola elektrycznego E (odpowiedzialne za napięcie między żyłą a ekranem), jak i linie pola magnetycznego H (odpowiedzialne za prąd w żyłach) leżą płasko w przekroju poprzecznym kabla, prostopadle do siebie nawzajem i prostopadle do kierunku biegu fali!',
          'W jednorodnej, bezstratnej przestrzeni stosunek natężeń obu pól |E|/|H| zależy tylko od własności ośrodka i wynosi √(μ/ε) (w próżni około 377 Ω). W kablu zależy dodatkowo od kształtu i odległości przewodów, dając nam impedancję falową Z₀. Kable współosiowe mają ekran zamykający pole w środku; linie dwuprzewodowe prowadzą oba druty obok siebie; na płytkach drukowanych ścieżka nad płaszczyzną masy tworzy linię mikropaskową (falę quasi-TEM, bo część pola biegnie przez laminat, a część przez powietrze nad ścieżką).',
          'W nowoczesnej elektronice wysokich częstotliwości (układy wielowarstwowe LTCC oraz scalone układy mikrofalowe MMIC) malutkie cewki i kondensatory skupione sąsiadują na jednej płytce z odcinkami linii długich. Jeśli kabel ma nagłe załamania, promieniuje w przestrzeń albo pojawiają się wyższe rodzaje fal, proste przybliżenie obwodowe nie wystarcza i trzeba wrócić do pełnych równań Maxwella.',
        ],
        formula: String.raw`\lambda=\frac{v_p}{f},\qquad \Delta\varphi=\frac{2\pi\ell}{\lambda}=360^\circ\cdot\frac{\ell}{\lambda},\qquad t_{\rm przelotu}=\frac{\ell}{v_p}`,
        formulaNotes: [
          'λ [m] – długość jednej pełnej fali w kablu przy częstotliwości f [Hz] i prędkości fazowej v_p [m/s].',
          'Δφ – różnica fazy między początkiem a końcem odcinka kabla o długości ℓ; przy ℓ = λ/4 faza zmienia się aż o 90°!',
          't_{przelotu} [s] – czas, jakiego potrzebuje impuls albo grzbiet fali na przejście drogi ℓ bez dyspersji.',
        ],
        tip: 'Zapamiętaj skalę prędkości: światło w próżni leci 3 · 10⁸ m/s (30 cm w 1 nanosekundę), a w zwykłym kablu z tworzywem około 2 · 10⁸ m/s (20 cm w 1 nanosekundę). Dlatego kabel o długości zaledwie 5 cm przy częstotliwości 1 GHz ma już aż ćwierć długości fali!',
        problem:
          'Fala biegnie wzdłuż ścieżki na płytce drukowanej o długości ℓ = 5 cm (0,05 m) z prędkością v_p = 2 · 10⁸ m/s. O ile stopni różni się faza napięcia na końcach tej krótkiej ścieżki przy częstotliwości 10 MHz, a o ile przy 1 GHz?',
        steps: [
          'Dla f = 10 MHz (10 · 10⁶ Hz): długość fali wynosi λ = (2 · 10⁸) / (10 · 10⁶) = 20 m. Ścieżka 0,05 m stanowi zaledwie 0,05 / 20 = 1/400 długości fali. Zmiana fazy to 360° / 400 = 0,9° – całkowicie pomijalne, możemy używać zwykłego modelu skupionego.',
          'Dla f = 1 GHz (10⁹ Hz): długość fali kurczy się stukrotnie do λ = (2 · 10⁸) / 10⁹ = 0,2 m (20 cm).',
          'Ta sama ścieżka 5 cm zajmuje teraz aż 0,05 / 0,2 = 1/4 długości fali! Zmiana fazy wynosi 360° / 4 = 90° – w chwili gdy na wejściu ścieżki jest maksimum, na końcu może być zero! Przy 1 GHz pominięcie zjawisk falowych zepsułoby projekt.',
        ],
      },
      {
        id: 'rlgc',
        title: 'Model R′L′G′C′ i równania telegrafistów',
        metaphor:
          'Jak opisać bardzo długi kabel za pomocą zwykłych elementów, które już znamy? Wyobraź sobie, że kroisz kabel jak kiełbasę salami na tysiące cieniutkich plasterków o grubości Δz. W każdym cieniutkim plasterku siedzi tyci opornik drutu, tycia cewka pola magnetycznego, tyci kondensator między żyłami i tycia upływność słabej izolacji. Kiedy skleisz nieskończenie wiele takich plasterków jeden za drugim, dostajesz prawdziwą linię długą.',
        text: [
          'Każdy metr kabla ma swoje własne, równomiernie rozłożone własności – dlatego podajemy je z primem w przeliczeniu na jeden metr długości: rezystancję szeregową drutu R′ [Ω/m], indukcyjność szeregową L′ [H/m] (od pola magnetycznego wokół prądu), konduktancję upływu G′ [S/m] (drobny prąd przeciekający przez izolację między przewodami) oraz pojemność poprzeczną C′ [F/m] (dwa przewody obok siebie rozdzielone izolacją tworzą długi kondensator!).',
          'Gdy wytniemy kawałek kabla o długości Δz, jego opór wynosi R′Δz, indukcyjność L′Δz, upływność G′Δz, a pojemność C′Δz. Aby taki model schodkowy dobrze udawał ciągłą falę, pojedynczy odcinek Δz musi być wielokrotnie krótszy niż najkrótsza długość fali λ sygnału.',
          'Teraz zastosujmy stare, poczciwe prawa Kirchhoffa do jednego takiego plasterka o długości Δz przy osi z skierowanej do odbiornika. Z II prawa Kirchhoffa napięcie wzdłuż przewodu spada (stąd znak minus przy pochodnej −∂u/∂z) przez opór drutu R′i oraz przez zmianę prądu w indukcyjności L′ ∂i/∂t. Z I prawa Kirchhoffa część prądu ginie po drodze (−∂i/∂z), bo zasila upływność izolacji G′u oraz ładuje pojemność między żyłami C′ ∂u/∂t.',
          'Po podzieleniu obu równań przez Δz i przejściu do granicy nieskończenie cienkiego plasterka (Δz → 0) otrzymujesz słynne równania telegrafistów! W stanie sinusoidalnym ustalonym (dla fali o pulsacji ω) każdą pochodną po czasie ∂/∂t zastępujesz oczywiście prostym mnożeniem przez jω.',
        ],
        formula: String.raw`-\frac{\partial u}{\partial z}=R'i+L'\frac{\partial i}{\partial t},\qquad -\frac{\partial i}{\partial z}=G'u+C'\frac{\partial u}{\partial t}`,
        formulaNotes: [
          'R′ [Ω/m], L′ [H/m] – parametry wzdłużne przewodu na każdy metr długości (powodują spadek napięcia wzdłuż osi z).',
          'G′ [S/m], C′ [F/m] – parametry poprzeczne między dwoma przewodami na każdy metr długości (odbierają część prądu wzdłuż osi z).',
          '−∂u/∂z i −∂i/∂z – mówią, jak szybko spada napięcie i prąd w miarę przesuwania się wzdłuż kabla o jednostkę długości.',
        ],
        tip: 'Zwracaj ogromną uwagę na jednostki! W zadaniach z linii długich C′ i L′ podaje się zwykle na metr (pF/m, nH/m), a odcinek modelu ma kilka centymetrów albo metrów. Zawsze pomnóż parametr jednostkowy przez długość Δz w metrach (1 cm = 0,01 m).',
        problem:
          'Typowy kabel koncentryczny 50 Ω ma parametry jednostkowe C′ = 100 pF/m oraz L′ = 250 nH/m. Jaką pojemność i jaką indukcyjność musisz wpisać do jednego plasterka modelu schodkowego o długości Δz = 2 cm?',
        steps: [
          'Zamieniamy długość plasterka na metry: Δz = 2 cm = 0,02 m.',
          'Obliczamy pojemność poprzeczną jednego odcinka: C = C′ · Δz = 100 pF/m · 0,02 m = 2 pF.',
          'Obliczamy indukcyjność szeregową tego odcinka: L = L′ · Δz = 250 nH/m · 0,02 m = 5 nH.',
          'Taki pojedynczy odcinek dobrze przybliża falę tylko wtedy, gdy 2 cm to mały ułamek długości fali w tym kablu (na przykład poniżej ~1/10 długości fali, czyli dla częstotliwości znacznie niższych od 1 GHz).',
        ],
      },
      {
        id: 'propagacja',
        title: 'Równanie Helmholtza, tłumienie i impedancja falowa',
        metaphor:
          'Impedancja falowa kabla Z₀ (na przykład popularne 50 Ω lub 75 Ω) to NIE jest zwykły opornik, który grzeje się jak grzałka! Wyobraź ją sobie raczej jak „twardość” sprężyny albo szerokość koryta rzeki, po której płynie fala: mówi ona, jaki prąd towarzyszy każdemu woltowi fali biegnącej do przodu w nieskończonym kablu bez żadnych odbić.',
        text: [
          'Kiedy w stanie sinusoidalnym połączysz oba równania telegrafistów (różniczkując pierwsze po położeniu z i wstawiając do niego drugie), otrzymasz równanie falowe Helmholtza: d²U/dz² = γ²U (i dokładnie takie samo dla prądu I). Jego rozwiązanie wzdłuż kabla to suma dwóch fal wędrujących w przeciwne strony: fali padającej U⁺ exp(−γz) biegnącej od źródła do odbiornika oraz fali odbitej U⁻ exp(+γz) wracającej od odbiornika do źródła. Przy prądzie przed falą odbitą stoi znak minus, bo odbicie niesie energię w przeciwną stronę!',
          'Stała propagacji γ = α + jβ opisuje oba zjawiska podczas wędrówki fali. Jej część rzeczywista α [Np/m] to stała tłumienia – mówi, jak szybko słabnie (maleje wykładniczo) wysokość fali na każdym metrze przez straty w drucie i izolacji. Jej część urojona β [rad/m] to stała fazowa – mówi, o ile radianów obraca się faza fali na każdym metrze. Z niej od razu dostajesz długość fali λ = 2π/β oraz prędkość fazową grzbietów v_p = ω/β.',
          'Co się dzieje, gdy puszczamy krótki impuls (paczkę złożoną z kilku sąsiednich częstotliwości)? Wtedy ruch całej paczki opisuje prędkość grupowa v_g = dω/dβ. Jeśli w kablu występuje dyspersja (różne częstotliwości podróżują z różną prędkością fazową), impuls stopniowo się rozmywa w czasie drogi.',
          'W idealnej linii bezstratnej (gdy pominiemy opór drutu i upływ izolacji: R′ = 0, G′ = 0) wzory stają się zadziwiająco proste! Tłumienie α znika całkowicie (γ = jβ = jω√(L′C′)), prędkość fali jest stała dla wszystkich częstotliwości i wynosi v_p = 1/√(L′C′), a impedancja falowa staje się czystą liczbą rzeczywistą Z₀ = √(L′/C′).',
        ],
        formula: String.raw`\gamma=\alpha+j\beta=\sqrt{(R'+j\omega L')(G'+j\omega C')},\qquad Z_0=\sqrt{\frac{R'+j\omega L'}{G'+j\omega C'}},\qquad v_p=\frac{\omega}{\beta}`,
        formulaNotes: [
          'γ = α + jβ [1/m] – zespolona stała propagacji: α [Np/m] odpowiada za spadek amplitudy (tłumienie), a β [rad/m] za przesunięcie fazy.',
          'Z₀ [Ω] – impedancja falowa (charakterystyczna): stosunek napięcia fali padającej do jej prądu (U⁺ / I⁺). W linii bezstratnej wynosi po prostu √(L′/C′).',
          'v_p [m/s] – prędkość fazowa; w linii bezstratnej nie zależy od częstotliwości i równa się 1/√(L′C′).',
        ],
        tip: 'Zapamiętaj dwa złote wzory dla bezstratnego kabla: iloraz pod pierwiastkiem daje impedancję Z₀ = √(L′/C′), a iloczyn pod pierwiastkiem daje opóźnienie na metr: τ′ = √(L′C′) = 1/v_p! Sprawdź jednostki: om · (sekunda/metr) ma wymiar henr/metr, i odwrotnie!',
        problem:
          'Bezstratny kabel ma parametry L′ = 250 nH/m oraz C′ = 100 pF/m. Oblicz jego impedancję falową Z₀, prędkość propagacji v_p oraz czas, po jakim impuls dotrze na koniec odcinka o długości 3 m (i kiedy wróci echo, jeśli koniec jest rozwarty).',
        steps: [
          'Obliczamy impedancję falową z ilorazu: Z₀ = √(250 · 10⁻⁹ / (100 · 10⁻¹²)) = √(2500) = 50 Ω.',
          'Obliczamy opóźnienie jednostkowe z iloczynu: √(250 · 10⁻⁹ · 100 · 10⁻¹²) = √(25 · 10⁻¹⁸) = 5 · 10⁻⁹ s/m = 5 ns/m.',
          'Prędkość fali to odwrotność opóźnienia: v_p = 1 / (5 · 10⁻⁹ s/m) = 2 · 10⁸ m/s.',
          'Przez 3 metry kabla impuls biegnie t = 3 m · 5 ns/m = 15 ns. Jeśli na końcu jest rozwarcie, fala odbija się i wraca tę samą drogą 3 m, więc echo melduje się na początku po 2 · 15 ns = 30 ns.',
        ],
      },
      {
        id: 'transformacja',
        title: 'Odbicie i transformacja impedancji wzdłuż linii',
        metaphor:
          'W zwykłym krótkim obwodzie opornik 100 Ω ma zawsze 100 Ω, choćbyś mierzył go z drugiego końca pokoju. Ale w długim kablu fala padająca i odbita nakładają się na siebie jak w tańcu: w jednym miejscu ich napięcia się dodają przy słabym prądzie (wygląda to jak duży opór), a kawałek dalej napięcia częściowo się znoszą przy dużym prądzie (wygląda to jak mały opór)! Ten sam opornik na końcu kabla „udaje” zupełnie różne impedancje zależnie od miejsca pomiaru.',
        text: [
          'Na samym końcu kabla (przy odbiorniku Z_L) całkowite napięcie i całkowity prąd muszą spełnić prawo Ohma odbiornika: (U⁺ + U⁻) / (I⁺ − I⁻) = Z_L. Jeśli Z_L jest inne niż impedancja kabla Z₀, sama fala padająca by tego nie spełniła – dlatego na końcu kabla musi powstać fala odbita o współczynniku odbicia Γ_L = (Z_L − Z₀)/(Z_L + Z₀).',
          'Co zobaczy miernik, jeśli cofniemy się wzdłuż kabla od odbiornika ku generatorowi o odległość d? Fala padająca była tam o czas d/v_p wcześniej (miała wcześniejszą fazę +βd), a fala odbita musiała pokonać odcinek d z powrotem (jest opóźniona o −βd). Razem różnica faz między falą odbitą a padającą obraca się aż o −2βd! W linii stratnej fala dodatkowo słabnie w obie strony, więc w wykładniku pojawia się pełne −2γd: Γ(d) = Γ_L exp(−2γd).',
          'Mając lokalny współczynnik odbicia Γ(d), natychmiast wyznaczysz lokalną impedancję widzianą z miejsca d: Z_{we}(d) = Z₀ · (1 + Γ(d)) / (1 − Γ(d)). Gdy obciążenie jest idealnie dopasowane (Z_L = Z₀) albo linia jest nieskończona (brak odbicia, Γ = 0), w każdym punkcie kabla widzisz dokładnie Z₀.',
          'W bezstratnej linii powstają dwie magiczne długości kabla wykorzystywane w budowie anten i układów mikrofalowych. Odcinek o długości pół fali (d = λ/2) daje pełny obrót o 2π, więc Γ(λ/2) = Γ_L – taki kabel wiernie powtarza na wejściu dokładnie to samo Z_L, które jest na końcu! Natomiast odcinek o długości ćwierć fali (d = λ/4) daje obrót o π (czyli zmienia znak Γ na przeciwny: Γ → −Γ), przez co odwraca impedancję do góry nogami: Z_{we} = Z₀² / Z_L! Dzięki temu ćwierćfalowe zwarcie (0 Ω) na wejściu wygląda jak nieskończone rozwarcie (∞), a dowolny odcinek zakończony zwarciem ma na wejściu Z_{we} = jZ₀ tan(βd).',
        ],
        formula: String.raw`\Gamma(d)=\Gamma_L e^{-2\gamma d},\qquad Z_{we}(d)=Z_0\frac{1+\Gamma(d)}{1-\Gamma(d)},\qquad Z_{we}(\lambda/4)=\frac{Z_0^2}{Z_L}`,
        formulaNotes: [
          'd [m] – odległość miejsca pomiaru liczona od obciążenia z powrotem ku generatorowi.',
          'e^{−2γd} – podwójne przejście odcinka d (fala padająca leci d do końca, a odbita wraca d do nas – stąd dwójka!).',
          'Z₀² / Z_L [Ω] – wzór transformatora ćwierćfalowego: zamienia mały opór na duży i odwrotnie (oraz zwarcie w rozwarcie!).',
        ],
        tip: 'Pamiętaj o dwójce we wzorze Γ(d) = Γ_L exp(−2jβd)! Jeśli cofasz się tylko o ćwierć długości fali (λ/4), to fala tam i z powrotem pokonuje pół fali (λ/2), co obraca fazę Γ o całe 180° (π) i mnoży Γ przez −1.',
        problem:
          'Bezstratny kabel o impedancji falowej Z₀ = 50 Ω ma długość dokładnie równą ćwierci fali (d = λ/4) i na końcu podłączono do niego opornik Z_L = 100 Ω. Jaką impedancję zobaczy generator na początku kabla?',
        steps: [
          'Obliczamy współczynnik odbicia na końcu kabla (przy oporniku 100 Ω): Γ_L = (100 − 50) / (100 + 50) = 50 / 150 = +1/3.',
          'Cofamy się do początku kabla o d = λ/4. Droga tam i z powrotem wynosi λ/2, czyli faza współczynnika odbicia obraca się o π (180°), co po prostu zmienia znak: Γ(λ/4) = −1/3.',
          'Wstawiamy to do wzoru na impedancję wejściową: Z_{we} = 50 · (1 − 1/3) / (1 + 1/3) = 50 · (2/3) / (4/3) = 50 · 1/2 = 25 Ω.',
          'Szybkie sprawdzenie skrótem ćwierćfalowym: Z_{we} = Z₀² / Z_L = 50² / 100 = 2500 / 100 = 25 Ω. Opornik na końcu ma dalej 100 Ω, ale na wejściu zachowuje się jak 25 Ω!',
        ],
      },
      {
        id: 'wfs',
        title: 'Obwiednia fali stojącej i pomiar WFS',
        metaphor:
          'Pomyśl o skakance przywiązanej jednym końcem do haka w ścianie. Kiedy machasz drugim końcem, fala dociera do ściany, odbija się i wraca. W efekcie na sznurze tworzą się miejsca, które w ogóle się nie ruszają (węzły – zawsze zero) oraz miejsca między nimi, które szaleją z największym wychyleniem (strzałki – maksima). Współczynnik WFS mówi, ile razy najwyższy punkt skakanki jest wyższy od najniższego.',
        text: [
          'Gdy wzdłuż bezstratnego kabla biegną naraz fala padająca od nadajnika i fala odbita od niedopasowanego końca, w jednych miejscach oba napięcia spotykają się w tej samej fazie i dodają się do maksimum: |U|_{max} = |U⁺|(1 + |Γ|). Wystarczy przesunąć sondę o ćwierć długości fali (λ/4), a faza różnicy obraca się o 180° i fale częściowo się znoszą, dając minimum: |U|_{min} = |U⁺|(1 − |Γ|). Odległość między dwoma sąsiednimi maksimami (albo między dwoma sąsiednimi minimami) zawsze wynosi dokładnie pół fali (λ/2).',
          'Dzieląc najwyższy odczyt woltomierza na linii przez najniższy, dostajemy jedną z najpopularniejszych liczb w technice antenowej i mikrofalowej: współczynnik fali stojącej WFS (po angielsku SWR lub VSWR). Gdy kabel jest idealnie dopasowany (Γ = 0), fala nie odbija się, w całym kablu napięcie ma tę samą amplitudę i WFS = 1 (ideał!). Gdy pojawia się jakiekolwiek odbicie, WFS staje się większe od jedynki.',
          'W dwóch skrajnych przypadkach – pełnego zwarcia lub pełnego rozwarcia na końcu kabla (|Γ| = 1) – fala odbija się w 100%, przez co w minimach napięcie spada aż do dokładnego zera, a WFS dąży do nieskończoności! Czym się różnią oba przypadki? Na samym zwarciu napięcie musi wynosić zero, więc na końcu siedzi węzeł (minimum). Na rozwarciu nie ma prądu, za to fale napięcia dodają się do maksimum – na końcu siedzi strzałka napięcia.',
          'Dawniej (i w laboratoriach dydaktycznych) mierzyło się to za pomocą tzw. linii szczelinowej: sztywnego kawałka kabla z wyciętą podłużną szparą, po której przesuwało się sondę na wózku i notowało maksymalny i minimalny odczyt oraz odległość między dwoma minimami (co daje λ/2!). Mała przestroga: jeśli miernik w laboratorium ma detektor kwadratowy (jego wskazanie jest proporcjonalne do mocy, czyli do |U|²), to przed policzeniem WFS musisz najpierw wziąć pierwiastek z ilorazu wskazań.',
        ],
        formula: String.raw`\mathrm{WFS}=\frac{|U|_{max}}{|U|_{min}}=\frac{1+|\Gamma|}{1-|\Gamma|},\qquad |\Gamma|=\frac{\mathrm{WFS}-1}{\mathrm{WFS}+1}`,
        formulaNotes: [
          'WFS (SWR) – bezwymiarowy współczynnik fali stojącej (zawsze ≥ 1; im bliżej 1, tym lepsze dopasowanie).',
          '|U|_{max} i |U|_{min} [V] – największa i najmniejsza amplituda napięcia znaleziona podczas przesuwania sondy wzdłuż linii.',
          '|Γ| – moduł współczynnika odbicia wyliczony bezpośrednio z pomiaru WFS (sam WFS nie mówi jednak o kącie/fazie odbicia Γ).',
        ],
        tip: 'Częsty haczyk w zadaniach z linią szczelinową: podają odległość między dwoma sąsiednimi minimami (np. 8 cm) i pytają o długość fali λ. Pamiętaj, że między kolejnymi minimami (lub maksimami) jest TYLKO PÓŁ FALI (λ/2), więc pełna długość fali to 2 · 8 cm = 16 cm!',
        problem:
          'Sonda napięciowa przesuwana wzdłuż bezstratnego kabla pokazuje maksimum 1,5 V oraz minimum 0,5 V. Odległość między dwoma sąsiednimi minimami wynosi 8 cm. Oblicz WFS, moduł odbicia |Γ|, procent mocy odbitej oraz długość fali λ.',
        steps: [
          'Obliczamy współczynnik fali stojącej ze stosunku odczytów: WFS = 1,5 V / 0,5 V = 3.',
          'Przeliczamy WFS na moduł współczynnika odbicia: |Γ| = (WFS − 1) / (WFS + 1) = (3 − 1) / (3 + 1) = 2 / 4 = 0,5.',
          'Ponieważ w bezstratnej linii o rzeczywistym Z₀ moc jest proporcjonalna do kwadratu amplitudy, wraca |Γ|² = 0,5² = 0,25, czyli 25% mocy padającej.',
          'Sąsiednie minima dzieli odległość równa połowie długości fali: λ/2 = 8 cm, więc pełna długość fali wynosi λ = 16 cm. (Uwaga: z samego pomiaru WFS znamy siłę odbicia |Γ|, ale nie znamy jego fazy – do niej trzeba by jeszcze zmierzyć dokładne położenie minimum względem końca linii).',
        ],
      },
    ],
  },
  {
    id: 'kurs-rozproszenie',
    title: 'Parametry S i pomiary mikrofalowe',
    intro: 'Przy częstotliwościach gigahercowych (Wi-Fi, 5G, radary) zwieranie i rozwieranie zacisków jak w metodach Z lub Y nie działa, bo układy wpadają w drgania albo promieniują. Dlatego zamiast prądów i napięć mierzymy fale mocy wpadające i wypadające z portów.',
    topics: [
      {
        id: 'fale-mocy',
        title: 'Fale mocy i graf przepływu sygnałów',
        metaphor:
          'Wyobraź sobie bramki na autostradzie albo licznik prądu dwukierunkowego przy domu z fotowoltaiką. Nie interesuje Cię w tej chwili osobno napięcie i prąd – wygodniej mierzyć bezpośrednio strumień energii wpadający do środka (falę a) oraz strumień odbity albo wypływający na zewnątrz (falę b). Różnica tego, co wpadło, i tego, co wyszło z powrotem, to moc naprawdę zużyta lub przekazana dalej.',
        text: [
          'Gdy częstotliwości rosną do setek megaherców czy gigaherców, trudno zbudować idealne zwarcie lub rozwarcie potrzebne do pomiaru macierzy Z i Y, a samo podpięcie zwykłego woltomierza psuje układ. Zamiast tego każdy port podłączamy do linii o ustalonej, rzeczywistej i dodatniej impedancji odniesienia Z_{ref} (niemal zawsze 50 Ω) i wprowadzamy tzw. unormowane fale mocy: falę padającą a (biegnącą DO układu) oraz falę wychodzącą b (biegnącą OD układu).',
          'Jak definiuje się fale a i b ze zwykłego napięcia U i prądu I (w konwencji prądu wchodzącego do portu)? Wzory są sprytnie przeskalowane przez 2√Z_{ref}, dzięki czemu ich kwadraty |a|² oraz |b|² mają od razu jednostkę wata [W] (stąd mówi się, że same fale a i b mają dziwną jednostkę √W!). Różnica |a|² − |b|² to dokładnie moc czynna P_{netto} wpływająca do portu w głąb układu.',
          'W dwuwrotniku (dwuportowym układzie mikrofalowym) fale wychodzące zależą liniowo od fal padających – zapisujemy to macierzą rozproszenia S: b₁ = S₁₁a₁ + S₁₂a₂ oraz b₂ = S₂₁a₁ + S₂₂a₂. Elementy na głównej przekątnej (S₁₁, S₂₂) opisują odbicia od wrót, a elementy poza przekątną (S₂₁, S₁₂) opisują transmisję przez układ.',
          'Zależności te bardzo przejrzyście rysuje się na grafie przepływu sygnałów. Po lewej stawiasz wejścia fal (a₁, a₂), po prawej wyjścia (b₁, b₂), a między nimi rysujesz strzałki z wagami S_{ij} pokazujące wszystkie drogi sygnału. Aby policzyć falę wychodzącą w dowolnym węźle, sumujesz wkład ze wszystkich strzałek wpadających do tego węzła jako liczby zespolone. A jeśli do wyjścia podłączysz niedopasowany odbiornik o odbiciu Γ_L, z b₂ wraca do a₂ pętla zwrotna ze strzałką o wadze Γ_L.',
        ],
        formula: String.raw`a=\frac{U+Z_{ref} I}{2\sqrt{Z_{ref}}},\qquad b=\frac{U-Z_{ref} I}{2\sqrt{Z_{ref}}},\qquad P_{\rm netto}=|a|^2-|b|^2`,
        formulaNotes: [
          'Z_{ref} [Ω] – impedancja odniesienia portu (standardowo 50 Ω w aparaturze radiowej i mikrofalowej).',
          'a [√W] – amplituda zespolona fali padającej (wpływającej do portu); |a|² to moc padająca w watach.',
          'b [√W] – amplituda zespolona fali wychodzącej (odbitej od portu); |b|² to moc wracająca z portu w watach.',
          'P_{netto} = |a|² − |b|² [W] – moc netto, która naprawdę weszła do portu i nie wróciła.',
        ],
        tip: 'Zapamiętaj niezwykłą wygodę fal mocy: do obliczenia mocy w watach NIE potrzebujesz już osobno napięcia, prądu i kąta cos φ! Wystarczy policzyć |a|² − |b|² i gotowe – niezależnie od wszystkiego dostajesz prawdziwą moc czynną w watach.',
        problem:
          'Na porcie wejściowym o impedancji odniesienia Z_{ref} = 50 Ω zmierzono napięcie skuteczne U = 6 V oraz prąd wpływający I = 0,08 A (zgodny w fazie z napięciem). Oblicz amplitudy fal mocy a oraz b i sprawdź moc netto wpływającą do portu.',
        steps: [
          'Obliczamy mianownik skali: 2√Z_{ref} = 2√50 = 10√2 √Ω (a jego kwadrat to 4 · 50 = 200 Ω).',
          'Liczymy U + Z_{ref}·I = 6 + 50 · 0,08 = 6 + 4 = 10 V oraz U − Z_{ref}·I = 6 − 4 = 2 V.',
          'Moce obu fal liczymy z kwadratów podzielonych przez 200: moc padająca P⁺ = |a|² = 10² / 200 = 100 / 200 = 0,5 W, a moc odbita P⁻ = |b|² = 2² / 200 = 4 / 200 = 0,02 W.',
          'Moc netto wpływająca do układu wynosi P_{netto} = 0,5 W − 0,02 W = 0,48 W. Sprawdźmy starym sposobem ze zwykłej mocy czynnej: U · I = 6 V · 0,08 A = 0,48 W. Zgadza się co do tysięcznej części wata!',
        ],
      },
      {
        id: 'vna',
        title: 'Macierz rozproszenia wielowrotnika i pomiar VNA',
        metaphor:
          'Wektorowy analizator sieci (VNA) działa jak radar połączony z precyzyjnym miernikiem echa dla elektroniki. Wysyła falę testową do jednego portu, podczas gdy na wszystkich pozostałych portach wkręcone są idealne tłumiki 50 Ω (żeby nic z powrotem nie wracało). Potem słucha, jaka część sygnału odbiła się z powrotem na wejście, a jaka przeszła na drugą stronę – i zapisuje zarówno wielkość, jak i opóźnienie fazowe.',
        text: [
          'W macierzy S (rozproszenia) element S_{ij} wyznaczasz bardzo łatwo: podajesz falę testową TYLKO na port j (a_j ≠ 0), a wszystkie pozostałe porty kończysz ich idealnymi impedancjami odniesienia (np. 50 Ω). Ponieważ dopasowany odbiornik nic nie odbija, do pozostałych portów nie wraca żadna fala padająca (wszystkie pozostałe a_k = 0)! Wtedy równania macierzy S upraszczają się do jednego dzielenia: S_{ij} = b_i / a_j.',
          'Dla najpopularniejszego układu dwuportowego: S₁₁ to odbicie na wejściu (gdy wyjście jest dopasowane), S₂₁ to transmisja w przód (z portu 1 do 2), S₁₂ to transmisja wstecz (z portu 2 do 1), a S₂₂ to odbicie na wyjściu. Wewnątrz analizatora VNA pracują sprzęgacze kierunkowe, które jak zwrotnice kolejowe oddzielają falę biegnącą do układu od fali wracającej, oraz precyzyjne odbiorniki mierzące amplitudę i fazę przy kolejnych częstotliwościach. Zanim zaczniesz pomiary, wykonujesz kalibrację VNA, żeby odjąć wpływ kabli pomiarowych i ustawić płaszczyznę odniesienia dokładnie na zaciskach badanego urządzenia.',
          'Jak czytać wykres dobrego filtra na ekranie VNA? Tam, gdzie filtr ma przepuszczać sygnał (pasmo przepustowe), transmisja |S₂₁| powinna być bliska 1 (czyli 0 dB), a odbicie |S₁₁| bardzo małe (głęboko poniżej −10 dB lub −20 dB). W paśmie zaporowym |S₂₁| spada gwałtownie w dół – pamiętaj jednak, że ten spadek może wynikać zarówno z odbicia fali na wejściu, jak i z pochłonięcia jej w stratach cieplnych wewnątrz filtra.',
          'Na koniec dwie własności macierzy S (przy identycznych Z_{ref} na portach): układ wzajemny ma symetryczną macierz rozproszenia (S₁₂ = S₂₁, czyli w obie strony przewodzi równie dobrze). Z kolei układ bezstratny nie pochłania ani jednego wata mocy – suma mocy wychodzących musi równać się mocy padającej (stąd dla portu 1 zachodzi |S₁₁|² + |S₂₁|² = 1, a kolumny macierzy S są do siebie ortonormalne).',
        ],
        formula: String.raw`\mathbf b=\mathbf S\mathbf a,\qquad S_{ij}=\left.\frac{b_i}{a_j}\right|_{a_{k\ne j}=0},\qquad \text{bezstratny: }|S_{11}|^2+|S_{21}|^2=1`,
        formulaNotes: [
          'S_{ij} – bezwymiarowy parametr rozproszenia: czytamy od prawej do lewej – j to port, do którego WYSŁANO falę a_j, a i to port, na którym MIERZONO falę wychodzącą b_i.',
          'a_{k ≠ j} = 0 – warunek idealnego dopasowania wszystkich niepobudzanych portów (brak odbić wracających z zewnątrz).',
          '|S₁₁|² + |S₂₁|² = 1 – bilans energii w bezstratnym dwuwrotniku: to, co nie zdołało przejść do wyjścia (|S₂₁|²), musiało wrócić z wejścia (|S₁₁|²).',
        ],
        tip: 'Nigdy nie myl kolejności indeksów S₂₁ i S₁₂! Zapamiętaj zasadę strzałki od prawej do lewej: w S₂₁ sygnał idzie z portu 1 do portu 2 (transmisja w przód), a w S₁₂ idzie z portu 2 do portu 1 (transmisja wstecz). Drugi indeks = wejście (nadawanie), pierwszy indeks = wyjście (odbiór)!',
        problem:
          'Analizator VNA wysłał falę testową wyłącznie do portu 2 (a₂ = 2 √W), podczas gdy port 1 zakończono idealnym obciążeniem 50 Ω (a₁ = 0). Na porcie 1 zmierzono falę wychodzącą b₁ = −j √W, a na porcie 2 nie wróciło nic (b₂ = 0). Które elementy macierzy S wyznaczono i jakie mają wartości?',
        steps: [
          'Skoro pobudzono wyłącznie port 2 (a₁ = 0), to z definicji S_{i2} = b_i / a₂ wyznaczamy całą DRUGĄ kolumnę macierzy S (czyli elementy S₁₂ i S₂₂).',
          'Liczymy transmisję wstecz (z 2 do 1): S₁₂ = b₁ / a₂ = −j / 2 = −j0,5. Jej moduł wynosi 0,5, a faza −90°.',
          'Liczymy odbicie na porcie 2: S₂₂ = b₂ / a₂ = 0 / 2 = 0 (port 2 jest idealnie dopasowany przy dopasowanym porcie 1).',
          'Żeby uzupełnić pierwszą kolumnę (S₁₁ oraz S₂₁), musisz powtórzyć pomiar w drugą stronę: pobudzić port 1 przy dopasowanym porcie 2.',
        ],
      },
      {
        id: 'straty',
        title: 'Straty odbiciowe, niedopasowania, transmisji i wtrąceniowe',
        metaphor:
          'Wyobraź sobie wiązkę światła o mocy 100%, która pada na przyciemnianą szybę. Część światła od razu odbija się od szyby w Twoją stronę (straty odbiciowe RL), więc przez powierzchnię wchodzi do szkła nieco mniej światła niż padło (straty niedopasowania ML). W środku szkła część energii zamienia się w ciepło (straty transmisji TL), a dopiero to, co zdoła wyjść z drugiej strony, decyduje o całkowitym przyciemnieniu szyby (straty wtrąceniowe IL).',
        text: [
          'Kiedy do wejścia dwuwrotnika o dopasowanym wyjściu doprowadzisz moc padającą P_{in}, tylko trzy rzeczy mogą się z nią wydarzyć: część P_r = P_{in}|S₁₁|² odbija się od wejścia z powrotem, część P_{out} = P_{in}|S₂₁|² wychodzi do odbiornika na wyjściu, a cała reszta P_{strat} = P_{in} − P_r − P_{out} zamienia się w ciepło wewnątrz układu.',
          'Żeby inżynierowie mogli łatwo operować tymi stosunkami dla bardzo małych i bardzo dużych ułamków, wszystko wyrażamy w decybelach (dB) i umawiamy się w definicjach strat na liczby DODATNIE (im większa strata w dB, tym większy spadek). I tak mamy cztery różne miary:',
          'Straty odbiciowe (RL – Return Loss) porównują moc padającą P_{in} z mocą odbitą P_r: RL = 10 log₁₀(P_{in}/P_r) = −20 log₁₀|S₁₁|. Uwaga na intuicję: tutaj duże RL (na przykład 30 dB) oznacza świetny wynik – bo odbicie było tysiąc razy mniejsze od fali padającej! Natomiast straty niedopasowania (ML – Mismatch Loss) sprawdzają, ile mocy zginęło z winy tego odbicia w porównaniu z mocą przyjętą (P_{in} − P_r): ML = −10 log₁₀(1 − |S₁₁|²).',
          'Straty transmisji (TL – Transmission Loss) mierzą wyłącznie pochłanianie wewnątrz układu (porównują moc przyjętą P_{in} − P_r z mocą na wyjściu P_{out}). Wreszcie najważniejsze w kartach katalogowych straty wtrąceniowe (IL – Insertion Loss) mówią, ile razy spadła moc na odbiorniku po włączeniu badanego urządzenia w porównaniu z bezpośrednim połączeniem dopasowanego źródła i odbiornika: IL = −20 log₁₀|S₂₁|. W tych dopasowanych warunkach całkowite straty rozkładają się idealnie na sumę dwóch etapów w decybelach: IL = ML + TL!',
        ],
        formula: String.raw`\mathrm{RL}=-20\log_{10}|S_{11}|,\qquad \mathrm{ML}=-10\log_{10}(1-|S_{11}|^2),\qquad \mathrm{IL}=-20\log_{10}|S_{21}|`,
        formulaNotes: [
          'RL [dB] (Return Loss) – stosunek mocy padającej do odbitej; przy idealnym dopasowaniu (|S₁₁| → 0) dąży do +∞ dB, a na wykresie VNA 20 log₁₀|S₁₁| ma po prostu przeciwny znak (np. wykres pokazuje −20 dB, więc RL = +20 dB).',
          'ML [dB] (Mismatch Loss) – ile mocy uciekło przez odbicie na wejściu; przy idealnym dopasowaniu ML = 0 dB.',
          'TL [dB] (Transmission Loss) – straty w środku układu: 10 log₁₀((P_{in} − P_r)/P_{out}).',
          'IL [dB] (Insertion Loss) – łączne straty po włączeniu urządzenia (przy dopasowaniu IL = ML + TL).',
        ],
        tip: 'Zapamiętaj dwa szybkie progi decybelowe dla mocy (10 log₁₀): strata 3 dB oznacza dokładnie połowę mocy (50%), strata 10 dB oznacza 10 razy mniej mocy (10%), a strata 20 dB oznacza 100 razy mniej mocy (1%). I pamiętaj: dla amplitud (|S₁₁|, |S₂₁|) przed logarytmem stoi 20, a dla stosunków mocy stoi 10!',
        problem:
          'Na wejście dwuwrotnika z dopasowanym odbiornikiem pada moc P_{in} = 1 W. Z wejścia odbija się z powrotem P_r = 0,1 W, a do odbiornika na wyjściu dociera P_{out} = 0,45 W. Oblicz wszystkie cztery miary strat w dB oraz sprawdź, ile watów straciło się wewnątrz układu.',
        steps: [
          'Najpierw bilans mocy: układ wpuścił do środka P_{przyjęta} = P_{in} − P_r = 1 − 0,1 = 0,9 W. Skoro na wyjście dotarło tylko 0,45 W, to wewnątrz rozproszyło się w cieple 0,9 − 0,45 = 0,45 W.',
          'Straty odbiciowe porównują padającą (1 W) z odbitą (0,1 W): RL = 10 log₁₀(1 / 0,1) = 10 log₁₀(10) = 10 dB.',
          'Straty niedopasowania porównują padającą (1 W) z przyjętą (0,9 W): ML = 10 log₁₀(1 / 0,9) ≈ 0,458 dB.',
          'Straty transmisji porównują przyjętą (0,9 W) z wyjściową (0,45 W, czyli dokładnie połową!): TL = 10 log₁₀(0,9 / 0,45) = 10 log₁₀(2) ≈ 3,01 dB.',
          'Straty wtrąceniowe porównują padającą (1 W) z wyjściową (0,45 W): IL = 10 log₁₀(1 / 0,45) ≈ 3,47 dB. Sprawdzenie: ML + TL = 0,458 + 3,010 = 3,468 dB ≈ 3,47 dB!',
        ],
      },
    ],
  },
];
