import { executeAiTool, OPENAI_TOOLS, SYSTEM_PROMPT } from './tools';
import { generateBrowserCompletion } from './browserLlmClient';
import type {
  AiBackendConfig,
  ChatMessage,
  ChatWidget,
  ToolExecutionRecord,
  ToolRuntimeContext,
} from './types';

interface OpenAiMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_call_id?: string;
  name?: string;
  tool_calls?: Array<{
    id: string;
    type: 'function';
    function: { name: string; arguments: string };
  }>;
}

export interface AgentCallbacks {
  onUpdate: (patch: {
    thinking: string;
    thinkingMs: number;
    isThinkingNow: boolean;
    content: string;
    tools: ToolExecutionRecord[];
    widgets: ChatWidget[];
  }) => void;
}

export interface BackendHealth {
  ok: boolean;
  models: string[];
  error?: string;
}

function normalizeBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

export async function pingAiBackend(config: AiBackendConfig): Promise<BackendHealth> {
  const base = normalizeBaseUrl(config.baseUrl);
  if (!base) return { ok: false, models: [], error: 'Brak adresu URL serwera.' };
  const headers: Record<string, string> = {};
  if (config.apiKey.trim()) {
    headers['Authorization'] = `Bearer ${config.apiKey.trim()}`;
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 3500);
  try {
    const res = await fetch(`${base}/models`, { headers, signal: ctrl.signal });
    if (!res.ok) {
      return { ok: false, models: [], error: `HTTP ${res.status} ${res.statusText}` };
    }
    const json = (await res.json()) as { data?: Array<{ id?: string }> };
    const models = (json.data ?? []).map((m) => m.id).filter((id): id is string => Boolean(id));
    return { ok: true, models };
  } catch (err) {
    return {
      ok: false,
      models: [],
      error: err instanceof Error ? err.message : 'Nie można połączyć z serwerem.',
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Incremental parser that splits inline <think>...</think> tags out of a token stream,
 * while also hiding partial <tool_call>...</tool_call> tags from visible text.
 */
class StreamTagSplitter {
  private buffer = '';
  private inThink = false;
  private inToolCall = false;
  public thinking = '';
  public visible = '';
  public rawToolCallBlocks: string[] = [];
  private currentToolBlock = '';

  pushContent(chunk: string): void {
    this.buffer += chunk;
    this.drain(false);
  }

  flush(): void {
    this.drain(true);
  }

  get isCurrentlyThinking(): boolean {
    return this.inThink;
  }

  private drain(eof: boolean): void {
    const THINK_OPEN = '<think>';
    const THINK_CLOSE = '</think>';
    const TOOL_OPEN = '<tool_call>';
    const TOOL_CLOSE = '</tool_call>';

    while (this.buffer.length > 0) {
      if (this.inThink) {
        const closeIdx = this.buffer.indexOf(THINK_CLOSE);
        if (closeIdx !== -1) {
          this.thinking += this.buffer.slice(0, closeIdx);
          this.buffer = this.buffer.slice(closeIdx + THINK_CLOSE.length);
          this.inThink = false;
          continue;
        }
        if (eof) {
          this.thinking += this.buffer;
          this.buffer = '';
          this.inThink = false;
          break;
        }
        const safe = this.buffer.length - (THINK_CLOSE.length - 1);
        if (safe > 0) {
          this.thinking += this.buffer.slice(0, safe);
          this.buffer = this.buffer.slice(safe);
        }
        break;
      }

      if (this.inToolCall) {
        const closeIdx = this.buffer.indexOf(TOOL_CLOSE);
        if (closeIdx !== -1) {
          this.currentToolBlock += this.buffer.slice(0, closeIdx);
          this.rawToolCallBlocks.push(this.currentToolBlock.trim());
          this.currentToolBlock = '';
          this.buffer = this.buffer.slice(closeIdx + TOOL_CLOSE.length);
          this.inToolCall = false;
          continue;
        }
        if (eof) {
          this.currentToolBlock += this.buffer;
          if (this.currentToolBlock.trim()) this.rawToolCallBlocks.push(this.currentToolBlock.trim());
          this.currentToolBlock = '';
          this.buffer = '';
          this.inToolCall = false;
          break;
        }
        const safe = this.buffer.length - (TOOL_CLOSE.length - 1);
        if (safe > 0) {
          this.currentToolBlock += this.buffer.slice(0, safe);
          this.buffer = this.buffer.slice(safe);
        }
        break;
      }

      const thinkIdx = this.buffer.indexOf(THINK_OPEN);
      const toolIdx = this.buffer.indexOf(TOOL_OPEN);
      let nextIdx = -1;
      let nextKind: 'think' | 'tool' | null = null;
      if (thinkIdx !== -1 && (toolIdx === -1 || thinkIdx < toolIdx)) {
        nextIdx = thinkIdx;
        nextKind = 'think';
      } else if (toolIdx !== -1) {
        nextIdx = toolIdx;
        nextKind = 'tool';
      }

      if (nextIdx !== -1 && nextKind) {
        this.visible += this.buffer.slice(0, nextIdx);
        this.buffer = this.buffer.slice(nextIdx + (nextKind === 'think' ? THINK_OPEN.length : TOOL_OPEN.length));
        if (nextKind === 'think') this.inThink = true;
        else this.inToolCall = true;
        continue;
      }

      if (eof) {
        this.visible += this.buffer;
        this.buffer = '';
        break;
      }

      const guard = Math.max(THINK_OPEN.length, TOOL_OPEN.length) - 1;
      const safe = this.buffer.length - guard;
      if (safe > 0) {
        this.visible += this.buffer.slice(0, safe);
        this.buffer = this.buffer.slice(safe);
      }
      break;
    }
  }
}

interface ParsedToolCall {
  id: string;
  name: string;
  argumentsRaw: string;
  args: Record<string, unknown>;
}

function safeParseJsonObject(raw: string): Record<string, unknown> {
  const trimmed = raw.trim();
  if (!trimmed) return {};
  try {
    const parsed = JSON.parse(trimmed);
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    // Try extracting outermost {...}
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        const parsed = JSON.parse(trimmed.slice(start, end + 1));
        if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
          return parsed as Record<string, unknown>;
        }
      } catch {
        // fall through
      }
    }
    return {};
  }
}

