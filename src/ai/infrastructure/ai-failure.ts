import { AiFailureKind } from '../domain/errors';

/** The kind of failure behind an HTTP status, with the provider's own words when it gave any. */
export function failureKindForStatus(status: number, message: string): AiFailureKind {
  if (status === 401 || status === 403) return 'invalid-key';
  if (status === 404) return 'model-not-found';
  if (status === 402) return 'quota';
  if (status === 429) return /quota|credit|billing|insufficient|balance/i.test(message) ? 'quota' : 'rate-limited';
  return 'provider-error';
}

/** The provider's error message, short enough to show and log. */
export function providerMessage(body: string): string {
  let text = body;
  try {
    const parsed = JSON.parse(body);
    const error = Array.isArray(parsed) ? parsed[0]?.error : parsed?.error;
    text = (typeof error === 'string' ? error : error?.message) ?? parsed?.message ?? body;
  } catch {
    // Not JSON: keep the text as it came
  }
  return String(text).replace(/\s+/g, ' ').trim().slice(0, 300);
}
