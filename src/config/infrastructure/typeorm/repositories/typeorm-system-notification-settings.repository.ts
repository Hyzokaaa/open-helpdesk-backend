import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SystemNotificationSettings } from '../../../domain/entities/system-notification-settings';
import { SystemNotificationSettingsModel } from '../models/system-notification-settings.model';
import { SystemNotificationSettingsRepository } from '../../../domain/repositories/system-notification-settings.repository';

@Injectable()
export class TypeOrmSystemNotificationSettingsRepository implements SystemNotificationSettingsRepository {
  constructor(
    @InjectRepository(SystemNotificationSettingsModel)
    private readonly repository: Repository<SystemNotificationSettingsModel>,
  ) {}

  async find(): Promise<SystemNotificationSettings | null> {
    const model = await this.repository.findOne({ where: {} });
    if (!model) return null;
    return new SystemNotificationSettings({
      id: model.id,
      upgradeEnabled: model.upgradeEnabled,
      upgradeEmail: model.upgradeEmail,
      upgradeInApp: model.upgradeInApp,
      upgradeMatrix: model.upgradeMatrix,
      lastNotifiedVersion: model.lastNotifiedVersion,
    });
  }

  async save(settings: SystemNotificationSettings): Promise<void> {
    await this.repository.save({
      id: settings.id,
      upgradeEnabled: settings.upgradeEnabled,
      upgradeEmail: settings.upgradeEmail,
      upgradeInApp: settings.upgradeInApp,
      upgradeMatrix: settings.upgradeMatrix,
      lastNotifiedVersion: settings.lastNotifiedVersion,
    });
  }
}
