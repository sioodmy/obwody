import { chapters, courseIds } from './course/lessons';
import type { DocsPageId } from './docsRoute';

export interface DocsTocItem {
  id: string;
  label: string;
  level?: 2 | 3;
}

export interface DocsPageMeta {
  id: DocsPageId;
  group: string;
  title: string;
  description: string;
  toc: DocsTocItem[];
}

export interface DocsSidebarGroup {
  title: string;
  pages: DocsPageId[];
}

export interface DocsSearchItem {
  id: string;
  pageId: DocsPageId;
  sectionId?: string;
  title: string;
  category: string;
  snippet: string;
  keywords: string;
}

export interface SandboxPresetRow {
  id: string;
  expr: string;
  slider?: {
    enabled: boolean;
    min: number;
    max: number;
    step: number;
  };
}

export interface SandboxPreset {
  id: string;
  label: string;
  description: string;
  rows: SandboxPresetRow[];
}

export const DOCS_SIDEBAR_GROUPS: DocsSidebarGroup[] = [
  {
    title: 'Start',
    pages: ['wprowadzenie', 'szybki-start'],
  },
  { title: 'Kurs egzaminacyjny', pages: ['mapa-pojec', ...courseIds, 'kurs-egzamin'] },
  {
    title: 'Edytor i symulacja',
    pages: ['edytor-schematow', 'symulacja-i-sonda'],
  },
  {
    title: 'Analiza obwodów',
    pages: ['metody-analizy', 'laplace'],
  },
  {
    title: 'Arkusz i narzędzia',
    pages: ['arkusz', 'wykresy-i-notatki', 'sciaga'],
  },
];

