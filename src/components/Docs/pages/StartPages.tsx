import React, { useMemo } from 'react';
import { PRESETS, openExample } from '../../../data/presets';
import { extractMathVariables } from '../../../engine/math/evaluator';
import type { DocsPageId } from '../docsRoute';
import { Callout, CodeBlock, Kbd, SectionHeading } from '../DocsPrimitives';
import { LiveCircuitDemo } from '../demos/LiveCircuitDemo';
import { LiveMathSandbox } from '../demos/LiveMathSandbox';
import { LiveUiTour } from '../demos/LiveUiTour';

export interface DocsPageProps {
  theme: 'light' | 'dark';
  onSelectSection: (sectionId: string) => void;
  onNavigatePage: (pageId: DocsPageId, sectionId?: string | null) => void;
  onOpenPreset: (presetId: string, openInspector?: boolean) => void;
}

export const WprowadzeniePage: React.FC<DocsPageProps> = ({
  theme,
  onSelectSection,
  onNavigatePage,
  onOpenPreset,
}) => {
  const rlcDoc = useMemo(() => openExample(PRESETS.find((p) => p.id === 'rlc-sinus')!), []);
  const rlcEnv = useMemo(() => extractMathVariables(rlcDoc.mathBlocks), [rlcDoc.mathBlocks]);

  return (
    <div>
      <div className="course-entry"><div><strong>Kurs egzaminacyjny z teorii obwodów</strong><p>Zacznij zupełnie od zera: tłumaczymy każde pojęcie na codziennych porównaniach, z animacjami z lektorem i zadaniami krok po kroku aż po egzamin próbny.</p></div>
        <a className="docs-cta-btn" href="#/docs/kurs-podstawy">Rozpocznij kurs</a>
        <a href="#/docs/mapa-pojec">Mapa pojęć</a>
        <a href="#/docs/kurs-egzamin">Egzamin próbny</a>
      </div>
      <SectionHeading id="co-oblicza-obwody" pageId="wprowadzenie" onSelectSection={onSelectSection}>
        Co oblicza obwody
      </SectionHeading>
      <p>
        <strong>obwody</strong> łączy edytor schematów elektrycznych, symulator działający w czasie
        rzeczywistym oraz reaktywny arkusz obliczeniowy na jednej nieskończonej planszy (siatka 20 px).
        Wszystkie obliczenia wykonują się lokalnie w przeglądarce bez zewnętrznych serwerów.
      </p>

      <div className="docs-cards-grid">
        <button
          type="button"
          className="docs-card docs-card-interactive"
          onClick={() => onNavigatePage('symulacja-i-sonda')}
        >
          <div className="docs-card-title">DC, AC i wiele częstotliwości</div>
          <div className="docs-card-desc">
            Metoda symboliczna RMS, bilans mocy P, Q, |S|, cos φ oraz automatyczna superpozycja źródeł o różnych pulsacjach.
          </div>
        </button>

        <button
          type="button"
          className="docs-card docs-card-interactive"
          onClick={() => onNavigatePage('metody-analizy')}
        >
          <div className="docs-card-title">Dwójnik A-B, MNW i MPO</div>
          <div className="docs-card-desc">
            Równoważnik Thévenina/Nortona, symboliczne Z<sub>AB</sub>(R) i Z<sub>AB</sub>(s), dopasowanie mocy P<sub>max</sub> oraz gotowe macierze MNW i MPO.
          </div>
        </button>

        <button
          type="button"
          className="docs-card docs-card-interactive"
          onClick={() => onNavigatePage('laplace')}
        >
          <div className="docs-card-title">Stany nieustalone Laplace’a</div>
          <div className="docs-card-desc">
            Warunki początkowe w t = 0<sup>−</sup>, modele w dziedzinie s, rozkład na ułamki proste, odpowiedź t ≥ 0 oraz impulsy Diraca.
          </div>
        </button>

        <button
          type="button"
          className="docs-card docs-card-interactive"
          onClick={() => onNavigatePage('arkusz')}
        >
          <div className="docs-card-title">Arkusz SMath / KaTeX</div>
          <div className="docs-card-desc">
            Jednostki i przedrostki SI, operator //, solve, linsolve, macierze, transformaty laplace/ilaplace oraz odczyt sond V, U, I, Z, P.
          </div>
        </button>
      </div>

      <SectionHeading id="podglad-na-zywo" pageId="wprowadzenie" onSelectSection={onSelectSection}>
        Podgląd obwodu na żywo
      </SectionHeading>
      <p>
        Poniższy schemat pochodzi bezpośrednio z przykładu startowego <code>rlc-sinus</code>.
        Przesuń suwak pulsacji <code>w</code> i najedź kursorem na przewody, węzły lub elementy,
        aby zobaczyć chwilowe i skuteczne odczyty sondy pomiarowej.
      </p>

      <LiveCircuitDemo
        title="Obwód RLC w stanie ustalonym AC"
        badge="rlc-sinus"
        circuit={rlcDoc.circuit}
        initialMathEnv={rlcEnv}
        theme={theme}
        height={295}
        paramControl={{
          name: 'w',
          label: 'Pulsacja ω',
          unit: 'rad/s',
          min: 0.4,
          max: 6,
          step: 0.1,
          initial: 2,
        }}
        onOpenInApp={() => onOpenPreset('rlc-sinus')}
        footerHint="Czerwone przewody oznaczają potencjał dodatni, niebieskie ujemny. Pomarańczowe punkty pokazują kierunek i natężenie prądu."
      />

      <SectionHeading id="uklad-interfejsu" pageId="wprowadzenie" onSelectSection={onSelectSection}>
        Układ interfejsu
      </SectionHeading>
      <p>
        Okno programu składa się z nieskończonego canvasu oraz sześciu lekkich paneli pływających przy
        krawędziach ekranu. Kliknij wybrany element makiety, aby poznać jego rolę.
      </p>

      <LiveUiTour />

      <SectionHeading id="konwencje-i-zapis" pageId="wprowadzenie" onSelectSection={onSelectSection}>
        Konwencje i zapis danych
      </SectionHeading>
      <ul>
        <li>
          <strong>Symbole i strzałki (IEC / polska konwencja):</strong> rezystor ma kształt prostokąta,
          źródło napięciowe to okrąg ze strzałką od minusa (pin 0) do plusa (pin 1), a źródło prądowe to
          dwa współśrodkowe okręgi (podstawy symboli tłumaczy lekcja <a href="#/docs/kurs-podstawy#wstep-obwod" className="docs-link">Zaczynamy od zera</a>).
        </li>
        <li>
          <strong>Wskazy w konwencji RMS:</strong> dla wymuszenia sinusoidalnego <code>U_m * sin(ωt + φ)</code> wartość
          wskazu wynosi <code>(U_m / sqrt(2)) * e^(jφ)</code>, gdzie odniesieniem jest funkcja sinus. Dzielenie przez <code>sqrt(2)</code> daje wartość skuteczną odpowiadającą prądowi stałemu o tej samej mocy grzania (<a href="#/docs/kurs-ac#wskazy" className="docs-link">zobacz lekcję o wskazach</a>).
        </li>
        <li>
          <strong>Znakowanie odbiorników:</strong> na każdym elemencie pasywnym prąd dodatni płynie od pinu 0
          do pinu 1, a napięcie wynosi <code>U = V(pin 0) - V(pin 1)</code> (tzw. konwencja odbiornikowa, dzięki której dodatnia moc <code>P &gt; 0</code> oznacza pobieranie energii; zobacz <a href="#/docs/kurs-podstawy#ladunek" className="docs-link">lekcję o strzałkowaniu</a>).
        </li>
        <li>
          <strong>Automatyczny zapis:</strong> bieżący arkusz zapisuje się automatycznie z opóźnieniem 350 ms
          w <code>localStorage</code> pod kluczem <code>obwody_workspace_v1</code>, a motyw pod <code>obwody_theme</code>.
        </li>
      </ul>
    </div>
  );
};

