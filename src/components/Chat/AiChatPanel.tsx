import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowUp,
  Bot,
  Brain,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Maximize2,
  Minimize2,
  RefreshCw,
  Settings2,
  Sparkles,
  Square,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import type { WorkspaceStore } from '../../store/useWorkspaceStore';
import type { WorkspaceDocument } from '../../types/canvas';
import {
  AI_PRESET_CONFIGS,
  DEFAULT_AI_CONFIG,
  type AiBackendConfig,
  type AiBackendPreset,
  type BrowserDevicePreference,
  type ChatMessage,
  type ToolExecutionRecord,
} from '../../ai/types';
import { pingAiBackend, runAgentConversation, type BackendHealth } from '../../ai/agentClient';
import {
  abortBrowserGeneration,
  ensureBrowserModelLoaded,
  subscribeBrowserModelState,
  type BrowserModelState,
} from '../../ai/browserLlmClient';
import { executeAiTool } from '../../ai/tools';
import { listKnowledgeStats } from '../../ai/knowledgeSearch';
import { MarkdownRenderer } from './MarkdownRenderer';
import { ChatWidgets } from './ChatWidgets';
import type { DocsPageId } from '../Docs/docsRoute';

const CONFIG_STORAGE_KEY = 'obwody_ai_config_v2';

function loadSavedConfig(): AiBackendConfig {
  try {
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
    if (!raw) return DEFAULT_AI_CONFIG;
    return { ...DEFAULT_AI_CONFIG, ...(JSON.parse(raw) as Partial<AiBackendConfig>) };
  } catch {
    return DEFAULT_AI_CONFIG;
  }
}

interface AiChatPanelProps {
  store: WorkspaceStore;
  width: number;
  expanded: boolean;
  onResizeWidth: (w: number) => void;
  onToggleExpanded: () => void;
  onClose: () => void;
  onLoadObwToCanvas: (script: string) => void;
  onOpenObwInEditor: (script: string) => void;
  onLoadDocument: (doc: WorkspaceDocument, scriptSource?: string) => void;
  onOpenDocs?: (pageId: DocsPageId, sectionId?: string) => void;
}

const STARTER_PROMPTS = [
  {
    label: 'Rozwiąż mój obwód',
    prompt: 'Sprawdź i rozwiąż krok po kroku obwód, który mam teraz na canvasie.',
  },
  {
    label: 'Dzielnik RLC i rezonans',
    prompt: 'Zbuduj szeregowy obwód RLC z E=10V (AC, ω=1000 rad/s), R=10 Ω, L=20 mH, C=50 µF, sprawdź rezonans i zasymuluj go.',
  },
  {
    label: 'Stan nieustalony RC (Laplace)',
    prompt: 'Policz przebieg u_C(t) w szeregowym obwodzie RC (E=12V*u(t), R=1k, C=100u) metodą Laplace’a i pokaż wykres.',
  },
  {
    label: 'Teoria: Thévenin i P_max',
    prompt: 'Wyjaśnij prosto twierdzenie Thévenina i warunek dopasowania na maksymalną moc czynną w obwodach AC.',
  },
  {
    label: 'Wylosuj zadanie z kolokwium',
    prompt: 'Wylosuj mi jedno zadanie z metody prądów oczkowych AC na poziomie kolokwium i wrzuć je na canvas.',
  },
];

