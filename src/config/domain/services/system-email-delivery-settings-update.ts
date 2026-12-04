import { IdGenerator } from '../../../shared/domain/id-generator';
import { DomainValidationError } from '../../../shared/domain/errors';
import { SystemEmailDeliverySettings } from '../entities/system-email-delivery-settings';
import { SystemEmailDeliverySettingsRepository } from '../repositories/system-email-delivery-settings.repository';

export interface UpdateSystemEmailDeliveryProps {
  /** Left out keeps it */
  checkRecipientDomain?: unknown;
}

export interface SystemEmailDeliverySnapshot {
  checkRecipientDomain: boolean;
}

/** Changes how the installation sends email; the request is checked before anything is saved. */
export class UpdateSystemEmailDelivery {
  constructor(
    private readonly idGenerator: IdGenerator,
    private readonly repository: SystemEmailDeliverySettingsRepository,
  ) {}

  async execute(props: UpdateSystemEmailDeliveryProps): Promise<{ before: SystemEmailDeliverySnapshot; after: SystemEmailDeliverySnapshot }> {
    if (props.checkRecipientDomain !== undefined && typeof props.checkRecipientDomain !== 'boolean') {
      throw new DomainValidationError('checkRecipientDomain must be true or false');
    }
    const settings = (await this.repository.find()) ?? SystemEmailDeliverySettings.defaults(this.idGenerator.create());
    const before = { checkRecipientDomain: settings.checkRecipientDomain };
    if (props.checkRecipientDomain !== undefined) settings.checkRecipientDomain = props.checkRecipientDomain;
    await this.repository.save(settings);
    return { before, after: { checkRecipientDomain: settings.checkRecipientDomain } };
  }
}
