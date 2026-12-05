import { chapters } from './lessons';

export const topicIndex = new Map(chapters.flatMap(chapter => chapter.topics.map(topic =>
  [topic.id, { chapter: chapter.id, title: topic.title }] as const
)));

interface LectureSource {
  title: string;
  source: string;
  readings: [pages: string, ...topics: string[]][];
}

export const lectureSources: LectureSource[] = [
  { title: 'Wykład 1 · Podstawy obwodów', source: 'Tomasz Świątek, „Teoria Obwodów – notatki do wykładu 1”', readings: [
    ['2–6', 'ladunek', 'modele', 'topologia'], ['7–10', 'topologia', 'modele'], ['11–15', 'zrodla'],
    ['16–19', 'dzielniki', 'gwiazda'],
  ] },
  { title: 'Wykład 2 · Metoda symboliczna', source: 'Wiktor Dębek, „Teoria Obwodów. Metoda symboliczna”', readings: [
    ['3–5', 'wskazy', 'impedancja'], ['6–9', 'zrodla'], ['10–15', 'impedancja', 'dzielniki', 'oczka-ze-zrodlem'],
    ['16', 'wskazy'], ['17', 'filtr', 'dobor-rc'],
  ] },
  { title: 'Wykład 3 · Redukcja obwodu i moc', source: 'Karol Żachowski, „Notatka. Wykład nr 3”', readings: [
    ['3–7', 'mostek', 'dzielniki', 'gwiazda'], ['8–17', 'zrodla'], ['18', 'pomiar-zrodla'],
    ['19–26', 'moc', 'bilans'], ['27–30', 'bilans', 'moc'],
  ] },
  { title: 'Czwórniki', source: 'Prezentacja „Elementy teorii czwórników. Układy wielowrotowe”', readings: [
    ['2–6', 'macierze'], ['7–9', 'operator', 'obciazenie'], ['10–15', 'pomiary-wrot'],
    ['16–20', 'struktury'], ['21', 'obciazenie'], ['22–28', 'laczenie'], ['29–36', 'pomiary-wrot', 'kaskada-rlc'],
  ] },
  { title: 'Układy o stałych rozłożonych', source: 'Prezentacja „Układy o stałych rozłożonych”', readings: [
    ['2–12', 'tem', 'straty'], ['13–15', 'rlgc', 'propagacja'], ['16–20', 'transformacja'],
    ['21–25', 'wfs', 'transformacja'], ['26–28', 'straty'], ['29–31', 'fale-mocy', 'vna'],
    ['32–37', 'straty', 'vna'],
  ] },
];

// Początkowy, ręcznie ułożony graf. Użytkownik może przeciągać węzły,
// dlatego pozycje nie są już siatką sztywnych kolumn i wierszy.
export const mapNodes = [
  { id: 'topologia', label: 'Prawa Kirchhoffa', x: 100, y: 150 },
  { id: 'dzielniki', label: 'Dzielniki', x: 285, y: 68 },
  { id: 'zrodla', label: 'Źródła zastępcze', x: 475, y: 108 },
  { id: 'moc', label: 'Dopasowanie mocy', x: 660, y: 175 },
  { id: 'wskazy', label: 'Wskazy RMS', x: 178, y: 268 },
  { id: 'impedancja', label: 'Impedancja', x: 378, y: 212 },
  { id: 'filtr', label: 'Transmitancja', x: 125, y: 388 },
  { id: 'macierze', label: 'Macierze czwórnika', x: 560, y: 305 },
  { id: 'obciazenie', label: 'Impedancja wejściowa', x: 730, y: 245 },
  { id: 'laczenie', label: 'Kaskada', x: 750, y: 360 },
  { id: 'tem', label: 'Fala TEM', x: 120, y: 485 },
  { id: 'rlgc', label: 'Odcinek linii', x: 298, y: 458 },
  { id: 'propagacja', label: 'Propagacja', x: 455, y: 520 },
  { id: 'transformacja', label: 'Odbicie', x: 588, y: 470 },
  { id: 'wfs', label: 'Fala stojąca', x: 758, y: 512 },
  { id: 'fale-mocy', label: 'Fale mocy', x: 452, y: 382 },
  { id: 'vna', label: 'Parametry S', x: 622, y: 378 },
  { id: 'straty', label: 'Straty mocy', x: 820, y: 455 },
] as const;

export type MapId = typeof mapNodes[number]['id'];
export const connections: [MapId, MapId, string][] = [
  ['topologia', 'dzielniki', 'Bilans prądu w węźle i napięć w oczku daje równania dzielnika.'],
  ['dzielniki', 'zrodla', 'Rezystancja wewnętrzna i odbiornik dzielą napięcie źródła.'],
  ['dzielniki', 'impedancja', 'W AC dzielnik obliczasz na impedancjach zespolonych.'],
  ['wskazy', 'impedancja', 'Iloraz wskazów napięcia i prądu daje impedancję.'],
  ['zrodla', 'moc', 'Z modelu Thévenina wyznaczasz moc dysponowaną.'],
  ['impedancja', 'moc', 'Sprzężenie impedancji źródła wyznacza dopasowane obciążenie.'],
  ['wskazy', 'filtr', 'Transmitancja obraca i skaluje wskaz wejściowy.'],
  ['impedancja', 'macierze', 'Macierz Z uogólnia zależność napięcia od prądu na dwie pary zacisków.'],
  ['filtr', 'macierze', 'Z macierzy czwórnika i warunku obciążenia wyznaczasz transmitancję filtra.'],
  ['macierze', 'obciazenie', 'Po podstawieniu równania odbiornika macierz daje impedancję wejścia.'],
  ['macierze', 'laczenie', 'Macierze łańcuchowe kolejnych stopni mnożysz w kolejności połączenia.'],
  ['tem', 'rlgc', 'Energię pól w odcinku kabla reprezentują rozłożone indukcyjność i pojemność.'],
  ['rlgc', 'laczenie', 'Krótki odcinek jest czwórnikiem. Ich kaskada przybliża ciągłą linię.'],
  ['rlgc', 'propagacja', 'Równania telegrafistów dają prędkość fazową i tłumienie.'],
  ['propagacja', 'transformacja', 'Fala odbita pokonuje drogę powrotną z tą samą stałą propagacji.'],
  ['transformacja', 'wfs', 'Moduł odbicia wyznacza stosunek maksimum do minimum napięcia.'],
  ['propagacja', 'fale-mocy', 'Obu kierunkom propagacji przypisujesz osobne amplitudy fal.'],
  ['transformacja', 'vna', 'Przy dopasowaniu drugiego portu odbicie wejściowe mierzy S₁₁.'],
  ['fale-mocy', 'vna', 'Analizator wyznacza ilorazy fal wychodzących i padających.'],
  ['vna', 'straty', 'Kwadraty modułów S₁₁ i S₂₁ wskazują udziały mocy odbitej i przekazanej.'],
  ['wfs', 'straty', 'Z WFS wyliczysz moduł odbicia i return loss.'],
];
