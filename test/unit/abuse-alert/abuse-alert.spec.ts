import { DetectAbuse } from '../../../src/abuse-alert/domain/services/abuse-detect';
import { RaiseAbuseAlertsCommand, ABUSE_ALERT_PATH } from '../../../src/abuse-alert/application/commands/raise-abuse-alerts.command';
import { WorkspaceActivity } from '../../../src/abuse-alert/domain/entities/workspace-activity';
import { AbuseSignal } from '../../../src/abuse-alert/domain/enums/abuse-signal.enum';
import { AbuseActivityRepository } from '../../../src/abuse-alert/domain/repositories/abuse-activity.repository';
import { DEFAULT_ABUSE_ALERT_LIMITS, SystemSafetySettings } from '../../../src/config/domain/entities/system-safety-settings';
import { UpdateSystemSafety } from '../../../src/config/domain/services/system-safety-settings-update';
import { SystemSafetySettingsRepository } from '../../../src/config/domain/repositories/system-safety-settings.repository';
import { CreateAuditLogEntry } from '../../../src/audit-log/domain/services/audit-log-create';
import { SendNoticeProps } from '../../../src/notification/domain/services/notice-send';
import { DomainValidationError } from '../../../src/shared/domain/errors';
import { MockAuditLogRepository } from '../../mocks/mock-audit-log.repository';
import { FakeIdGenerator } from '../../mocks/fake-id-generator';

const NOW = new Date('2026-12-03T12:00:00Z');
const DAY = 24 * 60 * 60 * 1000;

const activity = (id: string, ageDays: number, tickets: number, customerEmails: number) => new WorkspaceActivity({
  workspaceId: id, workspaceName: id.toUpperCase(), workspaceSlug: id, workspaceCreatedAt: new Date(NOW.getTime() - ageDays * DAY), tickets, customerEmails,
});

/** Activity given by the test; alerts read back from what the audit log recorded. */
class FakeActivity implements AbuseActivityRepository {
  constructor(public rows: WorkspaceActivity[], private readonly audit: MockAuditLogRepository) {}
  async activitySince() { return this.rows; }
  async lastAlertAt(workspaceId: string, signal: AbuseSignal) {
    const hits = this.audit.entries.filter((e) => e.action === 'abuse-alert-raised' && e.entityId === workspaceId && (e.metadata as any)?.signal === signal);
    return hits.length ? NOW : null;
  }
}

describe('Abuse alerts', () => {
  let audit: MockAuditLogRepository;
  let sent: SendNoticeProps[];
  const command = (repo: AbuseActivityRepository) =>
    new RaiseAbuseAlertsCommand(new DetectAbuse(repo), new CreateAuditLogEntry(new FakeIdGenerator(), audit), {
      send: async (props) => { sent.push(props); return { inApp: [], email: [], matrix: [] }; },
    });

  beforeEach(() => { audit = new MockAuditLogRepository(); sent = []; });

  it('alerts of an old workspace only past the normal limits', async () => {
    const repo = new FakeActivity([activity('old-busy', 400, 61, 100), activity('old-quiet', 400, 60, 100)], audit);
    const findings = await command(repo).execute({ limits: DEFAULT_ABUSE_ALERT_LIMITS, now: NOW });
    expect(findings.map((f) => [f.activity.workspaceId, f.signal, f.count, f.limit])).toEqual([['old-busy', AbuseSignal.TICKETS, 61, 60]]);
  });

  it('applies the lower limits to a workspace younger than a week', async () => {
    const repo = new FakeActivity([activity('young', 2, 31, 51), activity('week-old', 7, 31, 51)], audit);
    const findings = await command(repo).execute({ limits: DEFAULT_ABUSE_ALERT_LIMITS, now: NOW });
    expect(findings.map((f) => [f.activity.workspaceId, f.signal, f.newWorkspace])).toEqual([
      ['young', AbuseSignal.TICKETS, true],
      ['young', AbuseSignal.CUSTOMER_EMAILS, true],
    ]);
  });

  it('records the alert and tells the installation admins, with the figures and where to act', async () => {
    const repo = new FakeActivity([activity('waiietvault', 0, 410, 99)], audit);
    await command(repo).execute({ limits: DEFAULT_ABUSE_ALERT_LIMITS, now: NOW });

    expect(audit.entries.map((e) => (e.metadata as any).signal)).toEqual([AbuseSignal.TICKETS, AbuseSignal.CUSTOMER_EMAILS]);
    // Recorded for the installation only: the workspace's own audit log never shows it
    expect(audit.entries[0]).toMatchObject({ action: 'abuse-alert-raised', workspaceId: null, entityType: 'workspace', entityId: 'waiietvault', level: 'warning', category: 'security' });
    expect(sent).toHaveLength(2);
    expect(sent[0]).toMatchObject({ kind: 'abuse-alert', workspace: null, path: ABUSE_ALERT_PATH, data: { workspace: 'WAIIETVAULT', count: '410', limit: '30' } });
  });

  it('does not repeat an alert already given for the same workspace and reason', async () => {
    const repo = new FakeActivity([activity('young', 1, 100, 0)], audit);
    await command(repo).execute({ limits: DEFAULT_ABUSE_ALERT_LIMITS, now: NOW });
    await command(repo).execute({ limits: DEFAULT_ABUSE_ALERT_LIMITS, now: NOW });
    expect(sent).toHaveLength(1);
    // Another reason for the same workspace is still told
    repo.rows = [activity('young', 1, 100, 500)];
    await command(repo).execute({ limits: DEFAULT_ABUSE_ALERT_LIMITS, now: NOW });
    expect(sent).toHaveLength(2);
  });

  it('says nothing while the alerts are off', async () => {
    const repo = new FakeActivity([activity('young', 1, 1000, 1000)], audit);
    const findings = await command(repo).execute({ limits: { ...DEFAULT_ABUSE_ALERT_LIMITS, enabled: false }, now: NOW });
    expect(findings).toEqual([]);
    expect(sent).toHaveLength(0);
  });
});

describe('Abuse alert limits in the safety settings', () => {
  class MemorySafety implements SystemSafetySettingsRepository {
    settings: SystemSafetySettings | null = null;
    async find() { return this.settings; }
    async save(s: SystemSafetySettings) { this.settings = s; }
  }

  it('starts with the defaults and changes only what is given', async () => {
    const repo = new MemorySafety();
    const { before, after } = await new UpdateSystemSafety(new FakeIdGenerator(), repo).execute({ abuseAlerts: { ticketsPerHour: 200 } });
    expect(before.abuseAlerts).toEqual(DEFAULT_ABUSE_ALERT_LIMITS);
    expect(after.abuseAlerts).toEqual({ ...DEFAULT_ABUSE_ALERT_LIMITS, ticketsPerHour: 200 });
    // The defaults themselves are never changed through a settings object
    expect(DEFAULT_ABUSE_ALERT_LIMITS.ticketsPerHour).toBe(60);
  });

  it.each([
    [{ ticketsPerHour: 0 }],
    [{ customerEmailsPerHour: 2.5 }],
    [{ newWorkspaceTicketsPerHour: '30' }],
    [{ newWorkspaceCustomerEmailsPerHour: 100001 }],
    [{ enabled: 'yes' }],
  ])('refuses %p', async (abuseAlerts) => {
    await expect(new UpdateSystemSafety(new FakeIdGenerator(), new MemorySafety()).execute({ abuseAlerts })).rejects.toThrow(DomainValidationError);
  });
});
