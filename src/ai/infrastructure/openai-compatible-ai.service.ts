import { AIService, ChatCompletionOptions, ChatCompletionResult } from '../domain/ai.service';
import { AiModelOption, AiProviderAccess, AiProviderConfig } from '../domain/ai-config';
import { AI_PROVIDER_PROFILES } from '../domain/ai-provider-catalogue';
import { AiProviderError } from '../domain/errors';
import { AiCallUsage, usdFromReported } from '../domain/ai-price';
import { AiProvider } from '../domain/enums/ai-provider.enum';
import { PrivateNetworkUrlError } from '../../shared/infrastructure/private-network';
import { AiHttpGet, AiHttpPost } from './ai-http';
import { failureKindForStatus, providerMessage } from './ai-failure';

/**
 * Any provider that speaks the OpenAI chat completions format: OpenAI, Gemini, Groq, Mistral,
 * OpenRouter, Ollama and other compatible servers.
 */
export class OpenAICompatibleAIService implements AIService {
  constructor(
    private readonly config: AiProviderConfig,
    private readonly post: AiHttpPost,
  ) {}

  async complete(options: ChatCompletionOptions): Promise<ChatCompletionResult> {
    const profile = AI_PROVIDER_PROFILES[this.config.provider];
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (this.config.apiKey) headers.Authorization = `Bearer ${this.config.apiKey}`;
    const body = JSON.stringify({
      model: this.config.model,
      messages: options.messages,
      [profile.tokenLimitParam]: options.maxTokens ?? 1024,
    });

    let response;
    try {
      response = await this.post(`${this.config.baseUrl}/chat/completions`, headers, body);
    } catch (error) {
      if (error instanceof PrivateNetworkUrlError) throw new AiProviderError(error.message, 'private-network');
      throw new AiProviderError(`Could not reach ${this.config.baseUrl}: ${error instanceof Error ? error.message : String(error)}`, 'unreachable');
    }

    if (response.status < 200 || response.status >= 300) {
      const message = providerMessage(response.body);
      throw new AiProviderError(`AI provider error (${response.status}): ${message}`, failureKindForStatus(response.status, message), response.status);
    }

    let data;
    try {
      data = JSON.parse(response.body);
    } catch {
      throw new AiProviderError('The AI provider did not answer in the expected format', 'provider-error', response.status);
    }
    const choice = data.choices?.[0];
    return {
      content: choice?.message?.content ?? '',
      provider: this.config.provider,
      model: data.model ?? this.config.model,
      usage: data.usage ? compatibleUsage(data.usage, this.config.provider) : undefined,
    };
  }
}

/**
 * A chat completions usage block in our terms. prompt_tokens includes the cached ones, which are
 * priced apart. Only OpenRouter's own cost is trusted: it is what it charges for the call.
 */
export function compatibleUsage(usage: Record<string, any>, provider: AiProvider): AiCallUsage {
  const count = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0);
  const prompt = count(usage.prompt_tokens);
  const cacheRead = Math.min(count(usage.prompt_tokens_details?.cached_tokens), prompt);
  const cacheWrite = Math.min(count(usage.prompt_tokens_details?.cache_write_tokens), prompt - cacheRead);
  return {
    inputTokens: prompt - cacheRead - cacheWrite,
    outputTokens: count(usage.completion_tokens),
    cacheReadTokens: cacheRead,
    cacheWriteTokens: cacheWrite,
    reportedCostUsd: provider === AiProvider.OPENROUTER ? usdFromReported(usage.cost) : null,
  };
}

/**
 * The models of a server in the OpenAI format, from its /models list. Gemini names them
 * "models/…" there but takes them without the prefix, so it is dropped.
 */
export async function listCompatibleModels(access: AiProviderAccess, get: AiHttpGet): Promise<AiModelOption[]> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (access.apiKey) headers.Authorization = `Bearer ${access.apiKey}`;

  let response;
  try {
    response = await get(`${access.baseUrl}/models`, headers);
  } catch (error) {
    if (error instanceof PrivateNetworkUrlError) throw new AiProviderError(error.message, 'private-network');
    throw new AiProviderError(`Could not reach ${access.baseUrl}: ${error instanceof Error ? error.message : String(error)}`, 'unreachable');
  }
  if (response.status < 200 || response.status >= 300) {
    const message = providerMessage(response.body);
    throw new AiProviderError(`AI provider error (${response.status}): ${message}`, failureKindForStatus(response.status, message), response.status);
  }

  let data;
  try {
    data = JSON.parse(response.body);
  } catch {
    throw new AiProviderError('The AI provider did not list its models in the expected format', 'provider-error', response.status);
  }
  const items: unknown[] = Array.isArray(data?.data) ? data.data : Array.isArray(data) ? data : [];
  return items.flatMap((item) => {
    const raw = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
    if (typeof raw.id !== 'string') return [];
    const name = typeof raw.name === 'string' ? raw.name : typeof raw.display_name === 'string' ? raw.display_name : null;
    return [{ id: raw.id.replace(/^models\//, ''), name }];
  });
}
