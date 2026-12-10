import { AiConfigSource, AiProviderConfig, AiUseContext } from '../ai-config';
import { AI_PROVIDER_PROFILES, effectiveBaseUrl } from '../ai-provider-catalogue';
import { SystemAiSettingsRepository } from '../repositories/system-ai-settings.repository';

/**
 * The configuration an AI call uses: the installation's, set in Administration. Every call goes
 * through here, so a workspace's own provider can later be looked up first without touching callers.
 */
export class ResolveAiConfig implements AiConfigSource {
  constructor(private readonly repository: SystemAiSettingsRepository) {}

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  async resolve(_context: AiUseContext = {}): Promise<AiProviderConfig | null> {
    const settings = await this.repository.find();
    if (!settings || settings.apiKeyUnreadable || !settings.model) return null;
    const profile = AI_PROVIDER_PROFILES[settings.provider];
    if (!profile) return null;
    if (!settings.apiKey && !profile.keyOptional) return null;
    const baseUrl = effectiveBaseUrl(settings.provider, settings.baseUrl);
    if (profile.adapter === 'openai-compatible' && !baseUrl) return null;
    return { provider: settings.provider, baseUrl, model: settings.model, apiKey: settings.apiKey || null };
  }
}
