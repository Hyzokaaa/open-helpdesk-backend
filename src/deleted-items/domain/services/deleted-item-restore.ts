import { ConflictError, EntityNotFoundError } from '../../../shared/domain/errors';
import { OrganizationRepository } from '../../../organization/domain/repositories/organization.repository';
import { DeletedItem } from '../entities/deleted-item';
import { DeletedItemKind } from '../enums/deleted-item-kind.enum';
import { DeletedItemsRepository } from '../repositories/deleted-items.repository';

interface RestoreProps {
  kind: DeletedItemKind;
  id: string;
}

/**
 * Brings a deleted item back where it was, as it was. An organization whose reference was taken
 * meanwhile by another one does not come back: two cannot share it.
 */
export class RestoreDeletedItem {
  constructor(
    private readonly repository: DeletedItemsRepository,
    private readonly organizations: OrganizationRepository,
  ) {}

  async execute(props: RestoreProps): Promise<DeletedItem> {
    const item = await this.repository.findById(props.kind, props.id);
    if (!item) throw new EntityNotFoundError('Deleted item not found');

    if (item.kind === DeletedItemKind.ORGANIZATION && item.reference) {
      const taken = await this.organizations.findByReference(item.workspaceId, item.reference);
      if (taken) throw new ConflictError(`Another organization uses the reference ${item.reference} now: change it to restore this one`, 'reference-taken');
    }

    await this.repository.restore(item.kind, item.id);
    return item;
  }
}
