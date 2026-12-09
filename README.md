# obwody

Minimalistyczny canvas do zadań ze **Wstępu do Teorii Obwodów** — połączenie edytora schematów i symulatora obwodów (DC, AC metoda symboliczna, źródła sterowane, cewki sprzężone, stany nieustalone Laplace’a $t \ge 0$) z reaktywnym arkuszem obliczeniowym w stylu SMath / Symbolical oraz wbudowanymi wykresami.

## Uruchomienie (Nix)

Projekt ma flake z dev shellem (Node 24); działa też klasyczny `nix-shell`.

```bash
nix develop          # domyślny shell (akceptuje też `nix develop .`)
# lub: nix-shell

npm install
npm run dev
```

Dodatkowy shell do renderowania narracji lekcji (Python, FFmpeg, Piper):

```bash
nix develop .#audio
# piper-tts nie jest w nixpkgs — raz na repo:
python3 -m venv .venv && .venv/bin/pip install piper-tts
```

## Testy i budowanie statyczne

```bash
nix develop --command npm test
nix develop --command npm run build
```

Zbudowany katalog `dist/` jest w 100% statyczny (`base: './'`), gotowy do darmowego hostingu:
- **GitHub Pages**: w repozytorium znajduje się gotowy workflow `.github/workflows/deploy.yml` (Settings → Pages → Source: GitHub Actions).
- **Cloudflare Pages**: podłącz repozytorium, komenda budowania `npm run build`, katalog wyjściowy `dist`.

## ObwodyScript (`.obw`) i tryb side-by-side (jak Overleaf)

Aplikacja posiada wbudowany język skryptowy **ObwodyScript (`.obw`)** oraz panel **Kod** (`Ctrl+E`), działający w układzie side-by-side z podglądem na żywo:
- `circuit { ... }` — opis schematu na nazwanych węzłach (`R`, `L`, `C`, `V`, `I`, źródła sterowane, klucze `SW`/`SW3`, mierniki, zaciski `terminal A/B`, sprzężenia `M`), automatycznie układany w czysty schemat na siatce z przewodami i masą.
- `math { ... }` — każda linia tworzy osobny, reaktywny blok symboliczny (suwaki `@slider(a..b, step)`, jednostki, liczby zespolone, **macierze liczbowe, zespolone i symboliczne**, `det`, `inv`, `adj`, `A^T`, `A^H`, `A^(-1)`, `tr`, `rank`, `rref`, `cramer(A, b)`, `sym(...)`, `simplify(...)`, `solve`, `linsolve`, `laplace`, `ilaplace`, sondy `U()`, `I()`, `V()`, `Z()`, `P()`).
- `note "..." { ... }`, `section "..."` i `plot "..." { ... }` — treść zadania, wyjaśnienia oraz interaktywne wykresy.

## Skill dla agentów AI (Antigravity, Claude Code, OpenCode, Codex)

W repozytorium znajduje się uniwersalny skill [`skills/obwody/SKILL.md`](skills/obwody/SKILL.md) (dostępny też pod przyciskiem **„Połącz z AI”** w aplikacji):

```bash
# 1. Agent Skills CLI:
npx skills add sioodmy/obwody

# 2. Lub lokalne klonowanie + instalacja skilla dla wszystkich agentów:
git clone https://github.com/sioodmy/obwody.git ~/.local/share/obwody
~/.local/share/obwody/scripts/install-skill.sh
```

Agent weryfikuje wygenerowany arkusz tym samym silnikiem i otwiera go w przeglądarce:

```bash
./scripts/obwody-circuit script zadanie.obw   # kompilacja + symulacja + ocena wszystkich bloków math
./scripts/obwody-open zadanie.obw             # otwiera arkusz w przeglądarce (lokalny serwer lub --remote)
```

## MCP: silnik obwodów dla agentów AI

W repozytorium jest samodzielny serwer **MCP (stdio)** oraz CLI. Oba korzystają z tego samego silnika co aplikacja (bez DOM), więc agent opisuje obwód logicznie — nazwane węzły i elementy — bez rysowania schematu na canvasie.

### Budowanie i CLI

