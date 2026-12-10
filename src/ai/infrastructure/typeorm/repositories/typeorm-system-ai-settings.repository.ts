import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SystemAiSettings } from '../../../domain/entities/system-ai-settings';
import { SystemAiSettingsRepository } from '../../../domain/repositories/system-ai-settings.repository';
import { AiProvider } from '../../../domain/enums/ai-provider.enum';
import { SystemAiSettingsModel } from '../models/system-ai-settings.model';
import { EnvSecretCipher } from '../../../../shared/infrastructure/aes-secret-cipher';
import { readStoredSecret, writeStoredSecret } from '../../../../shared/domain/stored-secret';

@Injectable()
export class TypeOrmSystemAiSettingsRepository implements SystemAiSettingsRepository {
  constructor(
    @InjectRepository(SystemAiSettingsModel)
    private readonly repository: Repository<SystemAiSettingsModel>,
    private readonly cipher: EnvSecretCipher,
  ) {}

  async find(): Promise<SystemAiSettings | null> {
    const model = await this.repository.findOne({ where: {} });
    if (!model) return null;
    const apiKey = readStoredSecret(this.cipher, model.apiKey);
    return new SystemAiSettings({
      id: model.id,
      provider: model.provider as AiProvider,
      baseUrl: model.baseUrl,
      model: model.model,
      apiKey: apiKey.value,
      apiKeyUnreadable: apiKey.unreadable,
    });
  }

  async save(settings: SystemAiSettings): Promise<void> {
    await this.repository.save({
      id: settings.getId(),
      provider: settings.provider,
      baseUrl: settings.baseUrl,
      model: settings.model,
      // An unreadable key nobody replaced stays as it was saved, in case the old encryption key comes back
      ...(settings.apiKeyUnreadable && !settings.apiKey ? {} : { apiKey: writeStoredSecret(this.cipher, settings.apiKey) }),
    });
  }

  async delete(): Promise<void> {
    await this.repository.clear();
  }
}
