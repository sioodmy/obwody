import React, { useState } from 'react';
import { RotateCw, ToggleLeft } from 'lucide-react';
import { defaultSourceConfig, type CircuitComponent, type ComponentKind } from '../../../types/circuit';
import { CircuitSymbol } from '../../Canvas/CircuitSymbol';
import { DemoFrame, Kbd } from '../DocsPrimitives';

interface SymbolCatalogEntry {
  kind: ComponentKind;
  group: 'Pasywne' | 'Źródła niezależne' | 'Źródła sterowane' | 'Klucze' | 'Odniesienie i pomiar';
  name: string;
  label: string;
  shortcut?: string;
  pinsDesc: string;
  syntaxDesc: string;
  defaultComp: Omit<CircuitComponent, 'id' | 'x' | 'y' | 'rotation'>;
}

const SYMBOL_CATALOG: SymbolCatalogEntry[] = [
  {
    kind: 'resistor',
    group: 'Pasywne',
    name: 'Rezystor',
    label: 'R1',
    shortcut: 'R',
    pinsDesc: 'Pin 0 (a): lewy / góra (-), Pin 1 (b): prawy / dół (+). Prąd dodatni płynie od pinu 0 do 1.',
    syntaxDesc: 'Wyrażenie w omach: np. 100, 4.7k, 2*R, 1/3.',
    defaultComp: { kind: 'resistor', label: 'R1', valueExpr: '100' },
  },
  {
    kind: 'inductor',
    group: 'Pasywne',
    name: 'Cewka',
    label: 'L1',
    shortcut: 'L',
    pinsDesc: 'Pin 0 (a) i Pin 1 (b). W sprzężeniu magnetycznym M wybierasz kropkę na pinie 0 lub 1.',
    syntaxDesc: 'Indukcyjność w henrach: np. 1, 10m, 100u. Obsługuje warunek początkowy i_L(0-).',
    defaultComp: { kind: 'inductor', label: 'L1', valueExpr: '10m', dotPin: 0 },
  },
  {
    kind: 'capacitor',
    group: 'Pasywne',
    name: 'Kondensator',
    label: 'C1',
    shortcut: 'C',
    pinsDesc: 'Pin 0 (a) i Pin 1 (b). Napięcie u_C = V(pin 0) - V(pin 1).',
    syntaxDesc: 'Pojemność w faradach: np. 0.25, 10u, 100n. Obsługuje warunek początkowy u_C(0-).',
    defaultComp: { kind: 'capacitor', label: 'C1', valueExpr: '10u' },
  },
  {
    kind: 'voltage_source',
    group: 'Źródła niezależne',
    name: 'Źródło napięciowe',
    label: 'E1',
    shortcut: 'E',
    pinsDesc: 'Strzałka wskazuje kierunek od pinu 0 (ogon, -) do pinu 1 (grot, +): E = V(pin 1) - V(pin 0).',
    syntaxDesc: '5 trybów: DC (12), ac_sin (10*sqrt(2)), ac_cos, wskaz RMS (2+2j), funkcja czasu f(t).',
    defaultComp: {
      kind: 'voltage_source',
      label: 'E1',
      valueExpr: '',
      source: { ...defaultSourceConfig('dc'), dcExpr: '12' },
    },
  },
  {
    kind: 'current_source',
    group: 'Źródła niezależne',
    name: 'Źródło prądowe',
    label: 'J1',
    shortcut: 'J',
    pinsDesc: 'Strzałka kieruje prąd z pinu 0 do pinu 1 (domyślny obrót przy wstawieniu to 270 stopni w górę).',
    syntaxDesc: '5 trybów: DC (12m), ac_sin, ac_cos, wskaz RMS, funkcja czasu f(t).',
    defaultComp: {
      kind: 'current_source',
      label: 'J1',
      valueExpr: '',
      source: { ...defaultSourceConfig('dc'), dcExpr: '1' },
    },
  },
  {
    kind: 'vcvs',
    group: 'Źródła sterowane',
    name: 'VCVS (nap. ster. nap.)',
    label: 'Ed1',
    pinsDesc: 'Romb pojedynczy: napięcie wyjściowe alfa * u(element) od pinu 0 (-) do pinu 1 (+).',
    syntaxDesc: 'Wzmocnienie bezwymiarowe alfa (np. 2), element sterujący i zwrot (+1 lub -1).',
    defaultComp: { kind: 'vcvs', label: 'Ed1', valueExpr: '2', controlRef: 'R1', controlPolarity: 1 },
  },
  {
    kind: 'vccs',
    group: 'Źródła sterowane',
    name: 'VCCS (prąd. ster. nap.)',
    label: 'Jd1',
    pinsDesc: 'Romb podwójny: prąd wyjściowy gamma * u(element) płynie z pinu 0 do pinu 1.',
    syntaxDesc: 'Transkonduktancja gamma [S] (np. 0.5), element sterujący i zwrot.',
    defaultComp: { kind: 'vccs', label: 'Jd1', valueExpr: '0.5', controlRef: 'R1', controlPolarity: 1 },
  },
  {
    kind: 'ccvs',
    group: 'Źródła sterowane',
    name: 'CCVS (nap. ster. prąd.)',
    label: 'Ed2',
    pinsDesc: 'Romb pojedynczy: napięcie wyjściowe rho * i(element) od pinu 0 (-) do pinu 1 (+).',
    syntaxDesc: 'Transrezystancja rho [ohm] (np. 4), element sterujący i zwrot prądu.',
    defaultComp: { kind: 'ccvs', label: 'Ed2', valueExpr: '4', controlRef: 'R1', controlPolarity: 1 },
  },
  {
    kind: 'cccs',
    group: 'Źródła sterowane',
    name: 'CCCS (prąd. ster. prąd.)',
    label: 'Jd2',
    pinsDesc: 'Romb podwójny: prąd wyjściowy beta * i(element) płynie z pinu 0 do pinu 1.',
    syntaxDesc: 'Wzmocnienie prądowe beta (np. 1/2), element sterujący i zwrot prądu.',
    defaultComp: { kind: 'cccs', label: 'Jd2', valueExpr: '0.5', controlRef: 'C1', controlPolarity: 1 },
  },
  {
    kind: 'switch_spst',
    group: 'Klucze',
    name: 'Klucz SPST',
    label: 'K1',
    shortcut: 'K',
    pinsDesc: 'Łącznik jednobiegunowy między pinem 0 i pinem 1. Dwuklik na schemacie przełącza stan.',
    syntaxDesc: 'Tryby: zamknięty, otwarty, rozwarcie w t = 0 (open_at_t0), zwarcie w t = 0 (close_at_t0).',
    defaultComp: { kind: 'switch_spst', label: 'K1', valueExpr: '', switchMode: 'close_at_t0' },
  },
  {
    kind: 'switch_spdt',
    group: 'Klucze',
    name: 'Przełącznik SPDT',
    label: 'S1',
    shortcut: 'S',
    pinsDesc: 'Pin 0 (c): wspólny z lewej; Pin 1: górny prawy (+40, -20); Pin 2: dolny prawy (+40, +20).',
    syntaxDesc: 'Tryby: 1->2 w t = 0, 2->1 w t = 0, stała pozycja 1 lub stała pozycja 2.',
    defaultComp: { kind: 'switch_spdt', label: 'S1', valueExpr: '', spdtMode: '1_to_2_at_t0' },
  },
  {
    kind: 'ground',
    group: 'Odniesienie i pomiar',
    name: 'Masa GND',
    label: 'GND',
    shortcut: 'G',
    pinsDesc: 'Pojedynczy pin 0 u góry (0, -20). Ustala potencjał odniesienia 0 V dla węzła.',
    syntaxDesc: 'Brak parametrów. Każdy obwód do symulacji wymaga masy lub dwóch zacisków A i B.',
    defaultComp: { kind: 'ground', label: 'GND', valueExpr: '' },
  },
  {
    kind: 'terminal',
    group: 'Odniesienie i pomiar',
    name: 'Zacisk A / B',
    label: 'A',
    shortcut: 'A',
    pinsDesc: 'Pojedynczy pin 0 (-20, 0). Pierwsze dwa zaciski otrzymują automatycznie role A i B.',
    syntaxDesc: 'Role: Zacisk A (dwójnik), Zacisk B (dwójnik) lub węzeł nazwany do sond V(nazwa).',
    defaultComp: { kind: 'terminal', label: 'A', valueExpr: '', terminalRole: 'A' },
  },
  {
    kind: 'voltmeter',
    group: 'Odniesienie i pomiar',
    name: 'Woltomierz idealny',
    label: 'V1',
    pinsDesc: 'Nieskończona rezystancja wejściowa (prąd 0 A). Mierzy V(pin 0) - V(pin 1).',
    syntaxDesc: 'Włącz etykiety (ikona oka), aby zobaczyć odczyt V na samej tarczy przyrządu.',
    defaultComp: { kind: 'voltmeter', label: 'V1', valueExpr: '' },
  },
  {
    kind: 'ammeter',
    group: 'Odniesienie i pomiar',
    name: 'Amperomierz idealny',
    label: 'A1',
    pinsDesc: 'Zerowy spadek napięcia (zwarcie 0 V). Mierzy prąd płynący z pinu 0 do pinu 1.',
    syntaxDesc: 'Może być elementem sterującym dla źródeł CCVS i CCCS.',
    defaultComp: { kind: 'ammeter', label: 'A1', valueExpr: '' },
  },
];

