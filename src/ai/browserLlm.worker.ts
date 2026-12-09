/// <reference lib="webworker" />
import {
  AutoModelForCausalLM,
  AutoTokenizer,
  InterruptableStoppingCriteria,
  TextStreamer,
  env,
} from '@huggingface/transformers';

// Always use remote HuggingFace / custom URLs and cache in browser Cache Storage
env.allowLocalModels = false;
env.useBrowserCache = true;

interface LoadRequest {
  type: 'load';
  requestId: string;
  modelId: string;
  devicePreference: 'auto' | 'webgpu' | 'wasm';
}

interface GenerateRequest {
  type: 'generate';
  requestId: string;
  messages: Array<Record<string, unknown>>;
  tools: Array<Record<string, unknown>>;
  maxNewTokens: number;
  temperature: number;
  enableThinking: boolean;
}

interface AbortRequest {
  type: 'abort';
}

type WorkerRequest = LoadRequest | GenerateRequest | AbortRequest;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let tokenizer: any = null;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let model: any = null;
let loadedModelId = '';
let loadedDevice: 'webgpu' | 'wasm' = 'wasm';
const stoppingCriteria = new InterruptableStoppingCriteria();

async function hasWebGpu(): Promise<boolean> {
  try {
    const nav = self.navigator as Navigator & { gpu?: { requestAdapter: () => Promise<unknown> } };
    if (!nav?.gpu) return false;
    const adapter = await nav.gpu.requestAdapter();
    return Boolean(adapter);
  } catch {
    return false;
  }
}

async function handleLoad(req: LoadRequest) {
  try {
    const wantWebGpu =
      req.devicePreference === 'webgpu' ||
      (req.devicePreference === 'auto' && (await hasWebGpu()));

    if (
      model &&
      tokenizer &&
      loadedModelId === req.modelId &&
      ((wantWebGpu && loadedDevice === 'webgpu') || (!wantWebGpu && loadedDevice === 'wasm'))
    ) {
      self.postMessage({
        type: 'loaded',
        requestId: req.requestId,
        modelId: loadedModelId,
        device: loadedDevice,
      });
      return;
    }

    // Dispose previous model if switching
    if (model && typeof model.dispose === 'function') {
      try {
        await model.dispose();
      } catch {
        // ignore dispose errors
      }
    }
    model = null;
    tokenizer = null;

    const progressCallback = (info: Record<string, unknown>) => {
      self.postMessage({
        type: 'progress',
        requestId: req.requestId,
        status: String(info.status ?? ''),
        file: typeof info.file === 'string' ? info.file : '',
        progress: typeof info.progress === 'number' ? info.progress : undefined,
        loaded: typeof info.loaded === 'number' ? info.loaded : undefined,
        total: typeof info.total === 'number' ? info.total : undefined,
      });
    };

    tokenizer = await AutoTokenizer.from_pretrained(req.modelId, {
      progress_callback: progressCallback,
    });

    const attempts: Array<{ device: 'webgpu' | 'wasm'; dtype: 'q4f16' | 'q4' }> = wantWebGpu
      ? [
          { device: 'webgpu', dtype: 'q4f16' },
          { device: 'wasm', dtype: 'q4' },
        ]
      : [{ device: 'wasm', dtype: 'q4' }];

    let lastErr: unknown = null;
    for (const attempt of attempts) {
      try {
        self.postMessage({
          type: 'status',
          requestId: req.requestId,
          message:
            attempt.device === 'webgpu'
              ? 'Ładowanie modelu na WebGPU (q4f16)…'
              : 'Ładowanie modelu na CPU/WASM (q4)…',
        });
        model = await AutoModelForCausalLM.from_pretrained(req.modelId, {
          dtype: attempt.dtype,
          device: attempt.device,
          progress_callback: progressCallback,
        });
        loadedDevice = attempt.device;
        loadedModelId = req.modelId;
        lastErr = null;
        break;
      } catch (err) {
        lastErr = err;
        model = null;
      }
    }

    if (!model) {
      throw lastErr instanceof Error ? lastErr : new Error(String(lastErr ?? 'Nie udało się załadować modelu ONNX.'));
    }

    self.postMessage({
      type: 'loaded',
      requestId: req.requestId,
      modelId: loadedModelId,
      device: loadedDevice,
    });
  } catch (err) {
    self.postMessage({
      type: 'error',
      requestId: req.requestId,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

async function handleGenerate(req: GenerateRequest) {
  if (!model || !tokenizer) {
    self.postMessage({
      type: 'error',
      requestId: req.requestId,
      error: 'Model nie jest jeszcze załadowany w przeglądarce.',
    });
    return;
  }

  stoppingCriteria.reset();

  try {
    // Normalize OpenAI messages for Qwen3 chat template
    const templateMessages = req.messages.map((m) => {
      if (m.role === 'tool') {
        return {
          role: 'tool',
          name: m.name ?? 'tool',
          content: typeof m.content === 'string' ? m.content : JSON.stringify(m.content ?? {}),
        };
      }
      if (m.role === 'assistant' && Array.isArray(m.tool_calls) && m.tool_calls.length > 0) {
        const calls = (m.tool_calls as Array<{ function: { name: string; arguments: string } }>).map((tc) => {
          let parsedArgs: unknown = {};
          try {
            parsedArgs = JSON.parse(tc.function.arguments || '{}');
          } catch {
            parsedArgs = {};
          }
          return {
            type: 'function',
            function: { name: tc.function.name, arguments: parsedArgs },
          };
        });
        return {
          role: 'assistant',
          content: typeof m.content === 'string' ? m.content : '',
          tool_calls: calls,
        };
      }
      return {
        role: m.role,
        content: typeof m.content === 'string' ? m.content : '',
      };
    });

    const promptText = tokenizer.apply_chat_template(templateMessages, {
      tools: req.tools,
      add_generation_prompt: true,
      tokenize: false,
      enable_thinking: req.enableThinking,
    }) as string;

    const inputs = tokenizer(promptText, { add_special_tokens: false });

    const streamer = new TextStreamer(tokenizer, {
      skip_prompt: true,
      skip_special_tokens: true,
      callback_function: (tokenText: string) => {
        if (tokenText) {
          self.postMessage({
            type: 'token',
            requestId: req.requestId,
            text: tokenText,
          });
        }
      },
    });

    await model.generate({
      ...inputs,
      max_new_tokens: Math.max(64, Math.min(2048, req.maxNewTokens || 1024)),
      do_sample: req.temperature > 0.05,
      temperature: req.temperature > 0.05 ? req.temperature : undefined,
      top_p: req.temperature > 0.05 ? 0.9 : undefined,
      repetition_penalty: 1.05,
      streamer,
      stopping_criteria: stoppingCriteria,
    });

    self.postMessage({
      type: 'done',
      requestId: req.requestId,
    });
  } catch (err) {
    self.postMessage({
      type: 'error',
      requestId: req.requestId,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

self.addEventListener('message', (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data;
  if (!msg) return;
  if (msg.type === 'abort') {
    stoppingCriteria.interrupt();
  } else if (msg.type === 'load') {
    void handleLoad(msg);
  } else if (msg.type === 'generate') {
    void handleGenerate(msg);
  }
});
