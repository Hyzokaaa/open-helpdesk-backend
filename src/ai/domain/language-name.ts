import { AI_LANGUAGE_CODE_PATTERN } from './ai-request-limits';

const names = new Intl.DisplayNames(['en'], { type: 'language', fallback: 'none' });

/**
 * The English name of a language code, as the model is told it ("es" → "Spanish"); null for a code
 * that is not a language. The code is what is stored and compared; the name only goes in the prompt.
 */
export function languageName(code: string): string | null {
  if (!AI_LANGUAGE_CODE_PATTERN.test(code)) return null;
  try {
    const name = names.of(code);
    return name && !name.includes('Unknown') ? name : null;
  } catch {
    return null;
  }
}