const GROUPS: Array<SymbolCatalogEntry['group']> = [
  'Pasywne',
  'Źródła niezależne',
  'Źródła sterowane',
  'Klucze',
  'Odniesienie i pomiar',
];

export const LiveComponentGallery: React.FC = () => {
  const [selectedKind, setSelectedKind] = useState<ComponentKind>('resistor');
  const [rotation, setRotation] = useState<0 | 90 | 180 | 270>(0);
  const [spstMode, setSpstMode] = useState<'open_at_t0' | 'close_at_t0' | 'open' | 'closed'>('close_at_t0');
  const [spdtMode, setSpdtMode] = useState<'1_to_2_at_t0' | 'pos1' | 'pos2'>('1_to_2_at_t0');

  const activeEntry = SYMBOL_CATALOG.find((e) => e.kind === selectedKind) ?? SYMBOL_CATALOG[0];

  const makeComp = (entry: SymbolCatalogEntry, rot: 0 | 90 | 180 | 270): CircuitComponent => {
    const base: CircuitComponent = {
      id: `gal_${entry.kind}`,
      x: 0,
      y: 0,
      rotation: entry.kind === 'ground' ? 0 : rot,
      ...entry.defaultComp,
    };
    if (entry.kind === 'switch_spst') base.switchMode = spstMode;
    if (entry.kind === 'switch_spdt') base.spdtMode = spdtMode;
    return base;
  };

  const activeComp = makeComp(activeEntry, rotation);

  const cycleSwitch = () => {
    if (activeEntry.kind === 'switch_spst') {
      const order: Array<typeof spstMode> = ['close_at_t0', 'open_at_t0', 'closed', 'open'];
      setSpstMode(order[(order.indexOf(spstMode) + 1) % order.length]);
    } else if (activeEntry.kind === 'switch_spdt') {
      const order: Array<typeof spdtMode> = ['1_to_2_at_t0', 'pos1', 'pos2'];
      setSpdtMode(order[(order.indexOf(spdtMode) + 1) % order.length]);
    }
  };

  return (
    <DemoFrame
      title="Interaktywny katalog 15 elementów"
      badge="IEC"
      footerHint="Kliknij dowolny symbol, aby sprawdzić polaryzację pinów, składnię wartości i przetestować obrót."
    >
      <div className="docs-demo-canvas" style={{ padding: '10px 12px' }}>
        {GROUPS.map((groupName) => {
          const items = SYMBOL_CATALOG.filter((e) => e.group === groupName);
          return (
            <div key={groupName} style={{ marginBottom: 10 }}>
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                  color: 'var(--ink-faint)',
                  marginBottom: 6,
                }}
              >
                {groupName}
              </div>
              <div className="docs-symbol-grid" style={{ padding: 0 }}>
                {items.map((entry) => {
                  const isSel = entry.kind === selectedKind;
                  const cardRot: 0 | 90 | 180 | 270 =
                    entry.kind === 'voltage_source' || entry.kind === 'current_source' ? 270 : 0;
                  const cardComp = makeComp(entry, isSel ? rotation : cardRot);
                  return (
                    <button
                      key={entry.kind}
                      type="button"
                      className={`docs-symbol-card ${isSel ? 'active' : ''}`}
                      onClick={() => {
                        setSelectedKind(entry.kind);
                        setRotation(cardRot);
                      }}
                    >
                      <svg viewBox="-56 -38 112 76" width="96" height="62" style={{ display: 'block' }}>
                        <CircuitSymbol
                          comp={cardComp}
                          selected={isSel}
                          hovered={false}
                          showAnnotations={false}
                          simMode="dc"
                          hasDot={entry.kind === 'inductor' ? 0 : null}
                        />
                      </svg>
                      <span style={{ fontSize: 11.5, fontWeight: 500, color: 'var(--ink)' }}>
                        {entry.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Selected symbol inspector */}
      <div className="docs-symbol-meta">
        <div
          style={{
            border: '1px solid var(--border)',
            borderRadius: 6,
            background: 'var(--bg-canvas)',
            padding: 6,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 6,
          }}
        >
          <svg viewBox="-64 -48 128 96" width="136" height="96" style={{ display: 'block' }}>
            <CircuitSymbol
              comp={activeComp}
              selected={true}
              hovered={true}
              showAnnotations={true}
              simMode="dc"
              hasDot={activeEntry.kind === 'inductor' ? 0 : null}
            />
          </svg>
          <div style={{ display: 'flex', gap: 4 }}>
            {activeEntry.kind !== 'ground' && (
              <button
                type="button"
                className="docs-demo-btn"
                onClick={() => setRotation((r) => ((r + 90) % 360) as 0 | 90 | 180 | 270)}
              >
                <RotateCw size={12} />
                <span>{rotation}°</span>
              </button>
            )}
            {(activeEntry.kind === 'switch_spst' || activeEntry.kind === 'switch_spdt') && (
              <button type="button" className="docs-demo-btn active" onClick={cycleSwitch}>
                <ToggleLeft size={12} />
                <span>Stan</span>
              </button>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <strong style={{ fontSize: 14.5 }}>{activeEntry.name}</strong>
            {activeEntry.shortcut && (
              <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                Skrót: <Kbd>{activeEntry.shortcut}</Kbd>
              </span>
            )}
            <span className="docs-demo-badge">{activeEntry.kind}</span>
          </div>
          <div>
            <strong>Piny i polaryzacja:</strong> {activeEntry.pinsDesc}
          </div>
          <div style={{ color: 'var(--ink-muted)' }}>
            <strong style={{ color: 'var(--ink)' }}>Wartość / tryb:</strong> {activeEntry.syntaxDesc}
          </div>
        </div>
      </div>
    </DemoFrame>
  );
};
