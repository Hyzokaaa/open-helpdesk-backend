import { SystemLanguageSettings } from '../entities/system-language-settings';

export interface SystemLanguageSettingsRepository {
  find(): Promise<SystemLanguageSettings | null>;
  save(settings: SystemLanguageSettings): Promise<void>;
}
