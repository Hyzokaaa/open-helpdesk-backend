import { AiClientFactory, AiProviderConfig } from '../ai-config';
import { AiFailureKind, AiProviderError } from '../errors';

export type AiConnectionTestResult =
  | { success: true; model: string }
  | { success: false; error: string; errorCode: AiFailureKind | 'ai-key-required' };

/**
 * Asks the provider for a one-word answer with the settings on screen. Nothing is saved and no
 * workspace's usage counts it.
 */
export class TestAiConnection {
  constructor(private readonly factory: AiClientFactory) {}

  async execute(config: AiProviderConfig): Promise<AiConnectionTestResult> {
    try {
      const result = await this.factory.create(config).complete({
        messages: [
          { role: 'system', content: 'You are checking a connection. Reply with the single word OK.' },
          { role: 'user', content: 'Connection check' },
        ],
        maxTokens: 16,
      });
      return { success: true, model: result.model };
    } catch (error) {
      if (error instanceof AiProviderError) return { success: false, error: error.message, errorCode: error.kind };
      return { success: false, error: error instanceof Error ? error.message : String(error), errorCode: 'provider-error' };
    }
  }
}
