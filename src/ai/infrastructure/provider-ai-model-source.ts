import { Injectable } from '@nestjs/common';
import { AiModelOption, AiModelSource, AiProviderAccess } from '../domain/ai-config';
import { AI_PROVIDER_PROFILES } from '../domain/ai-provider-catalogue';
import { listAnthropicModels } from './anthropic-ai.service';
import { listCompatibleModels } from './openai-compatible-ai.service';
import { aiHttpGet } from './ai-http';

/** Asks each provider for its models the way it answers: Anthropic's SDK, or the OpenAI /models list. */
@Injectable()
export class ProviderAiModelSource implements AiModelSource {
  list(access: AiProviderAccess): Promise<AiModelOption[]> {
    return AI_PROVIDER_PROFILES[access.provider].adapter === 'anthropic'
      ? listAnthropicModels(access)
      : listCompatibleModels(access, aiHttpGet());
  }
}
