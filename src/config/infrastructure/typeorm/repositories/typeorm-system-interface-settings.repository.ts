import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SystemInterfaceSettings } from '../../../domain/entities/system-interface-settings';
import { SystemInterfaceSettingsRepository } from '../../../domain/repositories/system-interface-settings.repository';
import { TicketOpenMode } from '../../../domain/enums/ticket-open-mode.enum';
import { SystemInterfaceSettingsModel } from '../models/system-interface-settings.model';

const MODES = Object.values(TicketOpenMode) as string[];

@Injectable()
export class TypeOrmSystemInterfaceSettingsRepository implements SystemInterfaceSettingsRepository {
  constructor(
    @InjectRepository(SystemInterfaceSettingsModel)
    private readonly repository: Repository<SystemInterfaceSettingsModel>,
  ) {}

  async find(): Promise<SystemInterfaceSettings | null> {
    const model = await this.repository.findOne({ where: {} });
    if (!model) return null;
    return new SystemInterfaceSettings({
      id: model.id,
      // A value this version does not know reads as no choice
      ticketOpenMode: model.ticketOpenMode && MODES.includes(model.ticketOpenMode) ? (model.ticketOpenMode as TicketOpenMode) : null,
    });
  }

  async save(settings: SystemInterfaceSettings): Promise<void> {
    await this.repository.save({ id: settings.id, ticketOpenMode: settings.ticketOpenMode });
  }
}
