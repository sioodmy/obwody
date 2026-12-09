import type { StepDiagram } from '../engine/solver/types';
import type { WorkspaceDocument } from '../types/canvas';

export type AiBackendPreset = 'browser' | 'llama-server' | 'custom';
export type BrowserDevicePreference = 'auto' | 'webgpu' | 'wasm';

export interface AiBackendConfig {
  preset: AiBackendPreset;
  baseUrl: string;
  apiKey: string;
  model: string;
  browserDevice: BrowserDevicePreference;
  temperature: number;
  maxTokens: number;
  enableThinking: boolean;
}

export const DEFAULT_AI_CONFIG: AiBackendConfig = {
  preset: 'browser',
  baseUrl: 'http://127.0.0.1:8081/v1',
  apiKey: '',
  model: 'onnx-community/Qwen3-0.6B-ONNX',
  browserDevice: 'auto',
  temperature: 0.4,
  maxTokens: 1024,
  enableThinking: true,
};

export const AI_PRESET_CONFIGS: Record<
  AiBackendPreset,
  Pick<AiBackendConfig, 'baseUrl' | 'model'> & { label: string; hint: string }
> = {
  browser: {
    label: 'Przeglądarka (WebGPU/WASM)',
    baseUrl: '',
    model: 'onnx-community/Qwen3-0.6B-ONNX',
    hint: '100% lokalnie w przeglądarce przez Transformers.js (~400 MB, cachowane offline — zero instalacji!).',
  },
  'llama-server': {
    label: 'Lokalny llama-server',
    baseUrl: 'http://127.0.0.1:8081/v1',
    model: 'obwody-qwen3-0.6b',
    hint: 'Opcjonalny serwer lokalny: ./scripts/obwody-ai (GGUF)',
  },
  custom: {
    label: 'Własne API',
    baseUrl: 'https://openrouter.ai/api/v1',
    model: 'qwen/qwen3-30b-a3b',
    hint: 'Dowolny endpoint OpenAI-compatible (OpenRouter, Ollama, LM Studio, vLLM)',
  },
};

export interface CircuitDiagramWidgetData {
  kind: 'circuit_diagram';
  id: string;
  title: string;
  diagram: StepDiagram;
  obwScript?: string;
  caption?: string;
}

export interface SimulationTableWidgetData {
  kind: 'simulation_table';
  id: string;
  title: string;
  mode: string;
  omega?: number;
  nodes: Array<{ name: string; potential: string }>;
  branches: Array<{
    label: string;
    voltage: string;
    current: string;
    impedance?: string;
    power?: string;
  }>;
}

export interface WaveformSeries {
  label: string;
  unit: string;
  color: string;
  formulaLatex?: string;
  points: Array<{ t: number; y: number }>;
}

export interface WaveformChartWidgetData {
  kind: 'waveform_chart';
  id: string;
  title: string;
  xLabel: string;
  series: WaveformSeries[];
}

export interface FormulaCardWidgetData {
  kind: 'formula_card';
  id: string;
  title: string;
  badge?: string;
  equations: string[];
  summary?: string;
}

export interface ObwScriptWidgetData {
  kind: 'obw_script';
  id: string;
  title: string;
  script: string;
  verified: boolean;
  summary?: string;
  mathPreview?: Array<{ expr: string; resultLatex: string }>;
}

export interface KnowledgeSourceItem {
  id: string;
  title: string;
  sourceLabel: string;
  snippet: string;
  docsPageId?: string;
  sectionId?: string;
  sourceUrl?: string;
}

export interface KnowledgeSourcesWidgetData {
  kind: 'knowledge_sources';
  id: string;
  query: string;
  sources: KnowledgeSourceItem[];
}

export type ChatWidget =
  | CircuitDiagramWidgetData
  | SimulationTableWidgetData
  | WaveformChartWidgetData
  | FormulaCardWidgetData
  | ObwScriptWidgetData
  | KnowledgeSourcesWidgetData;

export interface ToolExecutionRecord {
  id: string;
  name: string;
  args: Record<string, unknown>;
  status: 'running' | 'ok' | 'error';
  result?: Record<string, unknown>;
  durationMs?: number;
  summary?: string;
}

export interface ChatTurnSegment {
  kind: 'thinking' | 'tool' | 'text';
  thinking?: string;
  thinkingMs?: number;
  tool?: ToolExecutionRecord;
  text?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  createdAt: number;
  content: string;
  thinking?: string;
  thinkingMs?: number;
  tools?: ToolExecutionRecord[];
  widgets?: ChatWidget[];
  isStreaming?: boolean;
  isThinkingNow?: boolean;
  error?: string;
}

export interface ToolRuntimeContext {
  getWorkspaceDocument: () => WorkspaceDocument;
  onLoadDocument?: (doc: WorkspaceDocument, scriptSource?: string) => void;
}
