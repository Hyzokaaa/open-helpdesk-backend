import { SystemUpdateState } from '../../src/config/domain/entities/system-update-state';
import { SystemUpdateStateRepository } from '../../src/config/domain/repositories/system-update-state.repository';

export class MockSystemUpdateStateRepository implements SystemUpdateStateRepository {
  state: SystemUpdateState | null = null;

  async find(): Promise<SystemUpdateState | null> {
    return this.state ? new SystemUpdateState({ ...this.state }) : null;
  }

  async save(state: SystemUpdateState): Promise<void> {
    this.state = new SystemUpdateState({ ...state });
  }
}
