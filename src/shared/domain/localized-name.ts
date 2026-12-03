/**
 * A name somebody wrote in one language, with what it is called in others when it has them: the
 * built-in statuses and categories come with one for each language the app is written in; one an
 * admin creates or renames has none, and reads the same in every language.
 */

/** What a name is called in other languages, by language code ("en", "es"…). */
export type NameTranslations = Record<string, string>;

export interface LocalizedName {
  name: string;
  translations: NameTranslations;
}

/** The base of a language code: "en" for "en-GB". */
function baseOf(lang: string): string {
  return lang.split('-')[0].toLowerCase();
}

/**
 * The name in a language: its translation there, else the one of its base language (British
 * English reads the English one), else the name as written.
 */
export function nameIn(localized: LocalizedName, lang: string | null | undefined): string {
  if (lang) {
    const exact = localized.translations[lang];
    if (exact) return exact;
    const base = localized.translations[baseOf(lang)];
    if (base) return base;
  }
  return localized.name;
}

/**
 * A built-in name (a status, a category) for a workspace in `lang`: written in it when it has a
 * name there (or in its base language), else in English, with every language's name as translations.
 */
export function builtInName(translations: NameTranslations, lang: string | null | undefined): LocalizedName & { nameLanguage: string } {
  const base = lang ? baseOf(lang) : null;
  const nameLanguage = lang && translations[lang] ? lang : base && translations[base] ? base : 'en';
  return { name: translations[nameLanguage], nameLanguage, translations: { ...translations } };
}

/**
 * Translations as they may be stored: only text values under short codes, trimmed, the empty ones
 * left out. Anything else (an old row, a hand-edited file) is dropped instead of trusted.
 */
export function cleanTranslations(raw: unknown, maxLength: number): NameTranslations {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const clean: NameTranslations = {};
  for (const [lang, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!/^[a-z]{2,3}(-[A-Za-z]{2,4})?$/.test(lang) || typeof value !== 'string') continue;
    const text = value.trim().slice(0, maxLength);
    if (text) clean[lang] = text;
  }
  return clean;
}
