import { SystemSafetySettings } from '../entities/system-safety-settings';

export interface SystemSafetySettingsRepository {
  find(): Promise<SystemSafetySettings | null>;
  save(settings: SystemSafetySettings): Promise<void>;
}
