import { IdGenerator } from '../../../shared/domain/id-generator';
import { DomainValidationError } from '../../../shared/domain/errors';
import { isAppLanguage } from '../../../shared/domain/app-languages';
import { SystemLanguageSettings } from '../entities/system-language-settings';
import { SystemLanguageSettingsRepository } from '../repositories/system-language-settings.repository';

/** Sets the installation's default language, or clears it (null) to leave it to each visitor's browser. */
export class UpdateSystemLanguage {
  constructor(
    private readonly idGenerator: IdGenerator,
    private readonly repository: SystemLanguageSettingsRepository,
  ) {}

  async execute(language: string | null): Promise<{ before: string | null; after: string | null }> {
    if (language !== null && !isAppLanguage(language)) {
      throw new DomainValidationError(`Unsupported language: ${language}`);
    }
    const settings = (await this.repository.find()) ?? new SystemLanguageSettings({ id: this.idGenerator.create(), defaultLanguage: null });
    const before = settings.defaultLanguage;
    settings.defaultLanguage = language;
    await this.repository.save(settings);
    return { before, after: language };
  }
}
