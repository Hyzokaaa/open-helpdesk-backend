import { AiProvider } from '../enums/ai-provider.enum';
import { effectiveBaseUrl } from '../ai-provider-catalogue';
import { SystemAiSettings } from '../entities/system-ai-settings';

export interface AiKeyOwner {
  provider: AiProvider;
  /** The address the key is sent to (null for Anthropic, whose address is fixed). */
  address: string | null;
}

/**
 * Whether a saved key may be used for these settings: only with the same provider and address it
 * was saved for, or anyone allowed to edit the settings could point it at a server of their own.
 */
export function sameAiKeyOwner(next: AiKeyOwner, saved: AiKeyOwner | null): boolean {
  if (!saved || next.provider !== saved.provider) return false;
  return (next.address ?? '').toLowerCase() === (saved.address ?? '').toLowerCase();
}

export function validAiBaseUrl(address: string): boolean {
  try {
    const url = new URL(address);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * The key a request with the settings on screen may use: the one typed, or else the saved one, but
 * only for the provider and address it was saved for. Null when there is none.
 */
export function aiKeyForRequest(next: AiKeyOwner & { typedKey: string }, saved: SystemAiSettings | null): string | null {
  if (next.typedKey) return next.typedKey;
  const savedOwner = saved && { provider: saved.provider, address: effectiveBaseUrl(saved.provider, saved.baseUrl) };
  return sameAiKeyOwner(next, savedOwner) ? saved!.apiKey || null : null;
}
