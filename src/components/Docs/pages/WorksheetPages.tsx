import React, { useMemo, useState } from 'react';
import { ExternalLink, Search } from 'lucide-react';
import { PRESETS } from '../../../data/presets';
import { Callout, CodeBlock, Kbd, SectionHeading } from '../DocsPrimitives';
import { LiveMathSandbox } from '../demos/LiveMathSandbox';
import { LivePlotDemo } from '../demos/LivePlotDemo';
import type { DocsPageProps } from './StartPages';

export const ArkuszPage: React.FC<DocsPageProps> = ({ onSelectSection }) => {
  return (
    <div>
      <SectionHeading id="podstawy-skladni" pageId="arkusz" onSelectSection={onSelectSection}>
        Tworzenie bloków i składnia
      </SectionHeading>
      <p>
        Arkusz obliczeniowy działa bezpośrednio na tle canvasu obok schematu. Nowy blok matematyczny utworzysz
        przez dwuklik w puste tło, klawiszem <Kbd>M</Kbd> albo przyciskiem <code>Σ</code> na pasku narzędzi.
      </p>
      <ul>
        <li>
          <strong>Kolejna linia:</strong> naciśnięcie <Kbd>Enter</Kbd> podczas edycji zatwierdza bieżące wyrażenie
          i od razu tworzy kolejny blok 48 px niżej. <Kbd>Esc</Kbd> kończy edycję, a pusty blok znika po wyjściu.
        </li>
        <li>
          <strong>Kolejność topologiczna:</strong> nie ma znaczenia, w którym miejscu planszy stoi definicja zmiennej.
          Silnik buduje graf zależności i wylicza bloki w poprawnej kolejności (od góry do dołu przy braku zależności).
        </li>
        <li>
          <strong>Przypisania i funkcje:</strong> używaj <code>:=</code> lub <code>=</code> (np. <code>R1 = 100 Ω</code> albo
          <code>u(t) := 10*sin(2*t)</code>).
        </li>
        <li>
          <strong>Mnożenie niejawne i symbole Unicode:</strong> działają zapisy <code>2s</code>, <code>3sqrt(2)</code>,
          <code>(s+1)(s+2)</code>, <code>5e^(-2t)</code> oraz polskie znaki <code>π</code>, <code>ω</code>, <code>φ</code>,
          <code>√</code>, <code>∥</code>, <code>·</code>.
        </li>
        <li>
          <strong>Przecinek dziesiętny i suwak:</strong> poza nawiasami zapis <code>0,5</code> zamienia się na <code>0.5</code>
          (wewnątrz funkcji takich jak <code>solve(..., x)</code> używaj kropki, bo przecinek oddziela argumenty).
          Dla prostych przypisań liczbowych po zaznaczeniu bloku pojawia się ikona suwaka do płynnego strojenia wartości.
        </li>
      </ul>

      <SectionHeading id="jednostki-si" pageId="arkusz" onSelectSection={onSelectSection}>
        Jednostki i przedrostki SI
      </SectionHeading>
      <p>
        System analizuje wymiary elektryczne jako trójelementowy wektor <code>[V, A, s]</code>. Wyniki automatycznie
        upraszczają się do <code>Ω</code>, <code>S</code>, <code>W</code>, <code>H</code>, <code>F</code> lub <code>rad/s</code>.
        Dla liczb rzeczywistych o małym mianowniku (do 24) obok wyniku dziesiętnego wyświetlana jest podpowiedź ułamka zwykłego (np. <code>8/3</code>).
      </p>
      <div className="docs-table-wrap">
        <table className="docs-table">
          <thead>
            <tr>
              <th>Grupa</th>
              <th>Obsługiwane oznaczenia</th>
              <th>Przykłady</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Przedrostki mnożnikowe</td>
              <td><code>p</code> (10^-12), <code>n</code> (10^-9), <code>u</code> / <code>µ</code> (10^-6), <code>m</code> (10^-3), <code>k</code> (10^3), <code>M</code> (10^6), <code>G</code> (10^9)</td>
              <td><code>10u</code>, <code>4.7k</code>, <code>10.61 mH</code></td>
            </tr>
            <tr>
              <td>Jednostki elektryczne</td>
              <td><code>Ω</code> / <code>Ohm</code>, <code>V</code>, <code>A</code>, <code>H</code>, <code>F</code>, <code>W</code>, <code>VA</code>, <code>var</code>, <code>Hz</code>, <code>S</code></td>
              <td><code>100 Ω</code>, <code>50 Hz</code>, <code>220 nF</code></td>
            </tr>
            <tr>
              <td>Czas i kąty</td>
              <td><code>ms</code>, <code>us</code> / <code>µs</code>, <code>ns</code>, <code>sec</code>, <code>deg</code> / <code>°</code>, <code>rad</code></td>
              <td><code>20 ms</code>, <code>30°</code>, <code>-75*deg</code></td>
            </tr>
          </tbody>
        </table>
      </div>

      <SectionHeading id="zespolone-i-wskazy" pageId="arkusz" onSelectSection={onSelectSection}>
        Liczby zespolone, wskazy RMS i moc
      </SectionHeading>
      <p>
        Domyślna jednostka urojona to <code>j</code> (a także <code>i</code>, jeśli nie zdefiniujesz własnej zmiennej o nazwie <code>i</code>).
        Każdy wynik zespolony wyświetlany jest jednocześnie w postaci algebraicznej oraz wykładniczej/biegunowej.
      </p>
      <div className="docs-table-wrap">
        <table className="docs-table">
          <thead>
            <tr>
              <th>Zapis / funkcja</th>
              <th>Działanie</th>
              <th>Przykład</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><code>r∠phi</code> lub <code>r@phi</code></td>
              <td>Postać biegunowa liczby zespolonej (radiany lub <code>°</code>).</td>
              <td><code>12∠-105°</code>, <code>10@(pi/6)</code></td>
            </tr>
            <tr>
              <td><code>rms_sin(Um, phi)</code> / <code>phasor</code></td>
              <td>Wskaz skuteczny dla przebiegu <code>Um*sin(ωt + phi)</code>.</td>
              <td><code>rms_sin(10*sqrt(2), 30°)</code></td>
            </tr>
            <tr>
              <td><code>rms_cos(Um, phi)</code></td>
              <td>Wskaz skuteczny dla cosinusa (przesunięty o +90° względem sinusa).</td>
              <td><code>rms_cos(8*sqrt(2), 0)</code></td>
            </tr>
            <tr>
              <td><code>toTime(X_rms, omega)</code></td>
              <td>Zamienia wskaz skuteczny na funkcję czasu <code>√2 |X| sin(ωt + φ)</code> gotową do wykresu.</td>
              <td><code>u_t := toTime(U, 100)</code></td>
            </tr>
            <tr>
              <td><code>A // B</code> i <code>parallel(...)</code></td>
              <td>Połączenie równoległe rezystancji lub impedancji zespolonych.</td>
              <td><code>R1 // R2</code>, <code>parallel(Z1, Z2, Z3)</code></td>
            </tr>
            <tr>
              <td><code>vdiv(U, Z_x, Z_cal)</code> i <code>idiv(I, Z_x, Z_dr)</code></td>
              <td>Dzielnik napięcia oraz dzielnik prądu dla dwóch gałęzi równoległych.</td>
              <td><code>vdiv(24 V, 4 Ω, 12 Ω)</code></td>
            </tr>
            <tr>
              <td><code>power(U, I)</code></td>
              <td>Oblicza moc czynną <code>P</code>, bierną <code>Q</code>, pozorną <code>|S|</code>, <code>cos φ</code> oraz kąt <code>φ</code>.</td>
              <td><code>power(U(R2), I(R2))</code></td>
            </tr>
            <tr>
              <td><code>compensate(P, U, c1, c2, f)</code></td>
              <td>Dobiera pojemność kondensatora kompensującego z <code>cos φ1 = c1</code> do <code>c2</code>.</td>
              <td><code>compensate(10k, 230, 0.7, 0.95, 50)</code></td>
            </tr>
            <tr>
              <td><code>re</code>, <code>im</code>, <code>abs</code>, <code>arg</code>, <code>argdeg</code>, <code>conj</code></td>
              <td>Część rzeczywista, urojona, moduł, faza [rad / °] i sprzężenie.</td>
              <td><code>argdeg(6 + 8j)</code></td>
            </tr>
          </tbody>
        </table>
      </div>

      <SectionHeading id="rownania-i-macierze" pageId="arkusz" onSelectSection={onSelectSection}>
        Równania solve, linsolve i macierze
      </SectionHeading>
      <ul>
        <li>
          <strong><code>solve(lewa = prawa, x)</code>:</strong> znajduje rzeczywiste pierwiastki równania 1D (bisekcja + Newton-Raphson).
          Gdy w równaniu występuje jeden niezdefiniowany parametr (np. <code>R</code>), automatycznie wylicza wynik symboliczny proporcjonalny do tego parametru, np. <code>solve(Rab = R + (6*R // Rab), Rab)</code> daje <code>Rab = 3R</code>.
        </li>
        <li>
          <strong><code>linsolve([eq1, eq2, ...], [x1, x2, ...])</code>:</strong> rozwiązuje układ równań liniowych o współczynnikach rzeczywistych lub zespolonych i od razu zapisuje wyznaczone zmienne w arkuszu.
        </li>
        <li>
          <strong>Macierze i wektory:</strong> zapisujesz je w nawiasach kwadratowych <code>[[a, b], [c, d]]</code> lub jako wektor kolumnowy <code>[b1, b2]</code>.
          Dostępne są działania <code>+</code>, <code>-</code>, <code>*</code> oraz funkcje <code>det(A)</code>, <code>inv(A)</code> i <code>msolve(A, b)</code>.
        </li>
      </ul>

      <SectionHeading id="laplace-w-arkuszu" pageId="arkusz" onSelectSection={onSelectSection}>
        laplace() i ilaplace() w arkuszu
      </SectionHeading>
      <ul>
        <li>
          <strong><code>laplace(f(t))</code> (alias <code>L(...)</code>):</strong> wyznacza transformatę Laplace’a. Obsługuje skok jednostkowy
          <code>1(t)</code> lub <code>u(t)</code>, przesunięcia czasowe <code>1(t - t0)</code>, wielomiany <code>t^n</code>, <code>exp(a*t)</code>,
          <code>sin</code>, <code>cos</code>, impuls <code>delta(t)</code>, symbole <code>sin(w0*t + phi)</code> oraz funkcje okresowe <code>periodic(f, T)</code>.
        </li>
        <li>
          <strong><code>ilaplace(F(s))</code> (alias <code>invlaplace(...)</code>):</strong> wyznacza oryginał w czasie <code>t &gt;= 0</code>,
          rozkład na ułamki proste, podział na część ustaloną i przejściową oraz opóźnienia <code>exp(-a*s)</code>.
        </li>
        <li>
          <strong>Wywołanie wyniku jako funkcji:</strong> przypisany wynik <code>f := ilaplace(...)</code> możesz od razu
          wyliczać w punkcie <code>f(2.5)</code> albo narysować na wykresie podając serię <code>f(t)</code>.
        </li>
      </ul>

      <SectionHeading id="powiazanie-ze-schematem" pageId="arkusz" onSelectSection={onSelectSection}>
        Powiązanie dwukierunkowe ze schematem
      </SectionHeading>
      <p>
        Arkusz i schemat wymieniają dane w obie strony przy każdym przeliczeniu:
      </p>
      <CodeBlock
        label="Kierunek 1: Zmienne z arkusza sterują elementami schematu"
        code={`w := 2
R1 := 2 Ω
// W polu wartości rezystora R1 wpisujesz po prostu "R1" lub "2*R1",
// a w polu pulsacji źródła wpisujesz "w".`}
      />
      <CodeBlock
        label="Kierunek 2: Sondy w arkuszu czytają wyniki symulacji ze schematu"
        code={`V(A)       // potencjał węzła lub zacisku A
U(R2)      // napięcie zespolone / DC na elemencie R2
I(L1)      // prąd elementu L1
Z(C1)      // impedancja elementu C1 w aktualnej pulsacji
P(R2)      // moc czynna elementu R2
Z_AB       // zastępcza impedancja dwójnika A-B (także R_AB, Y_AB, Z_g, E_g, I_g, P_max, Z_0)`}
      />

      <SectionHeading id="piaskownica-matematyczna" pageId="arkusz" onSelectSection={onSelectSection}>
        Interaktywna piaskownica
      </SectionHeading>
      <p>
        Przełączaj zakładki tematyczne i modyfikuj dowolne wyrażenie poniżej. Obliczenia wykonuje ten sam silnik co na canvasie:
      </p>

      <LiveMathSandbox
        title="Piaskownica wszystkich funkcji arkusza"
        initialPresetId="units"
        showPresetTabs={true}
      />
    </div>
  );
};

export const WykresyINotatkiPage: React.FC<DocsPageProps> = ({
  onSelectSection,
  onOpenPreset,
}) => {
  return (
    <div>
      <SectionHeading id="cztery-typy-wykresow" pageId="wykresy-i-notatki" onSelectSection={onSelectSection}>
        Cztery typy wykresów na żywo
      </SectionHeading>
      <p>
        Narzędzie Wykres (<Kbd>P</Kbd>) wstawia na planszę interaktywny panel SVG z czterema trybami pracy.
        Przełączaj zakładki poniżej, aby przetestować każdy typ na prawdziwych obwodach:
      </p>

      <LivePlotDemo onOpenPreset={(id) => onOpenPreset(id)} />

      <SectionHeading id="skladnia-serii" pageId="wykresy-i-notatki" onSelectSection={onSelectSection}>
        Składnia serii i sond na wykresie
      </SectionHeading>
      <div className="docs-table-wrap">
        <table className="docs-table">
          <thead>
            <tr>
              <th>Wyrażenie serii</th>
              <th>Obsługiwany wykres</th>
              <th>Znaczenie</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><code>u(C)</code>, <code>i(L)</code>, <code>V(A)</code>, <code>p(R2)</code></td>
              <td>Czasowy</td>
              <td>Chwilowe napięcie elementu, prąd gałęzi, potencjał węzła lub moc chwilowa z symulacji ustalonej.</td>
            </tr>
            <tr>
              <td><code>laplace_U(C)</code>, <code>laplace_I(L)</code>, <code>laplace_V(A)</code></td>
              <td>Czasowy, Zera-bieguny</td>
              <td>Analityczna odpowiedź nieustalona dla <code>t &gt;= 0</code> (lub rozkład zer i biegunów w dziedzinie <code>s</code>).</td>
            </tr>
            <tr>
              <td><code>U(R1)</code>, <code>I(L)</code>, <code>Z(C)</code></td>
              <td>Wskazowy, Bode</td>
              <td>Wskazy zespolone na płaszczyźnie Gaussa lub charakterystyka częstotliwościowa w funkcji pulsacji <code>ω</code>.</td>
            </tr>
            <tr>
              <td><code>f(t)</code>, <code>sin(2*t)*1(t)</code>, <code>E*(1(t)-1(t-T))</code></td>
              <td>Czasowy</td>
              <td>Dowolna funkcja z arkusza (w tym przypisane <code>ilaplace</code> i <code>toTime</code>) lub wyrażenie względem <code>t</code>.</td>
            </tr>
            <tr>
              <td><code>1 / (1 + j*w*0.5)</code></td>
              <td>Bode</td>
              <td>Dowolna funkcja zespolona zmiennej <code>w</code> lub <code>omega</code>.</td>
            </tr>
          </tbody>
        </table>
      </div>

      <SectionHeading id="obsluga-wykresu" pageId="wykresy-i-notatki" onSelectSection={onSelectSection}>
        Oś czasu, kursor i dekompozycja
      </SectionHeading>
      <ul>
        <li>
          <strong>Kliknięcie na wykres czasowy:</strong> przestawia bieżący czas symulacji <code>simClock</code> dokładnie na wybraną chwilę <code>t</code>.
          Pionowy znacznik przesuwa się synchronicznie z animacją na schemacie.
        </li>
        <li>
          <strong>Celownik pomiarowy:</strong> najechanie kursorem na wykres czasowy wyświetla dokładne wartości wszystkich serii w punkcie pod kursorem.
        </li>
        <li>
          <strong>Dekompozycja Laplace’a:</strong> dla serii <code>laplace_*</code> oraz przypisanych wyników <code>ilaplace</code> wykres rysuje dodatkowo
          przerywaną linią składową ustaloną (turkusową) i przejściową (bursztynową).
        </li>
        <li>
          <strong>Skala i rozmiar:</strong> w ustawieniach wykresu (ikona koła zębatego) zmienisz zakres osi (<code>t min/max</code> lub <code>ω min/max</code>),
          skalę logarytmiczną <code>log ω</code> dla charakterystyki Bodego, a dolny prawy uchwyt pozwala dowolnie zmienić wymiary ramki.
        </li>
      </ul>

      <SectionHeading id="notatki-i-pliki" pageId="wykresy-i-notatki" onSelectSection={onSelectSection}>
        Notatki, JSON, eksport SVG i motyw
      </SectionHeading>
      <ul>
        <li>
          <strong>Notatki tekstowe (<Kbd>T</Kbd>):</strong> swobodne bloki tekstu na canvasie. Dwuklik uruchamia edycję,
          prawy dolny róg pola pozwala zmieniać rozmiar, a zaznaczony blok usuniesz klawiszem <Kbd>Delete</Kbd>.
        </li>
        <li>
          <strong>Zapisz / Wczytaj JSON:</strong> eksportuje kompletny stan planszy (schemat, bloki matematyczne, wykresy, notatki, ustawienia widoku)
          do pliku <code>.json</code> lub wczytuje zapisany wcześniej arkusz.
        </li>
        <li>
          <strong>Eksport schematu SVG:</strong> zapisuje czystą grafikę wektorową <code>.svg</code> z osadzonymi kolorami aktualnego motywu,
          gotową do wklejenia do sprawozdania lub prezentacji.
        </li>
        <li>
          <strong>Motyw jasny i ciemny:</strong> przycisk księżyca/słońca w lewym górnym rogu przełącza paletę kolorów zarówno w symulatorze, jak i w dokumentacji.
        </li>
      </ul>
    </div>
  );
};

export const SciagaPage: React.FC<DocsPageProps> = ({
  onSelectSection,
  onOpenPreset,
}) => {
  const [filterText, setFilterText] = useState('');
  const presets = useMemo(() => PRESETS.filter((p) => p.id !== 'blank'), []);

  const filteredPresets = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return presets;
    return presets.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.subtitle.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q)
    );
  }, [filterText, presets]);

  return (
    <div>
      <SectionHeading id="skroty-klawiszowe" pageId="sciaga" onSelectSection={onSelectSection}>
        Skróty klawiszowe
      </SectionHeading>
      <div className="docs-table-wrap">
        <table className="docs-table">
          <thead>
            <tr>
              <th>Skrót</th>
              <th>Akcja</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><Kbd>V</Kbd></td>
              <td>Narzędzie Zaznacz / Przesuń</td>
            </tr>
            <tr>
              <td><Kbd>W</Kbd></td>
              <td>Rysowanie przewodu (można też kliknąć dowolny pin elementu)</td>
            </tr>
            <tr>
              <td><Kbd>R</Kbd> / <Kbd>L</Kbd> / <Kbd>C</Kbd></td>
              <td>Rezystor / Cewka / Kondensator</td>
            </tr>
            <tr>
              <td><Kbd>E</Kbd> / <Kbd>J</Kbd></td>
              <td>Źródło napięciowe / Źródło prądowe</td>
            </tr>
            <tr>
              <td><Kbd>K</Kbd> / <Kbd>S</Kbd></td>
              <td>Klucz SPST / Przełącznik SPDT</td>
            </tr>
            <tr>
              <td><Kbd>G</Kbd> / <Kbd>A</Kbd></td>
              <td>Masa GND / Zacisk pomiarowy A lub B</td>
            </tr>
            <tr>
              <td><Kbd>M</Kbd> / <Kbd>P</Kbd> / <Kbd>T</Kbd></td>
              <td>Blok matematyczny (lub dwuklik na tło) / Wykres / Notatka</td>
            </tr>
            <tr>
              <td><Kbd>Tab</Kbd> lub <Kbd>Q</Kbd> lub PPM</td>
              <td>Obrót wybranego lub wstawianego elementu o 90°</td>
            </tr>
            <tr>
              <td><Kbd>F</Kbd></td>
              <td>Odwrócenie polaryzacji zaznaczonego elementu o 180°</td>
            </tr>
            <tr>
              <td><Kbd>X</Kbd></td>
              <td>Zmiana kierunku załamania L podczas prowadzenia przewodu</td>
            </tr>
            <tr>
              <td><Kbd>Shift</Kbd> + klik</td>
              <td>Seryjne wstawianie wielu kopii wybranego elementu</td>
            </tr>
            <tr>
              <td><Kbd>Delete</Kbd> / <Kbd>Backspace</Kbd></td>
              <td>Usunięcie zaznaczonego elementu, przewodu lub bloku</td>
            </tr>
            <tr>
              <td><Kbd>Esc</Kbd></td>
              <td>Anulowanie prowadzonego przewodu lub powrót do Zaznacz</td>
            </tr>
            <tr>
              <td><Kbd>Ctrl</Kbd>+<Kbd>Z</Kbd> / <Kbd>Ctrl</Kbd>+<Kbd>Y</Kbd></td>
              <td>Cofnij / Ponów (także <Kbd>Ctrl</Kbd>+<Kbd>Shift</Kbd>+<Kbd>Z</Kbd>)</td>
            </tr>
            <tr>
              <td><Kbd>Spacja</Kbd> + przeciąganie / Scroll</td>
              <td>Przesuwanie planszy / Zoom pod kursorem</td>
            </tr>
          </tbody>
        </table>
      </div>

      <SectionHeading id="spis-funkcji" pageId="sciaga" onSelectSection={onSelectSection}>
        Spis funkcji i operatorów
      </SectionHeading>
      <div className="docs-table-wrap">
        <table className="docs-table">
          <thead>
            <tr>
              <th>Kategoria</th>
              <th>Składnia</th>
              <th>Opis</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Przypisania</td>
              <td><code>x := expr</code>, <code>x = expr</code>, <code>f(t) = expr</code></td>
              <td>Definicja zmiennej lub funkcji użytkownika.</td>
            </tr>
            <tr>
              <td>Elektryczne</td>
              <td><code>A // B</code>, <code>parallel(...)</code>, <code>vdiv(...)</code>, <code>idiv(...)</code></td>
              <td>Połączenie równoległe i dzielniki napięcia/prądu.</td>
            </tr>
            <tr>
              <td>Zespolone i AC</td>
              <td><code>r∠phi</code>, <code>rms_sin</code>, <code>rms_cos</code>, <code>toTime</code>, <code>power</code>, <code>compensate</code></td>
              <td>Wskazy skuteczne RMS, przebiegi czasowe, moce i kompensacja.</td>
            </tr>
            <tr>
              <td>Części zespolone</td>
              <td><code>re</code>, <code>im</code>, <code>abs</code>, <code>arg</code>, <code>argdeg</code>, <code>conj</code>, <code>rect</code>, <code>polar</code></td>
              <td>Operacje skalarne na liczbach zespolonych.</td>
            </tr>
            <tr>
              <td>Układy równań</td>
              <td><code>solve(eq, x)</code>, <code>linsolve([...], [...])</code></td>
              <td>Pierwiastki 1D (także symboliczne w 1 parametrze) i układy liniowe.</td>
            </tr>
            <tr>
              <td>Macierze</td>
              <td><code>det(A)</code>, <code>inv(A)</code>, <code>msolve(A, b)</code></td>
              <td>Wyznacznik, odwrotność i rozwiązanie układu <code>A*x = b</code>.</td>
            </tr>
            <tr>
              <td>Laplace</td>
              <td><code>laplace(f)</code>, <code>ilaplace(F)</code>, <code>1(t-a)</code>, <code>periodic(f, T)</code>, <code>delta(t)</code>, <code>rect_pulse(t, T)</code></td>
              <td>Transformaty w przód/wstecz, skoki przesunięte, impulsy i funkcje okresowe.</td>
            </tr>
            <tr>
              <td>Matematyka</td>
              <td><code>sqrt</code>, <code>exp</code>, <code>ln</code>, <code>log10</code>, <code>sin</code>, <code>cos</code>, <code>tan</code>, <code>asin</code>, <code>acos</code>, <code>atan</code>, <code>atan2</code>, <code>sinh</code>, <code>cosh</code>, <code>tanh</code>, <code>floor</code>, <code>ceil</code>, <code>round</code>, <code>min</code>, <code>max</code></td>
              <td>Standardowe funkcje elementarne (trygonometria obsługuje także liczby zespolone).</td>
            </tr>
            <tr>
              <td>Sondy ze schematu</td>
              <td><code>V(węzeł)</code>, <code>U(el)</code>, <code>I(el)</code>, <code>Z(el)</code>, <code>P(el)</code>, <code>Z_AB</code>, <code>R_AB</code>, <code>Y_AB</code>, <code>Z_g</code>, <code>Y_g</code>, <code>E_g</code>, <code>I_g</code>, <code>P_max</code>, <code>P_dys</code>, <code>Z_0</code></td>
              <td>Odczyt na żywo z symulacji MNA i analizy dwójnika A-B.</td>
            </tr>
          </tbody>
        </table>
      </div>

      <Callout variant="info" title="Podpowiedź w aplikacji">
        Zestaw szybkich przykładów i skrótów jest także dostępny bezpośrednio z paska aplikacji pod przyciskiem
        <strong> Przykłady -&gt; Składnia i skróty</strong>.
      </Callout>

      <SectionHeading id="katalog-przykladow" pageId="sciaga" onSelectSection={onSelectSection}>
        Katalog gotowych zadań ({presets.length})
      </SectionHeading>
      <p>
        Każde zadanie zawiera gotowy schemat, pełne rozwiązanie krok po kroku w notatce oraz skonfigurowane bloki obliczeń i wykresy.
      </p>

      <div style={{ marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
        <div
          style={{
            flex: 1,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '0 10px',
            height: 34,
            borderRadius: 6,
            border: '1px solid var(--border)',
            background: 'var(--bg-surface-solid)',
          }}
        >
          <Search size={14} style={{ color: 'var(--ink-faint)' }} />
          <input
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Filtruj katalog zadań (np. Thevenin, oczka, Laplace, impuls)..."
            aria-label="Filtruj katalog zadań"
            style={{
              flex: 1,
              border: 'none',
              outline: 'none',
              background: 'transparent',
              fontSize: 13,
              color: 'var(--ink)',
            }}
          />
        </div>
      </div>

      <div className="docs-cards-grid" style={{ gridTemplateColumns: '1fr' }}>
        {filteredPresets.map((preset) => (
          <div
            key={preset.id}
            className="docs-card"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 14,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ flex: 1, minWidth: 220 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 3 }}>
                <span className="docs-card-title" style={{ marginBottom: 0 }}>
                  {preset.title}
                </span>
                <span className="docs-demo-badge">{preset.id}</span>
              </div>
              <div className="docs-card-desc">{preset.subtitle}</div>
            </div>
            <button
              type="button"
              className="docs-demo-btn active"
              onClick={() => onOpenPreset(preset.id, Boolean(preset.analysisTab && preset.analysisTab !== 'sim'))}
            >
              <ExternalLink size={12} />
              <span>Otwórz w symulatorze</span>
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};
