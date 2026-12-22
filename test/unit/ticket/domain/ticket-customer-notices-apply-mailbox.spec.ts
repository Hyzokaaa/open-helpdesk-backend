import { agentAssignees } from '../../../../src/ticket/domain/ticket-assignees';
import { Ticket } from '../../../../src/ticket/domain/entities/ticket';
import { TicketPriority } from '../../../../src/ticket/domain/enums/ticket-priority.enum';
import { TicketStatus } from '../../../../src/ticket/domain/enums/ticket-status.enum';
import { TicketCustomerNotice as Notice } from '../../../../src/ticket/domain/enums/ticket-customer-notice.enum';
import { CustomerNotices, sameMutedNotices } from '../../../../src/ticket/domain/customer-notices';
import { ApplyMailboxCustomerNoticesToOpenTickets } from '../../../../src/ticket/domain/services/ticket-customer-notices-apply-mailbox';
import { MailboxSendMode } from '../../../../src/mailbox/domain/enums/mailbox-send-mode.enum';
import { MailboxType } from '../../../../src/mailbox/domain/enums/mailbox-type.enum';
import { Mailbox } from '../../../../src/mailbox/domain/entities/mailbox';
import { CreateImapMailbox } from '../../../../src/mailbox/domain/services/mailbox-create-imap';
import { UpdateMailbox } from '../../../../src/mailbox/domain/services/mailbox-update';
import { MockTicketRepository } from '../../../mocks/mock-ticket.repository';
import { MockMailboxRepository } from '../../../mocks/mock-mailbox.repository';
import { FakeIdGenerator } from '../../../mocks/fake-id-generator';

const WS = 'ws-1';
const OTHER_WS = 'ws-2';
const MAILBOX = 'mb-1';
const NOW = new Date('2026-11-28T12:00:00.000Z');
const OLD: CustomerNotices = { muted: [Notice.REPLY], setBy: { by: 'mailbox', label: 'abuse@example.com', id: MAILBOX, at: '2026-11-01T00:00:00.000Z' } };
const BY_AGENT: CustomerNotices = { muted: [], setBy: { by: 'agent', label: 'Ana', id: 'u-1', at: '2026-11-01T00:00:00.000Z' } };
const BY_RULE: CustomerNotices = { muted: 'all', setBy: { by: 'rule', label: 'Robots', id: 'r-1', at: '2026-11-01T00:00:00.000Z' } };
const BY_IMPORT: CustomerNotices = { muted: 'all', setBy: { by: 'import', at: '2026-11-01T00:00:00.000Z' } };

function ticket(id: string, overrides: Partial<{ workspaceId: string; mailboxId: string | null; status: TicketStatus; deletedAt: Date | null; customerNotices: CustomerNotices }> = {}): Ticket {
  return new Ticket({
    id, name: 'Printer', description: '', priority: TicketPriority.MEDIUM, status: overrides.status ?? TicketStatus.OPEN, statusId: 'status',
    categoryId: 'cat', workspaceId: overrides.workspaceId ?? WS, reporterId: 'reporter', assignees: agentAssignees(null), ticketNumber: 1,
    tagIds: [], customFields: {}, discardReason: null, resolvedAt: null, resolvedById: null,
    createdAt: null, deletedAt: overrides.deletedAt ?? null,
    mailboxId: overrides.mailboxId === undefined ? MAILBOX : overrides.mailboxId,
    customerNotices: overrides.customerNotices ?? OLD,
  });
}

const mailbox = (customerNotices: CustomerNotices) => ({ id: MAILBOX, address: 'abuse@example.com', customerNotices });

