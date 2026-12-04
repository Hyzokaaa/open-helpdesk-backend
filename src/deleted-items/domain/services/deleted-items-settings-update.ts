import { IdGenerator } from '../../../shared/domain/id-generator';
import { DomainValidationError } from '../../../shared/domain/errors';
import { DeletedItemsSettings } from '../entities/deleted-items-settings';
import { DeletedItemsSettingsRepository } from '../repositories/deleted-items-settings.repository';

export const MIN_DELETED_RETENTION_DAYS = 1;
export const MAX_DELETED_RETENTION_DAYS = 3650;

/** Sets how many days deleted items are kept; null keeps them until restored. */
export class UpdateDeletedItemsSettings {
  constructor(
    private readonly repository: DeletedItemsSettingsRepository,
    private readonly idGenerator: IdGenerator,
  ) {}

  async execute(props: { retentionDays: unknown }): Promise<{ settings: DeletedItemsSettings; before: number | null; after: number | null }> {
    const days = props.retentionDays;
    if (days !== null && (typeof days !== 'number' || !Number.isInteger(days) || days < MIN_DELETED_RETENTION_DAYS || days > MAX_DELETED_RETENTION_DAYS)) {
      throw new DomainValidationError(`Keep deleted items between ${MIN_DELETED_RETENTION_DAYS} and ${MAX_DELETED_RETENTION_DAYS} days, or always`);
    }
    const settings = (await this.repository.find()) ?? new DeletedItemsSettings({ id: this.idGenerator.create() });
    const before = settings.retentionDays;
    settings.retentionDays = days as number | null;
    await this.repository.save(settings);
    return { settings, before, after: settings.retentionDays };
  }
}
