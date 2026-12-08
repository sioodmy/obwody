import type { Chapter, Topic } from '../lessons';

export const battery: Topic = {
  id: 'pomiar-zrodla',
  title: 'Model akumulatora z dwóch pomiarów',
  metaphor:
    'Wyobraź sobie zmęczonego sprintera albo starą baterię w latarce. Na sucho, bez żadnego wysiłku, wszystko wygląda idealnie, ale kiedy bateria musi naprawdę popchnąć prąd przez żarówkę, część jej siły marnuje się w środku, więc napięcie na zewnątrz spada. Z dwóch zwykłych pomiarów miernikiem możemy obliczyć, jak bardzo bateria „męczy się” od wewnątrz.',
  text: [
    'Prawdziwy akumulator lub zasilacz nie zachowuje się jak idealne źródło z podręcznika, ponieważ jego wnętrze (elektrolit, płytki, cienkie przewody) stawia prądowi pewien opór. W praktyce przedstawiamy taki akumulator jako idealne źródło napięcia E połączone szeregowo z jednym ukrytym opornikiem wewnętrznym R_g.',
    'Gdy do zacisków akumulatora nic nie podłączysz (poza woltomierzem, który prawie nie pobiera prądu), przez opór wewnętrzny R_g nie płynie prąd. Skoro nie ma prądu, to na R_g nie powstaje żaden spadek napięcia, więc miernik pokazuje czyste E – tzw. napięcie biegu jałowego (lub siłę elektromotoryczną).',
    'Teraz podłącz do akumulatora znany odbiornik, na przykład opornik albo żarówkę, i zmierz napięcie ponownie. Zauważysz, że napięcie na zaciskach spadło z E do niższego U. Ta brakująca różnica E − U nie zniknęła bez śladu – odłożyła się właśnie na wewnętrznym oporniku R_g, przez który musiał przepłynąć prąd odbiornika I. Dzieląc stracone wolty przez płynący prąd, od razu dostajesz R_g.',
    'A co, jeśli nie możesz odłączyć obciążenia i oba pomiary wykonujesz z różnymi opornikami? Nadal wystarczy prosta arytmetyka: punkty (I₁, U₁) i (I₂, U₂) leżą na jednej prostej U = E − I · R_g. Jej nachylenie daje opór wewnętrzny R_g = (U₁ − U₂)/(I₂ − I₁), a po podstawieniu jednego z punktów natychmiast odzyskujesz napięcie jałowe E.',
  ],
  formula: String.raw`R_g=\frac{U_1-U_2}{I_2-I_1},\qquad E=U_1+I_1 R_g`,
  formulaNotes: [
    'E [V] – siła elektromotoryczna (napięcie idealnego źródła w środku modelu), mierzona na zaciskach, gdy nic nie pobiera prądu (I = 0).',
    'R_g [Ω] – opór wewnętrzny źródła; im jest większy, tym mocniej siada napięcie pod obciążeniem.',
    'U₁, U₂ [V] oraz I₁, I₂ [A] – dwa dowolne punkty pracy zmierzone na zaciskach źródła; gdy rośnie prąd (I₂ > I₁), napięcie maleje (U₂ < U₁).',
  ],
  tip: 'Jeśli pierwszy pomiar robisz na „pusto” (bez obciążenia), pamiętaj, że I₁ = 0 A. Wtedy wzór upraszcza się błyskawicznie: E = U₁, a R_g = (E − U₂)/I₂. Iloraz E/R_g mówi też od razu, jaki maksymalny prąd popłynie po zwarciu zacisków.',
  problem:
    'Nieobciążony akumulator ma na zaciskach 6,2 V. Po podłączeniu opornika 12 Ω napięcie na zaciskach spada do 6,0 V. Jakie napięcie pokaże woltomierz, gdy zamiast 12 Ω podłączysz opornik 5,8 Ω?',
  steps: [
    'Z pierwszego pomiaru bez obciążenia znamy od razu siłę elektromotoryczną: E = 6,2 V.',
    'Gdy podłączono odbiornik 12 Ω, zmierzono na nim U = 6,0 V. Z prawa Ohma prąd płynący przez odbiornik (a więc i przez wnętrze akumulatora) wynosi I = 6,0 V / 12 Ω = 0,5 A.',
    'Różnica między napięciem jałowym a napięciem pod obciążeniem to 6,2 V − 6,0 V = 0,2 V. Te 0,2 V straciło się na oporze wewnętrznym R_g przy prądzie 0,5 A, więc R_g = 0,2 V / 0,5 A = 0,4 Ω.',
    'Teraz podłączamy nowe obciążenie 5,8 Ω. Całkowity opór pętli to suma oporu wewnętrznego i nowego opornika: 0,4 Ω + 5,8 Ω = 6,2 Ω.',
    'Prąd w obwodzie wyniesie I = 6,2 V / 6,2 Ω = 1 A, a na zaciskach nowego odbiornika odłoży się U = 1 A · 5,8 Ω = 5,8 V.',
  ],
};

