import { agentAssignees } from '../../../src/ticket/domain/ticket-assignees';
import { MailboxController } from '../../../src/mailbox/infrastructure/nest/controllers/mailbox.controller';
import { Mailbox } from '../../../src/mailbox/domain/entities/mailbox';
import { MailboxType } from '../../../src/mailbox/domain/enums/mailbox-type.enum';
import { MailboxSendMode } from '../../../src/mailbox/domain/enums/mailbox-send-mode.enum';
import { Ticket } from '../../../src/ticket/domain/entities/ticket';
import { TicketPriority } from '../../../src/ticket/domain/enums/ticket-priority.enum';
import { TicketStatus } from '../../../src/ticket/domain/enums/ticket-status.enum';
import { TicketCustomerNotice as Notice } from '../../../src/ticket/domain/enums/ticket-customer-notice.enum';
import { CustomerNotices } from '../../../src/ticket/domain/customer-notices';
import { Workspace } from '../../../src/workspace/domain/entities/workspace';
import { WorkspaceMember } from '../../../src/workspace/domain/entities/workspace-member';
import { WorkspaceRole } from '../../../src/workspace/domain/enums/workspace-role.enum';
import { AuditAction } from '../../../src/audit-log/domain/enums/audit-action.enum';
import { AuthUser } from '../../../src/shared/nest/strategies/jwt.strategy';
import { MockMailboxRepository } from '../../mocks/mock-mailbox.repository';
import { MockTicketRepository } from '../../mocks/mock-ticket.repository';
import { MockWorkspaceRepository } from '../../mocks/mock-workspace.repository';
import { MockWorkspaceMemberRepository } from '../../mocks/mock-workspace-member.repository';
import { MockAuditLogRepository } from '../../mocks/mock-audit-log.repository';
import { FakeIdGenerator } from '../../mocks/fake-id-generator';
import { FakeEventPublisher } from '../../mocks/fake-event-publisher';

const WS = 'ws-1';
const OTHER_WS = 'ws-2';
const MAILBOX = 'mb-1';
const admin: AuthUser = { userId: 'admin', email: 'admin@example.com', isSystemAdmin: false, isEmailVerified: true };
const BY_AGENT: CustomerNotices = { muted: [], setBy: { by: 'agent', label: 'Ana', id: 'u-1', at: '2026-11-01T00:00:00.000Z' } };

function ticket(id: string, extra: Partial<{ workspaceId: string; mailboxId: string | null; status: TicketStatus; deletedAt: Date | null; customerNotices: CustomerNotices }> = {}): Ticket {
  return new Ticket({
    id, name: 'Printer', description: '', priority: TicketPriority.MEDIUM, status: extra.status ?? TicketStatus.OPEN, statusId: 'status',
    categoryId: 'cat', workspaceId: extra.workspaceId ?? WS, reporterId: 'reporter', assignees: agentAssignees(null), ticketNumber: 1,
    tagIds: [], customFields: {}, discardReason: null, resolvedAt: null, resolvedById: null, createdAt: null,
    deletedAt: extra.deletedAt ?? null, mailboxId: extra.mailboxId === undefined ? MAILBOX : extra.mailboxId,
    customerNotices: extra.customerNotices ?? { muted: [] },
  });
}