export const DOCS_PAGES: DocsPageMeta[] = [
  {
    id: 'wprowadzenie',
    group: 'Start',
    title: 'Wprowadzenie',
    description:
      'Minimalistyczny canvas do zadań ze Wstępu do Teorii Obwodów: schematy DC/AC, metoda symboliczna, źródła sterowane, cewki sprzężone, stany nieustalone Laplace’a i reaktywny arkusz obliczeniowy.',
    toc: [
      { id: 'co-oblicza-obwody', label: 'Co oblicza obwody' },
      { id: 'podglad-na-zywo', label: 'Podgląd obwodu na żywo' },
      { id: 'uklad-interfejsu', label: 'Układ interfejsu' },
      { id: 'konwencje-i-zapis', label: 'Konwencje i zapis danych' },
    ],
  },
  {
    id: 'szybki-start',
    group: 'Start',
    title: 'Szybki start',
    description:
      'Od pustego arkusza do rozwiązanego obwodu, obliczeń symbolicznych i wykresu w pięciu krokach.',
    toc: [
      { id: 'piec-krokow', label: 'Pięć kroków na start' },
      { id: 'pierwszy-obwod', label: 'Pierwszy obwód na żywo' },
      { id: 'pierwsze-obliczenia', label: 'Pierwszy arkusz obliczeniowy' },
      { id: 'czeste-bledy', label: 'Najczęstsze pułapki' },
    ],
  },
  { id: 'mapa-pojec', title: 'Mapa pojęć i wykładów', group: 'Kurs egzaminacyjny',
    description: 'Prześledź związki między tematami teorii obwodów albo znajdź lekcję odpowiadającą stronie prezentacji lub notatek.',
    toc: [{ id: 'graf', label: 'Graf pojęć' }, { id: 'wyklady', label: 'Materiały z wykładów' }],
  },
  ...chapters.map(c => ({
    id: c.id, title: c.title, description: c.intro, group: 'Kurs egzaminacyjny',
    toc: [...c.topics.map(t => ({ id: t.id, label: t.title })), { id: 'laboratorium', label: 'Laboratorium' }, { id: 'quiz', label: 'Sprawdź się' }],
  })),
  { id: 'kurs-egzamin', title: 'Egzamin próbny', group: 'Kurs egzaminacyjny',
    description: 'Każdy losowany arkusz zawiera 12 zadań z generowanymi danymi oraz 3 pytania z banku kursu. Ćwicz na różnych obwodach, kierunkach pomiaru i obciążeniach. Po sprawdzeniu otrzymasz wynik, rozwiązania i odsyłacze do lekcji.',
    toc: [{ id: 'arkusz-probny', label: 'Arkusz próbny' }],
  },
  {
    id: 'edytor-schematow',
    group: 'Edytor i symulacja',
    title: 'Edytor schematów',
    description:
      'Katalog wszystkich 15 elementów, prowadzenie przewodów, polaryzacja pinów, źródła sterowane, sprzężenia magnetyczne M oraz klucze t = 0.',
    toc: [
      { id: 'katalog-elementow', label: 'Katalog 15 elementów' },
      { id: 'wstawianie-i-obrot', label: 'Wstawianie, obrót i przesuwanie' },
      { id: 'przewody-i-wezly', label: 'Przewody i węzły' },
      { id: 'polaryzacja-pinow', label: 'Polaryzacja pinów (0 i 1)' },
      { id: 'zrodla-niezalezne', label: 'Źródła niezależne (5 trybów)' },
      { id: 'zrodla-sterowane', label: 'Źródła sterowane i cewki sprzężone' },
      { id: 'klucze-i-zmienne', label: 'Klucze SPST/SPDT i zmienne' },
    ],
  },
  {
    id: 'symulacja-i-sonda',
    group: 'Edytor i symulacja',
    title: 'Symulacja na żywo i sonda',
    description:
      'Automatyczne tryby DC, AC i wieloczęstotliwościowy, animacja przepływu prądu, kolory potencjałów oraz sonda pomiarowa pod kursorem.',
    toc: [
      { id: 'tryby-symulacji', label: 'Tryby DC, AC i multi_freq' },
      { id: 'obwod-z-kluczem', label: 'Interaktywna symulacja z sondą' },
      { id: 'warstwy-fizyczne', label: 'Warstwy fizyczne na schemacie' },
      { id: 'transport-czasu', label: 'Pasek czasu i prędkość animacji' },
      { id: 'sonda-i-etykiety', label: 'Sonda pod kursorem i etykiety' },
    ],
  },
  {
    id: 'metody-analizy',
    group: 'Analiza obwodów',
    title: 'Dwójnik A-B, MNW, MPO',
    description:
      'Twierdzenie Thévenina i Nortona, symboliczne Z_AB(R) i Z_AB(s), dopasowanie mocy P_max oraz automatyczne układy równań MNW, MPO i superpozycji.',
    toc: [
      { id: 'dwojnik-ab', label: 'Dwójnik A-B i dopasowanie mocy' },
      { id: 'dwojnik-demo', label: 'Podgląd Dwójnika A-B na żywo' },
      { id: 'mnw-mpo-super', label: 'Metody MNW, MPO i Superpozycja' },
      { id: 'metody-demo', label: 'Podgląd MNW, MPO i Superpozycji' },
    ],
  },
  {
    id: 'laplace',
    group: 'Analiza obwodów',
    title: 'Stany nieustalone (Laplace)',
    description:
      'Analiza operatorowa dla t >= 0: warunki początkowe w t = 0-, modele w dziedzinie s, ułamki proste, składowa ustalona i przejściowa oraz impulsy Diraca.',
    toc: [
      { id: 'kiedy-dziala-laplace', label: 'Kiedy uruchamia się analiza Laplace’a' },
      { id: 'warunki-poczatkowe', label: 'Warunki początkowe (t = 0-)' },
      { id: 'modele-i-impulsy', label: 'Modele operatorowe i impuls Diraca' },
      { id: 'wymuszenia-czasowe', label: 'Składnia wymuszeń f(t)' },
      { id: 'laplace-demo', label: 'Podgląd stanów nieustalonych na żywo' },
    ],
  },
  {
    id: 'arkusz',
    group: 'Arkusz i narzędzia',
    title: 'Arkusz obliczeniowy',
    description:
      'Reaktywne bloki matematyczne w stylu SMath / Symbolical: jednostki SI, liczby zespolone, wskazy RMS, solve, linsolve, macierze, Laplace i odczyt sond ze schematu.',
    toc: [
      { id: 'podstawy-skladni', label: 'Tworzenie bloków i składnia' },
      { id: 'jednostki-si', label: 'Jednostki i przedrostki SI' },
      { id: 'zespolone-i-wskazy', label: 'Liczby zespolone, wskazy RMS i moc' },
      { id: 'rownania-i-macierze', label: 'Równania solve, linsolve i macierze' },
      { id: 'laplace-w-arkuszu', label: 'laplace() i ilaplace() w arkuszu' },
      { id: 'powiazanie-ze-schematem', label: 'Powiązanie dwukierunkowe ze schematem' },
      { id: 'piaskownica-matematyczna', label: 'Interaktywna piaskownica' },
    ],
  },
  {
    id: 'wykresy-i-notatki',
    group: 'Arkusz i narzędzia',
    title: 'Wykresy, notatki i pliki',
    description:
      'Cztery typy interaktywnych wykresów (czasowy, wskazowy, Bode, zera i bieguny), bloki notatek, zapis JSON oraz eksport schematu do SVG.',
    toc: [
      { id: 'cztery-typy-wykresow', label: 'Cztery typy wykresów na żywo' },
      { id: 'skladnia-serii', label: 'Składnia serii i sond na wykresie' },
      { id: 'obsluga-wykresu', label: 'Oś czasu, kursor i dekompozycja' },
      { id: 'notatki-i-pliki', label: 'Notatki, JSON, eksport SVG i motyw' },
    ],
  },
  {
    id: 'sciaga',
    group: 'Arkusz i narzędzia',
    title: 'Skróty, składnia i przykłady',
    description:
      'Pełna tabela skrótów klawiszowych, spis wbudowanych funkcji arkusza oraz katalog wszystkich 14 gotowych zadań do otwarcia jednym kliknięciem.',
    toc: [
      { id: 'skroty-klawiszowe', label: 'Skróty klawiszowe' },
      { id: 'spis-funkcji', label: 'Spis funkcji i operatorów' },
      { id: 'katalog-przykladow', label: 'Katalog gotowych zadań (14)' },
    ],
  },
];

