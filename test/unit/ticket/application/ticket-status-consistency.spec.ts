import { agentAssignees, directAgentIds } from '../../../../src/ticket/domain/ticket-assignees';
import { TicketStatus } from '../../../../src/ticket/domain/enums/ticket-status.enum';
import { TicketDiscardReason } from '../../../../src/ticket/domain/enums/ticket-discard-reason.enum';
import { TicketPriority } from '../../../../src/ticket/domain/enums/ticket-priority.enum';
import { TicketReopenReason } from '../../../../src/ticket/domain/enums/ticket-reopen-reason.enum';
import { TransferRequestStatus } from '../../../../src/ticket/domain/enums/transfer-request-status.enum';
import { Ticket } from '../../../../src/ticket/domain/entities/ticket';
import { TransferRequest } from '../../../../src/ticket/domain/entities/transfer-request';
import { WorkspaceTicketStatus } from '../../../../src/ticket-status/domain/entities/workspace-ticket-status';
import { CreateTicket } from '../../../../src/ticket/domain/services/ticket-create';
import { EnsureTicketPortalAccess } from '../../../../src/ticket/domain/services/ticket-portal-access-ensure';
import { PickupTicket } from '../../../../src/ticket/domain/services/ticket-pickup';
import { AssignTicket } from '../../../../src/ticket/domain/services/ticket-assign';
import { TransferTicket } from '../../../../src/ticket/domain/services/ticket-transfer';
import { AcceptTransferRequest } from '../../../../src/ticket/domain/services/transfer-request-accept';
import { ReopenTicket } from '../../../../src/ticket/domain/services/ticket-reopen';
import { ChangeTicketStatus } from '../../../../src/ticket/domain/services/ticket-change-status';
import { ChangeTicketStatusCommand } from '../../../../src/ticket/application/commands/change-ticket-status.command';
import { BulkChangeStatusCommand } from '../../../../src/ticket/application/commands/bulk-change-status.command';
import { AssignTicketCommand } from '../../../../src/ticket/application/commands/assign-ticket.command';
import { ReopenTicketCommand } from '../../../../src/ticket/application/commands/reopen-ticket.command';
import { applyStatus } from '../../../../src/ticket/domain/ticket-status-apply';
import { StatusChangedEvent } from '../../../../src/email/domain/events';
import { WorkspaceRole } from '../../../../src/workspace/domain/enums/workspace-role.enum';
import { MockTransferRequestRepository } from '../../../mocks/mock-transfer-request.repository';
import { FakeEventPublisher } from '../../../mocks/fake-event-publisher';
import { TicketWorld, WS_A, WS_B, makeTicket } from './ticket-security-fixtures';

/**
 * Every action that moves a ticket by behaviour lands on the workspace's default status of that
 * behaviour, and the ticket's status (the behaviour) and statusId always agree.
 */