describe('Apply a mailbox\'s customer emails to its open tickets', () => {
  let tickets: MockTicketRepository;
  let service: ApplyMailboxCustomerNoticesToOpenTickets;

  beforeEach(async () => {
    tickets = new MockTicketRepository();
    await tickets.create(ticket('open'));
    await tickets.create(ticket('pending', { status: TicketStatus.PENDING }));
    await tickets.create(ticket('in-progress', { status: TicketStatus.IN_PROGRESS, customerNotices: { muted: [] } }));
    await tickets.create(ticket('by-agent', { customerNotices: BY_AGENT }));
    await tickets.create(ticket('by-rule', { customerNotices: BY_RULE }));
    await tickets.create(ticket('by-import', { customerNotices: BY_IMPORT }));
    await tickets.create(ticket('waiting', { status: TicketStatus.WAITING }));
    await tickets.create(ticket('resolved', { status: TicketStatus.RESOLVED }));
    await tickets.create(ticket('discarded', { status: TicketStatus.DISCARDED }));
    await tickets.create(ticket('other-mailbox', { mailboxId: 'mb-2' }));
    await tickets.create(ticket('no-mailbox', { mailboxId: null }));
    await tickets.create(ticket('other-workspace', { workspaceId: OTHER_WS }));
    await tickets.create(ticket('deleted', { deletedAt: new Date('2026-11-20T00:00:00.000Z') }));
    service = new ApplyMailboxCustomerNoticesToOpenTickets(tickets);
  });

  const noticesOf = async (id: string) => (await tickets.findById(id))!.customerNotices;

  it('gives every open ticket of the mailbox the new choice, set by the mailbox', async () => {
    const changed = await service.execute({ workspaceId: WS, mailbox: mailbox({ muted: 'all' }), now: NOW });

    expect(changed).toBe(4);
    for (const id of ['open', 'pending', 'in-progress', 'waiting']) {
      expect(await noticesOf(id)).toEqual({ muted: 'all', setBy: { by: 'mailbox', label: 'abuse@example.com', id: MAILBOX, at: NOW.toISOString() } });
    }
  });

  it('never changes closed tickets, other mailboxes, other workspaces or deleted tickets', async () => {
    await service.execute({ workspaceId: WS, mailbox: mailbox({ muted: 'all' }), now: NOW });

    for (const id of ['resolved', 'discarded', 'other-mailbox', 'no-mailbox', 'other-workspace', 'deleted']) {
      expect(await noticesOf(id)).toEqual(OLD);
    }
  });

  it('keeps what a rule, an agent or an import set on a ticket', async () => {
    await service.execute({ workspaceId: WS, mailbox: mailbox({ muted: [Notice.SATISFACTION_SURVEY] }), now: NOW });

    expect(await noticesOf('by-agent')).toEqual(BY_AGENT);
    expect(await noticesOf('by-rule')).toEqual(BY_RULE);
    expect(await noticesOf('by-import')).toEqual(BY_IMPORT);
  });

  it('copies a list of kinds, without the mailbox\'s own "set by"', async () => {
    await service.execute({
      workspaceId: WS,
      mailbox: mailbox({ muted: [Notice.SATISFACTION_SURVEY], setBy: { by: 'import', at: '2026-01-01T00:00:00.000Z' } }),
      now: NOW,
    });
    expect(await noticesOf('open')).toEqual({ muted: [Notice.SATISFACTION_SURVEY], setBy: { by: 'mailbox', label: 'abuse@example.com', id: MAILBOX, at: NOW.toISOString() } });
  });

  it('turning everything on leaves no "set by", as a new ticket with nothing muted', async () => {
    const changed = await service.execute({ workspaceId: WS, mailbox: mailbox({ muted: [] }), now: NOW });
    expect(changed).toBe(4);
    expect(await noticesOf('open')).toEqual({ muted: [] });
  });

  it('changes nothing when the mailbox has no open tickets', async () => {
    const empty = new MockTicketRepository();
    await empty.create(ticket('resolved', { status: TicketStatus.RESOLVED }));
    expect(await new ApplyMailboxCustomerNoticesToOpenTickets(empty).execute({ workspaceId: WS, mailbox: mailbox({ muted: 'all' }) })).toBe(0);
  });
});

