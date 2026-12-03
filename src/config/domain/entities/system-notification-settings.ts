interface Props {
  id: string;
  upgradeEnabled: boolean;
  upgradeEmail: boolean;
  upgradeInApp: boolean;
  upgradeMatrix: boolean;
  lastNotifiedVersion: string | null;
}

export class SystemNotificationSettings {
  id: string;
  upgradeEnabled: boolean;
  upgradeEmail: boolean;
  upgradeInApp: boolean;
  /** By the installation's Matrix bot, to the admins who connected their Matrix account. */
  upgradeMatrix: boolean;
  lastNotifiedVersion: string | null;

  constructor(props: Props) {
    this.id = props.id;
    this.upgradeEnabled = props.upgradeEnabled;
    this.upgradeEmail = props.upgradeEmail;
    this.upgradeInApp = props.upgradeInApp;
    this.upgradeMatrix = props.upgradeMatrix;
    this.lastNotifiedVersion = props.lastNotifiedVersion ?? null;
  }

  /** Before an administrator chose anything: every way on. */
  static defaults(id: string): SystemNotificationSettings {
    return new SystemNotificationSettings({ id, upgradeEnabled: true, upgradeEmail: true, upgradeInApp: true, upgradeMatrix: true, lastNotifiedVersion: null });
  }
}