describe('Ticket status and statusId stay together', () => {
  let w: TicketWorld;

  const defaultOf = async (behaviour: TicketStatus, workspaceId = WS_A) =>
    (await w.statuses().defaultFor(workspaceId, behaviour)).getId();
  const expectConsistent = async (ticket: Ticket, behaviour: TicketStatus) => {
    expect(ticket.status).toBe(behaviour);
    expect(ticket.statusId).toBe(await defaultOf(behaviour, ticket.workspaceId));
  };
  const stored = async (id = 'ticket-a') => (await w.tickets.findById(id))!;
  const seedTicket = async (status: TicketStatus, assigneeId: string | null = null) => {
    await w.tickets.create(makeTicket({ id: 'ticket-a', status, assigneeId }));
    const ticket = await stored();
    ticket.statusId = await defaultOf(status);
    return ticket;
  };
  const statusCommand = (events = new FakeEventPublisher()) => new ChangeTicketStatusCommand(
    new ChangeTicketStatus(w.tickets, w.statuses()), w.tickets, w.ensurePermission(), events, w.auditLog(),
  );
  const base = { workspaceId: WS_A, workspaceName: 'A', workspaceSlug: 'a', isSystemAdmin: false };

  beforeEach(() => {
    w = new TicketWorld();
    w.member('admin-a', WorkspaceRole.ADMIN);
    w.member('agent-a', WorkspaceRole.AGENT);
    w.member('agent-b', WorkspaceRole.AGENT);
  });

  it('a new ticket starts in the default queue status of its workspace', async () => {
    const create = new CreateTicket(w.ids, w.tickets, new EnsureTicketPortalAccess(w.ids, w.portalAccesses), w.statuses());
    const { ticket } = await create.execute({
      name: 'T', description: '', priority: TicketPriority.LOW, categoryId: 'c', workspaceId: WS_A, reporterId: 'r', tagIds: [],
    });
    await expectConsistent(ticket, TicketStatus.OPEN);
  });

  it.each([TicketStatus.PENDING, TicketStatus.IN_PROGRESS, TicketStatus.RESOLVED])('pickup to %s', async (target) => {
    await seedTicket(TicketStatus.OPEN);
    const { ticket, previousStatusId } = await new PickupTicket(w.tickets, w.statuses())
      .execute({ ticketId: 'ticket-a', workspaceId: WS_A, userId: 'agent-a', status: target });
    await expectConsistent(ticket, target);
    expect(previousStatusId).toBe(await defaultOf(TicketStatus.OPEN));
  });

  it('assigning a queued ticket takes it to the default pending status, unassigning work back to the queue', async () => {
    await seedTicket(TicketStatus.OPEN);
    const assign = new AssignTicket(w.tickets, w.statuses());
    await expectConsistent(await assign.execute({ ticketId: 'ticket-a', assignees: agentAssignees('agent-a')}), TicketStatus.PENDING);
    await expectConsistent(await assign.execute({ ticketId: 'ticket-a', assignees: agentAssignees(null)}), TicketStatus.OPEN);
  });

  it('reassigning keeps a status whose behaviour still fits, even one that is not the default', async () => {
    const ticket = await seedTicket(TicketStatus.IN_PROGRESS, 'agent-a');
    await w.ticketStatuses.createMany([new WorkspaceTicketStatus({
      id: 'testing', workspaceId: WS_A, behaviour: TicketStatus.IN_PROGRESS, name: 'User testing', color: 'blue', position: 9,
      isDefault: false, isActive: true, isSystem: false,
    })]);
    applyStatus(ticket, (await w.statuses().findById(WS_A, 'testing'))!);

    const updated = await new AssignTicket(w.tickets, w.statuses()).execute({ ticketId: 'ticket-a', assignees: agentAssignees('agent-b')});

    expect(updated.statusId).toBe('testing');
    expect(updated.status).toBe(TicketStatus.IN_PROGRESS);
  });

  it('transferring a queued ticket takes it to the default pending status', async () => {
    const ticket = await seedTicket(TicketStatus.OPEN);
    ticket.reporterId = 'agent-a';
    const updated = await new TransferTicket(w.tickets, w.statuses()).execute({ ticketId: 'ticket-a', fromUserId: 'agent-a', toUserId: 'agent-b' });
    await expectConsistent(updated, TicketStatus.PENDING);
  });

  it('accepting a transfer of a queued ticket takes it to the default pending status', async () => {
    await seedTicket(TicketStatus.OPEN);
    // Offered by whoever created it, as a queued ticket can only be
    const queued = (await w.tickets.findById('ticket-a'))!;
    queued.reporterId = 'agent-a';
    await w.tickets.update(queued);
    const requests = new MockTransferRequestRepository();
    requests.seed(new TransferRequest({
      id: 'req-1', ticketId: 'ticket-a', requesterId: 'agent-a', targetUserId: 'agent-b', status: TransferRequestStatus.PENDING,
      expiresAt: new Date(Date.now() + 3600_000), resolvedAt: null, createdAt: new Date(),
    }));
    const { ticket } = await new AcceptTransferRequest(requests, w.tickets, w.statuses())
      .execute({ requestId: 'req-1', ticketId: 'ticket-a', workspaceId: WS_A, userId: 'agent-b' });
    await expectConsistent(ticket, TicketStatus.PENDING);
  });

  it.each([TicketStatus.OPEN, TicketStatus.PENDING, TicketStatus.IN_PROGRESS])('the team reopens to %s', async (target) => {
    const ticket = await seedTicket(TicketStatus.RESOLVED, 'agent-a');
    ticket.resolvedAt = new Date();
    ticket.resolvedById = 'agent-a';
    const resolvedId = ticket.statusId;

    const result = await new ReopenTicket(w.tickets, w.members, w.statuses()).execute({
      ticketId: 'ticket-a', workspaceId: WS_A, userId: 'admin-a', reason: TicketReopenReason.ISSUE_PERSISTS,
      note: 'The printer is still on fire, again', status: target,
    });

    await expectConsistent(result.ticket, target);
    expect(result.previousStatusId).toBe(resolvedId);
  });

  it('the requester reopens to the default in-progress status', async () => {
    const ticket = await seedTicket(TicketStatus.RESOLVED, 'agent-a');
    ticket.resolvedAt = new Date();
    const result = await new ReopenTicket(w.tickets, w.members, w.statuses()).execute({
      ticketId: 'ticket-a', workspaceId: WS_A, userId: ticket.reporterId, byRequester: true, reason: TicketReopenReason.REQUESTER,
      note: 'Still broken',
    });
    await expectConsistent(result.ticket, TicketStatus.IN_PROGRESS);
  });

  it('waiting can be chosen, landing on its default status, with the assignee kept', async () => {
    await seedTicket(TicketStatus.PENDING, 'agent-a');
    await statusCommand().execute({ ...base, ticketId: 'ticket-a', userId: 'agent-a', status: TicketStatus.WAITING });
    await expectConsistent(await stored(), TicketStatus.WAITING);
    expect(directAgentIds(await stored())[0] ?? null).toBe('agent-a');
  });

  it.each([TicketStatus.IN_PROGRESS, TicketStatus.RESOLVED, TicketStatus.DISCARDED])(
    'changing the status to %s lands on its default and tells its ids', async (target) => {
      await seedTicket(TicketStatus.PENDING, 'agent-a');
      const pendingId = await defaultOf(TicketStatus.PENDING);
      const events = new FakeEventPublisher();

      const response = await statusCommand(events).execute({
        ...base, ticketId: 'ticket-a', userId: 'agent-a', status: target,
        ...(target === TicketStatus.DISCARDED && { discardReason: TicketDiscardReason.DUPLICATE }),
      });

      const ticket = await stored();
      await expectConsistent(ticket, target);
      expect(response.statusId).toBe(ticket.statusId);
      const event = events.events.find((e) => e.event === 'ticket.statusChanged')!.data as StatusChangedEvent;
      expect(event).toMatchObject({ oldStatus: TicketStatus.PENDING, newStatus: target, oldStatusId: pendingId, newStatusId: ticket.statusId });
      const entry = w.audit.entries.find((e) => e.action === 'ticket-status-changed')!;
      expect(entry.metadata).toMatchObject({
        before: { status: TicketStatus.PENDING }, after: { status: target },
        beforeStatusId: pendingId, afterStatusId: ticket.statusId,
      });
    },
  );

  it('asking for the behaviour the ticket already has keeps its status, even one that is not the default', async () => {
    const ticket = await seedTicket(TicketStatus.IN_PROGRESS, 'agent-a');
    await w.ticketStatuses.createMany([new WorkspaceTicketStatus({
      id: 'testing', workspaceId: WS_A, behaviour: TicketStatus.IN_PROGRESS, name: 'User testing', color: 'blue', position: 9,
      isDefault: false, isActive: true, isSystem: false,
    })]);
    applyStatus(ticket, (await w.statuses().findById(WS_A, 'testing'))!);

    await statusCommand().execute({ ...base, ticketId: 'ticket-a', userId: 'agent-a', status: TicketStatus.IN_PROGRESS });

    expect((await stored()).statusId).toBe('testing');
    expect((await stored()).status).toBe(TicketStatus.IN_PROGRESS);
  });

  it('resolving marks who resolved it, in the default resolved status', async () => {
    await seedTicket(TicketStatus.IN_PROGRESS, 'agent-a');
    await statusCommand().execute({ ...base, ticketId: 'ticket-a', userId: 'agent-a', status: TicketStatus.RESOLVED });
    const ticket = await stored();
    await expectConsistent(ticket, TicketStatus.RESOLVED);
    expect(ticket.resolvedById).toBe('agent-a');
    expect(ticket.firstResolvedAt).toEqual(ticket.resolvedAt);
  });

  it('a bulk change lands every ticket on the default status', async () => {
    await seedTicket(TicketStatus.PENDING, 'agent-a');
    await w.tickets.create(makeTicket({ id: 'ticket-b', status: TicketStatus.IN_PROGRESS, assigneeId: 'agent-a' }));
    (await stored('ticket-b')).statusId = await defaultOf(TicketStatus.IN_PROGRESS);

    const results = await new BulkChangeStatusCommand(statusCommand()).execute({
      ...base, ticketIds: ['ticket-a', 'ticket-b'], userId: 'admin-a', status: TicketStatus.RESOLVED,
    });

    expect(results.every((r) => r.success)).toBe(true);
    await expectConsistent(await stored('ticket-a'), TicketStatus.RESOLVED);
    await expectConsistent(await stored('ticket-b'), TicketStatus.RESOLVED);
  });

  describe('the audit log keeps the status ids as flat keys, beside the behaviours', () => {
    const flat = (metadata: Record<string, unknown>, before: string, after: string) => {
      expect(metadata).toMatchObject({ beforeStatusId: before, afterStatusId: after });
      expect(metadata).not.toHaveProperty('statusIds');
      expect(metadata.before).not.toHaveProperty('statusId');
      expect(metadata.after).not.toHaveProperty('statusId');
    };

    it('when assigning moves the status', async () => {
      await seedTicket(TicketStatus.OPEN);
      const openId = await defaultOf(TicketStatus.OPEN);
      await new AssignTicketCommand(new AssignTicket(w.tickets, w.statuses()), w.tickets, w.ensurePermission(), new FakeEventPublisher(), w.auditLog())
        .execute({ ...base, ticketId: 'ticket-a', assignees: agentAssignees('agent-a'), labelOf: async () => 'A', userId: 'admin-a' });

      const entry = w.audit.entries.find((e) => e.action === 'ticket-status-changed')!;
      flat(entry.metadata as Record<string, unknown>, openId, await defaultOf(TicketStatus.PENDING));
    });

    it('when reopening', async () => {
      const ticket = await seedTicket(TicketStatus.RESOLVED, 'agent-a');
      ticket.resolvedAt = new Date();
      const resolvedId = ticket.statusId;
      await new ReopenTicketCommand(new ReopenTicket(w.tickets, w.members, w.statuses()), w.ensurePermission(), new FakeEventPublisher(), w.auditLog())
        .execute({ ...base, ticketId: 'ticket-a', userId: 'admin-a', reason: TicketReopenReason.ISSUE_PERSISTS, note: 'The printer is still on fire, again' });

      const entry = w.audit.entries.find((e) => e.action === 'ticket-reopened')!;
      flat(entry.metadata as Record<string, unknown>, resolvedId, await defaultOf(TicketStatus.IN_PROGRESS));
    });
  });

  it('a ticket never takes a status of another workspace', async () => {
    const ticket = await seedTicket(TicketStatus.OPEN);
    const other = await w.statuses().defaultFor(WS_B, TicketStatus.PENDING);
    expect(() => applyStatus(ticket, other)).toThrow();
    await expectConsistent(ticket, TicketStatus.OPEN);
  });
});
