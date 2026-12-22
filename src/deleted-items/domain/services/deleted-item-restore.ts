import { ConflictError, EntityNotFoundError } from '../../../shared/domain/errors';
import { OrganizationRepository } from '../../../organization/domain/repositories/organization.repository';
import { DeletedItem } from '../entities/deleted-item';
import { DeletedItemKind } from '../enums/deleted-item-kind.enum';
import { DeletedItemsRepository } from '../repositories/deleted-items.repository';
import { freeName } from '../../../shared/domain/unique-name';

interface RestoreProps {
  kind: DeletedItemKind;
  id: string;
}

/** Kinds whose names do not repeat in a workspace (teams, departments). */
const UNIQUE_NAMES = new Set([DeletedItemKind.TEAM, DeletedItemKind.DEPARTMENT]);

export interface RestoredItem {
  /** As it is back, with its new name if it got one */
  item: DeletedItem;
  /** The name it had, when another took it meanwhile and it came back as "Name (2)" */
  renamedFrom: string | null;
}

/**
 * Brings a deleted item back where it was, as it was. An organization whose reference was taken
 * meanwhile by another one does not come back: two cannot share it. A team or department whose
 * name another one took meanwhile comes back with the first free number after it.
 */
export class RestoreDeletedItem {
  constructor(
    private readonly repository: DeletedItemsRepository,
    private readonly organizations: OrganizationRepository,
  ) {}

  async execute(props: RestoreProps): Promise<RestoredItem> {
    const item = await this.repository.findById(props.kind, props.id);
    if (!item) throw new EntityNotFoundError('Deleted item not found');

    if (item.kind === DeletedItemKind.ORGANIZATION && item.reference) {
      const taken = await this.organizations.findByReference(item.workspaceId, item.reference);
      if (taken) throw new ConflictError(`Another organization uses the reference ${item.reference} now: change it to restore this one`, 'reference-taken');
    }

    if (UNIQUE_NAMES.has(item.kind)) {
      const name = freeName(item.name, await this.repository.liveNames(item.kind, item.workspaceId));
      if (name !== item.name) {
        await this.repository.restore(item.kind, item.id, name);
        return { item: new DeletedItem({ ...item, name }), renamedFrom: item.name };
      }
    }

    await this.repository.restore(item.kind, item.id);
    return { item, renamedFrom: null };
  }
}
