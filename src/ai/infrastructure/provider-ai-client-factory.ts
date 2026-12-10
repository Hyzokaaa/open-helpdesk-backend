import { Injectable } from '@nestjs/common';
import { AIService } from '../domain/ai.service';
import { AiClientFactory, AiProviderConfig } from '../domain/ai-config';
import { AI_PROVIDER_PROFILES } from '../domain/ai-provider-catalogue';
import { AnthropicAIService } from './anthropic-ai.service';
import { OpenAICompatibleAIService } from './openai-compatible-ai.service';
import { aiHttpPost } from './ai-http';

/** Picks the client for a provider: Anthropic's SDK for Claude, the OpenAI format for the rest. */
@Injectable()
export class ProviderAiClientFactory implements AiClientFactory {
  create(config: AiProviderConfig): AIService {
    return AI_PROVIDER_PROFILES[config.provider].adapter === 'anthropic'
      ? new AnthropicAIService(config)
      : new OpenAICompatibleAIService(config, aiHttpPost());
  }
}
