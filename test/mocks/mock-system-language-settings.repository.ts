import { SystemLanguageSettings } from '../../src/user/domain/entities/system-language-settings';
import { SystemLanguageSettingsRepository } from '../../src/user/domain/repositories/system-language-settings.repository';

export class MockSystemLanguageSettingsRepository implements SystemLanguageSettingsRepository {
  private settings: SystemLanguageSettings | null = null;

  constructor(defaultLanguage?: string | null) {
    if (defaultLanguage !== undefined) this.settings = new SystemLanguageSettings({ id: 'lang-1', defaultLanguage });
  }

  async find(): Promise<SystemLanguageSettings | null> {
    return this.settings;
  }

  async save(settings: SystemLanguageSettings): Promise<void> {
    this.settings = settings;
  }
}
