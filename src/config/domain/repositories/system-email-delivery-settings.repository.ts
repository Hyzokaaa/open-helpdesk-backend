import { SystemEmailDeliverySettings } from '../entities/system-email-delivery-settings';

export interface SystemEmailDeliverySettingsRepository {
  find(): Promise<SystemEmailDeliverySettings | null>;
  save(settings: SystemEmailDeliverySettings): Promise<void>;
}
