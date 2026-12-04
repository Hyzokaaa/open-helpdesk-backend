import { Injectable } from '@nestjs/common';
import { RecipientCheck } from '../domain/email.service';
import { FindUndeliverableRecipients } from '../domain/services/recipient-undeliverable-find';
import { TypeOrmSystemEmailDeliverySettingsRepository } from '../../config/infrastructure/typeorm/repositories/typeorm-system-email-delivery-settings.repository';
import { NodeMailDomainLookup } from './dns/node-mail-domain-lookup';

/** The installation's check of recipients: on unless a system administrator turned it off. */
@Injectable()
export class InstallationRecipientCheck implements RecipientCheck {
  constructor(
    private readonly settings: TypeOrmSystemEmailDeliverySettingsRepository,
    private readonly lookup: NodeMailDomainLookup,
  ) {}

  async undeliverable(addresses: string[]): Promise<string[]> {
    const settings = await this.settings.find();
    if (settings && !settings.checkRecipientDomain) return [];
    return new FindUndeliverableRecipients(this.lookup).execute(addresses);
  }
}
