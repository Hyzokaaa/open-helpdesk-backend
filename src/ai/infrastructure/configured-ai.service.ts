import { Inject, Injectable, Logger } from '@nestjs/common';
import { AIService, ChatCompletionOptions, ChatCompletionResult } from '../domain/ai.service';
import { AiProviderError, AiUnavailableError } from '../domain/errors';
import { ResolveAiConfig } from '../domain/services/ai-config-resolve';
import { TypeOrmSystemAiSettingsRepository } from './typeorm/repositories/typeorm-system-ai-settings.repository';
import { ProviderAiClientFactory } from './provider-ai-client-factory';

/**
 * The AI the features use: reads the provider set in Administration on every call, so a change
 * there applies at once without restarting.
 */
@Injectable()
export class ConfiguredAIService implements AIService {
  private readonly logger = new Logger('AI');

  constructor(
    @Inject() private readonly repository: TypeOrmSystemAiSettingsRepository,
    @Inject() private readonly factory: ProviderAiClientFactory,
  ) {}

  async complete(options: ChatCompletionOptions): Promise<ChatCompletionResult> {
    const config = await new ResolveAiConfig(this.repository).resolve({});
    if (!config) throw new AiUnavailableError('AI is not configured on this installation', 'ai-not-configured');
    try {
      return await this.factory.create(config).complete(options);
    } catch (error) {
      if (!(error instanceof AiProviderError)) throw error;
      this.logger.warn(`${config.provider} (${config.model}) failed: ${error.message}`);
      throw new AiUnavailableError(error.message, `ai-${error.kind}`);
    }
  }
}
