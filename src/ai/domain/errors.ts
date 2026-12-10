import { DomainError } from '../../shared/domain/errors';

/** Why a provider refused or could not be reached, for the screen to say in the user's language. */
export type AiFailureKind =
  | 'invalid-key'
  | 'model-not-found'
  | 'quota'
  | 'rate-limited'
  | 'unreachable'
  | 'private-network'
  | 'refused'
  | 'provider-error';

/**
 * AI cannot answer now (503): nothing is configured, or the provider failed. The message is for
 * logs and administrators; `code` is stable for the screen.
 */
export class AiUnavailableError extends DomainError {
  constructor(message: string, code: 'ai-not-configured' | `ai-${AiFailureKind}`) {
    super(message, code);
  }
}

/** A provider's refusal or failure, with what kind it is. */
export class AiProviderError extends Error {
  constructor(message: string, readonly kind: AiFailureKind, readonly status?: number) {
    super(message);
    this.name = 'AiProviderError';
  }
}
