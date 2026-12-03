/** The languages the app, its emails and its notices are written in; British English reads English where it has no text of its own */
export const APP_LANGUAGES = ['en', 'en-GB', 'es'] as const;

export type AppLanguage = (typeof APP_LANGUAGES)[number];

export function isAppLanguage(lang: string | null | undefined): lang is AppLanguage {
  return !!lang && (APP_LANGUAGES as readonly string[]).includes(lang);
}
