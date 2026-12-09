---
name: obwody
description: Generate, verify, and open interactive electrical circuit & symbolic math worksheets (.obw) in Obwody — with auto-laid-out schematics, live symbolic calculations, matrices, determinants, Cramer's rule, Laplace transforms, plots, and step-by-step explanations.
---

# Obwody — Interactive Circuit & Symbolic Math Worksheet Skill

Use this skill whenever the user asks to create, solve, explain, or visualize an electrical circuit problem, linear algebra / matrix problem, or symbolic engineering worksheet in **Obwody** (`https://github.com/sioodmy/obwody`).

## Golden Rule (NEVER violate this!)

**NEVER dump derivations, formulas, or solutions into one giant `note` text block.**

Structure every generated exercise as a **live, reactive worksheet**:
- Put the **problem statement** and concise **conceptual explanations** in `note "Title" { ... }` blocks and `section "Krok N: ..."` headers.
- Put **EVERY parameter, impedance, equation, matrix, determinant, inverse, Cramer system, Laplace transform, and circuit verification probe (`U()`, `I()`, `V()`, `Z()`, `P()`)** in **real `math { ... }` blocks** so every line computes live in KaTeX and updates dynamically when sliders or circuit values change!
- Put the **circuit schematic** in `circuit { ... }` using logical node names (Obwody auto-lays out a clean grid schematic with wires and ground!).
- Put **waveforms, phasor diagrams, Bode plots, or pole-zero maps** in `plot "..." { ... }` blocks when visual intuition helps.

---

## Workflow (Always Follow All 4 Steps)

### 1. Ensure the `obwody` repo is available locally

Check in this order:
1. If the current working directory already has `scripts/obwody-circuit` and `scripts/obwody-open`, use it.
2. If a `.repo-path` file sits next to this `SKILL.md` and points to a valid directory, use that path.
3. Check `~/.local/share/obwody` or `~/.cache/obwody`.
4. Otherwise clone it locally and install dependencies:
   ```bash
   git clone https://github.com/sioodmy/obwody.git ~/.local/share/obwody
   cd ~/.local/share/obwody && npm install
   ```

### 2. Write a `.obw` file (ObwodyScript)

