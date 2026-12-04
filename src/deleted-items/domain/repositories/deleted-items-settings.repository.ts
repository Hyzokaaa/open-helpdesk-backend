import { DeletedItemsSettings } from '../entities/deleted-items-settings';

export interface DeletedItemsSettingsRepository {
  find(): Promise<DeletedItemsSettings | null>;
  save(settings: DeletedItemsSettings): Promise<void>;
}
