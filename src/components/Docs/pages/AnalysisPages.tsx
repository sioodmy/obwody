import React from 'react';
import { KatexMath } from '../../common/KatexMath';
import { Callout, CodeBlock, Kbd, SectionHeading } from '../DocsPrimitives';
import { LiveAnalysisDemo } from '../demos/LiveAnalysisDemo';
import type { DocsPageProps } from './StartPages';

export const MetodyAnalizyPage: React.FC<DocsPageProps> = ({
  theme,
  onSelectSection,
  onOpenPreset,
}) => {
  return (
    <div>
      <SectionHeading id="dwojnik-ab" pageId="metody-analizy" onSelectSection={onSelectSection}>
        Dwójnik A-B i dopasowanie mocy
      </SectionHeading>
      <p>
        Zakładka <strong>Dwójnik A-B</strong> zamienia dowolnie skomplikowaną sieć widzianą między dwoma zaciskami <code>A</code> i <code>B</code> w prosty dwuelementowy model (źródło plus jeden opór lub impedancja – szerzej wyjaśniamy to w <a href="#/docs/kurs-sieci#zrodla" className="docs-link">lekcji o źródłach zastępczych</a>). Aby uruchomić tę analizę, wstaw dwa zaciski narzędziem <Kbd>A</Kbd>
        (pierwsze dwa otrzymują automatycznie role <code>A</code> i <code>B</code>).
      </p>
      <ul>
        <li>
          <strong>Parametry zastępcze Thévenina i Nortona:</strong> napięcie biegu jałowego <code>E_g = V(A) - V(B)</code>,
          prąd zwarcia <code>I_g</code> oraz impedancja/rezystancja zastępcza <code>Z_g</code> (<code>R_g</code>) i admitancja <code>Y_g</code>.
        </li>
        <li>
          <strong>Redukcja symboliczna:</strong> dla sieci pasywnych program wyznacza dokładny wzór
          symboliczny <code>R_AB(R)</code> (np. <code>8R / 3</code>) albo transmitancję operatorową <code>Z_AB(s)</code> i <code>Z_AB(jω)</code>,
          wraz z opisem kolejnych redukcji szeregowych i równoległych krok po kroku.
        </li>
        <li>
          <strong>Dopasowanie na maksymalną moc czynną:</strong> gdy <KatexMath tex={String.raw`\mathrm{Re}(Z_g) > 0`} /> i <KatexMath tex={String.raw`\underline{E}_g \neq 0`} />,
          wyznaczana jest optymalna impedancja obciążenia <KatexMath tex={String.raw`Z_0 = Z_g^*`} />, moc dysponowana{' '}
          <KatexMath tex={String.raw`P_{\text{dys}} = \frac{|E_g|^2}{4\,\mathrm{Re}(Z_g)}`} /> oraz konkretne wartości elementów w gałęzi szeregowej i równoległej.
        </li>
      </ul>

      <Callout variant="tip" title="Sondy dwójnika w arkuszu obliczeniowym">
        Wszystkie wielkości wyliczone w zakładce Dwójnik A-B są od razu dostępne jako zmienne globalne w blokach
        matematycznych: <code>Z_AB</code>, <code>R_AB</code>, <code>Y_AB</code>, <code>Z_g</code>, <code>Y_g</code>,
        <code>E_g</code>, <code>I_g</code>, <code>P_max</code>, <code>P_dys</code> oraz <code>Z_0</code>.
      </Callout>

      <SectionHeading id="dwojnik-demo" pageId="metody-analizy" onSelectSection={onSelectSection}>
        Podgląd Dwójnika A-B na żywo
      </SectionHeading>
      <p>
        Przełączaj pomiędzy siecią sześciu rezystorów (z suwakiem parametru <code>R</code>) a układem AC
        ze źródłem sterowanym prądowym CCCS (<code>dopasowanie</code>):
      </p>

      <LiveAnalysisDemo mode="twoport" theme={theme} onOpenPreset={onOpenPreset} />

      <SectionHeading id="mnw-mpo-super" pageId="metody-analizy" onSelectSection={onSelectSection}>
        Metody MNW, MPO i Superpozycja
      </SectionHeading>
      <p>
        Zakładka <strong>MNW / MPO</strong> na dolnym pasku zamienia dowolny złożony schemat w czytelny układ równań krok po kroku – zamiast liczyć wszystko na piechotę, możesz od razu zobaczyć, skąd biorą się równania:
      </p>
      <ul>
        <li>
          <strong>MNW (Metoda Napięć Węzłowych):</strong> wyznacza „wysokości” (potencjały) węzłów względem wybranej masy <code>0 V</code>, układa bilanse prądów i rozwiązuje macierz <code>Y * V = I</code> (<a href="#/docs/kurs-metody#mnw" className="docs-link">wyjaśnienie w kursie</a>).
        </li>
        <li>
          <strong>MPO (Metoda Prądów Oczkowych):</strong> znajduje zamknięte pętle (oczka) i liczy krążące w nich prądy, co ułatwia obsługę wielu źródeł napięciowych. Najechanie na wiersz oczka w panelu podświetla odpowiadające mu gałęzie na schemacie (<a href="#/docs/kurs-metody#mpo" className="docs-link">wyjaśnienie w kursie</a>).
        </li>
        <li>
          <strong>Superpozycja:</strong> bada osobno wpływ każdego źródła niezależnego (pozostałe źródła napięciowe są zwarte, a prądowe rozwarte) i sumuje wyniki (<a href="#/docs/kurs-metody#superpozycja" className="docs-link">wyjaśnienie w kursie</a>).
        </li>
      </ul>

      <SectionHeading id="metody-demo" pageId="metody-analizy" onSelectSection={onSelectSection}>
        Podgląd MNW, MPO i Superpozycji
      </SectionHeading>

      <LiveAnalysisDemo mode="methods" theme={theme} onOpenPreset={onOpenPreset} />
    </div>
  );
};

