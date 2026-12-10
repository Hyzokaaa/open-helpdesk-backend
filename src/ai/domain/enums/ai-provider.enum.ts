/** The AI providers an installation can pick in Administration. */
export enum AiProvider {
  ANTHROPIC = 'anthropic',
  OPENAI = 'openai',
  GEMINI = 'gemini',
  GROQ = 'groq',
  MISTRAL = 'mistral',
  OPENROUTER = 'openrouter',
  OLLAMA = 'ollama',
  /** Any other service that speaks the OpenAI chat completions format, at its own address. */
  OPENAI_COMPATIBLE = 'openai-compatible',
}

export function isAiProvider(value: unknown): value is AiProvider {
  return Object.values(AiProvider).includes(value as AiProvider);
}
