import { PaginatedResult } from '../../../shared/domain/paginated-result';
import { DeletedItem } from '../entities/deleted-item';
import { DeletedItemKind } from '../enums/deleted-item-kind.enum';

export interface DeletedItemFilters {
  workspaceId?: string;
  /** Text the name or reference contains, in any case */
  search?: string;
}

/**
 * The deleted items of every kind, read and handled alike. Items of a deleted workspace are not
 * listed nor found: they go and come back with it.
 */
export interface DeletedItemsRepository {
  findPage(kind: DeletedItemKind, filters: DeletedItemFilters, page: number, limit: number): Promise<PaginatedResult<DeletedItem>>;
  findById(kind: DeletedItemKind, id: string): Promise<DeletedItem | null>;
  /** Brings it back; with a name, under that one (its own is in use by another now) */
  restore(kind: DeletedItemKind, id: string, name?: string): Promise<void>;
  /** The names of the live items of this kind in a workspace */
  liveNames(kind: DeletedItemKind, workspaceId: string): Promise<string[]>;
  /** Ids of the items deleted before this moment, any workspace, at most `limit` */
  findDeletedBefore(kind: DeletedItemKind, before: Date, limit: number): Promise<string[]>;
  /** The storage keys of an item's files (a ticket's attachments, an organization's logo) */
  fileKeysOf(kind: DeletedItemKind, id: string): Promise<string[]>;
  /**
   * Erases an item deleted before that moment for good; what hangs from it goes with the database
   * cascade, and live records that point at it stop pointing at it. False when there was nothing to
   * erase (restored meanwhile, or already purged): its files must then be left alone.
   */
  purge(kind: DeletedItemKind, id: string, deletedBefore: Date): Promise<boolean>;
  /** Who deleted each item, as the audit log says (null when it no longer does) */
  deletedBy(kind: DeletedItemKind, ids: string[]): Promise<Map<string, string>>;
}
