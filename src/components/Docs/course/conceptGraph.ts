import { chapters } from './lessons';

export const topicIndex = new Map(chapters.flatMap(chapter => chapter.topics.map(topic =>
  [topic.id, { chapter: chapter.id, title: topic.title }] as const
)));

// Początkowy, ręcznie ułożony graf. Użytkownik może przeciągać węzły,
// dlatego pozycje nie są już siatką sztywnych kolumn i wierszy.
export const mapNodes = [
  { id: 'wstep-obwod', label: 'Obwód i prawo Ohma', x: 105, y: 60 },
  { id: 'ladunek', label: 'Ładunek i napięcie', x: 245, y: 120 },
  { id: 'topologia', label: 'Prawa Kirchhoffa', x: 105, y: 185 },
  { id: 'dzielniki', label: 'Dzielniki', x: 355, y: 65 },
  { id: 'zrodla', label: 'Źródła zastępcze', x: 520, y: 105 },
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
  ['wstep-obwod', 'ladunek', 'Napięcie mówi, ile energii niesie każdy kulomb ładunku, a prąd mówi, jak szybko ładunki płyną przez drut.'],
  ['wstep-obwod', 'topologia', 'W zamkniętej pętli prawo Ohma łączy się z dwoma bilansami prądów i napięć Kirchhoffa.'],
  ['wstep-obwod', 'dzielniki', 'Łączenie kilku oporników szeregowo lub równolegle to bezpośrednie rozwinięcie prawa Ohma.'],
  ['ladunek', 'topologia', 'Zasada zachowania ładunku daje I prawo Kirchhoffa, a różnica potencjałów prowadzi do II prawa Kirchhoffa.'],
  ['topologia', 'dzielniki', 'Bilans prądu w węźle i napięć w oczku pozwala wyprowadzić wzory dzielnika napięcia i prądu.'],
  ['dzielniki', 'zrodla', 'Opór wewnętrzny baterii i podłączony odbiornik działają razem dokładnie jak zwykły dzielnik napięcia.'],
  ['dzielniki', 'impedancja', 'W prądzie przemiennym dzielniki liczy się identycznie jak w prądzie stałym, tylko z liczbami zespolonymi (impedancjami).'],
  ['wskazy', 'impedancja', 'Podzielenie wskazu napięcia przez wskaz prądu daje impedancję Z, która łączy opór z przesunięciem w fazie.'],
  ['zrodla', 'moc', 'Po zamianie dowolnej sieci na prosty model Thévenina od razu widać, jaka maksymalna moc trafi do odbiornika.'],
  ['impedancja', 'moc', 'Aby odebrać najwięcej mocy w AC, musisz dobrać impedancję sprzężoną do źródła (skasować reaktancję).'],
  ['wskazy', 'filtr', 'Transmitancja filtra mówi, ile razy skróci się wskaz napięcia wejściowego i o jaki kąt się obróci.'],
  ['impedancja', 'macierze', 'Macierz Z rozszerza pojęcie impedancji z jednego elementu na czarną skrzynkę o dwóch parach zacisków.'],
  ['filtr', 'macierze', 'Gdy do macierzy czwórnika dopiszesz opór obciążenia, od razu wyliczysz transmitancję całego filtra.'],
  ['macierze', 'obciazenie', 'Podstawienie warunku odbiornika U₂ = Z_L(−I₂) do macierzy łańcuchowej mówi, jaki opór widzi generator na wejściu.'],
  ['macierze', 'laczenie', 'Kilka czwórników połączonych jeden za drugim opisujesz, mnożąc ich macierze T od źródła ku wyjściu.'],
  ['tem', 'rlgc', 'Ponieważ w długim kablu fala ma opóźnienie, każdy krótki odcinek musimy zamodelować rozłożoną indukcyjnością i pojemnością.'],
  ['rlgc', 'laczenie', 'Pojedynczy krótki plasterek linii działa jak mały czwórnik, a cały kabel jest długą kaskadą takich odcinków.'],
  ['rlgc', 'propagacja', 'Zapisanie praw Kirchhoffa dla cienkiego wycinka linii prowadzi wprost do prędkości fali, tłumienia i impedancji falowej.'],
  ['propagacja', 'transformacja', 'Fala odbita od końca kabla wraca z powrotem z tym samym tłumieniem i prędkością, zmieniając mierzoną impedancję.'],
  ['transformacja', 'wfs', 'Nakładanie się fali padającej i odbitej tworzy na linii maksima i minima napięcia, czyli falę stojącą.'],
  ['propagacja', 'fale-mocy', 'Zamiast zwykłych napięć i prądów rozdzielamy falę wpadającą do portu i falę z niego wychodzącą.'],
  ['transformacja', 'vna', 'Gdy drugi port jest idealnie dopasowany (nic z niego nie wraca), odbicie wejściowe to wprost parametr S₁₁.'],
  ['fale-mocy', 'vna', 'Analizator sieci VNA mierzy dokładnie stosunki fal wychodzących i padających na każdym porcie.'],
  ['vna', 'straty', 'Kwadraty |S₁₁| i |S₂₁| mówią wprost, jaka część mocy odbiła się od wejścia, a jaka dotarła do wyjścia.'],
  ['wfs', 'straty', 'Znając WFS, od razu obliczysz siłę odbicia |Γ| oraz straty odbiciowe (return loss) w decybelach.'],
];
