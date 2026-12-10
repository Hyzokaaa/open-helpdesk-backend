import { AIService } from './ai.service';
import { AiProvider } from './enums/ai-provider.enum';

/** Everything needed to call a provider. Built from the installation's settings today; a workspace's own later. */
export interface AiProviderConfig {
  provider: AiProvider;
  /** The address called, already resolved for the provider (null for Anthropic, whose SDK knows it). */
  baseUrl: string | null;
  model: string;
  apiKey: string | null;
}

/** Turns a provider configuration into a client that can be asked for completions. */
export interface AiClientFactory {
  create(config: AiProviderConfig): AIService;
}

/** Where a call for AI comes from, so the configuration can one day depend on it. */
export interface AiUseContext {
  workspaceId?: string;
}

/** Finds the configuration a call should use, or null when there is none that works. */
export interface AiConfigSource {
  resolve(context: AiUseContext): Promise<AiProviderConfig | null>;
}

/** How to reach a provider, without a model: enough to ask which models it has. */
export type AiProviderAccess = Omit<AiProviderConfig, 'model'>;

/** A model a provider offers, as it names it. */
export interface AiModelOption {
  id: string;
  /** A friendlier name, when the provider gives one. */
  name: string | null;
}

/** Asks a provider for the models it offers. Free: no tokens are spent. */
export interface AiModelSource {
  list(access: AiProviderAccess): Promise<AiModelOption[]>;
}
