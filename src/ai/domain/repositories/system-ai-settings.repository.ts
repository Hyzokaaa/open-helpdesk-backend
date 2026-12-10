import { SystemAiSettings } from '../entities/system-ai-settings';

export interface SystemAiSettingsRepository {
  find(): Promise<SystemAiSettings | null>;
  save(settings: SystemAiSettings): Promise<void>;
  delete(): Promise<void>;
}