describe('MailboxController: customer emails of a mailbox and its open tickets', () => {
  let mailboxes: MockMailboxRepository;
  let tickets: MockTicketRepository;
  let audit: MockAuditLogRepository;
  let events: FakeEventPublisher;
  let controller: MailboxController;

  beforeEach(async () => {
    mailboxes = new MockMailboxRepository();
    mailboxes.seed(new Mailbox({
      id: MAILBOX, address: 'abuse@example.com', workspaceId: WS, isActive: true, type: MailboxType.IMAP,
      imapHost: 'imap.example.com', imapPort: 993, imapUser: 'u', imapPass: 'p', pollInterval: 300,
      customerNotices: { muted: [Notice.REPLY, Notice.RECEIVED] },
    }));
    const workspaces = new MockWorkspaceRepository();
    await workspaces.create(new Workspace({ id: WS, name: 'Acme', slug: 'acme', description: '' }));
    const members = new MockWorkspaceMemberRepository();
    members.seed(new WorkspaceMember({ id: 'm-admin', workspaceId: WS, userId: 'admin', role: WorkspaceRole.ADMIN }));
    tickets = new MockTicketRepository();
    await tickets.create(ticket('open'));
    await tickets.create(ticket('waiting', { status: TicketStatus.WAITING }));
    await tickets.create(ticket('by-agent', { customerNotices: BY_AGENT }));
    await tickets.create(ticket('resolved', { status: TicketStatus.RESOLVED }));
    await tickets.create(ticket('other-ws', { workspaceId: OTHER_WS }));
    await tickets.create(ticket('deleted', { deletedAt: new Date('2026-11-20T00:00:00.000Z') }));
    audit = new MockAuditLogRepository();
    events = new FakeEventPublisher();
    controller = new MailboxController(
      mailboxes as any, workspaces as any, members as any, new FakeIdGenerator() as any, audit as any, events as any,
      { findByWorkspaceId: async () => null } as any, tickets as any,
    );
  });

  const noticesOf = async (id: string) => (await tickets.findById(id))!.customerNotices;
  const updated = () => audit.entries.find((e) => e.action === AuditAction.MAILBOX_UPDATED)!;

  it('hands a changed choice to the open tickets that follow the mailbox when asked, and records how many', async () => {
    const response = await controller.update('acme', MAILBOX, { customerNotices: { muted: 'all' }, applyToOpenTickets: true }, admin);

    expect(response.ticketsChanged).toBe(2);
    for (const id of ['open', 'waiting']) {
      expect(await noticesOf(id)).toEqual({ muted: 'all', setBy: { by: 'mailbox', label: 'abuse@example.com', id: MAILBOX, at: expect.any(String) } });
    }
    expect(await noticesOf('by-agent')).toEqual(BY_AGENT);
    for (const id of ['resolved', 'other-ws', 'deleted']) expect(await noticesOf(id)).toEqual({ muted: [] });
    expect(updated().metadata).toMatchObject({
      applyToOpenTickets: true, ticketsChanged: 2,
      before: { customerNotices: { muted: [Notice.REPLY, Notice.RECEIVED] } },
      after: { customerNotices: { muted: 'all' } },
    });
  });

  it('changes no ticket when the choice is the same (in another order), even when asked', async () => {
    const response = await controller.update('acme', MAILBOX, { customerNotices: { muted: [Notice.RECEIVED, Notice.REPLY] }, applyToOpenTickets: true }, admin);

    expect(response.ticketsChanged).toBe(0);
    expect(await noticesOf('open')).toEqual({ muted: [] });
    expect(updated().metadata).not.toHaveProperty('applyToOpenTickets');
    expect(updated().metadata).not.toHaveProperty('ticketsChanged');
  });

  it.each([undefined, false])('changes no ticket when the choice changes but applying was not asked (%p)', async (applyToOpenTickets) => {
    const response = await controller.update('acme', MAILBOX, { customerNotices: { muted: 'all' }, applyToOpenTickets }, admin);

    expect(response.ticketsChanged).toBe(0);
    expect((await mailboxes.findById(MAILBOX))!.customerNotices).toEqual({ muted: 'all' });
    expect(await noticesOf('open')).toEqual({ muted: [] });
    expect(updated().metadata).not.toHaveProperty('applyToOpenTickets');
  });

  it('lists each mailbox with the open tickets that applying would change', async () => {
    const [row] = await controller.list('acme', admin);
    // open + waiting; not the agent's, the closed, the other workspace's or the deleted one
    expect(row.openTicketCount).toBe(2);
    expect(row.customerNotices).toEqual({ muted: [Notice.REPLY, Notice.RECEIVED] });
  });

  it('takes how it sends in the creating request itself, and starts its poller', async () => {
    const response = await controller.create('acme', {
      address: 'billing@example.com', imapHost: 'imap.example.com', imapPort: 993, imapUser: 'billing', imapPass: 'p',
      sendMode: MailboxSendMode.OWN_SMTP, smtpHost: 'smtp.example.com', smtpPort: 587, smtpUser: 'out', smtpPass: 'secret',
      smtpEncryption: 'starttls', fromName: 'Billing', replyFromAlias: true,
      customerNotices: { muted: [Notice.SATISFACTION_SURVEY] },
    }, admin);

    const saved = (await mailboxes.findById(response.id))!;
    expect(saved.sendMode).toBe(MailboxSendMode.OWN_SMTP);
    expect(saved.smtpHost).toBe('smtp.example.com');
    expect(saved.smtpPort).toBe(587);
    expect(saved.smtpUser).toBe('out');
    expect(saved.smtpPass).toBe('secret');
    expect(saved.smtpEncryption).toBe('starttls');
    expect(saved.fromName).toBe('Billing');
    expect(saved.replyFromAlias).toBe(true);
    expect(saved.customerNotices).toEqual({ muted: [Notice.SATISFACTION_SURVEY] });
    expect(saved.pollInterval).toBe(300);
    expect(response.isActive).toBe(true);
    expect(events.events).toContainEqual({ event: 'mailbox.saved', data: { mailboxId: response.id } });
  });

  it('creates a mailbox paused when asked, with its "read from"', async () => {
    const response = await controller.create('acme', {
      address: 'paused@example.com', imapHost: 'imap.example.com', imapPort: 993, imapUser: 'paused', imapPass: 'p',
      startPaused: true, readFrom: '2026-01-01T00:00:00.000Z',
    }, admin);

    const saved = (await mailboxes.findById(response.id))!;
    expect(response.isActive).toBe(false);
    expect(saved.isActive).toBe(false);
    expect(saved.pausedAt).toBeInstanceOf(Date);
    expect(saved.readFrom).toEqual(new Date('2026-01-01T00:00:00.000Z'));
  });
});
