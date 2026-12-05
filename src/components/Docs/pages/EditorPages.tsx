import React, { useMemo } from 'react';
import { defaultSourceConfig, type CircuitData } from '../../../types/circuit';
import { PRESETS, openExample } from '../../../data/presets';
import { extractMathVariables } from '../../../engine/math/evaluator';
import { Callout, CodeBlock, Kbd, SectionHeading } from '../DocsPrimitives';
import { LiveComponentGallery } from '../demos/LiveComponentGallery';
import { LiveCircuitDemo } from '../demos/LiveCircuitDemo';
import type { DocsPageProps } from './StartPages';

const SWITCH_DEMO_CIRCUIT: CircuitData = {
  defaultOmegaExpr: '0',
  laplaceInitMode: 'steady_state',
  couplings: [],
  components: [
    {
      id: 'sw_e1',
      kind: 'voltage_source',
      label: 'E',
      x: 120,
      y: 200,
      rotation: 270,
      valueExpr: '',
      source: { ...defaultSourceConfig('dc'), dcExpr: '12' },
    },
    { id: 'sw_r1', kind: 'resistor', label: 'R1', x: 200, y: 120, rotation: 0, valueExpr: '4' },
    { id: 'sw_r2', kind: 'resistor', label: 'R2', x: 280, y: 200, rotation: 90, valueExpr: '4' },
    { id: 'sw_k1', kind: 'switch_spst', label: 'K1', x: 340, y: 120, rotation: 0, valueExpr: '', switchMode: 'closed' },
    { id: 'sw_r3', kind: 'resistor', label: 'R3', x: 400, y: 200, rotation: 90, valueExpr: '4' },
    { id: 'sw_c1', kind: 'capacitor', label: 'C1', x: 480, y: 200, rotation: 90, valueExpr: '0.5' },
    { id: 'sw_g1', kind: 'ground', label: 'GND', x: 120, y: 280, rotation: 0, valueExpr: '' },
  ],
  wires: [
    { id: 'sw_w1', points: [{ x: 120, y: 160 }, { x: 120, y: 120 }, { x: 160, y: 120 }] },
    { id: 'sw_w2', points: [{ x: 240, y: 120 }, { x: 280, y: 120 }, { x: 300, y: 120 }] },
    { id: 'sw_w3', points: [{ x: 280, y: 120 }, { x: 280, y: 160 }] },
    { id: 'sw_w4', points: [{ x: 380, y: 120 }, { x: 400, y: 120 }, { x: 480, y: 120 }, { x: 480, y: 160 }] },
    { id: 'sw_w5', points: [{ x: 400, y: 120 }, { x: 400, y: 160 }] },
    {
      id: 'sw_w6',
      points: [
        { x: 120, y: 240 },
        { x: 120, y: 260 },
        { x: 280, y: 260 },
        { x: 400, y: 260 },
        { x: 480, y: 260 },
        { x: 480, y: 240 },
      ],
    },
    { id: 'sw_w7', points: [{ x: 280, y: 240 }, { x: 280, y: 260 }] },
    { id: 'sw_w8', points: [{ x: 400, y: 240 }, { x: 400, y: 260 }] },
  ],
};

