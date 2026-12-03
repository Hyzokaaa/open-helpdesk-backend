import { isAppLanguage } from '../../shared/domain/app-languages';
import { SystemLanguageSettingsRepository } from './repositories/system-language-settings.repository';

/**
 * The language a new account starts in: the one given (the page it was made on, or its workspace's)
 * when the app is written in it; else the installation's default; else English.
 */
export async function newUserLanguage(given: string | null | undefined, settings?: SystemLanguageSettingsRepository): Promise<string> {
  if (isAppLanguage(given)) return given;
  const installation = (await settings?.find())?.defaultLanguage;
  return isAppLanguage(installation) ? installation : 'en';
}