export const LaplacePage: React.FC<DocsPageProps> = ({
  theme,
  onSelectSection,
  onOpenPreset,
}) => {
  return (
    <div>
      <SectionHeading id="kiedy-dziala-laplace" pageId="laplace" onSelectSection={onSelectSection}>
        Kiedy uruchamia się analiza Laplace’a
      </SectionHeading>
      <p>
        Stany nieustalone opisują to, co dzieje się w pierwszych chwilach po przełączeniu wyłącznika – gdy kondensatory i cewki stopniowo przechodzą ze starego stanu do nowego (podstawy tłumaczą lekcje <a href="#/docs/kurs-komutacja#pamiec" className="docs-link">o pamięci elementów</a> i <a href="#/docs/kurs-komutacja#operator" className="docs-link">o modelach operatorowych</a>). Tryb dla <code>t &gt;= 0</code> włącza się automatycznie w dowolnym z poniższych przypadków:
      </p>
      <ul>
        <li>Co najmniej jeden klucz SPST lub SPDT ma tryb komutacji w chwili <code>t = 0</code> (np. <code>close_at_t0</code>, <code>open_at_t0</code>, <code>1_to_2_at_t0</code>).</li>
        <li>Co najmniej jedno źródło używa trybu <code>Funkcja czasu f(t)</code>.</li>
        <li>Otwarta jest zakładka <strong>Laplace t &gt;= 0</strong> w panelu po prawej.</li>
        <li>Na planszy znajduje się wykres z serią <code>laplace_U(...)</code>, <code>laplace_I(...)</code>, <code>laplace_V(...)</code> lub typem <code>Zera i bieguny (s)</code>.</li>
      </ul>
      <p>
        Podczas aktywnej animacji stanów nieustalonych zegar symulacji startuje od chwili <code>t = -1.2 s</code>, pokazuje stan przed przełączeniem
        (<code>t &lt; 0</code>), a po przekroczeniu <code>t = 0</code> przełącza topologię i odtwarza dokładną odpowiedź analityczną.
      </p>

      <SectionHeading id="warunki-poczatkowe" pageId="laplace" onSelectSection={onSelectSection}>
        Warunki początkowe (t = 0-)
      </SectionHeading>
      <p>
        Na górze zakładki <strong>Laplace t &gt;= 0</strong> wybierasz globalny sposób wyznaczania energii początkowej w cewkach i kondensatorach:
      </p>
      <ul>
        <li>
          <strong>Stan ustalony dla t &lt; 0 (automatycznie):</strong> program najpierw rozwiązuje obwód dla topologii sprzed przełączenia (<code>t &lt; 0</code>)
          i wyznacza rzeczywiste wartości <code>i_L(0-)</code> oraz <code>u_C(0-)</code>.
        </li>
        <li>
          <strong>Warunki początkowe zerowe:</strong> przyjmuje <code>i_L(0-) = 0 A</code> oraz <code>u_C(0-) = 0 V</code>.
        </li>
        <li>
          <strong>Jawne nadpisanie na elemencie:</strong> zaznacz opcję <em>Jawny warunek początkowy</em> we właściwościach konkretnej cewki lub kondensatora,
          aby podać własną wartość liczbową lub zmienną z arkusza (np. <code>U0</code>).
        </li>
      </ul>

      <SectionHeading id="modele-i-impulsy" pageId="laplace" onSelectSection={onSelectSection}>
        Modele operatorowe i impuls Diraca
      </SectionHeading>
      <p>
        Dla każdej wybranej wielkości (<code>V(węzeł)</code>, <code>U(element)</code>, <code>I(element)</code>) panel Laplace’a wypisuje kolejno:
      </p>
      <ol>
        <li>Modele operatorowe gałęzi w dziedzinie <code>s</code> (impedancje <code>sL</code>, <code>1/(sC)</code> oraz źródła od warunków początkowych).</li>
        <li>Dokładną funkcję wymierną <code>F(s) = N(s) / D(s)</code> (z ewentualnym czynnikiem opóźnienia <code>e^(-as)</code>).</li>
        <li>Rozkład na ułamki proste.</li>
        <li>Odpowiedź czasową <code>f(t)</code> rozbitą na składową ustaloną i składową przejściową.</li>
      </ol>

      <Callout variant="warn" title="Przerwanie obwodu z cewką i impuls Diraca δ(t)">
        Jeśli klucz przerywa prąd płynący w cewce (lub zmienia sumę prądów w węźle cewek, jak w przykładzie <code>impuls-cewek</code>),
        skok prądu indukuje składową impulsową z dystrybucją Diraca <code>δ(t)</code>. Silnik wykrywa stopień licznika <code>deg(N) &gt;= deg(D)</code>,
        wyodrębnia część impulsową i oznacza przełączenie czerwoną etykietą <code>δ(t)</code> na schemacie.
      </Callout>

      <SectionHeading id="wymuszenia-czasowe" pageId="laplace" onSelectSection={onSelectSection}>
        Składnia wymuszeń f(t)
      </SectionHeading>
      <CodeBlock
        label="Przykłady wyrażeń dla źródeł w trybie Funkcja czasu f(t)"
        code={`10*u(t)
4*exp(-t)*1(t)
E*(1(t) - 1(t - T))
5*exp(-2*t)*sin(4*t)*1(t)
6*t*exp(-t)*u(t)`}
      />

      <SectionHeading id="laplace-demo" pageId="laplace" onSelectSection={onSelectSection}>
        Podgląd stanów nieustalonych na żywo
      </SectionHeading>
      <p>
        Przełączaj między skokiem RLC a komutacją przełącznika SPDT i wybieraj różne wielkości z listy po prawej stronie:
      </p>

      <LiveAnalysisDemo mode="laplace" theme={theme} onOpenPreset={onOpenPreset} />
    </div>
  );
};
