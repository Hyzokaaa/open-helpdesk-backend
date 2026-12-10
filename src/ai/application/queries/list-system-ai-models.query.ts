import { Query } from '../../../shared/domain/query';
import { AI_PROVIDER_PROFILES } from '../../domain/ai-provider-catalogue';
import { SystemAiSettingsRepository } from '../../domain/repositories/system-ai-settings.repository';
import { aiKeyForRequest } from '../../domain/services/ai-key-owner';
import { AiModelListResult, ListAiModels } from '../../domain/services/ai-models-list';
import { AiProviderInput, checkAiProviderInput } from '../../domain/services/system-ai-settings-save';

interface Props {
  input: AiProviderInput;
}

/**
 * The models of the provider on screen, saved or not. Like the connection test, the saved key only
 * goes to the provider and address it was saved for. Nothing changes, so nothing is audited.
 */
export class ListSystemAiModelsQuery implements Query<Props, AiModelListResult> {
  constructor(
    private readonly repository: SystemAiSettingsRepository,
    private readonly listModels: ListAiModels,
  ) {}

  async execute(props: Props): Promise<AiModelListResult> {
    const next = checkAiProviderInput(props.input);
    const apiKey = aiKeyForRequest(next, await this.repository.find());
    if (!apiKey && !AI_PROVIDER_PROFILES[next.provider].keyOptional) {
      return { success: false, error: 'Type the API key to see the models', errorCode: 'ai-key-required' };
    }
    return this.listModels.execute({ provider: next.provider, baseUrl: next.address, apiKey });
  }
}
