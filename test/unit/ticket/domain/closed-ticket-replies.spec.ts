import { directAgentIds , agentAssignees } from '../../../../src/ticket/domain/ticket-assignees';
import { RouteInboundEmail } from '../../../../src/email-inbound/domain/services/route-inbound-email';
import { ParsedInboundEmail } from '../../../../src/email-inbound/infrastructure/imap/imap-email-parser';
import { AutomaticEmailReason } from '../../../../src/email-inbound/domain/enums/automatic-email-reason.enum';
import { CreateUser } from '../../../../src/user/domain/services/user-create';
import { AddWorkspaceMember } from '../../../../src/workspace/domain/services/workspace-add-member';
import { CreateTicket } from '../../../../src/ticket/domain/services/ticket-create';
import { CreateComment } from '../../../../src/comment/domain/services/comment-create';
import { EnsureTicketPortalAccess } from '../../../../src/ticket/domain/services/ticket-portal-access-ensure';
import { Mailbox } from '../../../../src/mailbox/domain/entities/mailbox';
import { MailboxType } from '../../../../src/mailbox/domain/enums/mailbox-type.enum';
import { Workspace } from '../../../../src/workspace/domain/entities/workspace';
import { WorkspaceMember } from '../../../../src/workspace/domain/entities/workspace-member';
import { WorkspaceRole } from '../../../../src/workspace/domain/enums/workspace-role.enum';
import { User } from '../../../../src/user/domain/entities/user';
import { TicketStatus } from '../../../../src/ticket/domain/enums/ticket-status.enum';
import { Ticket } from '../../../../src/ticket/domain/entities/ticket';
import { ensureOpenForReply } from '../../../../src/ticket/domain/ticket-closed-reply';
import { DEFAULT_REOPEN_WINDOW_DAYS, customerReplyReopens, reopenWindowEnd } from '../../../../src/ticket/domain/ticket-reopen-window';
import { SetWorkspaceReopenWindow } from '../../../../src/workspace/domain/services/workspace-set-reopen-window';
import { DomainValidationError } from '../../../../src/shared/domain/errors';
import { MockMailboxRepository } from '../../../mocks/mock-mailbox.repository';
import { MockUserRepository } from '../../../mocks/mock-user.repository';
import { MockWorkspaceMemberRepository } from '../../../mocks/mock-workspace-member.repository';
import { MockWorkspaceRepository } from '../../../mocks/mock-workspace.repository';
import { MockTicketRepository } from '../../../mocks/mock-ticket.repository';
import { MockCommentRepository } from '../../../mocks/mock-comment.repository';
import { MockTicketPortalAccessRepository } from '../../../mocks/mock-ticket-portal-access.repository';
import { fakeTicketStatusCatalog } from '../../../mocks/mock-workspace-ticket-status.repository';
import { FakeIdGenerator } from '../../../mocks/fake-id-generator';
import { FakePasswordHasher } from '../../../mocks/fake-password-hasher';
import { FakeEventPublisher } from '../../../mocks/fake-event-publisher';

const WS = 'ws-1';
const DAY = 24 * 3600 * 1000;

const email = (overrides: Partial<ParsedInboundEmail> = {}): ParsedInboundEmail => ({
  fromAddress: 'customer@isp.example',
  toAddresses: ['help@acme.example'],
  subject: 'Printer broken',
  body: 'It does not print',
  thread: { ticketIds: [], commentIds: [] },
  attachments: [],
  mailboxId: 'mb-help',
  ...overrides,
});