export const EdytorSchematowPage: React.FC<DocsPageProps> = ({
  onSelectSection,
}) => {
  return (
    <div>
      <SectionHeading id="katalog-elementow" pageId="edytor-schematow" onSelectSection={onSelectSection}>
        Katalog 15 elementów
      </SectionHeading>
      <p>
        Edytor udostępnia 15 typów elementów rysowanych w europejskim standardzie IEC. Wszystkie piny
        przyciągane są do siatki o kroku <code>20 px</code>, a standardowy dwójnik zajmuje rozpiętość
        <code>80 px</code> (od <code>-40</code> do <code>+40</code> od środka).
      </p>

      <LiveComponentGallery />

      <SectionHeading id="wstawianie-i-obrot" pageId="edytor-schematow" onSelectSection={onSelectSection}>
        Wstawianie, obrót i przesuwanie
      </SectionHeading>
      <ul>
        <li>
          <strong>Wstawianie pojedyncze i seryjne:</strong> kliknij ikonę na pasku lub naciśnij skrót
          (np. <Kbd>R</Kbd>, <Kbd>L</Kbd>, <Kbd>C</Kbd>, <Kbd>E</Kbd>). Kliknięcie na planszę stawia element
          i wraca do narzędzia Zaznacz. Przytrzymaj <Kbd>Shift</Kbd>, aby wstawiać kolejne kopie bez przełączania narzędzia.
        </li>
        <li>
          <strong>Wstawianie w istniejący przewód:</strong> wybierz element i najedź na prosty odcinek
          przewodu. Podgląd dopasuje obrót, a kliknięcie rozdzieli przewód i podłączy oba piny.
          Możesz też kliknąć przewód PPM i wybrać „Wstaw”. Potrzebne są co najmniej 4 kratki
          wolnego miejsca, bez odgałęzienia między pinami. Całą operację cofniesz jednym <Kbd>Ctrl+Z</Kbd>.
        </li>
        <li>
          <strong>Szybki pomiar napięcia:</strong> zaznacz element i kliknij „Zmierz U” albo wybierz
          „Podłącz woltomierz równolegle” z menu PPM. Edytor doda miernik razem z przewodami,
          jeśli obok jest wolne miejsce. Amperomierz wstawiaj w przewód szeregowo;
          idealny woltomierz wstawiony szeregowo przerywa gałąź.
        </li>
        <li>
          <strong>Obrót o 90°:</strong> przed postawieniem lub po zaznaczeniu naciśnij <Kbd>Tab</Kbd>, <Kbd>Q</Kbd> lub
          kliknij prawym przyciskiem myszy (PPM) podczas wstawiania.
        </li>
        <li>
          <strong>Odwrócenie polaryzacji o 180°:</strong> zaznacz element i naciśnij <Kbd>F</Kbd> (lub przycisk w panelu po prawej).
        </li>
        <li>
          <strong>Przesuwanie z przewodami:</strong> przeciągając element w trybie Zaznacz (<Kbd>V</Kbd>), końcówki
          podłączonych przewodów automatycznie rozciągają się razem z jego pinami.
        </li>
        <li>
          <strong>Usuwanie i historia:</strong> <Kbd>Delete</Kbd> lub <Kbd>Backspace</Kbd> usuwa zaznaczony obiekt.
          <Kbd>Ctrl+Z</Kbd> cofa, a <Kbd>Ctrl+Y</Kbd> lub <Kbd>Ctrl+Shift+Z</Kbd> ponawia zmianę.
        </li>
      </ul>

      <SectionHeading id="przewody-i-wezly" pageId="edytor-schematow" onSelectSection={onSelectSection}>
        Przewody i węzły
      </SectionHeading>
      <p>
        Rysowanie przewodu uruchomisz skrótem <Kbd>W</Kbd> albo po prostu klikając bezpośrednio końcówkę (pin) dowolnego elementu w trybie Zaznacz.
      </p>
      <ul>
        <li>
          <strong>Załamanie pod kątem prostym:</strong> prowadzony przewód automatycznie łamie się w kształt litery L.
          Naciśnij <Kbd>X</Kbd>, aby przełączyć kolejność między odcinkiem poziomym i pionowym.
        </li>
        <li>
          <strong>Zakończenie ścieżki:</strong> kliknięcie w inny pin lub punkt istniejącego przewodu automatycznie
          kończy rysowanie. Możesz też zakończyć ręcznie dwuklikiem lub nacisnąć <Kbd>Esc</Kbd> (albo PPM), aby anulować.
        </li>
        <li>
          <strong>Automatyczne kropki węzłów:</strong> wszędzie tam, gdzie spotykają się co najmniej 3 odcinki lub
          końcówka przewodu dotyka środka innego przewodu, symulator rysuje kropkę węzła i scala potencjały elektryczne.
        </li>
      </ul>

      <SectionHeading id="polaryzacja-pinow" pageId="edytor-schematow" onSelectSection={onSelectSection}>
        Polaryzacja pinów (0 i 1)
      </SectionHeading>
      <p>
        Zrozumienie numeracji pinów jest istotne przy odczycie znaku prądu i napięcia oraz przy podłączaniu źródeł sterowanych i cewek sprzężonych.
      </p>
      <div className="docs-table-wrap">
        <table className="docs-table">
          <thead>
            <tr>
              <th>Element</th>
              <th>Położenie przy obrocie 0°</th>
              <th>Konwencja znaku</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>R, L, C, woltomierz, amperomierz, SPST</td>
              <td>Pin 0: lewy (<code>-40, 0</code>), Pin 1: prawy (<code>+40, 0</code>)</td>
              <td>Prąd dodatni: pin 0 -&gt; pin 1. Napięcie: <code>U = V(pin 0) - V(pin 1)</code>.</td>
            </tr>
            <tr>
              <td>Źródło napięciowe E, VCVS, CCVS</td>
              <td>Pin 0: ogon (<code>-40, 0</code>), Pin 1: grot (<code>+40, 0</code>)</td>
              <td>Strzałka wskazuje od minusa (pin 0) do plusa (pin 1): <code>V(pin 1) - V(pin 0) = E</code>.</td>
            </tr>
            <tr>
              <td>Źródło prądowe J, VCCS, CCCS</td>
              <td>Pin 0: ogon (<code>-40, 0</code>), Pin 1: grot (<code>+40, 0</code>)</td>
              <td>Strzałka kieruje prąd z pinu 0 do pinu 1 (domyślny obrót przy wstawieniu to 270°, czyli w górę).</td>
            </tr>
            <tr>
              <td>Przełącznik SPDT</td>
              <td>Pin 0: wspólny (<code>-40, 0</code>), Pin 1: (<code>+40, -20</code>), Pin 2: (<code>+40, +20</code>)</td>
              <td>Łączy pin wspólny <code>c</code> z pozycją <code>1</code> lub <code>2</code>.</td>
            </tr>
            <tr>
              <td>Masa GND i Zacisk A/B</td>
              <td>GND: pin 0 u góry (<code>0, -20</code>); Zacisk: pin 0 (<code>-20, 0</code>)</td>
              <td>Jednopunktowe przyłącze do węzła.</td>
            </tr>
          </tbody>
        </table>
      </div>

      <SectionHeading id="zrodla-niezalezne" pageId="edytor-schematow" onSelectSection={onSelectSection}>
        Źródła niezależne (5 trybów)
      </SectionHeading>
      <p>
        Każde źródło napięciowe <code>E</code> oraz prądowe <code>J</code> obsługuje w panelu właściwości 5 typów wymuszeń:
      </p>
      <div className="docs-table-wrap">
        <table className="docs-table">
          <thead>
            <tr>
              <th>Tryb wymuszenia</th>
              <th>Parametry i składnia</th>
              <th>Przykład</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><code>Stałe DC</code></td>
              <td>Wartość stała w woltach lub amperach (obsługuje zmienne i przedrostki SI).</td>
              <td><code>12</code>, <code>12m</code>, <code>E1</code></td>
            </tr>
            <tr>
              <td><code>Sinusoidalne (ac_sin)</code></td>
              <td>Amplituda szczytowa <code>Um</code>, pulsacja <code>ω</code>, faza początkowa <code>φ</code>.</td>
              <td><code>10*sqrt(2)</code>, <code>w</code>, <code>-30*deg</code></td>
            </tr>
            <tr>
              <td><code>Kosinusoidalne (ac_cos)</code></td>
              <td><code>Um*cos(ωt + φ)</code>, automatycznie przeliczane na wskaz sinusowy (przesunięcie o +90°).</td>
              <td><code>8*sqrt(2)</code>, <code>100</code>, <code>0</code></td>
            </tr>
            <tr>
              <td><code>Wskaz RMS (phasor)</code></td>
              <td>Bezpośrednia wartość skuteczna zespolona oraz pulsacja <code>ω</code>.</td>
              <td><code>2 + 2j</code>, <code>10∠30°</code></td>
            </tr>
            <tr>
              <td><code>Funkcja czasu f(t)</code></td>
              <td>Wymuszenie dla analizy Laplace’a (<code>t &gt;= 0</code>) z funkcjami <code>1(t)</code>, <code>exp()</code>, <code>sin()</code>, <code>cos()</code>.</td>
              <td><code>4*exp(-t)*1(t)</code>, <code>E*(1(t)-1(t-T))</code></td>
            </tr>
          </tbody>
        </table>
      </div>

      <SectionHeading id="zrodla-sterowane" pageId="edytor-schematow" onSelectSection={onSelectSection}>
        Źródła sterowane i cewki sprzężone
      </SectionHeading>
      <p>
        Pod ikoną rombu na górnym pasku znajdują się cztery typy źródeł sterowanych:
        <strong> VCVS</strong> (napięciowe ster. napięciem, wzmocnienie α),
        <strong> VCCS</strong> (prądowe ster. napięciem, γ [S]),
        <strong> CCVS</strong> (napięciowe ster. prądem, ρ [Ω]) oraz
        <strong> CCCS</strong> (prądowe ster. prądem, β).
      </p>
      <ul>
        <li>
          <strong>Element sterujący:</strong> w panelu po prawej wybierz z listy dowolny element pasywny, amperomierz lub klucz SPST.
          Na wybranym elemencie pojawi się pomarańczowy wskaźnik kierunku napięcia lub prądu.
        </li>
        <li>
          <strong>Zwrot wielkości sterującej:</strong> opcja <code>+1</code> oznacza kierunek zgodny (od pinu 0 do pinu 1), a <code>-1</code> przeciwny.
        </li>
        <li>
          <strong>Sprzężenie magnetyczne M:</strong> gdy na schemacie są co najmniej dwie cewki, w panelu właściwości cewki
          pojawia się sekcja <em>Sprzężenie magnetyczne (M)</em>. Podajesz tam indukcyjność wzajemną <code>M [H]</code> oraz położenie
          kropki polaryzacji (pin 0 lub pin 1) na obu cewkach.
        </li>
      </ul>

      <SectionHeading id="klucze-i-zmienne" pageId="edytor-schematow" onSelectSection={onSelectSection}>
        Klucze SPST/SPDT i zmienne
      </SectionHeading>
      <p>
        Klucze służą zarówno do szybkiego przełączania topologii w trybie DC/AC, jak i do wywoływania stanów nieustalonych w chwili <code>t = 0</code>:
      </p>
      <ul>
        <li>
          <strong>Szybkie przełączenie:</strong> kliknij dwukrotnie klucz SPST lub przełącznik SPDT na schemacie (albo użyj przycisku w panelu),
          aby przełączyć jego stan statyczny (<code>otwarty</code> / <code>zamknięty</code> lub <code>poz. 1</code> / <code>poz. 2</code>).
        </li>
        <li>
          <strong>Tryby komutacji w t = 0:</strong> wybranie opcji <code>Rozwarcie w t = 0</code>, <code>Zwarcie w t = 0</code>,
          <code>1 -&gt; 2 w t = 0</code> lub <code>2 -&gt; 1 w t = 0</code> automatycznie aktywuje silnik operatorowy Laplace’a.
        </li>
        <li>
          <strong>Wartości symboliczne na elementach:</strong> w polu wartości rezystora, cewki, kondensatora lub źródła możesz wpisać
          wyrażenie z dowolną zmienną z arkusza (np. <code>2*R</code>, <code>1/3</code>, <code>10.61m</code>, <code>w</code>).
        </li>
      </ul>

      <Callout variant="info" title="Ułamki i przedrostki w polach wartości">
        W polach właściwości komponentów działają przedrostki inżynierskie (<code>p</code>, <code>n</code>, <code>u</code>, <code>m</code>, <code>k</code>, <code>M</code>, <code>G</code>),
        stałe <code>pi</code> i <code>e</code>, funkcje typu <code>sqrt(2)</code> oraz polskie przecinki dziesiętne (np. <code>0,25</code>).
      </Callout>
    </div>
  );
};

