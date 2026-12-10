import { AiCallUsage } from './ai-price';
import { AiProvider } from './enums/ai-provider.enum';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

/**
 * No sampling temperature: recent Claude models refuse any value but their default, and OpenAI's
 * reasoning models only take theirs. Every provider's default is fine for proofreading and translating.
 */
export interface ChatCompletionOptions {
  messages: ChatMessage[];
  /** Longest answer wanted, in tokens. */
  maxTokens?: number;
}

export interface ChatCompletionResult {
  content: string;
  /** Who answered, as configured: usage is recorded per provider and model. */
  provider: AiProvider;
  model: string;
  /** Absent when the provider reports none. */
  usage?: AiCallUsage;
}

export interface AIService {
  complete(options: ChatCompletionOptions): Promise<ChatCompletionResult>;
}
