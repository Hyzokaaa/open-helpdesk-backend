import { NotifyVersionUpdate, UPGRADE_NOTICE_PATH } from '../../../src/config/domain/services/version-notify';
import { SystemNotificationSettings } from '../../../src/config/domain/entities/system-notification-settings';
import { SendNoticeProps } from '../../../src/notification/domain/services/notice-send';

describe('Telling the system admins about a new version', () => {
  let sent: SendNoticeProps[];
  let saved: Array<string | null>;
  let failing: boolean;

  const notify = (overrides: Partial<SystemNotificationSettings> = {}) => {
    const settings = Object.assign(SystemNotificationSettings.defaults('s'), overrides);
    const notices = {
      send: async (props: SendNoticeProps) => {
        sent.push(props);
        if (failing) throw new Error('database down');
        return { inApp: ['root'], email: ['root'], matrix: [] };
      },
    };
    return new NotifyVersionUpdate(settings, notices, async (s) => { saved.push(s.lastNotifiedVersion); }).execute('1.41.0');
  };

  beforeEach(() => {
    sent = [];
    saved = [];
    failing = false;
  });

  it("sends the installation's notice, on the ways the installation leaves on", async () => {
    const result = await notify({ upgradeEmail: false, upgradeMatrix: true });
    expect(sent).toEqual([{
      kind: 'upgrade-available',
      workspace: null,
      data: { version: '1.41.0' },
      path: UPGRADE_NOTICE_PATH,
      channels: { email: false, inApp: true, matrix: true },
    }]);
    expect(result).toEqual({ version: '1.41.0', sent: { inApp: ['root'], email: ['root'], matrix: [] } });
  });

  it('tells each version once, marking it before telling so a failure is not repeated every hour', async () => {
    failing = true;
    await expect(notify()).rejects.toThrow('database down');
    expect(saved).toEqual(['1.41.0']);

    expect(await notify({ lastNotifiedVersion: '1.41.0' })).toBeNull();
    expect(sent).toHaveLength(1);
  });

  it('does nothing while the notice is off', async () => {
    expect(await notify({ upgradeEnabled: false })).toBeNull();
    expect(sent).toEqual([]);
    expect(saved).toEqual([]);
  });
});