export const DOCS_MATH_SANDBOX_PRESETS: SandboxPreset[] = [
  {
    id: 'quickstart',
    label: 'Szybki start (// i solve)',
    description: 'Podstawy jednostek SI, operatora równoległego // oraz rozwiązywania równań 1D.',
    rows: [
      { id: 'qs1', expr: 'R1 := 100 Ω', slider: { enabled: true, min: 10, max: 300, step: 10 } },
      { id: 'qs2', expr: 'R2 := 150 Ω' },
      { id: 'qs3', expr: 'R_eq := R1 // R2' },
      { id: 'qs4', expr: 'solve((6 // Rx) + Rx = 16, Rx)' },
    ],
  },
  {
    id: 'units',
    label: 'Jednostki SI i //',
    description: 'Przedrostki inżynierskie oraz obliczenia impedancji i dzielników.',
    rows: [
      { id: 'u1', expr: 'f := 50 Hz', slider: { enabled: true, min: 10, max: 400, step: 10 } },
      { id: 'u2', expr: 'w := 2*pi*f' },
      { id: 'u3', expr: 'C := 10 uF' },
      { id: 'u4', expr: 'Z_C := 1 / (j*w*C)' },
      { id: 'u5', expr: 'Z_par := 300 Ω // Z_C' },
      { id: 'u6', expr: 'vdiv(230 V, 100 Ω, 100 Ω + 300 Ω)' },
    ],
  },
  {
    id: 'phasors',
    label: 'Wskazy RMS i moc',
    description: 'Konwencja skuteczna RMS (10*sqrt(2) sin -> 10 V), wskaz, powrót do czasu i kompensacja.',
    rows: [
      { id: 'p1', expr: 'U := rms_sin(10*sqrt(2), 30°)' },
      { id: 'p2', expr: 'I := 2∠-15°' },
      { id: 'p3', expr: 'u_t := toTime(U, 100)' },
      { id: 'p4', expr: 'power(U, I)' },
      { id: 'p5', expr: 'C_komp := compensate(10000, 230, 0.7, 0.95, 50)' },
    ],
  },
  {
    id: 'solvers',
    label: 'solve, linsolve, macierze',
    description: 'Rozwiązywanie symboliczne z jednym parametrem R, układy równań i rachunek macierzowy.',
    rows: [
      { id: 's1', expr: 'solve(Rab = R + (6*R // Rab), Rab)' },
      { id: 's2', expr: 'linsolve([3*Ia - Ib = 19, -Ia + 2*Ib = -3], [Ia, Ib])' },
      { id: 's3', expr: 'A := [[3, -1], [-1, 2]]' },
      { id: 's4', expr: 'b := [19, -3]' },
      { id: 's5', expr: 'det(A)' },
      { id: 's6', expr: 'msolve(A, b)' },
    ],
  },
  {
    id: 'laplace',
    label: 'Laplace i ilaplace',
    description: 'Transformaty w przód i wstecz z przesunięciami 1(t - t0), impulsem Diraca i okresem.',
    rows: [
      { id: 'l1', expr: 'laplace(t*exp(-3*t)*sin(2*t)*1(t))' },
      { id: 'l2', expr: 'laplace(periodic(1(t) - 1(t - 1), 2))' },
      { id: 'l3', expr: 'f := ilaplace((2*s + 3)/(s^2 + s + 2))' },
      { id: 'l4', expr: 'h := ilaplace(6*exp(-2*s)/((s + 1)*(s + 4)))' },
      { id: 'l5', expr: 'h(3)' },
    ],
  },
];

