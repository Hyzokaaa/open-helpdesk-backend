import { AI_PROVIDER_PROFILES } from '../../domain/ai-provider-catalogue';
import { AiProvider } from '../../domain/enums/ai-provider.enum';
import { SystemAiSettingsRepository } from '../../domain/repositories/system-ai-settings.repository';

export interface SystemAiSettingsView {
  settings: {
    provider: AiProvider;
    baseUrl: string | null;
    model: string;
    hasKey: boolean;
    /** Saved encrypted, but the encryption key changed: it has to be typed again. */
    keyUnreadable: boolean;
  } | null;
  /** What the form offers, so the screen never keeps its own copy of the providers. */
  providers: { id: AiProvider; defaultBaseUrl: string | null; baseUrlEditable: boolean; keyOptional: boolean }[];
}

/** The installation's AI settings for Administration. The key itself never leaves the server. */
export class GetSystemAiSettingsQuery {
  constructor(private readonly repository: SystemAiSettingsRepository) {}

  async execute(): Promise<SystemAiSettingsView> {
    const settings = await this.repository.find();
    return {
      settings: settings ? {
        provider: settings.provider,
        baseUrl: settings.baseUrl,
        model: settings.model,
        hasKey: !!settings.apiKey || settings.apiKeyUnreadable,
        keyUnreadable: settings.apiKeyUnreadable,
      } : null,
      providers: (Object.keys(AI_PROVIDER_PROFILES) as AiProvider[]).map((id) => ({
        id,
        defaultBaseUrl: AI_PROVIDER_PROFILES[id].defaultBaseUrl,
        baseUrlEditable: AI_PROVIDER_PROFILES[id].baseUrlEditable,
        keyOptional: AI_PROVIDER_PROFILES[id].keyOptional,
      })),
    };
  }
}