function setup(windowDays = DEFAULT_REOPEN_WINDOW_DAYS) {
  const mailboxes = new MockMailboxRepository();
  mailboxes.seed(new Mailbox({ id: 'mb-help', address: 'help@acme.example', workspaceId: WS, isActive: true, type: MailboxType.IMAP }));
  const users = new MockUserRepository();
  const members = new MockWorkspaceMemberRepository();
  const workspaces = new MockWorkspaceRepository();
  workspaces.seed(new Workspace({ id: WS, name: 'Acme', slug: 'acme', description: '', reopenWindowDays: windowDays }));
  const tickets = new MockTicketRepository();
  const comments = new MockCommentRepository();
  const ids = new FakeIdGenerator();
  const reopener = { execute: jest.fn(async () => undefined) };

  const router = new RouteInboundEmail(
    mailboxes, users, members, workspaces, tickets,
    new CreateUser(ids, users, new FakePasswordHasher()),
    new AddWorkspaceMember(ids, members),
    new CreateTicket(ids, tickets, new EnsureTicketPortalAccess(ids, new MockTicketPortalAccessRepository()), fakeTicketStatusCatalog()),
    new CreateComment(ids, comments),
    new FakeEventPublisher(),
    undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined,
    reopener,
  );

  /** Opens a ticket by email and closes it some days ago. */
  const closedTicket = async (status: TicketStatus, daysAgo: number) => {
    const opened = await router.execute(email());
    const ticket = (await tickets.findById(opened.ticketId!))!;
    ticket.status = status;
    ticket.resolvedAt = status === TicketStatus.RESOLVED ? new Date(Date.now() - daysAgo * DAY) : null;
    await tickets.update(ticket);
    return ticket.getId();
  };
  const reply = (ticketId: string, overrides: Partial<ParsedInboundEmail> = {}) =>
    router.execute(email({ subject: 'Re: Printer broken', body: 'Still broken after the update', thread: { ticketIds: [ticketId], commentIds: [] }, ...overrides }));

  return { tickets, comments, members, users, reopener, closedTicket, reply };
}

describe('A closed ticket takes no replies until it is reopened', () => {
  const ticket = (status: TicketStatus) => ({ status } as Ticket);

  it('refuses writing on a resolved or discarded ticket', () => {
    expect(() => ensureOpenForReply(ticket(TicketStatus.RESOLVED))).toThrow(DomainValidationError);
    expect(() => ensureOpenForReply(ticket(TicketStatus.DISCARDED))).toThrow(DomainValidationError);
  });

  it('lets everyone write on any other', () => {
    for (const status of [TicketStatus.OPEN, TicketStatus.PENDING, TicketStatus.IN_PROGRESS, TicketStatus.WAITING]) {
      expect(() => ensureOpenForReply(ticket(status))).not.toThrow();
    }
  });
});

describe('The reopen window', () => {
  const resolved = (daysAgo: number) => ({ status: TicketStatus.RESOLVED, resolvedAt: new Date(Date.now() - daysAgo * DAY) } as Ticket);

  it('reopens a resolved ticket within the window, and not after it', () => {
    expect(customerReplyReopens(resolved(3), 14)).toBe(true);
    expect(customerReplyReopens(resolved(15), 14)).toBe(false);
  });

  it('never reopens a discarded ticket, nor any with a window of 0', () => {
    expect(customerReplyReopens({ status: TicketStatus.DISCARDED, resolvedAt: null } as Ticket, 14)).toBe(false);
    expect(customerReplyReopens(resolved(0), 0)).toBe(false);
    expect(reopenWindowEnd(resolved(1), 0)).toBeNull();
  });
});