export const SzybkiStartPage: React.FC<DocsPageProps> = ({
  theme,
  onSelectSection,
  onNavigatePage,
  onOpenPreset,
}) => {
  const oczkaDoc = useMemo(() => openExample(PRESETS.find((p) => p.id === 'oczka')!), []);
  const oczkaEnv = useMemo(() => extractMathVariables(oczkaDoc.mathBlocks), [oczkaDoc.mathBlocks]);

  return (
    <div>
      <SectionHeading id="piec-krokow" pageId="szybki-start" onSelectSection={onSelectSection}>
        Pięć kroków na start
      </SectionHeading>
      <ol>
        <li>
          Otwórz menu <strong>Plik -&gt; Pusty arkusz</strong> w lewym górnym rogu (albo edytuj istniejący przykład).
        </li>
        <li>
          Wybierz elementy z górnego paska: <Kbd>E</Kbd> dla źródła napięcia, <Kbd>R</Kbd> dla rezystorów
          oraz <Kbd>G</Kbd> dla masy GND. Przed kliknięciem na planszę możesz obracać element klawiszem <Kbd>Tab</Kbd> lub <Kbd>Q</Kbd>.
        </li>
        <li>
          Połącz piny przewodami: naciśnij <Kbd>W</Kbd> lub kliknij bezpośrednio końcówkę elementu. Klawisz <Kbd>X</Kbd> odwraca
          kierunek załamania L, a kliknięcie w pin lub inny przewód kończy ścieżkę i automatycznie stawia kropkę węzła.
        </li>
        <li>
          Kliknij dwukrotnie element, aby otworzyć edycję oznaczenia i wartości w panelu po prawej (np. <code>100</code>, <code>4.7k</code> lub <code>10u</code>).
          Symulacja aktualizuje się natychmiast po każdej zmianie.
        </li>
        <li>
          Kliknij dwukrotnie puste tło, aby dodać blok obliczeniowy, albo naciśnij <Kbd>P</Kbd>, żeby wstawić wykres czasowy lub wskazowy.
        </li>
      </ol>

      <Callout variant="tip" title="Seryjne wstawianie elementów">
        Po postawieniu pojedynczego elementu narzędzie automatycznie wraca do trybu <strong>Zaznacz</strong> (<Kbd>V</Kbd>).
        Jeśli chcesz wstawić kilka rezystorów pod rząd, przytrzymaj <Kbd>Shift</Kbd> podczas klikania na planszę.
      </Callout>

      <SectionHeading id="pierwszy-obwod" pageId="szybki-start" onSelectSection={onSelectSection}>
        Pierwszy obwód na żywo
      </SectionHeading>
      <p>
        Poniżej znajduje się prosty obwód DC z dwoma źródłami napięcia (<code>E1 = 19 V</code>, <code>E3 = 3 V</code>)
        i trzema rezystorami (<code>R1 = 2 Ω</code>, <code>R2 = 1 Ω</code>, <code>R3 = 1 Ω</code>).
        Najedź na środkowy rezystor <code>R2</code>, aby odczytać napięcie <code>5 V</code>, prąd <code>5 A</code> i moc <code>25 W</code>.
      </p>

      <LiveCircuitDemo
        title="Obwód DC o dwóch oczkach"
        badge="oczka"
        circuit={oczkaDoc.circuit}
        initialMathEnv={oczkaEnv}
        theme={theme}
        height={260}
        onOpenInApp={() => onOpenPreset('oczka', true)}
        footerHint="Węzeł nad R2 ma potencjał 5 V względem masy na dolnej szynie."
      />

      <SectionHeading id="pierwsze-obliczenia" pageId="szybki-start" onSelectSection={onSelectSection}>
        Pierwszy arkusz obliczeniowy
      </SectionHeading>
      <p>
        Bloki matematyczne działają reaktywnie i rozwiązują zależności pomiędzy zmiennymi automatycznie.
        Możesz używać zarówno zapisu <code>:=</code>, jak i zwykłego znaku <code>=</code>. Edytuj poniższe wiersze, aby sprawdzić składnię:
      </p>

      <LiveMathSandbox
        title="Podstawy arkusza: jednostki, // i solve"
        initialPresetId="quickstart"
        showPresetTabs={false}
      />

      <CodeBlock
        label="Odczyt wyników z narysowanego schematu w arkuszu"
        code={`I_R2 := I(R2)
U_R2 := U(R2)
P_R2 := P(R2)`}
      />

      <SectionHeading id="czeste-bledy" pageId="szybki-start" onSelectSection={onSelectSection}>
        Najczęstsze pułapki
      </SectionHeading>
      <div className="docs-table-wrap">
        <table className="docs-table">
          <thead>
            <tr>
              <th>Objaw</th>
              <th>Przyczyna</th>
              <th>Rozwiązanie</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Komunikat o braku masy lub błąd układu równań</td>
              <td>Obwód nie ma elementu <code>GND</code> ani pary zacisków <code>A</code> i <code>B</code>.</td>
              <td>Wstaw masę (<Kbd>G</Kbd>) i podłącz ją do dolnej szyny odniesienia.</td>
            </tr>
            <tr>
              <td>Prąd w gałęzi wynosi 0 A mimo połączenia</td>
              <td>Końcówka przewodu nie trafiła dokładnie w pin elementu.</td>
              <td>Przeciągnij element lub narysuj przewód do niebieskiego kółka przyciągania na pinie (siatka 20 px).</td>
            </tr>
            <tr>
              <td>Błąd nieznanej zmiennej na elemencie (np. <code>R</code> lub <code>w</code>)</td>
              <td>Wartość elementu odwołuje się do zmiennej, której nie zdefiniowano w bloku matematycznym.</td>
              <td>Dodaj na planszy blok np. <code>R := 10 Ω</code> albo wpisz wartość liczbową bezpośrednio w inspektorze.</td>
            </tr>
            <tr>
              <td>Inny wynik reaktancji niż w zadaniu z <code>f [Hz]</code></td>
              <td>Pola źródeł i panel symulacji oczekują pulsacji <code>ω [rad/s]</code>, a nie częstotliwości <code>f [Hz]</code>.</td>
              <td>Wpisz w pole pulsacji <code>2*pi*50</code> lub zdefiniuj <code>f := 50 Hz</code> oraz <code>w := 2*pi*f</code>.</td>
            </tr>
          </tbody>
        </table>
      </div>

      <p>
        Gotowy na więcej? Przejdź do <a href="#/docs/edytor-schematow" className="docs-link" onClick={(e) => { e.preventDefault(); onNavigatePage('edytor-schematow'); }}>Edytora schematów</a> lub wypróbuj gotowe zadania w <a href="#/docs/sciaga" className="docs-link" onClick={(e) => { e.preventDefault(); onNavigatePage('sciaga'); }}>Ściądze i przykładach</a>.
      </p>
    </div>
  );
};
