import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SystemSafetySettings } from '../../../domain/entities/system-safety-settings';
import { MailWhileSuspended } from '../../../domain/enums/mail-while-suspended.enum';
import { SystemSafetySettingsRepository } from '../../../domain/repositories/system-safety-settings.repository';
import { SystemSafetySettingsModel } from '../models/system-safety-settings.model';

const MODES = Object.values(MailWhileSuspended) as string[];

@Injectable()
export class TypeOrmSystemSafetySettingsRepository implements SystemSafetySettingsRepository {
  constructor(
    @InjectRepository(SystemSafetySettingsModel)
    private readonly repository: Repository<SystemSafetySettingsModel>,
  ) {}

  async find(): Promise<SystemSafetySettings | null> {
    const model = await this.repository.findOne({ where: {} });
    if (!model) return null;
    return new SystemSafetySettings({
      id: model.id,
      // A value this version does not know reads as the default
      mailWhileSuspended: MODES.includes(model.mailWhileSuspended) ? (model.mailWhileSuspended as MailWhileSuspended) : MailWhileSuspended.QUIET,
      abuseAlerts: {
        enabled: model.abuseAlertsEnabled,
        ticketsPerHour: model.abuseTicketsPerHour,
        customerEmailsPerHour: model.abuseCustomerEmailsPerHour,
        newWorkspaceTicketsPerHour: model.abuseNewWorkspaceTicketsPerHour,
        newWorkspaceCustomerEmailsPerHour: model.abuseNewWorkspaceCustomerEmailsPerHour,
      },
    });
  }

  async save(settings: SystemSafetySettings): Promise<void> {
    const a = settings.abuseAlerts;
    await this.repository.save({
      id: settings.id,
      mailWhileSuspended: settings.mailWhileSuspended,
      abuseAlertsEnabled: a.enabled,
      abuseTicketsPerHour: a.ticketsPerHour,
      abuseCustomerEmailsPerHour: a.customerEmailsPerHour,
      abuseNewWorkspaceTicketsPerHour: a.newWorkspaceTicketsPerHour,
      abuseNewWorkspaceCustomerEmailsPerHour: a.newWorkspaceCustomerEmailsPerHour,
    });
  }
}