function parseXmlFallbackToolCalls(blocks: string[]): ParsedToolCall[] {
  const out: ParsedToolCall[] = [];
  blocks.forEach((blk, idx) => {
    const parsed = safeParseJsonObject(blk);
    const name = typeof parsed.name === 'string' ? parsed.name : '';
    if (!name) return;
    const rawArgs = parsed.arguments;
    const args =
      typeof rawArgs === 'string'
        ? safeParseJsonObject(rawArgs)
        : typeof rawArgs === 'object' && rawArgs !== null && !Array.isArray(rawArgs)
          ? (rawArgs as Record<string, unknown>)
          : {};
    out.push({
      id: `xml_call_${Date.now()}_${idx}`,
      name,
      argumentsRaw: JSON.stringify(args),
      args,
    });
  });
  return out;
}

interface SingleTurnResult {
  thinking: string;
  content: string;
  toolCalls: ParsedToolCall[];
}

async function streamBrowserTurn(
  config: AiBackendConfig,
  messages: OpenAiMessage[],
  signal: AbortSignal,
  onDelta: (delta: { thinking: string; content: string; isThinkingNow: boolean }) => void
): Promise<SingleTurnResult> {
  const splitter = new StreamTagSplitter();

  await generateBrowserCompletion(
    {
      modelId: config.model || 'onnx-community/Qwen3-0.6B-ONNX',
      devicePreference: config.browserDevice ?? 'auto',
      messages: messages as unknown as Array<Record<string, unknown>>,
      tools: OPENAI_TOOLS as unknown as Array<Record<string, unknown>>,
      maxNewTokens: config.maxTokens || 1024,
      temperature: config.temperature,
      enableThinking: config.enableThinking,
    },
    (chunk) => {
      splitter.pushContent(chunk);
      onDelta({
        thinking: splitter.thinking.trim(),
        content: splitter.visible.trimStart(),
        isThinkingNow: splitter.isCurrentlyThinking,
      });
    },
    signal
  );

  splitter.flush();
  onDelta({
    thinking: splitter.thinking.trim(),
    content: splitter.visible.trim(),
    isThinkingNow: false,
  });

  return {
    thinking: splitter.thinking.trim(),
    content: splitter.visible.trim(),
    toolCalls: parseXmlFallbackToolCalls(splitter.rawToolCallBlocks),
  };
}