export const SymulacjaISondaPage: React.FC<DocsPageProps> = ({
  theme,
  onSelectSection,
  onOpenPreset,
}) => {
  const harmDoc = useMemo(() => openExample(PRESETS.find((p) => p.id === 'harmoniczne')!), []);
  const harmEnv = useMemo(() => extractMathVariables(harmDoc.mathBlocks), [harmDoc.mathBlocks]);

  return (
    <div>
      <SectionHeading id="tryby-symulacji" pageId="symulacja-i-sonda" onSelectSection={onSelectSection}>
        Tryby DC, AC i multi_freq
      </SectionHeading>
      <p>
        Silnik analizy zmodyfikowanej metody węzłowej (MNA) sam wykrywa charakter zasilania i dobiera odpowiedni tryb bez ręcznego przełączania:
      </p>
      <ul>
        <li>
          <strong>DC (<code>ω = 0</code>):</strong> aktywny, gdy wszystkie źródła są stałe. Cewki zachowują się jak zwarcia,
          a kondensatory jak rozwarcia.
        </li>
        <li>
          <strong>AC (jedna pulsacja <code>ω &gt; 0</code>):</strong> aktywny dla źródeł harmonicznych i wskazowych o wspólnej pulsacji.
          Obliczenia wykonywane są w liczbach zespolonych (wskazy RMS), wraz z mocą czynną <code>P</code>, bierną <code>Q</code> i pozorną <code>|S|</code>.
        </li>
        <li>
          <strong>multi_freq (wiele częstotliwości):</strong> gdy źródła mają różne pulsacje (np. składowa stała + 1 rad/s + 2 rad/s),
          symulator automatycznie rozwiązuje każdą harmoniczną z osobna i sumuje je zgodnie z zasadą superpozycji.
        </li>
      </ul>

      <SectionHeading id="obwod-z-kluczem" pageId="symulacja-i-sonda" onSelectSection={onSelectSection}>
        Interaktywna symulacja z sondą
      </SectionHeading>
      <p>
        Przetestuj przełączanie klucza <code>K1</code> w poniższym obwodzie DC: po otwarciu klucza prawa gałąź z rezystorem <code>R3</code> i kondensatorem <code>C1</code> zostaje
        odłączona od zasilania, potencjał na prawych przewodach spada z <code>6 V</code> do <code>0 V</code>, a okładki kondensatora tracą ładunek.
      </p>

      <LiveCircuitDemo
        title="Przełączanie obwodu DC (klucz K1)"
        badge="DC + klucz"
        circuit={SWITCH_DEMO_CIRCUIT}
        theme={theme}
        height={240}
        showSwitchButton={true}
        footerHint="Kliknij Przełącz K1 lub najedź kursorem na dowolny przewód, węzeł albo element, aby sprawdzić sondę."
      />

      <p>
        Poniżej działa układ wieloczęstotliwościowy z trzema źródłami (<code>ω = 1, 2, 3 rad/s</code>). W trybie <code>multi_freq</code> sonda pokazuje
        jednocześnie wartość chwilową w bieżącej sekundzie animacji oraz sumaryczną wartość skuteczną RMS:
      </p>

      <LiveCircuitDemo
        title="Superpozycja trzech pulsacji (1, 2 i 3 rad/s)"
        badge="multi_freq"
        circuit={harmDoc.circuit}
        initialMathEnv={harmEnv}
        theme={theme}
        height={250}
        onOpenInApp={() => onOpenPreset('harmoniczne')}
        footerHint="W przykładzie harmoniczne źródło prądowe iz o pulsacji 3 rad/s nie wpływa na napięcie na rezystorze R."
      />

      <SectionHeading id="warstwy-fizyczne" pageId="symulacja-i-sonda" onSelectSection={onSelectSection}>
        Warstwy fizyczne na schemacie
      </SectionHeading>
      <div className="docs-table-wrap">
        <table className="docs-table">
          <thead>
            <tr>
              <th>Element / warstwa</th>
              <th>Co pokazuje animacja</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Przewody (Potencjał)</td>
              <td>Skala barw względem potencjału maksymalnego: ciepły czerwony dla <code>+V</code>, neutralny czarny/jasny dla <code>0 V</code>, niebieski dla <code>-V</code>.</td>
            </tr>
            <tr>
              <td>Cząsteczki (Prąd)</td>
              <td>Pomarańczowe punkty poruszają się wzdłuż każdego segmentu przewodu z dokładnym zachowaniem I prawa Kirchhoffa (KCL) w rozgałęzieniach T.</td>
            </tr>
            <tr>
              <td>Kondensator</td>
              <td>Okładki świecą proporcjonalnie do chwilowego napięcia <code>u_C(t)</code> wraz ze znakami polaryzacji <code>+</code> oraz <code>-</code>.</td>
            </tr>
            <tr>
              <td>Cewka</td>
              <td>Przerywane elipsy pola magnetycznego rozszerzają się wraz ze wzrostem prądu płynącego przez uzwojenie.</td>
            </tr>
            <tr>
              <td>Rezystor</td>
              <td>Delikatna pomarańczowa poświata cieplna odwzorowuje chwilową moc traconą <code>p(t) = u(t)*i(t)</code>.</td>
            </tr>
            <tr>
              <td>Klucz w chwili <code>t = 0</code></td>
              <td>Impuls przełączenia w trybie Laplace’a. Gdy powstaje impuls Diraca, przy kluczu pojawia się etykieta <code>δ(t)</code>.</td>
            </tr>
          </tbody>
        </table>
      </div>

      <SectionHeading id="transport-czasu" pageId="symulacja-i-sonda" onSelectSection={onSelectSection}>
        Pasek czasu i prędkość animacji
      </SectionHeading>
      <p>
        Dolny pasek sterowania symulacją pojawia się automatycznie, gdy na planszy istnieje co najmniej jeden element obwodu.
        Dla obwodów AC o wysokich pulsacjach (np. <code>ω = 1000 rad/s</code> lub więcej) zegar automatycznie skaluje czas
        wizualny tak, aby drgania i przesunięcia fazowe były czytelne gołym okiem. Mnożnik prędkości przełączysz klikając kolejno
        <code>0.25x</code>, <code>0.5x</code>, <code>1x</code>, <code>2x</code>.
      </p>

      <SectionHeading id="sonda-i-etykiety" pageId="symulacja-i-sonda" onSelectSection={onSelectSection}>
        Sonda pod kursorem i etykiety
      </SectionHeading>
      <p>
        W trybie Zaznacz (<Kbd>V</Kbd>) najechanie kursorem na dowolny obiekt otwiera pływającą sondę pomiarową:
      </p>
      <ul>
        <li>
          <strong>Przewód:</strong> nazwa węzła, chwilowy i skuteczny potencjał oraz prąd segmentu wraz ze strzałką kierunku (<code>← → ↑ ↓</code>).
        </li>
        <li>
          <strong>Rozgałęzienie (węzeł):</strong> potencjał węzła i lista podłączonych gałęzi.
        </li>
        <li>
          <strong>Element:</strong> napięcie, prąd, moc czynna <code>P</code>, moc bierna <code>Q</code> oraz impedancja <code>Z</code> (w trybie AC).
        </li>
        <li>
          <strong>Etykiety na stałe:</strong> ikona oka w prawym górnym rogu dopisuje na schemacie wartości elementów, potencjały węzłów,
          strzałki prądów gałęziowych oraz bieżące wskazania na tarczach woltomierzy i amperomierzy.
        </li>
      </ul>
    </div>
  );
};
