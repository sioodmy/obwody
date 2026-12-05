export const GUIDE = `# obwody — circuit solver for agents

This MCP server solves linear electrical circuits (DC, AC phasors, Laplace/transient)
using the same engine as the obwody editor. You describe the circuit logically;
no canvas coordinates or wires are needed.

## Netlist format

\`\`\`json
{
  "elements": [
    { "id": "V1", "type": "V", "nodes": ["in", "0"], "dc": "12" },
    { "id": "R1", "type": "R", "nodes": ["in", "out"], "value": "1k" },
    { "id": "R2", "type": "R", "nodes": ["out", "0"], "value": "1k" }
  ]
}
\`\`\`

- Node \`"0"\` (aliases: \`gnd\`, \`ground\`, \`masa\`) is the 0 V reference.
  If no ground node is named, the first referenced node is grounded and a warning is returned.
- Pin order matters for sources and meters:
  - Voltage source / VCVS / CCVS / voltmeter: \`nodes[0]\` is **+**, \`nodes[1]\` is −.
    The reported voltage is \`V(nodes[0]) - V(nodes[1])\`.
  - Current source / VCCS / CCCS: \`nodes[0]\` is the arrow tail, \`nodes[1]\` is the head
    (current is injected into \`nodes[1]\`).
  - Passive elements: voltage \`V(nodes[0]) - V(nodes[1])\`, current flows
    \`nodes[0] -> nodes[1]\`.
  - Branch current of a voltage source is defined from − to + inside the
    source; I > 0 means the source delivers power.
- Case-sensitive node names, except ground aliases.
- Values are expressions: \`100\`, \`4.7k\`, \`10u\`, \`2*pi*50\`, \`sqrt(2)*10\`.
  Define extra symbols in \`env\`, e.g. \`{ "env": { "R": 15, "w": 314 } }\`.
- \`omega\` sets the default angular frequency [rad/s] for AC/phasor and passive
  reactive circuits. It is an expression, e.g. \`"2*pi*50"\`.

## Element types

| type | meaning | nodes | required fields |
| --- | --- | --- | --- |
| \`R\` | resistor [Ω] | a, b | \`value\` |
| \`L\` | inductor [H] | a, b | \`value\` |
| \`C\` | capacitor [F] | a, b | \`value\` |
| \`V\` | independent voltage source | +, − | source form |
| \`I\` | independent current source (arrow a→b) | a, b | source form |
| \`E\` / \`VCVS\` | voltage-controlled voltage source | +, − | \`value\` (gain), \`control\` |
| \`G\` / \`VCCS\` | voltage-controlled current source | a, b | \`value\` (transconductance), \`control\` |
| \`H\` / \`CCVS\` | current-controlled voltage source | +, − | \`value\` (transresistance), \`control\` |
| \`F\` / \`CCCS\` | current-controlled current source | a, b | \`value\` (gain), \`control\` |
| \`SW\` / \`SPST\` | single-pole switch | a, b | optional \`mode\` |
| \`SW3\` / \`SPDT\` | changeover switch | common, 1, 2 | optional \`mode\` |
| \`A\` | ideal ammeter | a, b | — |
| \`VM\` | ideal voltmeter | a, b | — |

Controlled sources reference another element by id or label: \`"control": "R1"\`.
\`"polarity": -1\` reverses the controlling voltage/current.

Switch modes:
- SPST: \`closed\` (default), \`open\`, \`open_at_t0\`, \`close_at_t0\`
- SPDT: \`pos1\` (default), \`pos2\`, \`1_to_2_at_t0\`, \`2_to_1_at_t0\`

## Source forms for V and I

\`\`\`json
{ "type": "V", "nodes": ["in", "0"], "dc": "12" }
{ "type": "V", "nodes": ["in", "0"], "ac": { "amp": "10", "omega": "314", "phase": "0", "wave": "sin" } }
{ "type": "V", "nodes": ["in", "0"], "ac": { "amp": "10", "freq": 50 } }
{ "type": "V", "nodes": ["in", "0"], "phasor": "12*exp(-j*pi/4)", "omega": "1000" }
{ "type": "V", "nodes": ["in", "0"], "time": "5*exp(-t)*u(t)" }
\`\`\`

- \`ac\` amplitudes are **peak** values (Um); the solver uses RMS phasors internally.
- \`ac_sin\` / \`ac_cos\` / \`phasor\` / \`time_expr\` are also accepted through the
  native \`source\` object if you already use the app schema.
- \`time\` expressions are for Laplace analysis: use \`u(t)\`, \`exp\`, \`sin\`, \`cos\`,
  and delays such as \`(t-1)*u(t-1)\`.

## Coupled inductors

\`\`\`json
"couplings": [
  { "l1": "L1", "l2": "L2", "m": "0.5", "dot1": 0, "dot2": 1, "label": "M" }
]
\`\`\`

## Analyses

- **simulate_circuit** — steady state. Automatically runs DC, single-frequency AC,
  or multi-frequency superposition. Returns node voltages, branch currents and
  voltages, impedances, P/Q/S, and time-domain expressions.
- **simulate_transient** — Laplace s-domain solution for t ≥ 0, including
  initial conditions, u(t)/i(t) expressions, poles/zeros, and optional samples.
- **analyze_methods** — textbook step-by-step nodal analysis (MNW), mesh analysis
  (MPO), and superposition. Equations are LaTeX.
- **analyze_two_port** — Thévenin/Norton equivalent, Z_AB(jω), Z_AB(s),
  symbolic resistance networks (e.g. values \`"R"\`, \`"2*R"\`), series/parallel
  reduction steps, and maximum-power matching.
- **check_circuit** — validates the netlist and reports topology problems
  (missing ground, shorted sources, open current-source branches, unknown controls).

## Conventions and gotchas

- Sign convention: for passive elements current flows from \`nodes[0]\` to
  \`nodes[1]\`. For voltage sources the reported current is defined from − to +
  inside the source, so I > 0 means the source delivers power.
- AC results are **RMS** phasors: \`mag\` is in V rms / A rms and \`deg\` is the
  phase in degrees. The \`ac.amp\` you enter is a peak value (Um), so a 10 V peak
  sine reports \`mag ≈ 7.071\` at the source. \`ac.phase\` is in radians.
- \`time\` sources are used by **simulate_transient** only. Steady-state
  simulation ignores their waveform and may report zero; use \`ac\`/\`dc\` when
  you want a phasor or DC operating point.
- Ideal voltage sources cannot be in parallel or shorted. Add series resistance
  or use a real source model.
- Current sources need a closed path; an open branch makes the circuit unsolvable.
- To find a Thévenin equivalent of a two-terminal network, pass
  \`"port": { "a": "<node>", "b": "<node>" }\`.
- For transient analysis, \`laplaceInitMode\` is \`steady_state\` (default,
  computes i_L(0−), u_C(0−)) or \`zero\`. Per-element overrides:
  \`"initial": "2", "useInitial": true\`.
- The solver works with linear elements only. Switches are piecewise-linear at
  t = 0 and are handled by the Laplace analysis.

## Native schematic input

Every tool also accepts \`"schematic"\`: a CircuitData object exported from the
obwody app (components with x/y/rotation, wires, couplings). This is useful when
you already have a canvas document.

## Minimal examples

Voltage divider (DC):

\`\`\`json
{
  "elements": [
    { "type": "V", "nodes": ["in", "0"], "dc": "12" },
    { "type": "R", "nodes": ["in", "out"], "value": "1k" },
    { "type": "R", "nodes": ["out", "0"], "value": "1k" }
  ]
}
\`\`\`

RC low-pass at ω = 1000 rad/s:

\`\`\`json
{
  "elements": [
    { "type": "V", "nodes": ["in", "0"], "ac": { "amp": "10", "omega": "1000" } },
    { "type": "R", "nodes": ["in", "out"], "value": "1k" },
    { "type": "C", "nodes": ["out", "0"], "value": "1u" }
  ]
}
\`\`\`

Thévenin equivalent seen from \`out\`:

\`\`\`json
{
  "elements": [
    { "type": "V", "nodes": ["in", "0"], "dc": "12" },
    { "type": "R", "nodes": ["in", "out"], "value": "1k" },
    { "type": "R", "nodes": ["out", "0"], "value": "1k" }
  ],
  "port": { "a": "out", "b": "0" }
}
\`\`\`

RC step response:

\`\`\`json
{
  "elements": [
    { "type": "V", "nodes": ["in", "0"], "time": "10*u(t)" },
    { "type": "R", "nodes": ["in", "out"], "value": "1k" },
    { "type": "C", "nodes": ["out", "0"], "value": "1u" }
  ],
  "laplaceInitMode": "zero"
}
\`\`\`
`;
