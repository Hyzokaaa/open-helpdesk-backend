import { NoticeSender, SentNotice } from '../../../notification/domain/services/notice-send';
import { UPGRADE_AVAILABLE_NOTICE } from '../../../notification/domain/core-notice-kinds';
import { SystemNotificationSettings } from '../entities/system-notification-settings';

/** The page the notice opens: the installation's updates, with what is new. */
export const UPGRADE_NOTICE_PATH = '/dashboard/admin/updates';

interface NotifyResult {
  version: string;
  sent: SentNotice;
}

/**
 * Tells the installation's admins about a newer version, once per version, on the ways the
 * installation leaves on; each admin's own choices do the rest. The version is marked as told
 * before telling: a notice that fails halfway is never sent again every hour.
 */
export class NotifyVersionUpdate {
  constructor(
    private readonly settings: SystemNotificationSettings,
    private readonly notices: NoticeSender,
    private readonly saveSettings: (settings: SystemNotificationSettings) => Promise<void>,
  ) {}

  async execute(latestVersion: string): Promise<NotifyResult | null> {
    if (!this.settings.upgradeEnabled) return null;
    if (this.settings.lastNotifiedVersion === latestVersion) return null;

    this.settings.lastNotifiedVersion = latestVersion;
    await this.saveSettings(this.settings);

    const sent = await this.notices.send({
      kind: UPGRADE_AVAILABLE_NOTICE.key,
      workspace: null,
      data: { version: latestVersion },
      path: UPGRADE_NOTICE_PATH,
      channels: {
        email: this.settings.upgradeEmail,
        inApp: this.settings.upgradeInApp,
        matrix: this.settings.upgradeMatrix,
      },
    });
    return { version: latestVersion, sent };
  }
}
