import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SystemEmailSettings } from '../../../domain/entities/system-email-settings';
import { SystemEmailSettingsRepository } from '../../../domain/repositories/system-email-settings.repository';
import { SystemEmailSettingsModel } from '../models/system-email-settings.model';
import { EnvSecretCipher } from '../../../../shared/infrastructure/aes-secret-cipher';
import { readStoredSecret, writeStoredSecret } from '../../../../shared/domain/stored-secret';

@Injectable()
export class TypeOrmSystemEmailSettingsRepository implements SystemEmailSettingsRepository {
  constructor(
    @InjectRepository(SystemEmailSettingsModel)
    private readonly repository: Repository<SystemEmailSettingsModel>,
    private readonly cipher: EnvSecretCipher,
  ) {}

  async find(): Promise<SystemEmailSettings | null> {
    const model = await this.repository.findOne({ where: {} });
    if (!model) return null;
    const smtpPass = readStoredSecret(this.cipher, model.smtpPass);
    return new SystemEmailSettings({
      id: model.id,
      smtpHost: model.smtpHost,
      smtpPort: model.smtpPort,
      smtpUser: model.smtpUser,
      smtpPass: smtpPass.value ?? '',
      smtpPassUnreadable: smtpPass.unreadable,
      smtpFrom: model.smtpFrom,
      encryption: model.encryption,
    });
  }

  async save(settings: SystemEmailSettings): Promise<void> {
    await this.repository.save({
      id: settings.getId(),
      smtpHost: settings.smtpHost,
      smtpPort: settings.smtpPort,
      smtpUser: settings.smtpUser,
      // An unreadable password nobody replaced stays as it was saved, in case the old key comes back
      ...(settings.smtpPassUnreadable && !settings.smtpPass ? {} : { smtpPass: writeStoredSecret(this.cipher, settings.smtpPass) as string }),
      smtpFrom: settings.smtpFrom,
      encryption: settings.encryption,
    });
  }

  async delete(): Promise<void> {
    await this.repository.clear();
  }
}