Save the generated worksheet to a descriptive file (e.g. `zadanie-mnw.obw` in the user's workspace or `/tmp/zadanie.obw`).

### 3. Verify EVERY calculation & circuit topology via CLI

Run:
```bash
"<OBWODY_REPO>/scripts/obwody-circuit" script zadanie.obw
```
This compiles the `.obw` file with the exact same engine as the web app, simulates the auto-laid-out schematic, checks topology diagnostics (missing ground, shorts, floating pins), and evaluates every `math { ... }` block.
- Inspect the JSON output.
- Verify `"ok": true` and check that symbolic math results (e.g., matrix MNW / MPO solutions) match the simulator probes (`V(...)`, `U(...)`, `I(...)`).
- If any line has an error, fix the `.obw` file and re-run until `"ok": true`.

### 4. Open the verified worksheet in the browser

Run:
```bash
"<OBWODY_REPO>/scripts/obwody-open" zadanie.obw
```
- Opens the interactive Overleaf-style side-by-side view (code on the left, live circuit + symbolic math + plots on the right) on a local server (auto-building `dist/` if needed) and prints the URL.
- Pass `--remote` to open directly on `https://obwody.pages.dev` without starting a local server (handy when offline build isn't desired).
- Pass `--canvas` to open with the code pane collapsed.

---

## ObwodyScript (`.obw`) Language Reference

### Top-level directives
```obw
title "Nazwa zadania lub arkusza"
omega w                          # default angular frequency expression (for AC/phasor)
laplace_init steady_state        # steady_state | zero
tab sim                          # sim | twoport | methods | laplace
```

### Notes & Section headers
```obw
note "Treść zadania" {
  Krótka treść zadania oraz opis przyjętych oznaczeń.
  Wzór w tekście (opcjonalnie): linia zaczynająca się od = renderuje się jako blok KaTeX.
}

section "Krok 1: Dane i impedancje"
```

### Circuit block (`circuit { ... }`)

Use clean logical node names. Node `0` (or `gnd`, `ground`, `masa`) is the 0 V reference — a `GND` symbol and bottom ground rail are added automatically.

- **Passive elements**:
  - `R R1 (n1, n2) = 100` (supports expressions & variables like `R1`, `4.7k`, `2*R`)
  - `L L1 (n1, n2) = 1` (optional `init=0`, `dot=0`)
  - `C C1 (n1, n2) = 10u` (optional `init=5`)
- **Independent sources**:
  - Voltage source `V` uses node order `(+, -)`:
    - `V E1 (n1, 0) = dc(12)` (or shorthand `= 12`)
    - `V e (n1, 0) = ac(amp=10*sqrt(2), omega=w, phase=0)` (also `ac_cos(...)`)
    - `V E2 (n1, 0) = phasor(12*exp(-j*pi/4), omega=1000)`
    - `V E3 (n1, 0) = time(10*u(t))`
  - Current source `I` uses arrow direction `(from, to)`:
    - `I J1 (0, n1) = dc(2)` (injects 2 A into `n1`)
    - `I j1 (0, n1) = ac(amp=3*sqrt(2), omega=w, phase=pi/6)`
- **Controlled sources** (diamond symbol):
  - `E Ed (n2, 0) = 2 * U(R1)` (VCVS — voltage controlled voltage source)
  - `G Jd (n2, 0) = 0.5 * U(R1)` (VCCS — voltage controlled current source)
  - `H Ed (n2, 0) = 3 * I(R1)` (CCVS — current controlled voltage source)
  - `F Jd (n2, 0) = 2 * I(R1)` (CCCS — current controlled current source)
- **Switches, meters, terminals & mutual inductance**:
  - `SW K1 (n1, n2) = open_at_t0` (`closed`, `open`, `open_at_t0`, `close_at_t0`)
  - `SW3 K2 (common, pos1, pos2) = 1_to_2_at_t0` (`pos1`, `pos2`, `1_to_2_at_t0`, `2_to_1_at_t0`)
  - `VM V1 (n1, n2)` (ideal voltmeter), `A A1 (n1, n2)` (ideal ammeter)
  - `terminal A (out)` and `terminal B (0)` (enables `R_AB`, `Z_AB`, `E_g`, `I_g`, `P_max`)
  - `M M1 (L1, L2) = 0.5 dot=(0, 1)` (mutual inductance between inductors `L1` and `L2`)

### Live Symbolic Math & Matrix Blocks (`math { ... }`)

**Each non-empty line inside `math { ... }` becomes an individual live `MathBlock`!**
Use `#` for comments inside `math { ... }` (never `//`, because `//` is the parallel impedance operator `R1 // R2`).

- **Assignments, units & interactive sliders**:
  - `R1 := 100 Ω @slider(10..500, 10)`
  - `w := 2 @slider(0.2..10, 0.1)`
  - `Z_L := j * w * L1 @polar` (display hints: `@polar`, `@rect`, `@both`)
  - Units supported: `Ω`, `V`, `A`, `W`, `H`, `F`, `Hz`, `s`, `°`/`deg`, plus SI prefixes `p, n, u, m, k, M, G` (`10u`, `4.7k`, `100n`).
- **Operators**: `+`, `-`, `*`, `/`, `^`, `//` (parallel: `R1 // R2`), `∠` (polar phasor: `12∠-30°`).
- **Symbolic variables & simplification**:
  - `sym(s, R, L, C)` — declares symbolic variables for subsequent blocks
  - `simplify(R1 // R2)` / `expand((s + 1)*(s + 2))` — exact symbolic rational/polynomial simplification
- **Matrices (numeric, complex AND symbolic!)**:
  - Literals: semicolon row syntax `[1, 2; 3, 4]` OR nested `[[1, 2], [3, 4]]`; column vector `[10; 0]` or `[10, 0]`.
  - Free symbols inside a matrix literal (like `[a, b; c, d]` or `[R + s*L, -s*L; -s*L, 2*R + s*L]`) automatically evaluate symbolically!
  - Operations: `A + B`, `A - B`, `A * B`, `k * A`, `A / k`, `A^2`, `A^(-1)`, `A^T` (transpose), `A^H` (Hermitian conjugate transpose), `A[i, j]` (1-based indexing).
  - Built-in matrix functions:
    - `det(A)` — exact determinant (numeric, complex, or symbolic!)
    - `inv(A)` — inverse matrix (numeric, complex, or symbolic!)
    - `adj(A)` — adjugate matrix; `cofactor(A)` — cofactor matrix
    - `transpose(A)` / `T(A)`, `conjT(A)` / `herm(A)`
    - `tr(A)` / `trace(A)`, `rank(A)`, `rref(A)`
    - `cramer(A, b)` — solves `A·x = b` by Cramer's rule AND displays `W`, `W_1, ..., W_n` step-by-step!
    - `msolve(A, b)` — solves `A·x = b`
    - `eye(n)`, `zeros(r, c)`, `ones(r, c)`, `diag(...)`, `dot(u, v)`, `cross(u, v)`, `norm(v)`
- **Equations, AC phasors, Laplace & Circuit Probes**:
  - `solve(lhs = rhs, x)` — algebraic solver (numeric + single-parameter symbolic)
  - `linsolve([eq1, eq2], [I1, I2])` — linear equation system (real or complex)
  - `rms_sin(Um, phi)`, `rms_cos(Um, phi)`, `toTime(X_rms, omega)`, `power(U, I)`, `compensate(P, U, cos1, cos2, f)`
  - `laplace(f(t))`, `ilaplace(F(s))` (with partial fractions & steady/transient split!)
  - Live circuit probes: `U(R1)` (voltage across `R1`), `I(L1)` (current through `L1`), `V(A)` (potential of terminal/node `A`), `Z(C1)`, `P(R2)`, plus two-port specials `R_AB`, `Z_AB`, `E_g`, `I_g`, `P_max` when terminals `A` and `B` exist.

### Plots (`plot "Title" { ... }`)
```obw
plot "Przebiegi czasowe" {
  kind time                # time | phasor | bode | polezero
  range 0..6.28
  decomposition true       # optional for Laplace time plots
  series u(C1) "u_C(t)" #1d4ed8
  series i(L1) "i_L(t)" #b91c1c
}
```
For Laplace transient circuits, use `laplace_u(C1)` or `laplace_i(L1)` in `series`.

---

## Complete Worked Example

```obw
title "Metoda napięć węzłowych (MNW) w obwodzie AC"
omega w
tab sim

note "Treść zadania" {
  W obwodzie AC zasilanym źródłem e(t) = 10√2·sin(2t) [V] wyznacz potencjały węzłów
  metodą napięć węzłowych w postaci macierzowej Y·V = J, oblicz wyznacznik det(Y),
  rozwiąż układ metodą Cramera i zweryfikuj wynik symulatorem.
}

circuit {
  V e (n1, 0) = ac(amp=10*sqrt(2), omega=w, phase=0)
  R R1 (n1, n2) = R1
  L L1 (n2, A) = L1
  R R2 (A, 0) = 4
  C C1 (A, 0) = C1
  terminal A (A)
}

section "Krok 1: Dane i impedancje gałęzi"
math {
  w := 2 @slider(0.2..10, 0.1)
  R1 := 2 Ω @slider(0.5..20, 0.5)
  L1 := 1 H
  C1 := 0.25 F
  Z_L := j * w * L1
  Z_C := 1 / (j * w * C1)
}

section "Krok 2: Macierz admitancji Y, wyznacznik i metoda Cramera"
math {
  Y := [1/R1 + 1/Z_L, -1/Z_L; -1/Z_L, 1/Z_L + 1/4 + 1/Z_C]
  det(Y)
  J_w := [10 / R1; 0]
  V_wezly := cramer(Y, J_w)
  V_A_macierz := V_wezly[2]
}

section "Krok 3: Weryfikacja z symulatora i bilans mocy"
math {
  V_A_sim := V(A)
  I_L := I(L1)
  power(U(R2), I(R2))
}

plot "Przebiegi czasowe" {
  kind time
  range 0..6.28
  series u(C1) "u_C(t)" #1d4ed8
  series i(L1) "i_L(t)" #b91c1c
}
```
