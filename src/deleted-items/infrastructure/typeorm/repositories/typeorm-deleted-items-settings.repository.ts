import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DeletedItemsSettings } from '../../../domain/entities/deleted-items-settings';
import { DeletedItemsSettingsRepository } from '../../../domain/repositories/deleted-items-settings.repository';
import { DeletedItemsSettingsModel } from '../models/deleted-items-settings.model';

@Injectable()
export class TypeOrmDeletedItemsSettingsRepository implements DeletedItemsSettingsRepository {
  constructor(
    @InjectRepository(DeletedItemsSettingsModel)
    private readonly repository: Repository<DeletedItemsSettingsModel>,
  ) {}

  async find(): Promise<DeletedItemsSettings | null> {
    const [model] = await this.repository.find({ take: 1 });
    return model ? new DeletedItemsSettings({ id: model.id, retentionDays: model.retentionDays }) : null;
  }

  async save(settings: DeletedItemsSettings): Promise<void> {
    await this.repository.save({ id: settings.getId(), retentionDays: settings.retentionDays });
  }
}
