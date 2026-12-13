import { AnnounceUpdate, UPDATES_PATH } from '../../../src/config/domain/services/update-announce';
import { NoticeRunningVersion } from '../../../src/config/domain/services/version-running-notice';
import { isUpdateNoticeToken, updateNoticeToken } from '../../../src/config/domain/services/update-notice-token';
import { SendNoticeProps } from '../../../src/notification/domain/services/notice-send';
import { noticeText } from '../../../src/notification/domain/notice-kind';
import { UPDATE_FAILED_NOTICE } from '../../../src/notification/domain/core-notice-kinds';
import { FakeIdGenerator } from '../../mocks/fake-id-generator';
import { MockSystemUpdateStateRepository } from '../../mocks/mock-system-update-state.repository';
import { MockAuditLogRepository } from '../../mocks/mock-audit-log.repository';
import { CreateAuditLogEntry } from '../../../src/audit-log/domain/services/audit-log-create';

describe('Telling the system admins about the updates of their installation', () => {
  let repository: MockSystemUpdateStateRepository;
  let sent: SendNoticeProps[];
  let audit: MockAuditLogRepository;
  const auditLog = () => new CreateAuditLogEntry(new FakeIdGenerator('a'), audit);
  const logged = () => audit.entries.map((e) => [e.action, e.level, e.category, e.source, e.userId, e.workspaceId, e.entityType, e.entityId, e.metadata]);
  const notices = { send: async (props: SendNoticeProps) => { sent.push(props); return { inApp: ['root'], email: [], matrix: [] }; } };
  const announce = (props: Parameters<AnnounceUpdate['execute']>[0], now?: Date) => new AnnounceUpdate(repository, new FakeIdGenerator('s'), notices, auditLog()).execute(props, now);
  const start = (version: string, now?: Date) => new NoticeRunningVersion(repository, new FakeIdGenerator('s'), notices, auditLog()).execute(version, now);

  beforeEach(() => {
    repository = new MockSystemUpdateStateRepository();
    sent = [];
    audit = new MockAuditLogRepository();
  });

  describe('when the backend starts', () => {
    it('records the version on the first start ever, telling nobody: a new installation was not updated', async () => {
      expect(await start('1.44.0')).toBeNull();
      expect(repository.state?.runningVersion).toBe('1.44.0');
      expect(sent).toEqual([]);
    });

    it('says nothing on a restart of the same version, and tells once on a new one', async () => {
      await start('1.44.0');
      await start('1.44.0');
      await start('1.45.0');
      await start('1.45.0');
      expect(sent).toEqual([{ kind: 'update-finished', workspace: null, data: { from: '1.44.0', to: '1.45.0' }, path: UPDATES_PATH }]);
    });

    it('stays quiet while a script announced the update: the script tells once it is all in', async () => {
      await start('1.44.0');
      const now = new Date('2026-12-11T10:00:00Z');
      await announce({ event: 'started', from: '1.44.0', to: '1.45.0' }, now);
      sent = [];
      await start('1.45.0', new Date('2026-12-11T10:03:00Z'));
      expect(sent).toEqual([]);
      expect(repository.state?.runningVersion).toBe('1.45.0');
    });

    it('tells again once an announcement is hours old: the script that made it is gone', async () => {
      await start('1.44.0');
      await announce({ event: 'started', from: '1.44.0', to: '1.45.0' }, new Date('2026-12-11T10:00:00Z'));
      sent = [];
      await start('1.45.0', new Date('2026-12-11T13:00:00Z'));
      expect(sent.map((s) => s.kind)).toEqual(['update-finished']);
      expect(repository.state?.announcedVersion).toBeNull();
    });
  });

  describe('when a script announces it', () => {
    it('tells that it starts and that it finished, remembering the update in between', async () => {
      await announce({ event: 'started', from: '1.44.0', to: '1.45.0' });
      expect(repository.state?.announcedVersion).toBe('1.45.0');
      await announce({ event: 'finished', from: '1.44.0', to: '1.45.0' });
      expect(repository.state?.announcedVersion).toBeNull();
      expect(sent).toEqual([
        { kind: 'update-started', workspace: null, data: { from: '1.44.0', to: '1.45.0' }, path: UPDATES_PATH },
        { kind: 'update-finished', workspace: null, data: { from: '1.44.0', to: '1.45.0' }, path: UPDATES_PATH },
      ]);
    });

    it('tells why it failed and which version still runs, in each language', async () => {
      await announce({ event: 'failed', from: '1.44.0', to: '1.45.0', failure: 'start' });
      const { data } = sent[0];
      expect(sent[0].kind).toBe('update-failed');
      expect(noticeText(UPDATE_FAILED_NOTICE.headline, 'en', data)).toBe('The update to v1.45.0 failed: it did not start, so v1.44.0 is back');
      expect(noticeText(UPDATE_FAILED_NOTICE.headline, 'es', data)).toBe('Falló la actualización a v1.45.0: no arrancó, así que ha vuelto la v1.44.0');
    });
  });

  describe('in the system log', () => {
    it('keeps every change of version the backend starts on, even when nobody is told', async () => {
      await start('1.44.0');
      await announce({ event: 'started', from: '1.44.0', to: '1.45.0' }, new Date('2026-12-11T10:00:00Z'));
      await start('1.45.0', new Date('2026-12-11T10:03:00Z'));
      await start('1.45.0');
      // By hand, with no script: told and kept
      await start('1.46.0', new Date('2026-12-12T10:00:00Z'));
      expect(logged().map((l) => [l[0], (l[8] as Record<string, string>).from, (l[8] as Record<string, string>).to])).toEqual([
        ['system-update-started', '1.44.0', '1.45.0'],
        ['system-version-changed', '1.44.0', '1.45.0'],
        ['system-version-changed', '1.45.0', '1.46.0'],
      ]);
    });

    it('keeps what the scripts announce, a failure as an error with its reason, done by the system for no workspace', async () => {
      await announce({ event: 'started', from: '1.44.0', to: '1.45.0' });
      await announce({ event: 'failed', from: '1.44.0', to: '1.45.0', failure: 'build' });
      await announce({ event: 'finished', from: '1.44.0', to: '1.45.0' });
      expect(logged()).toEqual([
        ['system-update-started', 'info', 'system', 'system', null, null, 'system-update', '1.45.0', { from: '1.44.0', to: '1.45.0' }],
        ['system-update-failed', 'error', 'system', 'system', null, null, 'system-update', '1.45.0', { from: '1.44.0', to: '1.45.0', failure: 'build' }],
        ['system-update-finished', 'info', 'system', 'system', null, null, 'system-update', '1.45.0', { from: '1.44.0', to: '1.45.0' }],
      ]);
    });

    it('still tells the admins when the log cannot be written', async () => {
      audit.create = async () => { throw new Error('database down'); };
      await announce({ event: 'started', from: '1.44.0', to: '1.45.0' });
      expect(sent.map((n) => n.kind)).toEqual(['update-started']);
    });
  });

  it('takes only the token derived from the installation\'s secret', () => {
    const token = updateNoticeToken('s3cret');
    expect(isUpdateNoticeToken('s3cret', token)).toBe(true);
    expect(isUpdateNoticeToken('other', token)).toBe(false);
    expect(isUpdateNoticeToken('s3cret', token.slice(1))).toBe(false);
    expect(isUpdateNoticeToken(undefined, token)).toBe(false);
    expect(isUpdateNoticeToken('s3cret', undefined)).toBe(false);
  });
});
