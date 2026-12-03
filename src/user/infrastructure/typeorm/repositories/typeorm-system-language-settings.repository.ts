import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SystemLanguageSettings } from '../../../domain/entities/system-language-settings';
import { SystemLanguageSettingsRepository } from '../../../domain/repositories/system-language-settings.repository';
import { SystemLanguageSettingsModel } from '../models/system-language-settings.model';

@Injectable()
export class TypeOrmSystemLanguageSettingsRepository implements SystemLanguageSettingsRepository {
  constructor(
    @InjectRepository(SystemLanguageSettingsModel)
    private readonly repository: Repository<SystemLanguageSettingsModel>,
  ) {}

  async find(): Promise<SystemLanguageSettings | null> {
    const model = await this.repository.findOne({ where: {} });
    if (!model) return null;
    return new SystemLanguageSettings({ id: model.id, defaultLanguage: model.defaultLanguage });
  }

  async save(settings: SystemLanguageSettings): Promise<void> {
    await this.repository.save({ id: settings.id, defaultLanguage: settings.defaultLanguage });
  }
}