const ThinkingAccordion: React.FC<{
  thinking: string;
  thinkingMs?: number;
  isThinkingNow?: boolean;
}> = ({ thinking, thinkingMs, isThinkingNow }) => {
  const [open, setOpen] = useState(Boolean(isThinkingNow));
  const wasThinkingRef = useRef(Boolean(isThinkingNow));

  useEffect(() => {
    if (isThinkingNow) {
      setOpen(true);
      wasThinkingRef.current = true;
    } else if (wasThinkingRef.current) {
      // Smoothly auto-collapse when thinking finishes so final answer takes focus
      setOpen(false);
      wasThinkingRef.current = false;
    }
  }, [isThinkingNow]);

  if (!thinking && !isThinkingNow) return null;

  const secLabel = thinkingMs ? `${(thinkingMs / 1000).toFixed(1)} s` : '';

  return (
    <div className={`ai-thinking-box ${isThinkingNow ? 'streaming' : ''}`}>
      <button type="button" className="ai-thinking-toggle" onClick={() => setOpen((v) => !v)}>
        <Brain size={13} className={isThinkingNow ? 'ai-pulse' : ''} />
        <span className="ai-thinking-title">
          {isThinkingNow ? 'Myślenie w toku…' : `Proces myślowy${secLabel ? ` • ${secLabel}` : ''}`}
        </span>
        {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
      </button>
      {open && (
        <div className="ai-thinking-content">
          {thinking || 'Analizuję zadanie i dobieram narzędzia…'}
        </div>
      )}
    </div>
  );
};

const ToolCallsTimeline: React.FC<{ tools: ToolExecutionRecord[] }> = ({ tools }) => {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  if (!tools || tools.length === 0) return null;

  return (
    <div className="ai-tools-list">
      {tools.map((t) => {
        const isOpen = expandedId === t.id;
        return (
          <div key={t.id} className={`ai-tool-item status-${t.status}`}>
            <button
              type="button"
              className="ai-tool-row"
              onClick={() => setExpandedId((cur) => (cur === t.id ? null : t.id))}
            >
              <span className="ai-tool-icon">
                {t.status === 'running' ? (
                  <RefreshCw size={12} className="ai-spin" />
                ) : t.status === 'ok' ? (
                  <CheckCircle2 size={12} />
                ) : (
                  <AlertCircle size={12} />
                )}
              </span>
              <span className="ai-tool-name mono">{t.name}</span>
              <span className="ai-tool-summary">{t.summary ?? (t.status === 'running' ? 'wykonywanie…' : '')}</span>
              {t.durationMs !== undefined && <span className="ai-tool-ms mono">{t.durationMs} ms</span>}
              {isOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
            </button>
            {isOpen && (
              <div className="ai-tool-detail">
                <div className="ai-tool-detail-sec">
                  <div className="ai-tool-detail-lbl">Argumenty</div>
                  <pre>{JSON.stringify(t.args, null, 2)}</pre>
                </div>
                {t.result && (
                  <div className="ai-tool-detail-sec">
                    <div className="ai-tool-detail-lbl">Wynik silnika</div>
                    <pre>{JSON.stringify(t.result, null, 2).slice(0, 2800)}</pre>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};

export const AiChatPanel: React.FC<AiChatPanelProps> = ({
  store,
  width,
  expanded,
  onResizeWidth,
  onToggleExpanded,
  onClose,
  onLoadObwToCanvas,
  onOpenObwInEditor,
  onLoadDocument,
  onOpenDocs,
}) => {
  const [config, setConfig] = useState<AiBackendConfig>(loadSavedConfig);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [health, setHealth] = useState<BackendHealth | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(false);
  const [browserState, setBrowserState] = useState<BrowserModelState>({ status: 'idle', modelId: '' });
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const knowledgeStats = useMemo(() => listKnowledgeStats(), []);

  useEffect(() => subscribeBrowserModelState(setBrowserState), []);

  useEffect(() => {
    try {
      localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(config));
    } catch {
      // ignore storage errors
    }
  }, [config]);

  const checkHealth = useCallback(async (cfg: AiBackendConfig) => {
    if (cfg.preset === 'browser') {
      setHealth({ ok: true, models: [cfg.model] });
      return;
    }
    setCheckingHealth(true);
    const res = await pingAiBackend(cfg);
    setHealth(res);
    setCheckingHealth(false);
  }, []);

  useEffect(() => {
    checkHealth(config);
  }, [config.preset, config.baseUrl, checkHealth]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [messages]);

  // Auto-resize composer textarea
  useEffect(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = 'auto';
    ta.style.height = `${Math.min(160, Math.max(40, ta.scrollHeight))}px`;
  }, [input]);

  const handleResizePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (expanded) return;
    e.preventDefault();
    const startX = e.clientX;
    const startW = width;
    const onMove = (ev: PointerEvent) => {
      const dx = startX - ev.clientX;
      const next = Math.max(360, Math.min(window.innerWidth - 140, startW + dx));
      onResizeWidth(next);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const applyPreset = (preset: AiBackendPreset) => {
    const p = AI_PRESET_CONFIGS[preset];
    setConfig((cur) => ({
      ...cur,
      preset,
      baseUrl: p.baseUrl,
      model: p.model,
    }));
  };

  const handleStop = () => {
    if (config.preset === 'browser') abortBrowserGeneration();
    abortRef.current?.abort();
    abortRef.current = null;
    setIsBusy(false);
  };

  const handlePreloadBrowserModel = () => {
    void ensureBrowserModelLoaded(
      config.model || 'onnx-community/Qwen3-0.6B-ONNX',
      config.browserDevice ?? 'auto'
    ).catch(() => {});
  };

  const handleSend = async (overrideText?: string) => {
    const text = (overrideText ?? input).trim();
    if (!text || isBusy) return;

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      createdAt: Date.now(),
      content: text,
    };
    const assistantId = `a_${Date.now() + 1}`;
    const assistantPlaceholder: ChatMessage = {
      id: assistantId,
      role: 'assistant',
      createdAt: Date.now(),
      content: '',
      thinking: '',
      tools: [],
      widgets: [],
      isStreaming: true,
      isThinkingNow: config.enableThinking,
    };

    const nextHistory = [...messages, userMsg];
    setMessages([...nextHistory, assistantPlaceholder]);
    if (!overrideText) setInput('');
    setIsBusy(true);

    const ctrl = new AbortController();
    abortRef.current = ctrl;

    try {
      const finalRes = await runAgentConversation(
        nextHistory,
        config,
        {
          getWorkspaceDocument: () => store.doc,
          onLoadDocument,
        },
        {
          onUpdate: (patch) => {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? {
                      ...m,
                      thinking: patch.thinking,
                      thinkingMs: patch.thinkingMs,
                      isThinkingNow: patch.isThinkingNow,
                      content: patch.content,
                      tools: patch.tools,
                      widgets: patch.widgets,
                    }
                  : m
              )
            );
          },
        },
        ctrl.signal
      );

      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? {
                ...m,
                thinking: finalRes.thinking,
                thinkingMs: finalRes.thinkingMs,
                isThinkingNow: false,
                content:
                  finalRes.content ||
                  (finalRes.widgets.length > 0
                    ? 'Gotowe — wyniki zweryfikowane przez silnik znajdziesz poniżej.'
                    : 'Zakończono bez odpowiedzi tekstowej.'),
                tools: finalRes.tools,
                widgets: finalRes.widgets,
                isStreaming: false,
              }
            : m
        )
      );
      setHealth((prev) => (prev?.ok ? prev : { ok: true, models: [config.model] }));
    } catch (err) {
      const aborted = ctrl.signal.aborted;
      const errMsg = aborted
        ? 'Przerwano generowanie.'
        : err instanceof Error
          ? err.message
          : String(err);

      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? {
                ...m,
                isStreaming: false,
                isThinkingNow: false,
                error: aborted ? undefined : errMsg,
                content: m.content || (aborted ? '_Generowanie zatrzymane przez użytkownika._' : ''),
              }
            : m
        )
      );
    } finally {
      abortRef.current = null;
      setIsBusy(false);
    }
  };

  /**
   * Instant local engine test without needing the LLM server running yet — lets the user
   * verify tool execution & widgets right away!
   */
  const runInstantEngineAction = (label: string, toolName: string, toolArgs: Record<string, unknown>) => {
    const t0 = performance.now();
    const out = executeAiTool(toolName, toolArgs, {
      getWorkspaceDocument: () => store.doc,
      onLoadDocument,
    });
    const dur = Math.max(1, Math.round(performance.now() - t0));

    const userMsg: ChatMessage = {
      id: `u_inst_${Date.now()}`,
      role: 'user',
      createdAt: Date.now(),
      content: label,
    };
    const asstMsg: ChatMessage = {
      id: `a_inst_${Date.now() + 1}`,
      role: 'assistant',
      createdAt: Date.now(),
      thinking: `Tryb bezpośredniego narzędzia (bez LLM): wywołuję ${toolName} bezpośrednio na silniku obwody.`,
      thinkingMs: dur,
      tools: [
        {
          id: `tc_${Date.now()}`,
          name: toolName,
          args: toolArgs,
          status: out.result.ok === false ? 'error' : 'ok',
          result: out.result,
          durationMs: dur,
          summary: out.summary,
        },
      ],
      widgets: out.widgets,
      content:
        out.result.ok === false
          ? `Silnik zwrócił błąd: **${String(out.result.error ?? 'nieznany błąd')}**`
          : `Wykonano bezpośrednio przez silnik **obwody**: ${out.summary}.`,
    };
    setMessages((prev) => [...prev, userMsg, asstMsg]);
  };

  const copyLaunchCmd = () => {
    navigator.clipboard?.writeText('./scripts/obwody-ai').catch(() => {});
    setCopiedCmd(true);
    setTimeout(() => setCopiedCmd(false), 1600);
  };

  const compCount = store.doc.circuit.components.length;
  const isBrowserMode = config.preset === 'browser';

  const statusDotClass = isBrowserMode
    ? browserState.status === 'ready'
      ? 'online'
      : browserState.status === 'loading'
        ? 'checking'
        : 'offline'
    : checkingHealth
      ? 'checking'
      : health?.ok
        ? 'online'
        : 'offline';

  const statusLabel = isBrowserMode
    ? browserState.status === 'ready'
      ? `Przeglądarka (${browserState.device?.toUpperCase() ?? 'WASM'}) • gotowy`
      : browserState.status === 'loading'
        ? browserState.progress?.progress !== undefined
          ? `Pobieranie modelu ${Math.round(browserState.progress.progress)}%…`
          : browserState.progress?.message || 'Ładowanie modelu…'
        : 'Przeglądarka • Qwen3-0.6B (kliknij lub wyślij)'
    : health?.ok
      ? config.model
      : 'Serwer offline — kliknij konfigurację';

  return (
    <aside
      className={`ai-chat-panel ${expanded ? 'expanded' : ''}`}
      style={expanded ? undefined : { width }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {!expanded && (
        <div
          className="ai-chat-resizer"
          onPointerDown={handleResizePointerDown}
          title="Przeciągnij, aby zmienić szerokość czatu"
        />
      )}

      {/* Header */}
      <div className="ai-chat-header">
        <div className="ai-chat-header-left">
          <div className="ai-brand-mark">
            <Sparkles size={14} />
          </div>
          <div className="ai-header-titles">
            <div className="ai-header-name">Asystent obwody</div>
            <button
              type="button"
              className="ai-status-pill"
              onClick={() => setSettingsOpen((v) => !v)}
              title="Kliknij, aby skonfigurować model AI"
            >
              <span className={`ai-status-dot ${statusDotClass}`} />
              <span className="mono">{statusLabel}</span>
            </button>
          </div>
        </div>

        <div className="ai-chat-header-actions">
          {messages.length > 0 && (
            <button
              type="button"
              className="studio-icon-btn"
              title="Wyczyść rozmowę"
              onClick={() => {
                handleStop();
                setMessages([]);
              }}
            >
              <Trash2 size={14} />
            </button>
          )}
          <button
            type="button"
            className={`studio-icon-btn ${settingsOpen ? 'active' : ''}`}
            title="Ustawienia modelu LLM"
            onClick={() => setSettingsOpen((v) => !v)}
          >
            <Settings2 size={14} />
          </button>
          <button
            type="button"
            className="studio-icon-btn"
            title={expanded ? 'Zmniejsz do panelu bocznego' : 'Rozwiń widok czatu (tryb skupienia)'}
            onClick={onToggleExpanded}
          >
            {expanded ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          </button>
          <button type="button" className="studio-icon-btn" title="Zamknij czat" onClick={onClose}>
            <X size={15} />
          </button>
        </div>
      </div>

      {/* Collapsible Backend Settings Drawer */}
      {settingsOpen && (
        <div className="ai-settings-drawer">
          <div className="ai-settings-presets">
            {(['browser', 'llama-server', 'custom'] as AiBackendPreset[]).map((p) => (
              <button
                key={p}
                type="button"
                className={`ai-preset-btn ${config.preset === p ? 'active' : ''}`}
                onClick={() => applyPreset(p)}
              >
                {AI_PRESET_CONFIGS[p].label}
              </button>
            ))}
          </div>

          <div className="ai-settings-hint">{AI_PRESET_CONFIGS[config.preset].hint}</div>

          <div className="ai-settings-grid">
            {isBrowserMode ? (
              <>
                <label className="ai-field">
                  <span>Model ONNX (HuggingFace ID)</span>
                  <input
                    type="text"
                    value={config.model}
                    onChange={(e) => setConfig((c) => ({ ...c, model: e.target.value }))}
                    placeholder="onnx-community/Qwen3-0.6B-ONNX"
                  />
                </label>
                <label className="ai-field">
                  <span>Silnik w przeglądarce</span>
                  <select
                    value={config.browserDevice}
                    onChange={(e) =>
                      setConfig((c) => ({ ...c, browserDevice: e.target.value as BrowserDevicePreference }))
                    }
                  >
                    <option value="auto">Auto (WebGPU → WASM)</option>
                    <option value="webgpu">Wymuś WebGPU</option>
                    <option value="wasm">Wymuś CPU / WASM</option>
                  </select>
                </label>
              </>
            ) : (
              <>
                <label className="ai-field">
                  <span>Endpoint URL (OpenAI API)</span>
                  <input
                    type="text"
                    value={config.baseUrl}
                    onChange={(e) => setConfig((c) => ({ ...c, baseUrl: e.target.value }))}
                    placeholder="http://127.0.0.1:8081/v1"
                  />
                </label>
                <label className="ai-field">
                  <span>Nazwa modelu</span>
                  <input
                    type="text"
                    value={config.model}
                    onChange={(e) => setConfig((c) => ({ ...c, model: e.target.value }))}
                    placeholder="obwody-qwen3-0.6b"
                  />
                </label>
                {config.preset === 'custom' && (
                  <label className="ai-field full">
                    <span>API Key (opcjonalnie)</span>
                    <input
                      type="password"
                      value={config.apiKey}
                      onChange={(e) => setConfig((c) => ({ ...c, apiKey: e.target.value }))}
                      placeholder="sk-..."
                    />
                  </label>
                )}
              </>
            )}
          </div>

          <div className="ai-settings-row">
            <label className="ai-checkbox-row">
              <input
                type="checkbox"
                checked={config.enableThinking}
                onChange={(e) => setConfig((c) => ({ ...c, enableThinking: e.target.checked }))}
              />
              <span>Streamuj proces myślowy (&lt;think&gt;)</span>
            </label>

            {isBrowserMode ? (
              <button
                type="button"
                className="ai-widget-btn primary"
                onClick={handlePreloadBrowserModel}
                disabled={browserState.status === 'loading'}
              >
                <RefreshCw size={12} className={browserState.status === 'loading' ? 'ai-spin' : ''} />
                <span>
                  {browserState.status === 'ready'
                    ? 'Załadowany ✓'
                    : browserState.status === 'loading'
                      ? 'Ładowanie…'
                      : 'Załaduj model'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                className="ai-widget-btn primary"
                onClick={() => checkHealth(config)}
                disabled={checkingHealth}
              >
                <RefreshCw size={12} className={checkingHealth ? 'ai-spin' : ''} />
                <span>Testuj połączenie</span>
              </button>
            )}
          </div>

          {!isBrowserMode && health && (
            <div className={`ai-health-banner ${health.ok ? 'ok' : 'err'}`}>
              {health.ok ? (
                <>
                  <CheckCircle2 size={13} />
                  <span>
                    Połączono!{' '}
                    {health.models.length > 0 && (
                      <>
                        Dostępne modele:{' '}
                        {health.models.slice(0, 4).map((m) => (
                          <button
                            key={m}
                            type="button"
                            className="ai-model-pick-chip"
                            onClick={() => setConfig((c) => ({ ...c, model: m }))}
                          >
                            {m}
                          </button>
                        ))}
                      </>
                    )}
                  </span>
                </>
              ) : (
                <>
                  <AlertCircle size={13} />
                  <span>Brak połączenia ({health.error}). Uruchom lokalny model:</span>
                  <button type="button" className="ai-copy-cmd" onClick={copyLaunchCmd}>
                    <code>./scripts/obwody-ai</code>
                    {copiedCmd ? <Check size={11} /> : <Copy size={11} />}
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* Live Browser Model Download / Init Bar */}
      {isBrowserMode && browserState.status === 'loading' && (
        <div className="ai-browser-progress-bar">
          <div className="ai-browser-progress-head">
            <span className="ai-browser-progress-text">
              {browserState.progress?.message ||
                (browserState.progress?.file
                  ? `Pobieranie ${browserState.progress.file.split('/').pop()}…`
                  : 'Ładowanie modelu Qwen3-0.6B w przeglądarce…')}
            </span>
            {browserState.progress?.progress !== undefined && (
              <span className="mono">{Math.round(browserState.progress.progress)}%</span>
            )}
          </div>
          <div className="ai-progress-track">
            <div
              className="ai-progress-fill"
              style={{
                width: `${Math.max(4, Math.min(100, browserState.progress?.progress ?? 18))}%`,
              }}
            />
          </div>
        </div>
      )}

      {/* Message Stream */}
      <div className="ai-chat-scroll" ref={scrollRef}>
        <div className="ai-chat-column">
          {messages.length === 0 ? (
            <div className="ai-empty-state">
              <div className="ai-empty-badge">
                <Bot size={18} />
              </div>
              <h3>Lokalny asystent Teorii Obwodów</h3>
              <p>
                Zaprojektowany pod ultra-lekki lokalny model (<strong>Qwen3-0.6B</strong>) z pełnym zapleczem
                narzędzi: symulator MNA DC/AC, Laplace, MNW/MPO, kalkulator symboliczny i offline baza wiedzy (
                <strong>{knowledgeStats.totalChunks}</strong> wpisów).
              </p>

              <div className="ai-starter-grid">
                {STARTER_PROMPTS.map((s) => (
                  <button
                    key={s.label}
                    type="button"
                    className="ai-starter-card"
                    onClick={() => handleSend(s.prompt)}
                  >
                    <span className="ai-starter-title">{s.label}</span>
                    <span className="ai-starter-sub">{s.prompt}</span>
                  </button>
                ))}
              </div>

              {/* Browser preload card OR offline helper */}
              {isBrowserMode && browserState.status !== 'ready' ? (
                <div className="ai-offline-helper">
                  <div className="ai-offline-helper-head">
                    <Sparkles size={13} />
                    <span>
                      Model <strong>Qwen3-0.6B</strong> działa 100% w przeglądarce (WebGPU/WASM, ~400 MB cache offline).
                    </span>
                  </div>
                  <div className="ai-offline-demo-btns">
                    <button
                      type="button"
                      className="ai-widget-btn primary"
                      onClick={handlePreloadBrowserModel}
                      disabled={browserState.status === 'loading'}
                    >
                      {browserState.status === 'loading' ? 'Pobieranie modelu…' : 'Załaduj Qwen3-0.6B teraz'}
                    </button>
                    <button
                      type="button"
                      className="ai-widget-btn"
                      onClick={() =>
                        runInstantEngineAction('Rozwiąż obwód RC metodą Laplace’a', 'simulate_transient', {
                          elements: [
                            { id: 'E1', type: 'V', nodes: ['in', '0'], time: '12*u(t)' },
                            { id: 'R1', type: 'R', nodes: ['in', 'out'], value: '1k' },
                            { id: 'C1', type: 'C', nodes: ['out', '0'], value: '100u' },
                          ],
                          signals: ['U:C1', 'I:R1'],
                        })
                      }
                    >
                      Demo wykresu Laplace’a
                    </button>
                    <button
                      type="button"
                      className="ai-widget-btn"
                      onClick={() =>
                        runInstantEngineAction('Przeszukaj bazę wiedzy: twierdzenie Thévenina', 'search_knowledge', {
                          query: 'twierdzenie Thevenina dopasowanie mocy',
                        })
                      }
                    >
                      Test „fake web search”
                    </button>
                  </div>
                </div>
              ) : !isBrowserMode && health && !health.ok ? (
                <div className="ai-offline-helper">
                  <div className="ai-offline-helper-head">
                    <Wrench size={13} />
                    <span>Serwer LLM nie działa — uruchom w terminalu lub przełącz na tryb Przeglądarka:</span>
                  </div>
                  <div className="ai-offline-cmd-row">
                    <code>./scripts/obwody-ai</code>
                    <button type="button" className="ai-copy-btn" onClick={copyLaunchCmd}>
                      {copiedCmd ? <Check size={12} /> : <Copy size={12} />}
                      <span>{copiedCmd ? 'Skopiowano' : 'Kopiuj'}</span>
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          ) : (
            messages.map((msg) => (
              <div key={msg.id} className={`ai-msg ai-msg-${msg.role}`}>
                {msg.role === 'user' ? (
                  <div className="ai-user-bubble">{msg.content}</div>
                ) : (
                  <div className="ai-assistant-turn">
                    <ThinkingAccordion
                      thinking={msg.thinking ?? ''}
                      thinkingMs={msg.thinkingMs}
                      isThinkingNow={msg.isThinkingNow}
                    />

                    {msg.tools && msg.tools.length > 0 && <ToolCallsTimeline tools={msg.tools} />}

                    {msg.widgets && msg.widgets.length > 0 && (
                      <ChatWidgets
                        widgets={msg.widgets}
                        onLoadObwToCanvas={onLoadObwToCanvas}
                        onOpenObwInEditor={onOpenObwInEditor}
                        onOpenDocs={onOpenDocs}
                      />
                    )}

                    {msg.content && <MarkdownRenderer text={msg.content} />}

                    {msg.isStreaming && !msg.content && !msg.isThinkingNow && (
                      <div className="ai-typing-dots">
                        <span />
                        <span />
                        <span />
                      </div>
                    )}

                    {msg.error && (
                      <div className="ai-error-card">
                        <AlertCircle size={14} />
                        <div>
                          <strong>Nie udało się połączyć z modelem</strong>
                          <p>{msg.error}</p>
                          <p className="ai-error-hint">
                            Upewnij się, że działa <code>./scripts/obwody-ai</code> (albo ustaw inny endpoint w
                            Ustawieniach <Settings2 size={11} style={{ display: 'inline' }} />).
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      {/* Composer */}
      <div className="ai-composer-outer">
        <div className="ai-composer-box">
          <textarea
            ref={textareaRef}
            className="ai-composer-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            placeholder="Zapytaj o obwód, poproś o symulację, wykres Laplace’a albo teorię…"
            rows={1}
            disabled={isBusy}
          />
          <div className="ai-composer-footer">
            <div className="ai-composer-meta">
              <span className="ai-context-chip" title="Asystent ma dostęp do bieżącego obwodu na canvasie">
                Canvas: {compCount > 0 ? `${compCount} elem.` : 'pusty'}
              </span>
              <span className="ai-context-chip">12 narzędzi</span>
              <button
                type="button"
                className={`ai-think-toggle-chip ${config.enableThinking ? 'on' : ''}`}
                onClick={() => setConfig((c) => ({ ...c, enableThinking: !c.enableThinking }))}
                title="Włącz lub wyłącz streamowane myślenie Qwen3 (<think>)"
              >
                <Brain size={11} />
                <span>Myślenie {config.enableThinking ? 'ON' : 'OFF'}</span>
              </button>
            </div>

            {isBusy ? (
              <button
                type="button"
                className="ai-send-btn stop"
                onClick={handleStop}
                title="Zatrzymaj generowanie"
              >
                <Square size={12} fill="currentColor" />
              </button>
            ) : (
              <button
                type="button"
                className="ai-send-btn"
                onClick={() => handleSend()}
                disabled={!input.trim()}
                title="Wyślij (Enter)"
              >
                <ArrowUp size={15} />
              </button>
            )}
          </div>
        </div>
      </div>
    </aside>
  );
};
