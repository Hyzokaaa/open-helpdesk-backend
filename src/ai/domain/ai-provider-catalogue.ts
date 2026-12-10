import { AiProvider } from './enums/ai-provider.enum';

/** How the server talks to a provider: Anthropic's own API, or the OpenAI chat completions format. */
export type AiAdapter = 'anthropic' | 'openai-compatible';

export interface AiProviderProfile {
  adapter: AiAdapter;
  /** Where its API lives. Null when the administrator has to type it. */
  defaultBaseUrl: string | null;
  /** Whether the administrator may point it somewhere else (a proxy, another region, a local server). */
  baseUrlEditable: boolean;
  /** Whether it works without a key (a model served on the installation's own network). */
  keyOptional: boolean;
  /**
   * The name of the output limit in the request. OpenAI replaced `max_tokens` with
   * `max_completion_tokens` and its reasoning models refuse the old one; others only know `max_tokens`.
   */
  tokenLimitParam: 'max_tokens' | 'max_completion_tokens';
}

export const AI_PROVIDER_PROFILES: Record<AiProvider, AiProviderProfile> = {
  [AiProvider.ANTHROPIC]: { adapter: 'anthropic', defaultBaseUrl: null, baseUrlEditable: false, keyOptional: false, tokenLimitParam: 'max_tokens' },
  [AiProvider.OPENAI]: { adapter: 'openai-compatible', defaultBaseUrl: 'https://api.openai.com/v1', baseUrlEditable: false, keyOptional: false, tokenLimitParam: 'max_completion_tokens' },
  [AiProvider.GEMINI]: { adapter: 'openai-compatible', defaultBaseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', baseUrlEditable: false, keyOptional: false, tokenLimitParam: 'max_tokens' },
  [AiProvider.GROQ]: { adapter: 'openai-compatible', defaultBaseUrl: 'https://api.groq.com/openai/v1', baseUrlEditable: false, keyOptional: false, tokenLimitParam: 'max_completion_tokens' },
  [AiProvider.MISTRAL]: { adapter: 'openai-compatible', defaultBaseUrl: 'https://api.mistral.ai/v1', baseUrlEditable: false, keyOptional: false, tokenLimitParam: 'max_tokens' },
  [AiProvider.OPENROUTER]: { adapter: 'openai-compatible', defaultBaseUrl: 'https://openrouter.ai/api/v1', baseUrlEditable: false, keyOptional: false, tokenLimitParam: 'max_completion_tokens' },
  [AiProvider.OLLAMA]: { adapter: 'openai-compatible', defaultBaseUrl: 'http://localhost:11434/v1', baseUrlEditable: true, keyOptional: true, tokenLimitParam: 'max_tokens' },
  [AiProvider.OPENAI_COMPATIBLE]: { adapter: 'openai-compatible', defaultBaseUrl: null, baseUrlEditable: true, keyOptional: true, tokenLimitParam: 'max_tokens' },
};

/** The address actually called: the provider's own, or the one typed where the provider allows it. */
export function effectiveBaseUrl(provider: AiProvider, typed: string | null | undefined): string | null {
  const profile = AI_PROVIDER_PROFILES[provider];
  const cleaned = typed?.trim().replace(/\/+$/, '') || null;
  return profile.baseUrlEditable ? cleaned ?? profile.defaultBaseUrl : profile.defaultBaseUrl;
}