describe('Open tickets per mailbox', () => {
  it('counts the open tickets of each mailbox of the workspace, in one go', async () => {
    const tickets = new MockTicketRepository();
    await tickets.create(ticket('a'));
    await tickets.create(ticket('b', { status: TicketStatus.WAITING }));
    await tickets.create(ticket('c', { status: TicketStatus.RESOLVED }));
    await tickets.create(ticket('d', { status: TicketStatus.DISCARDED }));
    await tickets.create(ticket('e', { mailboxId: 'mb-2' }));
    await tickets.create(ticket('f', { mailboxId: null }));
    await tickets.create(ticket('g', { workspaceId: OTHER_WS }));
    await tickets.create(ticket('h', { deletedAt: new Date() }));
    await tickets.create(ticket('i', { customerNotices: BY_RULE }));
    await tickets.create(ticket('j', { customerNotices: BY_AGENT }));

    // Only the ones the mailbox change would reach
    const counts = await tickets.countOpenByMailbox(WS);

    expect(counts.get(MAILBOX)).toBe(2);
    expect(counts.get('mb-2')).toBe(1);
    expect(counts.size).toBe(2);
  });
});

describe('Whether a mailbox\'s customer emails changed', () => {
  it('compares what is muted, not the order or who set it', () => {
    expect(sameMutedNotices({ muted: [Notice.REPLY, Notice.RECEIVED] }, { muted: [Notice.RECEIVED, Notice.REPLY], setBy: { by: 'agent', at: 'x' } })).toBe(true);
    expect(sameMutedNotices({ muted: 'all' }, { muted: 'all' })).toBe(true);
    expect(sameMutedNotices({ muted: 'all' }, { muted: [...Object.values(Notice)] })).toBe(false);
    expect(sameMutedNotices({ muted: [] }, { muted: [Notice.REPLY] })).toBe(false);
    expect(sameMutedNotices({ muted: [Notice.REPLY] }, { muted: [Notice.RECEIVED] })).toBe(false);
  });
});

describe('A mailbox that sends nothing needs no outbound of its own', () => {
  const base = { workspaceId: WS, address: 'abuse@example.com', imapHost: 'imap.example.com', imapPort: 993, imapUser: 'u', imapPass: 'p' };

  it('is created sending as the workspace, with no SMTP settings and no workspace sender', async () => {
    const repository = new MockMailboxRepository();
    const created = await new CreateImapMailbox(new FakeIdGenerator(), repository)
      .execute({ ...base, customerNotices: { muted: 'all' }, sendMode: MailboxSendMode.WORKSPACE });

    expect(created.sendMode).toBe(MailboxSendMode.WORKSPACE);
    expect(created.smtpHost).toBeNull();
    expect(created.customerNotices).toEqual({ muted: 'all' });
    // No workspace sender: it has no SMTP of its own to send with
    expect(created.smtpConfig()).toBeNull();
  });

  it('is edited back to sending as the workspace from its own server', async () => {
    const repository = new MockMailboxRepository();
    repository.seed(new Mailbox({
      id: MAILBOX, address: 'abuse@example.com', workspaceId: WS, isActive: true, type: MailboxType.IMAP,
      imapHost: 'imap.example.com', imapPort: 993, imapUser: 'u', imapPass: 'p',
      sendMode: MailboxSendMode.OWN_SMTP, smtpHost: 'smtp.example.com', smtpPort: 587, smtpPass: 's',
    }));

    const updated = await new UpdateMailbox(repository)
      .execute({ id: MAILBOX, workspaceId: WS, customerNotices: { muted: 'all' }, sendMode: MailboxSendMode.WORKSPACE });

    expect(updated.sendMode).toBe(MailboxSendMode.WORKSPACE);
    expect(updated.customerNotices).toEqual({ muted: 'all' });
  });

  it('still refuses an incomplete own server, even when it sends nothing', async () => {
    const service = new CreateImapMailbox(new FakeIdGenerator(), new MockMailboxRepository());
    await expect(service.execute({ ...base, customerNotices: { muted: 'all' }, sendMode: MailboxSendMode.OWN_SMTP }))
      .rejects.toThrow('Sending with its own server needs the SMTP host and port');
  });
});
