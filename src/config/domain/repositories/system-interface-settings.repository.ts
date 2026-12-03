import { SystemInterfaceSettings } from '../entities/system-interface-settings';

export interface SystemInterfaceSettingsRepository {
  find(): Promise<SystemInterfaceSettings | null>;
  save(settings: SystemInterfaceSettings): Promise<void>;
}
