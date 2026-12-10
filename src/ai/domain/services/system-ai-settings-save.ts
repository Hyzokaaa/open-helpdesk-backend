import { IdGenerator } from '../../../shared/domain/id-generator';
import { DomainValidationError } from '../../../shared/domain/errors';
import { KEEP_STORED_PASSWORD } from '../../../shared/domain/stored-password';
import { AI_PROVIDER_PROFILES, effectiveBaseUrl } from '../ai-provider-catalogue';
import { AiProvider, isAiProvider } from '../enums/ai-provider.enum';
import { SystemAiSettings } from '../entities/system-ai-settings';
import { SystemAiSettingsRepository } from '../repositories/system-ai-settings.repository';
import { sameAiKeyOwner, validAiBaseUrl } from './ai-key-owner';

export interface AiSettingsInput {
  provider: string;
  baseUrl?: string | null;
  model: string;
  /** A new key, or empty / KEEP_STORED_PASSWORD to keep the saved one. */
  apiKey?: string | null;
}

/** What the form sends to reach a provider: no model yet. */
export type AiProviderInput = Omit<AiSettingsInput, 'model'>;

export interface CheckedAiProvider {
  provider: AiProvider;
  /** As kept: only for providers whose address can be changed. */
  baseUrl: string | null;
  /** The address called. */
  address: string | null;
  typedKey: string;
}

export interface CheckedAiSettings extends CheckedAiProvider {
  model: string;
}

/** Validates what the form sent, without the key rules. */
export function checkAiSettingsInput(input: AiSettingsInput): CheckedAiSettings {
  if (!isAiProvider(input.provider)) throw new DomainValidationError('Unknown AI provider', 'ai-unknown-provider');
  const model = input.model?.trim();
  if (!model) throw new DomainValidationError('Choose a model', 'ai-model-required');
  return { ...checkAiProviderInput(input), model };
}

/** Validates the provider, its address and the typed key: what reaching a provider needs. */
export function checkAiProviderInput(input: AiProviderInput): CheckedAiProvider {
  if (!isAiProvider(input.provider)) throw new DomainValidationError('Unknown AI provider', 'ai-unknown-provider');
  const provider = input.provider;
  const profile = AI_PROVIDER_PROFILES[provider];
  const baseUrl = profile.baseUrlEditable ? input.baseUrl?.trim().replace(/\/+$/, '') || null : null;
  const address = effectiveBaseUrl(provider, baseUrl);
  if (profile.adapter === 'openai-compatible' && !address) throw new DomainValidationError('Type the address of the server', 'ai-base-url-required');
  if (address && !validAiBaseUrl(address)) throw new DomainValidationError('The address must start with http:// or https://', 'ai-base-url-invalid');
  const typedKey = input.apiKey && input.apiKey !== KEEP_STORED_PASSWORD ? input.apiKey.trim() : '';
  return { provider, baseUrl, address, typedKey };
}

export interface SaveSystemAiSettingsResult {
  settings: SystemAiSettings;
  /** What changed, for the audit log: never the key itself. */
  changes: Record<string, unknown>;
}

/** Saves the installation's AI provider. A saved key only stays while the provider and its address stay. */
export class SaveSystemAiSettings {
  constructor(
    private readonly idGenerator: IdGenerator,
    private readonly repository: SystemAiSettingsRepository,
  ) {}

  async execute(input: AiSettingsInput): Promise<SaveSystemAiSettingsResult> {
    const next = checkAiSettingsInput(input);
    const existing = await this.repository.find();
    const sameOwner = sameAiKeyOwner(
      { provider: next.provider, address: next.address },
      existing && { provider: existing.provider, address: effectiveBaseUrl(existing.provider, existing.baseUrl) },
    );
    const savedKeyStays = sameOwner && !next.typedKey;
    const apiKey = next.typedKey || (savedKeyStays ? existing!.apiKey : null) || null;
    const apiKeyUnreadable = savedKeyStays && existing!.apiKeyUnreadable;
    if (!apiKey && !apiKeyUnreadable && !AI_PROVIDER_PROFILES[next.provider].keyOptional) {
      throw new DomainValidationError(
        existing?.apiKey && !sameOwner ? 'Type the API key: the saved one is only used with the same provider and address' : 'Type the API key',
        'ai-key-required',
      );
    }

    const settings = new SystemAiSettings({
      id: existing?.getId() ?? this.idGenerator.create(),
      provider: next.provider,
      baseUrl: next.baseUrl,
      model: next.model,
      apiKey,
      apiKeyUnreadable,
    });
    await this.repository.save(settings);

    const changes: Record<string, unknown> = { keyChanged: !!next.typedKey };
    if (existing?.provider !== next.provider) changes.provider = { from: existing?.provider ?? null, to: next.provider };
    if (existing?.model !== next.model) changes.model = { from: existing?.model ?? null, to: next.model };
    if ((existing?.baseUrl ?? null) !== next.baseUrl) changes.baseUrl = { from: existing?.baseUrl ?? null, to: next.baseUrl };
    return { settings, changes };
  }
}
