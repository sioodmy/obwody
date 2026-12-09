#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { TOOLS, callTool } from './handlers';

declare const process: {
  argv: string[];
  exitCode?: number;
  stderr: { write(chunk: string): boolean };
  stdout: { write(chunk: string): boolean };
};

const USAGE = `Usage:
  obwody-circuit <command> [file | -]

Commands:
  simulate | dc | ac     steady-state DC/AC analysis
  transient | laplace    Laplace / transient response for t >= 0
  methods                nodal, mesh, and superposition steps
  twoport | thevenin     Thevenin/Norton equivalent
  check | validate       validate topology
  script | obw           compile, simulate & verify an ObwodyScript (.obw) file
  guide                  print the netlist guide
  tools                  list MCP tool names

The JSON file is the tool input object, e.g.:
  { "elements": [ { "type": "V", "nodes": ["in","0"], "dc": "12" } ] }
Use "-" or omit the file to read JSON from stdin.
`;

function readStdin(): string {
  return readFileSync(0, 'utf8');
}

const ALIASES: Record<string, string> = {
  simulate: 'simulate_circuit',
  sim: 'simulate_circuit',
  dc: 'simulate_circuit',
  ac: 'simulate_circuit',
  solve: 'simulate_circuit',
  transient: 'simulate_transient',
  laplace: 'simulate_transient',
  time: 'simulate_transient',
  methods: 'analyze_methods',
  mrwd: 'analyze_methods',
  mnw: 'analyze_methods',
  two_port: 'analyze_two_port',
  twoport: 'analyze_two_port',
  'two-port': 'analyze_two_port',
  thevenin: 'analyze_two_port',
  norton: 'analyze_two_port',
  check: 'check_circuit',
  validate: 'check_circuit',
  script: 'evaluate_script',
  obw: 'evaluate_script',
  eval: 'evaluate_script',
  guide: 'circuit_guide',
  help: 'circuit_guide',
};

async function main(): Promise<void> {
  const [, , rawCommand, file] = process.argv;
  if (!rawCommand || rawCommand === '--help' || rawCommand === '-h') {
    process.stderr.write(USAGE);
    process.exitCode = 1;
    return;
  }
  if (rawCommand === 'tools') {
    for (const tool of TOOLS) {
      process.stdout.write(`${tool.name}\n  ${tool.title}\n  ${tool.description}\n\n`);
    }
    return;
  }

  const command = ALIASES[rawCommand] ?? rawCommand;
  if (!TOOLS.some((tool) => tool.name === command)) {
    process.stderr.write(`Unknown command "${rawCommand}".\n\n${USAGE}`);
    process.exitCode = 1;
    return;
  }

  let args: unknown = {};
  if (command === 'evaluate_script') {
    const source = !file || file === '-' ? readStdin() : readFileSync(file, 'utf8');
    // Accept either raw .obw text OR a JSON object { "script": "..." }
    if (source.trimStart().startsWith('{')) {
      try {
        const parsed = JSON.parse(source);
        args = typeof parsed?.script === 'string' ? parsed : { script: source };
      } catch {
        args = { script: source };
      }
    } else {
      args = { script: source };
    }
  } else if (command !== 'circuit_guide') {
    const source = !file || file === '-' ? readStdin() : readFileSync(file, 'utf8');
    try {
      args = JSON.parse(source);
    } catch (error) {
      process.stderr.write(`Invalid JSON: ${error instanceof Error ? error.message : String(error)}\n`);
      process.exitCode = 2;
      return;
    }
  }

  const result = callTool(command, args);
  if (command === 'circuit_guide' && typeof result.guide === 'string') {
    process.stdout.write(`${result.guide}\n`);
    return;
  }
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  if (result.ok === false) process.exitCode = 1;
}

void main();
