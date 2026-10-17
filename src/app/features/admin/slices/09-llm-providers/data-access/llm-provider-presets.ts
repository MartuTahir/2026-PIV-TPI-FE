/**
 * Presets for the openai-compatible protocol: they fill the name and base URL in the second step
 * of "Agregar proveedor". The backend does not expose them; they are a front-end convenience.
 */
export interface OpenAiCompatiblePreset {
  readonly key: string;
  readonly name: string;
  readonly baseUrl: string;
  readonly keyPlaceholder: string;
}

/** Same list as the approved mockup. `custom` leaves name and URL empty. */
export const OPENAI_COMPATIBLE_PRESETS: readonly OpenAiCompatiblePreset[] = [
  { key: 'groq', name: 'Groq', baseUrl: 'https://api.groq.com/openai/v1', keyPlaceholder: 'gsk_…' },
  { key: 'openai', name: 'OpenAI', baseUrl: 'https://api.openai.com/v1', keyPlaceholder: 'sk-…' },
  {
    key: 'openrouter',
    name: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    keyPlaceholder: 'sk-or-…',
  },
  {
    key: 'deepseek',
    name: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    keyPlaceholder: 'sk-…',
  },
  { key: 'mistral', name: 'Mistral', baseUrl: 'https://api.mistral.ai/v1', keyPlaceholder: '' },
  { key: 'custom', name: '', baseUrl: '', keyPlaceholder: '' },
];

/** Protocol key whose form offers the presets. */
export const OPENAI_COMPATIBLE = 'openai-compatible';

/**
 * Where the fixed-URL protocols call. The backend does not expose it; it is shown so the admin
 * knows the destination, as in the mockup. `null` means the model runs inside llm-service.
 */
export const FIXED_DESTINATIONS: Readonly<Record<string, string | null>> = {
  anthropic: 'https://api.anthropic.com/v1',
  gemini: 'https://generativelanguage.googleapis.com/v1beta',
  'onnx-local': null,
};

/**
 * @param url an absolute URL
 * @returns its host, or the text as is when it is not a URL
 */
export function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}
