import { StorageService } from '../../../shared/domain/storage-service';
import { DELETED_ITEM_KINDS, DeletedItemKind } from '../enums/deleted-item-kind.enum';
import { DeletedItemsRepository } from '../repositories/deleted-items.repository';
import { DeletedItemsSettingsRepository } from '../repositories/deleted-items-settings.repository';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Purged a batch at a time, so a long backlog never holds one big transaction */
const BATCH = 100;

export type PurgedCounts = Record<DeletedItemKind, number>;

export interface PurgeResult {
  counts: PurgedCounts;
  filesDeleted: number;
  retentionDays: number | null;
  /** Items that could not be erased this time, with why: they stay, and are tried again tomorrow */
  failed: { kind: DeletedItemKind; id: string; error: string }[];
}

/**
 * Erases for good the deleted items older than the installation's retention, with their files.
 * Nothing while it keeps them (the default). Idempotent: an item purged meanwhile is not found.
 */
export class PurgeDeletedItems {
  constructor(
    private readonly repository: DeletedItemsRepository,
    private readonly settings: DeletedItemsSettingsRepository,
    private readonly storage: StorageService,
  ) {}

  async execute(now: Date = new Date()): Promise<PurgeResult> {
    const counts = Object.fromEntries(DELETED_ITEM_KINDS.map((k) => [k, 0])) as PurgedCounts;
    const retentionDays = (await this.settings.find())?.retentionDays ?? null;
    const failed: PurgeResult['failed'] = [];
    if (retentionDays === null) return { counts, filesDeleted: 0, retentionDays, failed };

    const before = new Date(now.getTime() - retentionDays * DAY_MS);
    let filesDeleted = 0;
    for (const kind of DELETED_ITEM_KINDS) {
      // Each id is tried once per run: one that fails is not picked again in a loop
      const tried = new Set<string>();
      for (;;) {
        const ids = (await this.repository.findDeletedBefore(kind, before, BATCH + tried.size)).filter((id) => !tried.has(id)).slice(0, BATCH);
        if (ids.length === 0) break;
        for (const id of ids) {
          tried.add(id);
          let keys: string[];
          try {
            // Read before the rows that name the files are gone
            keys = await this.repository.fileKeysOf(kind, id);
            // Restored meanwhile: its files belong to a live item again
            if (!(await this.repository.purge(kind, id, before))) continue;
          } catch (err) {
            // One that cannot go must not keep the rest from going, today or any other day
            failed.push({ kind, id, error: (err as Error).message });
            continue;
          }
          counts[kind]++;
          for (const key of keys) {
            try {
              await this.storage.delete(key);
              filesDeleted++;
            } catch {
              // A file already missing is not a reason to stop: the item is gone either way
            }
          }
        }
        if (ids.length < BATCH) break;
      }
    }
    return { counts, filesDeleted, retentionDays, failed };
  }
}