async function streamCompletionOnce(
  config: AiBackendConfig,
  messages: OpenAiMessage[],
  signal: AbortSignal,
  onDelta: (delta: { thinking: string; content: string; isThinkingNow: boolean }) => void
): Promise<SingleTurnResult> {
  if (config.preset === 'browser') {
    return streamBrowserTurn(config, messages, signal, onDelta);
  }
  const base = normalizeBaseUrl(config.baseUrl);
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (config.apiKey.trim()) {
    headers['Authorization'] = `Bearer ${config.apiKey.trim()}`;
  }

  const body: Record<string, unknown> = {
    model: config.model || 'obwody-qwen3-1.7b',
    messages,
    tools: OPENAI_TOOLS,
    tool_choice: 'auto',
    temperature: config.temperature,
    max_tokens: config.maxTokens,
    stream: true,
  };

  if (!config.enableThinking) {
    // Works with llama-server & Qwen3 chat templates that honor chat_template_kwargs
    body.chat_template_kwargs = { enable_thinking: false };
  }

  const res = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    signal,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Serwer LLM zwrócił błąd HTTP ${res.status}${errText ? `: ${errText.slice(0, 220)}` : ''}`);
  }
  if (!res.body) {
    throw new Error('Brak strumienia odpowiedzi z serwera LLM.');
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let sseBuffer = '';

  const splitter = new StreamTagSplitter();
  let reasoningField = '';
  let sawReasoningField = false;
  const nativeToolAcc = new Map<number, { id: string; name: string; args: string }>();

  const emitProgress = (reasoningActive: boolean) => {
    const combinedThinking = [reasoningField.trim(), splitter.thinking.trim()].filter(Boolean).join('\n');
    onDelta({
      thinking: combinedThinking,
      content: splitter.visible.trimStart(),
      isThinkingNow: reasoningActive || splitter.isCurrentlyThinking,
    });
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    sseBuffer += decoder.decode(value, { stream: true });

    const lines = sseBuffer.split(/\r?\n/);
    sseBuffer = lines.pop() ?? '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || !line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (payload === '[DONE]') continue;

      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(payload) as Record<string, unknown>;
      } catch {
        continue;
      }

      const choices = Array.isArray(parsed.choices) ? parsed.choices : [];
      const choice = choices[0] as Record<string, unknown> | undefined;
      const delta = (choice?.delta ?? {}) as Record<string, unknown>;

      let activeReasoning = false;
      const rChunk =
        typeof delta.reasoning_content === 'string'
          ? delta.reasoning_content
          : typeof delta.reasoning === 'string'
            ? delta.reasoning
            : '';
      if (rChunk) {
        reasoningField += rChunk;
        sawReasoningField = true;
        activeReasoning = true;
      }

      if (typeof delta.content === 'string' && delta.content.length > 0) {
        splitter.pushContent(delta.content);
        if (sawReasoningField) activeReasoning = false;
      }

      if (Array.isArray(delta.tool_calls)) {
        for (const tc of delta.tool_calls as Array<Record<string, unknown>>) {
          const idx = typeof tc.index === 'number' ? tc.index : 0;
          const existing = nativeToolAcc.get(idx) ?? {
            id: typeof tc.id === 'string' && tc.id ? tc.id : `call_${Date.now()}_${idx}`,
            name: '',
            args: '',
          };
          if (typeof tc.id === 'string' && tc.id) existing.id = tc.id;
          const fn = (tc.function ?? {}) as Record<string, unknown>;
          if (typeof fn.name === 'string') existing.name += fn.name;
          if (typeof fn.arguments === 'string') existing.args += fn.arguments;
          nativeToolAcc.set(idx, existing);
        }
      }

      emitProgress(activeReasoning);
    }
  }

  splitter.flush();
  const combinedThinking = [reasoningField.trim(), splitter.thinking.trim()].filter(Boolean).join('\n');
  onDelta({
    thinking: combinedThinking,
    content: splitter.visible.trim(),
    isThinkingNow: false,
  });

  const nativeCalls: ParsedToolCall[] = Array.from(nativeToolAcc.entries())
    .sort((a, b) => a[0] - b[0])
    .filter(([, v]) => v.name.trim().length > 0)
    .map(([, v]) => ({
      id: v.id,
      name: v.name.trim(),
      argumentsRaw: v.args,
      args: safeParseJsonObject(v.args),
    }));

  const xmlCalls = nativeCalls.length === 0 ? parseXmlFallbackToolCalls(splitter.rawToolCallBlocks) : [];

  return {
    thinking: combinedThinking,
    content: splitter.visible.trim(),
    toolCalls: nativeCalls.length > 0 ? nativeCalls : xmlCalls,
  };
}

export async function runAgentConversation(
  history: ChatMessage[],
  config: AiBackendConfig,
  ctx: ToolRuntimeContext,
  callbacks: AgentCallbacks,
  signal: AbortSignal
): Promise<{
  thinking: string;
  thinkingMs: number;
  content: string;
  tools: ToolExecutionRecord[];
  widgets: ChatWidget[];
}> {
  const messages: OpenAiMessage[] = [{ role: 'system', content: SYSTEM_PROMPT }];

  // Keep last 10 messages so 8k context stays roomy on Qwen3-1.7B
  const recent = history.slice(-10);
  for (const msg of recent) {
    if (msg.role === 'user') {
      messages.push({
        role: 'user',
        content: config.enableThinking ? msg.content : `${msg.content} /no_think`,
      });
    } else if (msg.role === 'assistant' && msg.content.trim()) {
      messages.push({ role: 'assistant', content: msg.content });
    }
  }

  const allThinking: string[] = [];
  const allTools: ToolExecutionRecord[] = [];
  const allWidgets: ChatWidget[] = [];
  let finalContent = '';
  let totalThinkingMs = 0;

  const MAX_STEPS = 8;

  for (let step = 0; step < MAX_STEPS; step++) {
    const stepStart = performance.now();
    let stepThinkStart = 0;
    let stepThinkMs = 0;

    const turn = await streamCompletionOnce(config, messages, signal, (delta) => {
      if (delta.isThinkingNow && stepThinkStart === 0) {
        stepThinkStart = performance.now();
      }
      if (stepThinkStart > 0 && delta.thinking) {
        stepThinkMs = Math.round(performance.now() - stepThinkStart);
      }
      const joinedThinking = [...allThinking, delta.thinking].filter(Boolean).join('\n\n---\n\n');
      callbacks.onUpdate({
        thinking: joinedThinking,
        thinkingMs: totalThinkingMs + stepThinkMs,
        isThinkingNow: delta.isThinkingNow,
        content: delta.content || finalContent,
        tools: [...allTools],
        widgets: [...allWidgets],
      });
    });

    if (turn.thinking) {
      allThinking.push(turn.thinking);
      totalThinkingMs += stepThinkMs || Math.round(performance.now() - stepStart);
    }

    if (turn.toolCalls.length === 0) {
      finalContent = turn.content;
      callbacks.onUpdate({
        thinking: allThinking.join('\n\n---\n\n'),
        thinkingMs: totalThinkingMs,
        isThinkingNow: false,
        content: finalContent,
        tools: [...allTools],
        widgets: [...allWidgets],
      });
      break;
    }

    // Record assistant tool_calls turn in message history
    messages.push({
      role: 'assistant',
      content: turn.content || null,
      tool_calls: turn.toolCalls.map((tc) => ({
        id: tc.id,
        type: 'function',
        function: {
          name: tc.name,
          arguments: tc.argumentsRaw || JSON.stringify(tc.args),
        },
      })),
    });

    // Execute every tool locally in browser against the real obwody engine
    for (const tc of turn.toolCalls) {
      const rec: ToolExecutionRecord = {
        id: tc.id,
        name: tc.name,
        args: tc.args,
        status: 'running',
      };
      allTools.push(rec);
      callbacks.onUpdate({
        thinking: allThinking.join('\n\n---\n\n'),
        thinkingMs: totalThinkingMs,
        isThinkingNow: false,
        content: finalContent,
        tools: [...allTools],
        widgets: [...allWidgets],
      });

      const t0 = performance.now();
      const out = executeAiTool(tc.name, tc.args, ctx);
      const dur = Math.max(1, Math.round(performance.now() - t0));

      rec.status = out.result.ok === false ? 'error' : 'ok';
      rec.result = out.result;
      rec.durationMs = dur;
      rec.summary = out.summary;

      if (out.widgets.length > 0) {
        allWidgets.push(...out.widgets);
      }

      messages.push({
        role: 'tool',
        tool_call_id: tc.id,
        name: tc.name,
        content: JSON.stringify(out.result),
      });

      callbacks.onUpdate({
        thinking: allThinking.join('\n\n---\n\n'),
        thinkingMs: totalThinkingMs,
        isThinkingNow: false,
        content: finalContent,
        tools: [...allTools],
        widgets: [...allWidgets],
      });
    }
  }

  return {
    thinking: allThinking.join('\n\n---\n\n'),
    thinkingMs: totalThinkingMs,
    content: finalContent,
    tools: allTools,
    widgets: allWidgets,
  };
}