export const bridge: Topic = {
  id: 'mostek',
  title: 'Równowaga mostka i metoda uproszczeń',
  metaphor:
    'Wyobraź sobie dwie równoległe klatki schodowe o tej samej całkowitej wysokości – na przykład od parteru do drugiego piętra – połączone pośrodku poziomym korytarzem. Jeśli półpiętro po lewej leży na dokładnie tej samej wysokości co półpiętro po prawej, woda wylana w korytarzu nie popłynie w żadną stronę. Gdy tylko jedno półpiętro jest wyżej, korytarzem natychmiast rusza strumień.',
  text: [
    'Mostek (nazywany często mostkiem Wheatstone’a) składa się z dwóch pionowych gałęzi zasilanych z tego samego źródła oraz z jednej gałęzi poprzecznej łączącej ich środki A i B. Każda pionowa gałąź zachowuje się jak osobny dzielnik napięcia, dopóki przez poprzeczny mostek nie płynie prąd.',
    'Kiedy w środkowym oporniku między A i B prąd wynosi zero? Dokładnie wtedy, gdy punkt A i punkt B znajdują się na identycznym potencjale względem dolnego przewodu (V_A = V_B). Skoro nie ma różnicy potencjałów, to nie ma siły, która popychałaby ładunki przez środek.',
    'W stanie równowagi stosunek dolnego oporu do sumy w lewej gałęzi musi być równy temu samemu stosunkowi w prawej gałęzi. Po krótkim przekształceniu dostajesz słynny „warunek na krzyż”: iloczyn oporów leżących po przekątnych jest równy (R₁ · R₄ = R₂ · R₃). Co ważne, wartość samego środkowego opornika nie ma wtedy żadnego znaczenia – równie dobrze możesz go wyciąć albo zastąpić kawałkiem drutu, a napięcia w obwodzie się nie zmienią.',
    'A co zrobić, gdy warunek R₁ · R₄ = R₂ · R₃ nie jest spełniony? Wtedy mostek jest niezrównoważony i przez środek płynie prąd, więc nie wolno już traktować lewej i prawej strony osobno. Do policzenia takiego układu używasz transformacji trójkąta w gwiazdę, metody napięć węzłowych albo metody prądów oczkowych.',
  ],
  formula: String.raw`\frac{R_2}{R_1+R_2}=\frac{R_4}{R_3+R_4}\quad\Longleftrightarrow\quad R_1R_4=R_2R_3`,
  formulaNotes: [
    'R₁, R₃ [Ω] – górne rezystory w lewym i prawym ramieniu mostka.',
    'R₂, R₄ [Ω] – dolne rezystory w lewym i prawym ramieniu mostka.',
    'R₁ · R₄ = R₂ · R₃ – warunek równowagi („iloczyn na krzyż”): gdy zachodzi, potencjały V_A i V_B są równe, a prąd w poprzecznym oporniku wynosi dokładnie zero.',
  ],
  tip: 'Zanim zaczniesz układać długie równania albo zamieniać trójkąt w gwiazdę, sprawdź w głowie iloczyny na krzyż: R₁ · R₄ i R₂ · R₃. Jeśli są równe, po prostu skreśl środkową gałąź z rysunku – zadanie zamienia się w dwa zwykłe dzielniki.',
  problem:
    'Lewe ramię mostka tworzą rezystory R₁ = 2 kΩ (u góry) oraz R₂ = 3 kΩ (na dole). Prawe ramię ma R₃ = 4 kΩ u góry oraz nieznany opornik R₄ na dole. Jaką wartość musi mieć R₄, aby przy zasilaniu 10 V przez środkowy opornik nie płynął prąd?',
  steps: [
    'Zasilanie wynosi 10 V. W lewym dzielniku całkowity opór to 2 kΩ + 3 kΩ = 5 kΩ, więc na dolnym oporniku 3 kΩ panuje napięcie 10 V · (3 / 5) = 6 V. Punkt A ma potencjał 6 V.',
    'Aby przez gałąź środkową nie płynął prąd, punkt B po prawej stronie również musi mieć potencjał 6 V względem dolnego przewodu.',
    'Z warunku na krzyż R₁ · R₄ = R₂ · R₃ otrzymujemy 2 kΩ · R₄ = 3 kΩ · 4 kΩ, czyli R₄ = 12 / 2 = 6 kΩ.',
    'Szybkie sprawdzenie prawego dzielnika: przy R₃ = 4 kΩ i R₄ = 6 kΩ dolny opór stanowi 6 / (4 + 6) = 0,6 całości, co przy 10 V daje dokładnie 6 V w punkcie B.',
  ],
};

