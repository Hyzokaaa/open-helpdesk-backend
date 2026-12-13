import { SystemUpdateState } from '../entities/system-update-state';

export interface SystemUpdateStateRepository {
  find(): Promise<SystemUpdateState | null>;
  save(state: SystemUpdateState): Promise<void>;
}