```bash
nix-shell --run "npm run mcp:build"   # buduje dist-mcp/
nix-shell --run "npm run mcp"         # uruchamia serwer MCP na stdin/stdout

./scripts/obwody-circuit simulate obwod.json
./scripts/obwody-circuit transient obwod.json
./scripts/obwody-circuit twoport obwod.json
./scripts/obwody-circuit check obwod.json
./scripts/obwody-circuit guide
```

Skrypty `scripts/obwody-circuit` i `scripts/obwody-mcp` same przebudowują `dist-mcp/`, gdy źródła są nowsze od bundla. Jeśli `node` nie jest w `PATH`, uruchamiają go przez `nix-shell`.

### Rejestracja w T3 Code

Dopisz do `~/.t3/userdata/settings.json` (podmień ścieżkę na bezwzględną):

```json
{
  "mcpServers": {
    "obwody": {
      "command": "/home/sioodmy/dev/obwody/scripts/obwody-mcp"
    }
  }
}
```

Nowe sesje agentów dostaną narzędzia `simulate_circuit`, `simulate_transient`, `analyze_methods`, `analyze_two_port`, `check_circuit` i `circuit_guide`.

### OpenCode

W `opencode.json` projektu lub w konfiguracji globalnej:

```json
{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "servers": {
      "obwody": {
        "type": "local",
        "command": ["/home/sioodmy/dev/obwody/scripts/obwody-mcp"],
        "enabled": true
      }
    }
  }
}
```

### Inne klienty MCP

Claude Desktop, Cursor itp. używają tego samego wpisu co T3 Code (`mcpServers` → `command`). Serwer komunikuje się przez stdio (JSON-RPC 2.0, jedna wiadomość na linię) i nie wymaga sieci ani kluczy API.

### Format netlisty

```json
{
  "elements": [
    { "id": "V1", "type": "V", "nodes": ["in", "0"], "dc": "12" },
    { "id": "R1", "type": "R", "nodes": ["in", "out"], "value": "1k" },
    { "id": "R2", "type": "R", "nodes": ["out", "0"], "value": "1k" }
  ]
}
```

- `"0"` (aliasy `gnd`, `ground`, `masa`) to węzeł odniesienia. Bez niego pierwszy węzeł zostaje uziemiony, a wynik zawiera ostrzeżenie.
- Elementy: `R`, `L`, `C`, `V`, `I`, `E`/`VCVS`, `G`/`VCCS`, `H`/`CCVS`, `F`/`CCCS`, `SW` (SPST), `SW3` (SPDT), `A` (amperomierz), `VM` (woltomierz).
- Wartości są wyrażeniami: `"4.7k"`, `"10u"`, `"2*pi*50"`; dodatkowe symbole definiuje `env`, np. `{"R": 15, "w": 314}`.
- Źródła: `{"dc":"12"}`, `{"ac":{"amp":"10","omega":"314"}}`, `{"phasor":"12*exp(-j*pi/4)","omega":"1000"}`, `{"time":"10*u(t)"}`.
- Kolejność węzłów: dla `V`/`E`/`H`/`VM` `nodes[0]` jest „+”; dla `I`/`G`/`F` prąd płynie od `nodes[0]` do `nodes[1]`; `SW3` to `[common, 1, 2]`.
- Dwójnik: `"port": {"a": "out", "b": "0"}`.
- Sprzężenia magnetyczne: `"couplings": [{"l1":"L1","l2":"L2","m":"0.5","dot1":0,"dot2":1}]`.

Pełny opis formatu i przykładów zwraca narzędzie `circuit_guide` (albo `./scripts/obwody-circuit guide`). Opisy narzędzi MCP są po angielsku, żeby działały dobrze u różnych klientów; dokumentacja w repo pozostaje polska.

### Co potrafi silnik

- DC, AC (metoda symboliczna, wiele częstotliwości) i superpozycja.
- Stany nieustalone metodą Laplace'a dla $t \ge 0$: warunki początkowe, przełączniki, źródła opóźnione.
- Analiza węzłowa (MNW), oczkowa (MPO) i superpozycja krok po kroku (LaTeX).
- Dwójnik zastępczy Thévenina/Nortona, $Z_{AB}(j\omega)$, $Z_{AB}(s)$, symboliczne $R_{AB}$ i dopasowanie mocy.
- Walidacja topologii: brak masy, równoległe idealne źródła napięcia, źródła prądowe bez zamkniętej ścieżki, niepołączone wyspy.
