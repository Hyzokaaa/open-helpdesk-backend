import { SystemAiSettings } from '../../src/ai/domain/entities/system-ai-settings';
import { SystemAiSettingsRepository } from '../../src/ai/domain/repositories/system-ai-settings.repository';

export class MockSystemAiSettingsRepository implements SystemAiSettingsRepository {
  settings: SystemAiSettings | null = null;

  async find(): Promise<SystemAiSettings | null> {
    return this.settings;
  }

  async save(settings: SystemAiSettings): Promise<void> {
    this.settings = settings;
  }

  async delete(): Promise<void> {
    this.settings = null;
  }
}