export const basicsChapters: Chapter[] = [
  {
    id: 'kurs-podstawy',
    title: 'Jak czytać schemat',
    intro: 'Zaczynamy zupełnie od zera – bez zakładania, że pamiętasz fizykę ze szkoły. Na prostych porównaniach z życia zrozumiesz, czym jest obwód, napięcie, prąd, opór i podstawowe elementy na schemacie.',
    topics: [
      {
        id: 'wstep-obwod',
        title: 'Zaczynamy od zera: czym jest obwód, prąd, napięcie i opór?',
        metaphor:
          'Wyobraź sobie zamkniętą instalację wodną w domu: jest w niej pompa, rury pełne wody i wąski kran pośrodku. Pompa nie „produkuje” wody z niczego – ona tylko pcha wodę, która już jest w rurach, wytwarzając ciśnienie. Wąski kran utrudnia ten ruch. W elektryczności pompa to bateria, woda w rurach to elektrony w drutach, ciśnienie to napięcie, tempo przepływu wody to prąd, a zwężenie rury to opór elektryczny.',
        text: [
          'Technika analogowa oraz teoria obwodów badają urządzenia elektryczne i elektroniczne, które wytwarzają, zmieniają albo przesyłają sygnały analogowe (czyli takie, które zmieniają się płynnie w czasie, jak dźwięk z mikrofonu czy napięcie w gniazdku). Aby analizować dowolny układ – od prostej latarki po wzmacniacz – zaczynamy od pojęcia obwodu elektrycznego.',
          'Obwód elektryczny to zamknięta pętla połączonych ze sobą elementów (na przykład baterii, przewodów i żarówki), która przenosi energię z jednego miejsca do drugiego. Słowo „zamknięta” jest tu kluczowe: jeśli przetniesz przewód choćby w jednym miejscu, prąd zatrzymuje się w całej pętli tak samo, jak woda w rurze z zakręconym zaworem. Prąd musi mieć drogę tam i z powrotem.',
          'W tej pętli działają trzy najważniejsze wielkości, które w 1826 roku powiązał ze sobą Georg Simon Ohm. Napięcie U (mierzone w woltach, V) to „siła nacisku”, czyli różnica ciśnień między biegunami baterii. Natężenie prądu I (w amperach, A) mówi, jak duży strumień ładunków płynie przez drut w każdej sekundzie. Rezystancja, czyli opór R (w omach, Ω), opisuje natomiast, jak mocno dany element hamuje ten przepływ i zamienia go na ciepło.',
          'Prawo Ohma ma bajecznie prosty sens: im mocniej pchasz (większe napięcie U), tym większy płynie prąd I; im węższa rura (większy opór R), tym prąd jest mniejszy. Stąd biorą się trzy równoważne wzory: U = I · R, I = U / R oraz R = U / I. Dla zwykłego opornika stosunek U/I jest zawsze stały – jeśli podwoisz napięcie na tym samym oporniku, prąd też dokładnie się podwoi.',
          'Czasami zamiast pytać, jak mocno element hamuje prąd, wygodniej zapytać, jak chętnie go przepuszcza. Tę „łatwość przepływu” (szerokość rury) nazywamy konduktancją G i mierzymy w simensach [S]. Jest ona zwykłą odwrotnością oporu: G = 1/R. Wtedy prawo Ohma zapisujemy bez dzielenia jako I = G · U – im większa konduktancja, tym więcej amperów płynie przy jednym wolcie napięcia.',
        ],
        formula: String.raw`U=I\cdot R,\qquad I=\frac{U}{R}=G\cdot U,\qquad G=\frac{1}{R}\;[\mathrm{S}]`,
        formulaNotes: [
          'U [V] – napięcie (różnica „ciśnień” między dwoma końcami elementu), mierzone w woltach.',
          'I [A] – natężenie prądu (ile ładunku przepływa w sekundę), mierzone w amperach.',
          'R [Ω] – rezystancja, czyli opór elektryczny (jak mocno element hamuje prąd), mierzony w omach.',
          'G [S] – konduktancja, czyli przewodność elektryczna (odwrotność oporu: 1/R), mierzona w simensach.',
        ],
        tip: 'Zapamiętaj prostą sztuczkę – „trójkąt Ohma”: U na górze, I oraz R na dole. Zakryj palcem to, czego szukasz: szukasz U → mnożysz I · R; szukasz I → dzielisz U / R; szukasz R → dzielisz U / I. Zwracaj też uwagę na przedrostki: 1 kΩ to 1000 Ω, a 1 mA to 0,001 A.',
        problem:
          'Do baterii o napięciu U₀ = 9 V podłączasz w zamkniętej pętli pojedynczy opornik R = 3 Ω. Jaki prąd popłynie w obwodzie i ile wynosi konduktancja tego opornika? Co się stanie z prądem, jeśli wymienisz opornik na dwa razy większy (6 Ω)?',
        steps: [
          'Z prawa Ohma obliczamy prąd: I = U₀ / R = 9 V / 3 Ω = 3 A. Przez każdy punkt tej zamkniętej pętli płyną więc 3 ampery.',
          'Konduktancja to odwrotność oporu: G = 1 / R = 1 / 3 Ω ≈ 0,333 S. Możemy sprawdzić: I = G · U₀ = (1/3) · 9 = 3 A.',
          'Gdy wstawimy opornik dwa razy większy (R = 6 Ω), droga staje się dwa razy trudniejsza, więc przy tym samym napięciu 9 V popłynie dwa razy mniejszy prąd: I = 9 V / 6 Ω = 1,5 A.',
        ],
      },
      {
        id: 'ladunek',
        title: 'Ładunek, potencjał, napięcie i strzałkowanie',
        metaphor:
          'Pomyśl o potencjale jak o wysokości nad poziomem morza, a o prądzie jak o liczbie rowerzystów przejeżdżających przez linię mety w każdej sekundzie. Napięcie to po prostu różnica wysokości między dwoma miastami – nie zależy od tego, jak wysoko jest poziom morza, tylko ile metrów trzeba zejść z punktu A do punktu B. A strzałki na schemacie to tylko umówione znaki drogowe mówiące, w którą stronę wynik uznajemy za dodatni.',
        text: [
          'Wszystko w przyrodzie zbudowane jest z cząstek, które mogą mieć ładunek elektryczny (mierzony w kulombach, C). Protony mają ładunek dodatni, a elektrony ujemny; ładunki tego samego znaku odpychają się, a przeciwnych przyciągają. Najważniejsza zasada brzmi jak prawo zachowania materii: ładunku nie można ani stworzyć z niczego, ani zniszczyć – można go tylko przesunąć z miejsca na miejsce (prawo zachowania ładunku).',
          'Gdy ładunki ruszają w jednym kierunku, mówimy o prądzie. Jeśli w każdej sekundzie przez przekrój drutu przepływa stała porcja ładunku, liczymy prąd stały I = Q / t. Jeden amper oznacza dokładnie jeden kulomb przepływający w ciągu jednej sekundy. Gdy tempo przepływu zmienia się z czasem, patrzymy na chwilową szybkość zmian: i(t) = dq(t)/dt, a zsumowanie (scałkowanie) tego prądu w czasie daje całkowity przeniesiony ładunek q. Historycznie przyjęto, że strzałka prądu pokazuje ruch ładunków dodatnich – mimo że w metalowych drutach naprawdę dryfują ujemne elektrony w stronę przeciwną.',
          'Potencjał elektryczny V w punkcie obwodu to energia potencjalna przypadająca na każdy kulomb ładunku (1 V = 1 J/C), liczona względem jednego wybranego zera zwanego masą (0 V). Napięcie U_AB między punktami A i B to różnica tych potencjałów: U_AB = V_A − V_B. Gdy przyłożysz czerwony przewód woltomierza do A, a czarny do B, odczyt U_AB mówi, o ile wyżej leży A od B. Jeśli wyjdzie minus (na przykład −3 V), oznacza to po prostu, że w rzeczywistości punkt B jest na wyższym potencjale niż A.',
          'Na schematach oba zwroty zaznaczamy strzałkami (tzw. strzałkowanie). Grot strzałki napięcia zawsze wskazuje zacisk, który umownie uznaliśmy za wyższy potencjał (plus). Grot strzałki prądu pokazuje kierunek, który uznajemy za dodatni przepływ. Jeśli na elemencie strzałki prądu i napięcia są skierowane PRZECIWNIE (prąd wpływa do grota napięcia, czyli do plusa), mamy konwencję odbiornikową i dla rezystora piszemy U = R · I. Jeśli strzałki wskazują w TĘ SAMĄ stronę, pojawia się minus: U = −R · I. W konwencji odbiornikowej moc p = u · i mówi, ile energii element pobiera; gdy wyjdzie ujemna, element w rzeczywistości oddaje energię do reszty obwodu.',
        ],
        formula: String.raw`i(t)=\frac{dq(t)}{dt},\quad q(t)=\int_{t_0}^{t}i(\tau)\,d\tau,\quad U_{AB}=V_A-V_B,\quad 1\,\mathrm V=1\,\mathrm{J/C}`,
        formulaNotes: [
          'i(t) [A] – chwilowy prąd jako szybkość przepływu ładunku q(t) [C] przez przekrój przewodu.',
          '∫ i(τ) dτ – pole pod wykresem prądu w czasie, czyli łączna ilość ładunku, która przepłynęła między t₀ a t.',
          'U_AB = V_A − V_B [V] – napięcie między punktami A i B; strzałka napięcia celuje grotem w punkt A (przyjęty plus).',
          'Konwencja odbiornikowa: prąd wpływa do zacisku z plusem, wtedy p = u · i > 0 oznacza pobieranie energii (grzanie), a p < 0 jej oddawanie.',
        ],
        tip: 'Ujemny wynik prądu lub napięcia w zadaniu to nie błąd! Oznacza jedynie, że w rzeczywistości prąd płynie odwrotnie do narysowanej strzałki albo potencjał na drugim końcu jest wyższy. Zawsze pilnuj znaku względem strzałek z rysunku.',
        problem:
          'Punkt A ma potencjał 2 V, a punkt B ma potencjał 5 V. Przez 4 sekundy stały prąd 0,5 A wpływa do zacisku A i wypływa z B. Jakie jest napięcie U_AB, ile ładunku przepłynęło i czy ten element pobiera, czy oddaje energię?',
        steps: [
          'Napięcie między A i B w konwencji odbiornikowej (od B do A, czyli ku zaciskowi, do którego wpływa prąd) wynosi U_AB = V_A − V_B = 2 V − 5 V = −3 V.',
          'W ciągu 4 sekund stały prąd 0,5 A przeniósł ładunek q = I · t = 0,5 A · 4 s = 2 C.',
          'Moc pobierana w konwencji odbiornikowej wynosi p = U_AB · I = (−3 V) · 0,5 A = −1,5 W. Przez 4 sekundy pobrana energia to W = p · t = (−1,5 W) · 4 s = −6 J.',
          'Znak minus oznacza, że w rzeczywistości ten dwójnik nie pobierał energii, lecz dostarczył 6 dżuli energii do reszty obwodu (tak zachowuje się bateria, gdy prąd wypływa z jej wyższego potencjału B).',
        ],
      },
      {
        id: 'topologia',
        title: 'Węzły, gałęzie, zwarcie, rozwarcie i dwa prawa Kirchhoffa',
        metaphor:
          'Wyobraź sobie rondo drogowe oraz górską wycieczkę w pętli. Na rondzie obowiązuje I prawo Kirchhoffa: samochody nie mogą zniknąć w asfalcie ani pojawić się znikąd, więc ile aut wjeżdża na rondo, dokładnie tyle samo musi z niego wyjechać. A II prawo Kirchhoffa to spacer w kółko po górach: jeśli wchodziłeś pod górę i schodziłeś w dół, ale wróciłeś dokładnie na start, to suma wszystkich podejść musi być równa sumie wszystkich zejść.',
        text: [
          'Zanim zapiszesz choć jedno równanie, naucz się dzielić rysunek na trzy proste części. Prześledź palcem idealny przewód na schemacie, aż natrafisz na element (opornik, źródło, cewkę). Cały taki spójny kawałek przewodu bez żadnych elementów po drodze to jeden węzeł – w każdym jego punkcie panuje dokładnie ten sam potencjał (jak ciśnienie w jednej szerokiej rurze). Gałąź to ciąg elementów łączący dwa sąsiednie węzły; w jednej gałęzi bez rozwidleń wszędzie płynie ten sam prąd. Oczko zaś to dowolna zamknięta pętla, w której wnętrzu nie przebiega żadna inna gałąź.',
          'Pierwsze prawo Kirchhoffa (KCL – prawo prądowe) wynika bezpośrednio z zasady zachowania ładunku: w każdym węźle obwodu i w każdej chwili suma prądów wpływających do węzła równa się sumie prądów z niego wypływających. Jeśli zapiszesz wszystkie prądy z wagą +1 dla wpływających i −1 dla wypływających, ich algebraiczna suma zawsze daje zero.',
          'Drugie prawo Kirchhoffa (KVL – prawo napięciowe) dotyczy zamkniętej pętli (oczka). Wybierasz kierunek spaceru wokół pętli (na przykład zgodnie ze wskazówkami zegara) i idziesz od elementu do elementu. Gdy idziesz zgodnie z kierunkiem spadku potencjału, wpisujesz spadek, a gdy idziesz przez baterię od minusa do plusa – wzrost. Po powrocie do punktu startowego wracasz do tej samej „wysokości”, więc algebraiczna suma wszystkich napięć wzdłuż pętli wynosi dokładnie zero.',
          'Przy okazji zapamiętaj dwa skrajne stany przewodu, które często mylą początkujących. Zwarcie to idealne połączenie drutem bez oporu: napięcie między jego końcami zawsze wynosi zero (U = 0), ale prąd może przez nie płynąć dowolnie duży – wyznacza go reszta obwodu. Rozwarcie to przecięty drut albo otwarty wyłącznik: prąd na pewno wynosi zero (I = 0), ponieważ nie ma którędy płynąć, ale między rozwartymi końcami jak najbardziej może istnieć napięcie (jak w pustym gniazdku ściennym)!',
        ],
        formula: String.raw`\sum_{k\in K} a_k i_k(t)=0\;\;(\text{KCL}),\qquad \sum_{k\in\mathfrak{L}} b_k u_k(t)=0\;\;(\text{KVL})`,
        formulaNotes: [
          'KCL (I prawo Kirchhoffa): K to zbiór gałęzi spotykających się w jednym węźle; a_k = +1 dla prądu wpływającego i −1 dla wypływającego (czyli suma wpływających = suma wypływających).',
          'KVL (II prawo Kirchhoffa): 𝔏 to zbiór gałęzi tworzących zamknięte oczko; b_k = +1 lub −1 zależnie od tego, czy strzałka napięcia na elemencie zgadza się z wybranym kierunkiem obiegu pętli.',
          'Zwarcie: U = 0 V, prąd I dowolny. Rozwarcie: I = 0 A, napięcie U dowolne.',
        ],
        tip: 'Najczęstszy błąd początkujących brzmi: „skoro tu nie płynie prąd (rozwarcie), to napięcie też wynosi zero”. To nieprawda! Na wyłączonym włączniku światła lub na pustym gniazdku prąd wynosi 0 A, ale między zaciskami wciąż jest napięcie sieci.',
        problem:
          'Źródło 9 V zasila szeregowy opornik 3 Ω, za którym rozwidlają się dwie gałęzie równoległe. Na obu tych gałęziach zmierzono napięcie 6 V. Pierwsza gałąź pobiera 0,25 A. Ile prądu płynie drugą gałęzią?',
        steps: [
          'Stosujemy II prawo Kirchhoffa do lewego oczka: źródło podnosi potencjał o 9 V, a za opornikiem zostaje 6 V. Na szeregowym oporniku 3 Ω musi więc spaść brakujące 9 V − 6 V = 3 V.',
          'Z prawa Ohma obliczamy prąd płynący przez ten szeregowy opornik przed rozgałęzieniem: I = 3 V / 3 Ω = 1 A.',
          'Teraz stosujemy I prawo Kirchhoffa w punkcie rozwidlenia: do węzła wpływa 1 A, a odpływa 0,25 A pierwszą gałęzią oraz nieznany prąd drugą gałęzią. Druga gałąź zabiera więc resztę: 1 A − 0,25 A = 0,75 A.',
        ],
      },
      {
        id: 'modele',
        title: 'Założenia teorii obwodów, elementy SLS i wielowrotniki',
        metaphor:
          'W zwykłej teorii obwodów robimy dokładnie to samo, co projektant mapy metra: nie rysujemy każdej cegły w tunelu ani czasu przejścia między peronami. Zakładamy, że przewody łączące to idealne punkty bez strat, a wszystkie zjawiska fizyczne zamykamy w małych „pudełkach”: grzejniku (rezystor), sprężystej komorze (kondensator) i ciężkim kole zamachowym (cewka).',
        text: [
          'Aby móc używać prostych praw Ohma i Kirchhoffa bez rozwiązywania trudnych równań fal elektromagnetycznych, teoria obwodów przyjmuje cztery uproszczenia: badamy mały obszar przestrzeni, zmiany pól są dość wolne (pola są tzw. kwazistacjonarne, czyli sygnał dociera wszędzie niemal natychmiast), przewody między elementami są idealne (mają zerowy opór i pomijalny przekrój), a same zjawiska są rozdzielone na konkretne pudełka – pole elektryczne zamykamy w kondensatorach, magnetyczne w cewkach, a zamianę energii w ciepło w rezystorach.',
          'W elementach zachodzą trzy procesy energetyczne: wytwarzanie energii (źródła), akumulacja (magazynowanie na później w cewkach i kondensatorach) oraz rozpraszanie (oddawanie ciepła w opornikach). Elementy, które potrafią tylko rozpraszać lub chwilowo magazynować energię (R, L, C), nazywamy pasywnymi. Elementy, które potrafią wzmacniać sygnał i sterować przepływem energii dzięki dodatkowemu zasilaniu (np. tranzystory czy wzmacniacze), to elementy aktywne.',
          'Najważniejszą klasę układów oznaczamy skrótem SLS – od słów Skupione, Liniowe i Stacjonarne. „Skupiony” oznacza, że element jest mały wobec długości fali sygnału, więc energia nie ucieka z niego w kosmos jako fala radiowa; gdy kabel jest za długi lub częstotliwość za wysoka (np. kabel koncentryczny dłuższy niż 10 cm przy 300 MHz albo linia energetyczna dłuższa niż 600 km przy 50 Hz), trzeba użyć modelu o stałych rozłożonych. „Liniowy” oznacza proporcjonalność (jak rezystor spełniający prawo Ohma – w przeciwieństwie do diody, która przewodzi tylko w jedną stronę). „Stacjonarny” oznacza, że parametry elementu nie zmieniają się w czasie: jeśli opornik ma dziś 10 Ω, to jutro też ma 10 Ω – odpowiedź na przesunięte o h wymuszenie x(t − h) jest dokładnie przesunięta o h i wynosi y(t − h).',
          'Trzy podstawowe elementy SLS pracują jak zgrana drużyna. Rezystor R zamienia energię elektryczną w ciepło bezpowrotnie (jednostronnie). Kondensator (o pojemności C w faradach, F) zachowuje się jak zbiornik z elastyczną gumową membraną: gromadzi ładunek i energię pola elektrycznego, tłumi nagłe skoki napięcia i służy do filtrowania sygnałów (i_C = C · du/dt). Induktor, czyli cewka (o indukcyjności L w henrach, H), działa jak ciężkie koło zamachowe: gromadzi energię w polu magnetycznym i stawia opór każdej nagłej zmianie prądu (u_L = L · di/dt). Na koniec zapamiętaj nazwy po liczbie wyprowadzeń: dwójnik (jednowrotnik) ma 2 zaciski, trójnik ma 3 (np. tranzystor), czwórnik (dwuwrotnik) ma 4 zaciski pogrupowane w parę wejściową i wyjściową (wrota), a wielowrotnik (wielobiegunnik) ma wiele takich par.',
        ],
        formula: String.raw`p_R=R i^2,\qquad u_L=L\frac{di}{dt},\quad W_L=\tfrac12 L i^2,\qquad i_C=C\frac{du}{dt},\quad W_C=\tfrac12 C u^2`,
        formulaNotes: [
          'p_R = R · i² [W] – moc zamieniana przez rezystor na ciepło; zawsze dodatnia (nie da się jej odzyskać z powrotem do obwodu).',
          'u_L = L · di/dt [V] oraz W_L = ½ L i² [J] – cewka reaguje napięciem tylko wtedy, gdy prąd się zmienia, i przechowuje energię w polu magnetycznym.',
          'i_C = C · du/dt [A] oraz W_C = ½ C u² [J] – przez kondensator płynie prąd tylko wtedy, gdy zmienia się na nim napięcie; energię przechowuje w polu elektrycznym.',
          'Częsty skrót SLS = Skupione (bez opóźnień falowych), Liniowe (bez zakrzywień jak w diodzie), Stacjonarne (parametry stałe w czasie).',
        ],
        tip: 'Nie myl słowa „stacjonarny” z „prądem stałym”! Układ jest stacjonarny, gdy jego elementy (np. wartości R, L, C) nie starzeją się ani nie falują z czasem. Na taki stacjonarny rezystor możesz podać szybko zmieniającą się sinusoidę – obwód nadal pozostaje stacjonarny.',
        problem:
          'Przez opornik 10 Ω przez 2 sekundy płynie prąd 0,2 A. Obok leży kondensator 20 mF naładowany do 2 V. Ile energii zamieniło się w ciepło na oporniku, a ile energii nadal siedzi zmagazynowanej w kondensatorze?',
        steps: [
          'Moc grzania rezystora wynosi p_R = R · i² = 10 Ω · (0,2 A)² = 10 · 0,04 = 0,4 W (czyli 0,4 dżula w każdej sekundzie).',
          'W ciągu 2 sekund na rezystorze zamieniło się w ciepło W_R = 0,4 W · 2 s = 0,8 J. Tej energii nie odzyskamy.',
          'Pojemność 20 mF to 0,020 F. Zmagazynowana w polu elektrycznym kondensatora energia wynosi W_C = ½ · C · u² = ½ · 0,020 F · (2 V)² = 0,040 J. Tę energię możesz odzyskać, podłączając do kondensatora na przykład diodę LED.',
        ],
      },
    ],
  },
  {
    id: 'kurs-sieci',
    title: 'Sieci rezystorów i źródła',
    intro: 'Nauczysz się zastępować całe plątaniny oporników i źródeł jednym prostym elementem albo dwuelementowym modelem zastępczym, tak aby reszta obwodu nawet nie zauważyła podmiany.',
    topics: [
      {
        id: 'dzielniki',
        title: 'Szereg, połączenie równoległe i dzielniki',
        metaphor:
          'Połączenie szeregowe to jedno zwężenie drogi za drugim – wszystkie samochody muszą pokonać oba korki po kolei, więc utrudnienia się dodają (R_z = R₁ + R₂). Połączenie równoległe to otwarcie drugiego pasa autostrady obok pierwszego: auta rozdzielają się na oba pasy, korek maleje, a łączny opór spada poniżej najmniejszego z oporów.',
        text: [
          'Gdy kilka oporników połączono szeregowo (jeden za drugim bez rozgałęzień), płynie przez nie ten sam prąd I. Napięcie zasilania rozdziela się między nie proporcjonalnie do ich oporów: większy opornik stawia większy opór i potrzebuje większego „ciśnienia”, więc zabiera większą część napięcia. Opornik zastępczy jest po prostu sumą: R_z = R₁ + R₂ + ... Taki układ dwóch oporników nazywamy dzielnikiem napięcia i używamy go choćby po to, by zmniejszyć duże napięcie do zakresu pomiarowego woltomierza.',
          'Gdy oporniki połączono równolegle (łączą dokładnie tę samą parę węzłów), oba mają na swoich końcach identyczne napięcie U. Tym razem dzieli się prąd: większa jego część chętnie wybierze łatwiejszą drogę, czyli mniejszy opór. Zamiast dodawać opory, dodajemy tutaj łatwości przepływu, czyli konduktancje: G_z = G₁ + G₂ + ..., skąd bierze się wzór 1/R_z = 1/R₁ + 1/R₂ + .... Dla pary dwóch oporników bardzo wygodny jest gotowy skrót: iloczyn przez sumę, R₁ ∥ R₂ = (R₁ · R₂)/(R₁ + R₂).',
          'Dzielnik prądu dla dwóch gałęzi równoległych łatwo pomylić z dzielnikiem napięcia: tutaj w liczniku stoi ten DRUGI opornik! Dzieje się tak dlatego, że mniejszy opór dostaje większy prąd. Jeśli gałęzi równoległych jest więcej (na przykład trzy: R₁, R₂, R₃), najwygodniej zamienić je na konduktancje G_k = 1/R_k – wtedy prąd każdej gałęzi to po prostu I_k = I · G_k / (G₁ + G₂ + G₃).',
          'Uważaj na bardzo ważną praktyczną pułapkę dzielnika napięcia: gdy do wyjścia dzielnika (na dolny opornik R₂) podłączysz jakikolwiek odbiornik R_{obc}, tworzy on z R₂ parę równoległą! Dolne ramię maleje z R₂ do R₂ ∥ R_{obc}, przez co napięcie na wyjściu zawsze trochę przysiada.',
        ],
        formula: String.raw`R_1\parallel R_2=\frac{R_1R_2}{R_1+R_2},\qquad U_2=U\frac{R_2}{R_1+R_2},\qquad I_1=I\frac{R_2}{R_1+R_2}=I\frac{G_1}{G_1+G_2}`,
        formulaNotes: [
          'R₁ ∥ R₂ – symbol połączenia równoległego; wynik zawsze jest mniejszy od mniejszego z obu oporników (na przykład 4 Ω ∥ 4 Ω = 2 Ω).',
          'U₂ – napięcie na dolnym oporniku R₂ w nieobciążonym dzielniku napięcia; im większe R₂ względem całości (R₁ + R₂), tym większą część U dostaje.',
          'I₁ – prąd płynący przez pierwszą gałąź w dzielniku dwóch oporów; zauważ, że w liczniku jest opór drugiej gałęzi R₂, a przy zapisie konduktancyjnym – własna konduktancja G₁.',
        ],
        tip: 'Szybka kontrola bez kalkulatora: dwa równe oporniki równolegle (R ∥ R) zawsze dają dokładnie połowę oporu (R/2), a trzy równe – jedną trzecią (R/3). Jeśli łączysz równolegle 100 Ω i 1 000 000 Ω, wynik będzie tylko odrobinkę mniejszy niż 100 Ω.',
        problem:
          'Źródło 12 V zasila dzielnik złożony z górnego opornika 2 kΩ i dolnego 4 kΩ. Ile pokaże woltomierz na dolnym oporniku 4 kΩ przed podłączeniem odbiornika 4 kΩ, a ile po jego podłączeniu?',
        steps: [
          'Bez obciążenia cały prąd płynie szeregowo przez 2 kΩ + 4 kΩ = 6 kΩ, więc wynosi 12 V / 6 kΩ = 2 mA. Na dolnym oporniku 4 kΩ odłoży się U₂ = 2 mA · 4 kΩ = 8 V (ze wzoru dzielnika: 12 · 4/(2+4) = 8 V).',
          'Po podłączeniu odbiornika 4 kΩ równolegle do dolnego ramienia powstaje para 4 kΩ ∥ 4 kΩ = (4 · 4)/(4 + 4) = 2 kΩ.',
          'Teraz górne ramię ma 2 kΩ i dolne ramię zastępcze również ma 2 kΩ, więc napięcie 12 V dzieli się dokładnie po połowie – woltomierz pokaże 6 V.',
          'W układzie płynie teraz prąd całkowity 12 V / 4 kΩ = 3 mA, który na dole dzieli się równo po 1,5 mA na oba oporniki 4 kΩ.',
        ],
      },
      {
        id: 'gwiazda',
        title: 'Trójkąt, gwiazda i nieskończona drabinka',
        metaphor:
          'Czasami na schemacie trzy oporniki spinają się w zamknięty trójkąt i nie są ani szeregowe, ani równoległe. Zamiana trójkąta w gwiazdę to rozplecenie tego węzła w „krzyżówkę” ze wspólnym środkiem. Z kolei nieskończona drabinka jest jak nieskończony pociąg towarowy: gdy odczepisz z przodu jeden wagon, za nim wciąż ciągnie się nieskończoność identycznych wagonów, więc opór reszty się nie zmienia!',
        text: [
          'Gdy między trzema punktami A, B i C nie da się zastosować zwykłych wzorów na szereg i równoległość (na przykład w niezrównoważonym mostku), pomaga zamiana trójkąta w gwiazdę (Δ → Y). W trójkącie każdy bok łączy bezpośrednio parę zacisków. W gwieździe zamiast boków prowadzisz trzy ramiona od zacisków A, B i C do jednego wspólnego punktu środkowego.',
          'Jak zapamiętać wzory bez wkuwania na ślepo? Aby obliczyć ramię gwiazdy przy zacisku A, mnóż dwa boki trójkąta, które dotykają punktu A, i podziel przez sumę wszystkich trzech boków trójkąta. Dla B i C robisz dokładnie to samo. W drugą stronę (Y → Δ): żeby dostać bok AB, dodaj wszystkie możliwe iloczyny par ramion (R_A R_B + R_B R_C + R_C R_A) i podziel przez ramię stojące naprzeciw boku AB, czyli R_C.',
          'Drugi klasyczny trik z Wykładu 1 to nieskończona drabinka rezystorów (układ łańcuchowy o nieskończonej liczbie powtarzających się ogniw). W rzeczywistości nikt nie zbuduje nieskończenie długiego układu, ale taki model świetnie przybliża bardzo długie linie albo kable złożone z setek jednakowych odcinków.',
          'Jak ją policzyć? Nazwij szukany opór wejściowy literą X (albo R_{AB}). Teraz zakryj pierwsze ogniwo od lewej. To, co zostało po prawej stronie, ma nadal nieskończenie wiele ogniw i wygląda identycznie jak cała drabinka – więc jego opór też wynosi X! Pozostaje zapisać zwykłe połączenie pierwszego ogniwa z oporem X i rozwiązać równanie kwadratowe. Ponieważ opór zwykłych rezystorów nie może być ujemny, zawsze wybierasz dodatni pierwiastek.',
        ],
        formula: String.raw`R_A=\frac{R_{AB}R_{CA}}{R_{AB}+R_{BC}+R_{CA}},\qquad R_{AB}=R_A+R_B+\frac{R_A R_B}{R_C}`,
        formulaNotes: [
          'R_A, R_B, R_C [Ω] – opory trzech ramion gwiazdy (Y) zbiegających się w punkcie środkowym.',
          'R_{AB}, R_{BC}, R_{CA} [Ω] – opory trzech boków trójkąta (Δ) rozpiętych między parami zacisków.',
          'Ważny przypadek szczególny: jeśli wszystkie trzy boki trójkąta są równe R_Δ, to każde ramię równoważnej gwiazdy jest 3 razy mniejsze (R_Y = R_Δ / 3).',
        ],
        tip: 'W zadaniach z nieskończoną drabinką uważaj na to, co stoi jako pierwsze przy wejściu! Jeśli najpierw jest opornik szeregowy R₁, to X = R₁ + (R₂ ∥ X). Jeśli od razu przy zaciskach jest opornik poprzeczny R₂, to równanie brzmi X = R₂ ∥ (R₁ + X). Kolejność daje różne wyniki!',
        problem:
          'Nieskończona drabinka zaczyna się w każdym ogniwie od szeregowego opornika R₁ = 2 Ω, za którym odchodzi w dół do wspólnej szyny opornik R₂ = 12 Ω (a dalej biegnie kolejna taka sama sekcja bez końca). Ile wynosi opór wejściowy całej drabinki?',
        steps: [
          'Oznaczamy szukany opór całej drabinki jako X. Po przejściu przez pierwszy szeregowy opornik 2 Ω prąd staje przed rozwidleniem: może popłynąć w dół przez 12 Ω albo dalej w prawo przez resztę nieskończonej drabinki, która ma opór równy znowu X.',
          'Zapisujemy więc równanie: X = 2 + (12 ∥ X), czyli X = 2 + (12 · X) / (12 + X).',
          'Mnożymy obie strony przez (12 + X), żeby pozbyć się ułamka: X(12 + X) = 2(12 + X) + 12X. Po rozwinięciu dostajemy 12X + X² = 24 + 14X, czyli X² − 2X − 24 = 0.',
          'Rozkładamy równanie na czynniki: (X − 6)(X + 4) = 0. Ponieważ opór zwykłych rezystorów musi być dodatni, odrzucamy −4 Ω i zostawiamy X = 6 Ω. Sprawdzenie: 12 ∥ 6 = 4 Ω, a po dodaniu pierwszych 2 Ω dostajemy 6 Ω – wszystko się zgadza!',
        ],
      },
      {
        id: 'zrodla',
        title: 'Źródła rzeczywiste, sterowane i zastępcze',
        metaphor:
          'Źródło autonomiczne (niezależne) to bateria albo gniazdko – ma swoją energię (chemiczną, mechaniczną czy świetlną) i samo pcha prąd w obwód. Źródło sterowane to natomiast zawór z pilotem: samo nie ma własnej woli, tylko pilnuje napięcia albo prądu w zupełnie innym miejscu obwodu i na tej podstawie ustala własne wyjście. A twierdzenia Thévenina i Nortona to przepis, jak schować dowolnie skomplikowaną sieć w małej czarnej skrzynce z tylko dwoma elementami.',
        text: [
          'Idealne źródło napięciowe o sile elektromotorycznej e(t) utrzymuje na swoich zaciskach dokładnie napięcie u(t) = e(t), niezależnie od tego, jaki prąd przez nie płynie. Gdy e(t) = 0, idealne źródło napięciowe staje się zwykłym zwarciem (zerowa różnica potencjałów). Idealne źródło prądowe wymusza z kolei dokładnie prąd i(t) = i_z(t) (tzw. wydajność prądową) przy dowolnym napięciu na zaciskach. Gdy i_z(t) = 0, nie puszcza żadnego prądu, czyli staje się rozwarciem.',
          'Prawdziwe źródła nie są idealne. Rzeczywiste źródło napięciowe to idealne źródło e(t) z małym opornikiem wewnętrznym R_w podłączonym szeregowo, przez co napięcie wyjściowe spada pod obciążeniem: u(t) = e(t) − i(t) · R_w. Rzeczywiste źródło prądowe ma opornik R_z (albo konduktancję) podłączony równolegle, przez co część prądu ucieka bokiem i na wyjście trafia i(t) = i_z(t) − u(t)/R_z. Twierdzenie Thévenina mówi, że KAŻDY liniowy obwód SLS między dwoma zaciskami A i B (o ile na samym wyjściu nie stoi szeregowo idealne źródło prądowe) można zastąpić jednym źródłem napięciowym E_g z szeregowym oporem R_g. Twierdzenie Nortona robi to samo w wersji równoległej: źródło prądowe I_{zw} równolegle z oporem R_g (lub konduktancją G_g), o ile na wyjściu nie stoi równolegle idealne źródło napięciowe.',
          'Jak wyznaczyć te dwa parametry „czarnej skrzynki”? Napięcie Thévenina E_g to napięcie zmierzone na rozwartych zaciskach A i B („napięcie biegu luzem”). Prąd Nortona J_N (lub I_{zw}) to prąd płynący przez drut zwierający zaciski A i B. Zawsze łączy je prosta zależność E_g = J_N · R_g. Aby wyznaczyć opór zastępczy R_g, wyłącz wszystkie źródła niezależne (napięciowe zastąp zwarciem, a prądowe rozwarciem) i zmierz opór między A i B.',
          'Czasami w obwodzie pojawiają się źródła sterowane – ich wielkość zależy proporcjonalnie od napięcia lub prądu w innej gałęzi. Mamy cztery odmiany: napięciowe sterowane napięciem (współczynnik bezwymiarowy β), napięciowe sterowane prądem (ρ w omach), prądowe sterowane napięciem (γ w simensach) oraz prądowe sterowane prądem (bezwymiarowy α). Gdy szukasz R_g w obecności źródeł sterowanych, NIE WOLNO ich wyłączać – wyłączasz tylko źródła niezależne, a do zacisków A i B przykładasz próbne źródło U_{pr}, mierzysz prąd I_{pr} i liczysz R_g = U_{pr}/I_{pr}.',
        ],
        formula: String.raw`E_{Th}=U_{\rm roz},\qquad J_N=I_{\rm zw},\qquad E_{Th}=J_N R_g,\qquad R_g=\left.\frac{U_{\rm pr}}{I_{\rm pr}}\right|_{\text{źr. niez. wył.}}`,
        formulaNotes: [
          'E_{Th} [V] – napięcie Thévenina (E_g), mierzone przy rozwartych zaciskach A i B.',
          'J_N [A] – prąd Nortona (I_{zw}), mierzony po zwarciu zacisków A i B.',
          'R_g [Ω] – rezystancja (w AC impedancja Z_g) widziana z zacisków A i B po wyzerowaniu wszystkich niezależnych źródeł.',
          'Ważne ograniczenia z wykładu: wyjściowa gałąź w modelu Thévenina nie może mieć w szeregu idealnego źródła prądowego, a w modelu Nortona równoległego idealnego źródła napięciowego. W modelu Nortona strzałka J_N wskazuje ten sam zacisk, gdzie Thévenin miał plus.',
        ],
        tip: 'Zapamiętaj regułę wyłączania źródeł niezależnych: wyzerować napięcie = 0 V = zrobić zwarcie (zwykły drut). Wyzerować prąd = 0 A = zrobić rozwarcie (przeciąć przewód). Źródła sterowane zawsze zostawiasz włączone!',
        problem:
          'Dwie gałęzie podłączono równolegle do wspólnych szyn (górnej i dolnej). Pierwsza ma baterię 12 V z szeregowym oporem 6 Ω, a druga baterię 6 V z szeregowym oporem 3 Ω (obie plusami w górę). Do tych szyn podłączasz odbiornik 2 Ω. Jakie napięcie powstanie na odbiorniku?',
        steps: [
          'Zamieniamy każdą gałąź źródłową z Thévenina na Nortona, żeby wygodnie połączyć je równolegle. Pierwsza daje źródło prądowe 12 V / 6 Ω = 2 A w górę z równoległym oporem 6 Ω.',
          'Druga gałąź daje źródło prądowe 6 V / 3 Ω = 2 A w górę z równoległym oporem 3 Ω.',
          'Teraz trzy elementy wiszą równolegle między tymi samymi szynami: dwa źródła 2 A pompują w górną szynę łącznie 2 A + 2 A = 4 A, a ich opory wewnętrzne łączą się równolegle: 6 Ω ∥ 3 Ω = (6 · 3)/(6 + 3) = 2 Ω.',
          'Po dołączeniu odbiornika 2 Ω całkowity opór między szynami spada do 2 Ω ∥ 2 Ω = 1 Ω. Cały prąd 4 A płynie przez ten wypadkowy 1 Ω, więc napięcie na szynach wynosi U = 4 A · 1 Ω = 4 V (a przez odbiornik 2 Ω płyną 2 A).',
        ],
      },
      bridge,
      battery,
    ],
  },
];
