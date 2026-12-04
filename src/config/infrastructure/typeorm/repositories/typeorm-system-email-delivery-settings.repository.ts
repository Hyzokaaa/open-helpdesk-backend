import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SystemEmailDeliverySettings } from '../../../domain/entities/system-email-delivery-settings';
import { SystemEmailDeliverySettingsRepository } from '../../../domain/repositories/system-email-delivery-settings.repository';
import { SystemEmailDeliverySettingsModel } from '../models/system-email-delivery-settings.model';

@Injectable()
export class TypeOrmSystemEmailDeliverySettingsRepository implements SystemEmailDeliverySettingsRepository {
  constructor(
    @InjectRepository(SystemEmailDeliverySettingsModel)
    private readonly repository: Repository<SystemEmailDeliverySettingsModel>,
  ) {}

  async find(): Promise<SystemEmailDeliverySettings | null> {
    const model = await this.repository.findOne({ where: {} });
    if (!model) return null;
    return new SystemEmailDeliverySettings({ id: model.id, checkRecipientDomain: model.checkRecipientDomain });
  }

  async save(settings: SystemEmailDeliverySettings): Promise<void> {
    await this.repository.save({ id: settings.id, checkRecipientDomain: settings.checkRecipientDomain });
  }
}
