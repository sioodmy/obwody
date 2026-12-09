export interface BrowserLoadProgress {
  status: string;
  file: string;
  progress?: number;
  loaded?: number;
  total?: number;
  message?: string;
}

export interface BrowserModelState {
  status: 'idle' | 'loading' | 'ready' | 'error';
  modelId: string;
  device?: 'webgpu' | 'wasm';
  progress?: BrowserLoadProgress;
  error?: string;
}

type StateListener = (state: BrowserModelState) => void;

let workerInstance: Worker | null = null;
let currentState: BrowserModelState = {
  status: 'idle',
  modelId: '',
};
const listeners = new Set<StateListener>();
let reqSeq = 0;

function notify(next: BrowserModelState) {
  currentState = next;
  for (const fn of listeners) {
    try {
      fn(currentState);
    } catch {
      // ignore subscriber errors
    }
  }
}

export function getBrowserModelState(): BrowserModelState {
  return currentState;
}

export function subscribeBrowserModelState(fn: StateListener): () => void {
  listeners.add(fn);
  fn(currentState);
  return () => listeners.delete(fn);
}

function getWorker(): Worker {
  if (!workerInstance) {
    workerInstance = new Worker(new URL('./browserLlm.worker.ts', import.meta.url), {
      type: 'module',
    });
  }
  return workerInstance;
}

export async function ensureBrowserModelLoaded(
  modelId: string,
  devicePreference: 'auto' | 'webgpu' | 'wasm' = 'auto'
): Promise<{ modelId: string; device: 'webgpu' | 'wasm' }> {
  if (
    currentState.status === 'ready' &&
    currentState.modelId === modelId &&
    currentState.device &&
    (devicePreference === 'auto' || currentState.device === devicePreference)
  ) {
    return { modelId: currentState.modelId, device: currentState.device };
  }

  const worker = getWorker();
  const requestId = `load_${++reqSeq}`;

  notify({
    status: 'loading',
    modelId,
    progress: { status: 'initiate', file: modelId, message: 'Inicjalizacja Transformers.js…' },
  });

  return new Promise((resolve, reject) => {
    const onMessage = (e: MessageEvent) => {
      const data = e.data as Record<string, unknown>;
      if (!data || data.requestId !== requestId) return;

      if (data.type === 'progress') {
        notify({
          status: 'loading',
          modelId,
          progress: {
            status: String(data.status ?? ''),
            file: String(data.file ?? ''),
            progress: typeof data.progress === 'number' ? data.progress : undefined,
            loaded: typeof data.loaded === 'number' ? data.loaded : undefined,
            total: typeof data.total === 'number' ? data.total : undefined,
          },
        });
      } else if (data.type === 'status') {
        notify({
          status: 'loading',
          modelId,
          progress: {
            status: 'loading',
            file: '',
            message: String(data.message ?? ''),
          },
        });
      } else if (data.type === 'loaded') {
        worker.removeEventListener('message', onMessage);
        const device = (data.device === 'webgpu' ? 'webgpu' : 'wasm') as 'webgpu' | 'wasm';
        notify({ status: 'ready', modelId, device });
        resolve({ modelId, device });
      } else if (data.type === 'error') {
        worker.removeEventListener('message', onMessage);
        const err = String(data.error ?? 'Nie udało się załadować modelu.');
        notify({ status: 'error', modelId, error: err });
        reject(new Error(err));
      }
    };

    worker.addEventListener('message', onMessage);
    worker.postMessage({
      type: 'load',
      requestId,
      modelId,
      devicePreference,
    });
  });
}

export async function generateBrowserCompletion(
  params: {
    modelId: string;
    devicePreference?: 'auto' | 'webgpu' | 'wasm';
    messages: Array<Record<string, unknown>>;
    tools: Array<Record<string, unknown>>;
    maxNewTokens: number;
    temperature: number;
    enableThinking: boolean;
  },
  onToken: (text: string) => void,
  signal?: AbortSignal
): Promise<void> {
  await ensureBrowserModelLoaded(params.modelId, params.devicePreference ?? 'auto');

  if (signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }

  const worker = getWorker();
  const requestId = `gen_${++reqSeq}`;

  return new Promise((resolve, reject) => {
    const onAbort = () => {
      worker.postMessage({ type: 'abort' });
    };
    signal?.addEventListener('abort', onAbort, { once: true });

    const cleanup = () => {
      worker.removeEventListener('message', onMessage);
      signal?.removeEventListener('abort', onAbort);
    };

    const onMessage = (e: MessageEvent) => {
      const data = e.data as Record<string, unknown>;
      if (!data || data.requestId !== requestId) return;

      if (data.type === 'token' && typeof data.text === 'string') {
        onToken(data.text);
      } else if (data.type === 'done') {
        cleanup();
        resolve();
      } else if (data.type === 'error') {
        cleanup();
        reject(new Error(String(data.error ?? 'Błąd generowania w przeglądarce.')));
      }
    };

    worker.addEventListener('message', onMessage);
    worker.postMessage({
      type: 'generate',
      requestId,
      messages: params.messages,
      tools: params.tools,
      maxNewTokens: params.maxNewTokens,
      temperature: params.temperature,
      enableThinking: params.enableThinking,
    });
  });
}

export function abortBrowserGeneration(): void {
  workerInstance?.postMessage({ type: 'abort' });
}
