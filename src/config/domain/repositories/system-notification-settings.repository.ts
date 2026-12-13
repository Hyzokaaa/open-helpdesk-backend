import { SystemNotificationSettings } from '../entities/system-notification-settings';

export interface SystemNotificationSettingsRepository {
  find(): Promise<SystemNotificationSettings | null>;
  save(settings: SystemNotificationSettings): Promise<void>;
}