describe('The customer emailing a closed ticket', () => {
  it('reopens it within the window, and keeps the reply on it', async () => {
    const { closedTicket, reply, reopener, comments } = setup(14);
    const id = await closedTicket(TicketStatus.RESOLVED, 3);

    const result = await reply(id);

    expect(result).toMatchObject({ action: 'comment-added', ticketId: id });
    expect(reopener.execute).toHaveBeenCalledWith(expect.objectContaining({ ticketId: id, windowDays: 14, note: 'Still broken after the update' }));
    expect(comments.getAll()).toHaveLength(1);
  });

  it('opens a follow-up after the window, linked to it, and leaves the closed one alone', async () => {
    const { closedTicket, reply, reopener, comments, tickets } = setup(14);
    const id = await closedTicket(TicketStatus.RESOLVED, 20);

    const result = await reply(id);

    expect(result.action).not.toBe('comment-added');
    expect(result.ticketId).not.toBe(id);
    expect((await tickets.findById(result.ticketId!))!.followUpOfId).toBe(id);
    expect(reopener.execute).not.toHaveBeenCalled();
    expect(comments.getAll()).toHaveLength(0);
  });

  it('opens a follow-up for a discarded ticket, whenever it was discarded', async () => {
    const { closedTicket, reply, reopener, tickets } = setup(14);
    const id = await closedTicket(TicketStatus.DISCARDED, 0);

    const result = await reply(id);

    expect((await tickets.findById(result.ticketId!))!.followUpOfId).toBe(id);
    expect(reopener.execute).not.toHaveBeenCalled();
  });

  it('with a window of 0, always opens a follow-up', async () => {
    const { closedTicket, reply, reopener, tickets } = setup(0);
    const id = await closedTicket(TicketStatus.RESOLVED, 0);

    const result = await reply(id);

    expect((await tickets.findById(result.ticketId!))!.followUpOfId).toBe(id);
    expect(reopener.execute).not.toHaveBeenCalled();
  });

  it('an out-of-office reply or a bounce is only kept: it neither reopens nor opens anything', async () => {
    const { closedTicket, reply, reopener, comments } = setup(14);
    const id = await closedTicket(TicketStatus.RESOLVED, 3);

    const result = await reply(id, { automatic: AutomaticEmailReason.AUTO_SUBMITTED, body: 'I am out of the office' });

    expect(result).toMatchObject({ action: 'comment-added', ticketId: id });
    expect(reopener.execute).not.toHaveBeenCalled();
    expect(comments.getAll()).toHaveLength(1);
  });

  it('the team writing by email does not reopen it either', async () => {
    const { closedTicket, reply, reopener, members, users } = setup(14);
    const id = await closedTicket(TicketStatus.RESOLVED, 3);
    await users.create(new User({
      id: 'agent-1', email: 'agent@acme.example', password: 'x', firstName: 'Ana', lastName: '', isActive: true,
      isSystemAdmin: false, isEmailVerified: true, language: 'en', theme: 'system',
    }));
    await members.create(new WorkspaceMember({ id: 'm-agent', workspaceId: WS, userId: 'agent-1', role: WorkspaceRole.AGENT }));

    await reply(id, { fromAddress: 'agent@acme.example' });

    expect(reopener.execute).not.toHaveBeenCalled();
  });

  it('its requester writing reopens it, also when on the team: they write as anyone who asks', async () => {
    const { closedTicket, reply, reopener, members, users, tickets } = setup(14);
    const id = await closedTicket(TicketStatus.RESOLVED, 3);
    // The one who asked for it is (now) an agent of the workspace, and someone else has it
    const requester = (await users.findByEmail('customer@isp.example'))!;
    (await members.findByWorkspaceAndUser(WS, requester.getId()))!.role = WorkspaceRole.AGENT;
    const ticket = (await tickets.findById(id))!;
    ticket.assignees = agentAssignees('agent-2');
    await tickets.update(ticket);

    await reply(id);

    expect(reopener.execute).toHaveBeenCalledTimes(1);
  });
});

describe('The note tag in an email subject', () => {
  it('does not make the reply of an agent who asked for the ticket an internal note they could not read', async () => {
    const { closedTicket, reply, members, users, tickets, comments } = setup(14);
    const id = await closedTicket(TicketStatus.IN_PROGRESS, 0);
    const requester = (await users.findByEmail('customer@isp.example'))!;
    (await members.findByWorkspaceAndUser(WS, requester.getId()))!.role = WorkspaceRole.AGENT;
    const ticket = (await tickets.findById(id))!;
    ticket.assignees = agentAssignees('agent-2');
    await tickets.update(ticket);

    await reply(id, { subject: '[Internal note] Re: Printer broken' });

    const written = comments.getAll().filter((c) => c.ticketId === id && c.authorId === requester.getId());
    expect(written.at(-1)?.internal).toBeFalsy();
  });
});

describe('SetWorkspaceReopenWindow', () => {
  it('saves whole days from 0 to 365, and refuses anything else', async () => {
    const workspaces = new MockWorkspaceRepository();
    workspaces.seed(new Workspace({ id: WS, name: 'Acme', slug: 'acme', description: '' }));
    const service = new SetWorkspaceReopenWindow(workspaces);

    expect((await workspaces.findById(WS))!.reopenWindowDays).toBe(DEFAULT_REOPEN_WINDOW_DAYS);
    expect(await service.execute({ workspaceId: WS, days: 0 })).toEqual({ before: DEFAULT_REOPEN_WINDOW_DAYS, after: 0 });
    for (const days of [-1, 366, 2.5, '7', null]) {
      await expect(service.execute({ workspaceId: WS, days })).rejects.toThrow(DomainValidationError);
    }
    expect((await workspaces.findById(WS))!.reopenWindowDays).toBe(0);
  });
});