export const DOCS_SEARCH_ITEMS: DocsSearchItem[] = [
  ...DOCS_PAGES.filter(p => p.group === 'Kurs egzaminacyjny').map(p => ({
    id: p.id, pageId: p.id, title: p.title, category: p.group, snippet: p.description, keywords: 'kurs egzamin nauka',
  })),
  ...chapters.flatMap(c => c.topics.map(t => ({
    id: c.id + '-' + t.id, pageId: c.id, sectionId: t.id, title: t.title,
    category: 'Lekcja', snippet: t.text[0], keywords: t.text.join(' '),
  }))),
  // Pages
  {
    id: 'page-wprowadzenie',
    pageId: 'wprowadzenie',
    title: 'Wprowadzenie',
    category: 'Strona',
    snippet: 'Przegląd możliwości programu, układ interfejsu i konwencje.',
    keywords: 'start obwody dc ac laplace arcusz symulator',
  },
  {
    id: 'page-szybki-start',
    pageId: 'szybki-start',
    title: 'Szybki start',
    category: 'Strona',
    snippet: 'Pięć kroków od pustego arkusza do symulacji, obliczeń i wykresu.',
    keywords: 'tutorial pierwszy obwod gnd przewody bledy',
  },
  {
    id: 'page-edytor-schematow',
    pageId: 'edytor-schematow',
    title: 'Edytor schematów',
    category: 'Strona',
    snippet: '15 elementów, przewody, polaryzacja pinów, źródła sterowane, sprzężenia M i klucze.',
    keywords: 'elementy rezystor cewka kondensator zrodlo klucz masa zacisk woltomierz amperomierz',
  },
  {
    id: 'page-symulacja-i-sonda',
    pageId: 'symulacja-i-sonda',
    title: 'Symulacja na żywo i sonda',
    category: 'Strona',
    snippet: 'Tryby DC, AC, multi_freq, animacja prądu, kolor potencjałów i sonda pod kursorem.',
    keywords: 'animacja prad potencjal sonda tooltip multi_freq harmoniczne',
  },
  {
    id: 'page-metody-analizy',
    pageId: 'metody-analizy',
    title: 'Dwójnik A-B, MNW, MPO',
    category: 'Strona',
    snippet: 'Thevenin, Norton, Z_AB(R), dopasowanie P_max oraz równania MNW, MPO i superpozycji.',
    keywords: 'thevenin norton dwojnik dopasowanie mnw mpo superpozycja oczka wezly',
  },
  {
    id: 'page-laplace',
    pageId: 'laplace',
    title: 'Stany nieustalone (Laplace)',
    category: 'Strona',
    snippet: 'Warunki początkowe t = 0-, modele operatorowe s, ułamki proste i delta Diraca.',
    keywords: 'laplace stany nieustalone komutacja klucz t=0 dirac delta 1(t)',
  },
  {
    id: 'page-arkusz',
    pageId: 'arkusz',
    title: 'Arkusz obliczeniowy',
    category: 'Strona',
    snippet: 'Jednostki SI, liczby zespolone, wskazy RMS, solve, linsolve, macierze i sondy V/U/I/Z/P.',
    keywords: 'smath matematyka wzory jednostki zespolone wskazy solve linsolve macierze ilaplace',
  },
  {
    id: 'page-wykresy-i-notatki',
    pageId: 'wykresy-i-notatki',
    title: 'Wykresy, notatki i pliki',
    category: 'Strona',
    snippet: 'Wykres czasowy, wskazowy, Bode, zera i bieguny, notatki, JSON oraz eksport SVG.',
    keywords: 'wykresy plot bode wskazowy polezero notatki json svg eksport zapis',
  },
  {
    id: 'page-sciaga',
    pageId: 'sciaga',
    title: 'Skróty, składnia i przykłady',
    category: 'Strona',
    snippet: 'Wszystkie skróty klawiszowe, funkcje arkusza oraz 14 gotowych zadań.',
    keywords: 'skroty klawisze sciaga przyklady zadania presety',
  },
  // Specific topics & functions
  {
    id: 'fn-solve',
    pageId: 'arkusz',
    sectionId: 'rownania-i-macierze',
    title: 'solve(lewa = prawa, x)',
    category: 'Funkcja',
    snippet: 'Rozwiązuje równanie 1D numerycznie lub symbolicznie względem jednego parametru R.',
    keywords: 'solve rownanie pierwiastki drabinka',
  },
  {
    id: 'fn-linsolve',
    pageId: 'arkusz',
    sectionId: 'rownania-i-macierze',
    title: 'linsolve([eq1, eq2], [x1, x2])',
    category: 'Funkcja',
    snippet: 'Rozwiązuje układ równań liniowych (rzeczywistych i zespolonych) i przypisuje zmienne.',
    keywords: 'linsolve uklad rownan liniowych macierz',
  },
  {
    id: 'fn-laplace',
    pageId: 'arkusz',
    sectionId: 'laplace-w-arkuszu',
    title: 'laplace(f(t)) i ilaplace(F(s))',
    category: 'Funkcja',
    snippet: 'Symboliczna transformata Laplace’a i odwrotna z rozkładem na ułamki proste oraz opóźnieniami.',
    keywords: 'laplace ilaplace invlaplace ulamki proste opoznienie periodic delta',
  },
  {
    id: 'fn-phasor',
    pageId: 'arkusz',
    sectionId: 'zespolone-i-wskazy',
    title: 'rms_sin, rms_cos, toTime, power, compensate',
    category: 'Funkcja',
    snippet: 'Konwersja wskazów skutecznych RMS, moc czynna/bierna/pozorna i dobór kondensatora.',
    keywords: 'rms_sin rms_cos phasor toTime power compensate moc bierna kompensacja',
  },
  {
    id: 'fn-probes',
    pageId: 'arkusz',
    sectionId: 'powiazanie-ze-schematem',
    title: 'Sondy V(A), U(R1), I(L), Z(C), P(R2), Z_AB, E_g, P_max',
    category: 'Powiązania',
    snippet: 'Odczyt wyników symulacji bezpośrednio w blokach matematycznych.',
    keywords: 'V U I Z P Z_AB R_AB Y_AB Z_g E_g I_g P_max P_dys Z_0',
  },
  {
    id: 'comp-controlled',
    pageId: 'edytor-schematow',
    sectionId: 'zrodla-sterowane',
    title: 'Źródła sterowane (VCVS, VCCS, CCVS, CCCS) i sprzężenie M',
    category: 'Schemat',
    snippet: 'Konfiguracja elementu sterującego, zwrotu +1/-1 oraz kropek cewek sprzężonych magnetycznie.',
    keywords: 'vcvs vccs ccvs cccs sterowane cewki sprzezone indukcja wzajemna kropki',
  },
  {
    id: 'comp-switches',
    pageId: 'edytor-schematow',
    sectionId: 'klucze-i-zmienne',
    title: 'Klucze SPST (K) i SPDT (S)',
    category: 'Schemat',
    snippet: 'Tryby statyczne i przełączanie w t = 0 (open_at_t0, close_at_t0, 1_to_2_at_t0).',
    keywords: 'klucz przelacznik spst spdt komutacja t=0',
  },
  {
    id: 'plot-types',
    pageId: 'wykresy-i-notatki',
    sectionId: 'cztery-typy-wykresow',
    title: 'Wykresy: czasowy, wskazowy, Bode, zera i bieguny',
    category: 'Wykresy',
    snippet: 'Składnia laplace_U(C), u(C), U(R1), log omega oraz klikanie osi czasu.',
    keywords: 'time phasor bode polezero laplace_U laplace_I laplace_V rezonans',
  },
  {
    id: 'sim-probe',
    pageId: 'symulacja-i-sonda',
    sectionId: 'sonda-i-etykiety',
    title: 'Sonda pomiarowa pod kursorem',
    category: 'Symulacja',
    snippet: 'Odczyt potencjału, prądu gałęzi i segmentu KCL oraz mocy po najechaniu na przewód lub element.',
    keywords: 'sonda tooltip chwilowe skuteczne kcl kierunek pradu',
  },
];
