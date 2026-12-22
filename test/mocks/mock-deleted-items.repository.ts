import { PaginatedResult } from '../../src/shared/domain/paginated-result';
import { DeletedItem } from '../../src/deleted-items/domain/entities/deleted-item';
import { DeletedItemKind } from '../../src/deleted-items/domain/enums/deleted-item-kind.enum';
import { DeletedItemFilters, DeletedItemsRepository } from '../../src/deleted-items/domain/repositories/deleted-items.repository';
import { DeletedItemsSettings } from '../../src/deleted-items/domain/entities/deleted-items-settings';
import { DeletedItemsSettingsRepository } from '../../src/deleted-items/domain/repositories/deleted-items-settings.repository';

/** Deleted items in memory, with the files each holds and who deleted it. */
export class MockDeletedItemsRepository implements DeletedItemsRepository {
  items: DeletedItem[] = [];
  restored: DeletedItem[] = [];
  purged: DeletedItem[] = [];
  files = new Map<string, string[]>();
  deleters = new Map<string, string>();
  /** Ids whose erase fails (a key the database refuses) */
  failingPurges = new Set<string>();
  /** Ids an admin restores between being picked and being erased */
  restoredMeanwhile = new Set<string>();

  add(props: Partial<DeletedItem> & { kind: DeletedItemKind; id: string; deletedAt: Date }, files: string[] = []): DeletedItem {
    const item = new DeletedItem({
      workspaceId: 'ws-1', workspaceName: 'Acme', workspaceSlug: 'acme', name: props.id, reference: null, ...props,
    });
    this.items.push(item);
    if (files.length) this.files.set(item.id, files);
    return item;
  }

  private find(kind: DeletedItemKind, id: string) {
    return this.items.find((i) => i.kind === kind && i.id === id) ?? null;
  }

  async findPage(kind: DeletedItemKind, filters: DeletedItemFilters, page: number, limit: number): Promise<PaginatedResult<DeletedItem>> {
    const all = this.items
      .filter((i) => i.kind === kind && (!filters.workspaceId || i.workspaceId === filters.workspaceId))
      .filter((i) => !filters.search || `${i.name} ${i.reference ?? ''}`.toLowerCase().includes(filters.search.toLowerCase()))
      .sort((a, b) => b.deletedAt.getTime() - a.deletedAt.getTime());
    return { items: all.slice((page - 1) * limit, page * limit), total: all.length, page, limit };
  }

  async findById(kind: DeletedItemKind, id: string) {
    return this.find(kind, id);
  }

  /** Names of live items, by kind and workspace */
  live: { kind: DeletedItemKind; workspaceId: string; name: string }[] = [];

  async restore(kind: DeletedItemKind, id: string, name?: string) {
    const item = this.find(kind, id);
    if (!item) return;
    this.items = this.items.filter((i) => i !== item);
    this.restored.push(name === undefined ? item : new DeletedItem({ ...item, name }));
  }

  async liveNames(kind: DeletedItemKind, workspaceId: string) {
    return this.live.filter((l) => l.kind === kind && l.workspaceId === workspaceId).map((l) => l.name);
  }

  async findDeletedBefore(kind: DeletedItemKind, before: Date, limit: number) {
    return this.items.filter((i) => i.kind === kind && i.deletedAt < before).slice(0, limit).map((i) => i.id);
  }

  async fileKeysOf(_kind: DeletedItemKind, id: string) {
    return this.files.get(id) ?? [];
  }

  async purge(kind: DeletedItemKind, id: string, deletedBefore: Date) {
    if (this.failingPurges.has(id)) throw new Error('violates foreign key constraint');
    if (this.restoredMeanwhile.has(id)) await this.restore(kind, id);
    const item = this.find(kind, id);
    if (!item || item.deletedAt >= deletedBefore) return false;
    this.items = this.items.filter((i) => i !== item);
    this.purged.push(item);
    return true;
  }

  async deletedBy(_kind: DeletedItemKind, ids: string[]) {
    return new Map([...this.deleters].filter(([id]) => ids.includes(id)));
  }
}

export class MockDeletedItemsSettingsRepository implements DeletedItemsSettingsRepository {
  constructor(public settings: DeletedItemsSettings | null = null) {}

  async find() {
    return this.settings;
  }

  async save(settings: DeletedItemsSettings) {
    this.settings = settings;
  }
}
