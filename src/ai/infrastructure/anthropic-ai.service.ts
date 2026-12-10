import Anthropic from '@anthropic-ai/sdk';
import { AIService, ChatCompletionOptions, ChatCompletionResult } from '../domain/ai.service';
import { AiModelOption, AiProviderAccess, AiProviderConfig } from '../domain/ai-config';
import { AiFailureKind, AiProviderError } from '../domain/errors';

/**
 * Room for the model's own thinking: recent Claude models think by themselves when it helps, and
 * those tokens count against the limit before the answer does.
 */
const THINKING_ROOM = 4096;

/** Claude, through Anthropic's own SDK. No sampling parameters: recent models refuse them. */
export class AnthropicAIService implements AIService {
  private readonly client: Anthropic;

  constructor(private readonly config: AiProviderConfig) {
    this.client = new Anthropic({ apiKey: config.apiKey ?? '', maxRetries: 1, timeout: 60_000 });
  }

  async complete(options: ChatCompletionOptions): Promise<ChatCompletionResult> {
    const system = options.messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n');
    const messages = options.messages
      .filter((m) => m.role !== 'system')
      .map((m) => ({ role: m.role as 'user' | 'assistant', content: m.content }));

    let response: Anthropic.Message;
    try {
      response = await this.client.messages.create({
        model: this.config.model,
        max_tokens: (options.maxTokens ?? 1024) + THINKING_ROOM,
        ...(system ? { system } : {}),
        messages,
      });
    } catch (error) {
      throw toProviderError(error);
    }

    if (response.stop_reason === 'refusal') throw new AiProviderError('The model declined to answer this text', 'refused');
    const content = response.content
      .map((block) => (block.type === 'text' ? block.text : ''))
      .join('')
      .trim();
    return {
      content,
      provider: this.config.provider,
      model: response.model ?? this.config.model,
      usage: response.usage ? {
        // Claude counts cached input apart from input_tokens
        inputTokens: response.usage.input_tokens ?? 0,
        outputTokens: response.usage.output_tokens ?? 0,
        cacheReadTokens: response.usage.cache_read_input_tokens ?? 0,
        cacheWriteTokens: response.usage.cache_creation_input_tokens ?? 0,
        reportedCostUsd: null,
      } : undefined,
    };
  }
}

/** Claude's models, as the key can use them. The SDK walks the pages. */
export async function listAnthropicModels(access: AiProviderAccess, max = 1000): Promise<AiModelOption[]> {
  const client = new Anthropic({ apiKey: access.apiKey ?? '', maxRetries: 1, timeout: 20_000 });
  const models: AiModelOption[] = [];
  try {
    for await (const model of client.models.list()) {
      models.push({ id: model.id, name: model.display_name || null });
      if (models.length >= max) break;
    }
  } catch (error) {
    throw toProviderError(error);
  }
  return models;
}

function toProviderError(error: unknown): AiProviderError {
  if (error instanceof Anthropic.APIConnectionError) return new AiProviderError(`Could not reach Anthropic: ${error.message}`, 'unreachable');
  if (error instanceof Anthropic.APIError) {
    const message = (error.message ?? '').replace(/\s+/g, ' ').trim().slice(0, 300);
    let kind: AiFailureKind = 'provider-error';
    if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) kind = 'invalid-key';
    else if (error instanceof Anthropic.NotFoundError) kind = 'model-not-found';
    else if (error instanceof Anthropic.RateLimitError) kind = 'rate-limited';
    else if (/credit balance|billing/i.test(message)) kind = 'quota';
    return new AiProviderError(`Anthropic error (${error.status ?? 'no status'}): ${message}`, kind, error.status);
  }
  return new AiProviderError(error instanceof Error ? error.message : String(error), 'provider-error');
}
