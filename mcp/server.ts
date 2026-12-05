#!/usr/bin/env node
import { TOOLS, callTool } from './handlers';
import { GUIDE } from './guide';

declare const process: {
  stdin: {
    setEncoding(encoding: string): void;
    on(event: string, listener: (chunk?: unknown) => void): void;
    resume(): void;
  };
  stdout: { write(chunk: string): boolean; on(event: string, listener: (error?: unknown) => void): void };
  stderr: { write(chunk: string): boolean };
  exit(code?: number): void;
};

type JsonRecord = { [key: string]: unknown };

interface JsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: JsonRecord;
}

const SERVER_NAME = 'obwody-circuit';
const SERVER_VERSION = '1.0.0';
const DEFAULT_PROTOCOL_VERSION = '2025-06-18';
const GUIDE_URI = 'obwody://guide';

function send(message: JsonRecord): void {
  process.stdout.write(`${JSON.stringify(message)}\n`);
}

function sendResult(id: string | number | null, result: JsonRecord): void {
  send({ jsonrpc: '2.0', id, result });
}

function sendError(id: string | number | null, code: number, message: string, data?: unknown): void {
  send({
    jsonrpc: '2.0',
    id,
    error: { code, message, ...(data === undefined ? {} : { data }) },
  });
}

function asRecord(value: unknown): JsonRecord | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as JsonRecord)
    : undefined;
}

function handleInitialize(id: string | number | null, params: JsonRecord | undefined): void {
  const requested = typeof params?.protocolVersion === 'string' ? params.protocolVersion : undefined;
  sendResult(id, {
    protocolVersion: requested ?? DEFAULT_PROTOCOL_VERSION,
    capabilities: {
      tools: { listChanged: false },
      resources: { subscribe: false, listChanged: false },
    },
    serverInfo: {
      name: SERVER_NAME,
      title: 'Obwody circuit solver',
      version: SERVER_VERSION,
    },
    instructions:
      'Solve linear circuits: DC, AC phasors, Laplace/transient, nodal/mesh methods and Thevenin/Norton equivalents. ' +
      'Describe circuits as {"elements":[...]} with named nodes; node "0" (gnd/ground) is 0 V. ' +
      'Call circuit_guide for the exact netlist format and examples.',
  });
}

function handleToolsList(id: string | number | null): void {
  sendResult(id, { tools: TOOLS });
}

function handleToolsCall(id: string | number | null, params: JsonRecord | undefined): void {
  const name = params?.name;
  if (typeof name !== 'string') {
    sendError(id, -32602, 'Invalid params: tools/call requires a string "name".');
    return;
  }
  if (!TOOLS.some((tool) => tool.name === name)) {
    sendError(id, -32602, `Unknown tool "${name}". Use tools/list to see available tools.`);
    return;
  }
  const args = params?.arguments ?? {};
  const result = callTool(name, args);
  const isError = result.ok === false;
  sendResult(id, {
    content: [
      {
        type: 'text',
        text: JSON.stringify(result, null, 2),
      },
    ],
    structuredContent: result,
    ...(isError ? { isError: true } : {}),
  });
}

function handleResourcesList(id: string | number | null): void {
  sendResult(id, {
    resources: [
      {
        uri: GUIDE_URI,
        name: 'Circuits for agents — netlist guide',
        description: 'Element types, source forms, sign conventions, and worked examples.',
        mimeType: 'text/markdown',
      },
    ],
  });
}

function handleResourcesRead(id: string | number | null, params: JsonRecord | undefined): void {
  const uri = params?.uri;
  if (uri !== GUIDE_URI) {
    sendError(id, -32602, `Unknown resource "${String(uri)}". Available: ${GUIDE_URI}.`);
    return;
  }
  sendResult(id, {
    contents: [{ uri: GUIDE_URI, mimeType: 'text/markdown', text: GUIDE }],
  });
}

async function handleRequest(request: JsonRpcRequest): Promise<void> {
  const id = request.id ?? null;
  const method = request.method;
  if (typeof method !== 'string') {
    sendError(id, -32600, 'Invalid Request: missing "method".');
    return;
  }
  const params = asRecord(request.params);

  switch (method) {
    case 'initialize':
      handleInitialize(id, params);
      return;
    case 'ping':
      sendResult(id, {});
      return;
    case 'tools/list':
      handleToolsList(id);
      return;
    case 'tools/call':
      handleToolsCall(id, params);
      return;
    case 'resources/list':
      handleResourcesList(id);
      return;
    case 'resources/read':
      handleResourcesRead(id, params);
      return;
    case 'logging/setLevel':
      sendResult(id, {});
      return;
    case 'notifications/initialized':
    case 'notifications/cancelled':
    case 'notifications/roots/list_changed':
      return;
    default:
      // Unknown methods (including the 2026-07-28 server/discover probe) are
      // rejected immediately so clients fall back to the legacy handshake.
      sendError(id, -32601, `Method not found: ${method}`);
  }
}

function handleLine(line: string): void {
  let parsed: unknown;
  try {
    parsed = JSON.parse(line);
  } catch {
    sendError(null, -32700, 'Parse error: expected one JSON-RPC message per line.');
    return;
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    sendError(null, -32600, 'Invalid Request: expected a JSON-RPC object.');
    return;
  }
  const request = parsed as JsonRpcRequest;
  if (request.id === undefined) {
    // JSON-RPC notifications never receive a response.
    return;
  }
  void handleRequest(request).catch((error: unknown) => {
    sendError(request.id ?? null, -32603, error instanceof Error ? error.message : String(error));
  });
}

let buffer = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk?: unknown) => {
  buffer += typeof chunk === 'string' ? chunk : String(chunk ?? '');
  let newline = buffer.indexOf('\n');
  while (newline >= 0) {
    const line = buffer.slice(0, newline).trim();
    buffer = buffer.slice(newline + 1);
    if (line) handleLine(line);
    newline = buffer.indexOf('\n');
  }
});
process.stdin.on('end', () => process.exit(0));
process.stdout.on('error', () => process.exit(0));
process.stdin.resume();
