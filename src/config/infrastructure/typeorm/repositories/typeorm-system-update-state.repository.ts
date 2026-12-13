import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SystemUpdateState } from '../../../domain/entities/system-update-state';
import { SystemUpdateStateRepository } from '../../../domain/repositories/system-update-state.repository';
import { SystemUpdateStateModel } from '../models/system-update-state.model';

@Injectable()
export class TypeOrmSystemUpdateStateRepository implements SystemUpdateStateRepository {
  constructor(
    @InjectRepository(SystemUpdateStateModel)
    private readonly repository: Repository<SystemUpdateStateModel>,
  ) {}

  async find(): Promise<SystemUpdateState | null> {
    const model = await this.repository.findOne({ where: {} });
    if (!model) return null;
    return new SystemUpdateState({ id: model.id, runningVersion: model.runningVersion, announcedVersion: model.announcedVersion, announcedAt: model.announcedAt });
  }

  async save(state: SystemUpdateState): Promise<void> {
    await this.repository.save({ id: state.id, runningVersion: state.runningVersion, announcedVersion: state.announcedVersion, announcedAt: state.announcedAt });
  }
}
