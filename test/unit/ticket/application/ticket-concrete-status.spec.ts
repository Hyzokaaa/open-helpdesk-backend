import { directAgentIds , agentAssignees } from '../../../../src/ticket/domain/ticket-assignees';
import 'reflect-metadata';
import { TicketStatus } from '../../../../src/ticket/domain/enums/ticket-status.enum';
import { TicketDiscardReason } from '../../../../src/ticket/domain/enums/ticket-discard-reason.enum';
import { TicketReopenReason } from '../../../../src/ticket/domain/enums/ticket-reopen-reason.enum';
import { Ticket } from '../../../../src/ticket/domain/entities/ticket';
import { WorkspaceTicketStatus } from '../../../../src/ticket-status/domain/entities/workspace-ticket-status';
import { PickupTicket } from '../../../../src/ticket/domain/services/ticket-pickup';
import { ReopenTicket } from '../../../../src/ticket/domain/services/ticket-reopen';
import { ChangeTicketStatus } from '../../../../src/ticket/domain/services/ticket-change-status';
import { ChangeTicketStatusCommand } from '../../../../src/ticket/application/commands/change-ticket-status.command';
import { BulkChangeStatusCommand } from '../../../../src/ticket/application/commands/bulk-change-status.command';
import { CreateComment } from '../../../../src/comment/domain/services/comment-create';
import { CreateCommentCommand } from '../../../../src/comment/application/commands/create-comment.command';
import { AuditAction } from '../../../../src/audit-log/domain/enums/audit-action.enum';
import { Workspace } from '../../../../src/workspace/domain/entities/workspace';
import { WorkspaceRole } from '../../../../src/workspace/domain/enums/workspace-role.enum';
import { ticketFiltersOf, TicketFilterDto } from '../../../../src/ticket/infrastructure/nest/dto/ticket-filter.dto';
import { MockCommentRepository } from '../../../mocks/mock-comment.repository';
import { MockWorkspaceRepository } from '../../../mocks/mock-workspace.repository';
import { FakeEventPublisher } from '../../../mocks/fake-event-publisher';
import { FakeIdGenerator } from '../../../mocks/fake-id-generator';
import { TicketWorld, WS_A, WS_B, makeTicket } from './ticket-security-fixtures';

/**
 * Every action that moves a ticket can name the workspace status it goes to (statusId), besides
 * its behaviour: the concrete status wins, both must agree, and only active ones are chosen.
 */
describe('Moving a ticket to a concrete workspace status', () => {
  let w: TicketWorld;

  const custom = (id: string, behaviour: TicketStatus, props: Partial<{ isActive: boolean; workspaceId: string }> = {}) =>
    new WorkspaceTicketStatus({
      id, workspaceId: props.workspaceId ?? WS_A, behaviour, name: id, color: 'blue', position: 20,
      isDefault: false, isActive: props.isActive ?? true, isSystem: false,
    });
  const defaultOf = async (behaviour: TicketStatus, workspaceId = WS_A) =>
    (await w.statuses().defaultFor(workspaceId, behaviour)).getId();
  const stored = async (id = 'ticket-a') => (await w.tickets.findById(id))!;
  const seedTicket = async (status: TicketStatus, assigneeId: string | null = null, statusId?: string): Promise<Ticket> => {
    await w.tickets.create(makeTicket({ id: 'ticket-a', status, assigneeId }));
    const ticket = await stored();
    ticket.statusId = statusId ?? await defaultOf(status);
    return ticket;
  };
  const statusCommand = (events = new FakeEventPublisher()) => new ChangeTicketStatusCommand(
    new ChangeTicketStatus(w.tickets, w.statuses()), w.tickets, w.ensurePermission(), events, w.auditLog(),
  );
  const base = { workspaceId: WS_A, workspaceName: 'A', workspaceSlug: 'a', isSystemAdmin: false };
  const move = (props: { status?: TicketStatus; statusId?: string; discardReason?: TicketDiscardReason; userId?: string }) =>
    statusCommand().execute({ ...base, ticketId: 'ticket-a', userId: 'agent-a', ...props });

  beforeEach(async () => {
    w = new TicketWorld();
    w.member('admin-a', WorkspaceRole.ADMIN);
    w.member('agent-a', WorkspaceRole.AGENT);
    await w.statuses().all(WS_A);
    await w.statuses().all(WS_B);
    await w.ticketStatuses.createMany([
      custom('testing', TicketStatus.IN_PROGRESS),
      custom('deployed', TicketStatus.RESOLVED),
      custom('duplicate', TicketStatus.DISCARDED),
      custom('retired', TicketStatus.IN_PROGRESS, { isActive: false }),
      custom('elsewhere', TicketStatus.IN_PROGRESS, { workspaceId: WS_B }),
    ]);
  });

  describe('changing the status', () => {
    it('moves between statuses of the same behaviour', async () => {
      await seedTicket(TicketStatus.IN_PROGRESS, 'agent-a');
      const result = await move({ statusId: 'testing' });
      expect(result).toMatchObject({ status: TicketStatus.IN_PROGRESS, statusId: 'testing' });
      expect((await stored()).statusId).toBe('testing');
    });

    it('takes the behaviour from the status, and lets both be sent when they agree', async () => {
      await seedTicket(TicketStatus.PENDING, 'agent-a');
      expect(await move({ status: TicketStatus.IN_PROGRESS, statusId: 'testing' })).toMatchObject({ statusId: 'testing' });
    });

    it('refuses a status and a behaviour that contradict each other', async () => {
      await seedTicket(TicketStatus.PENDING, 'agent-a');
      await expect(move({ status: TicketStatus.RESOLVED, statusId: 'testing' })).rejects.toMatchObject({ code: 'ticket-status-mismatch' });
    });

    it('refuses an unknown status, one of another workspace and a deactivated one', async () => {
      await seedTicket(TicketStatus.PENDING, 'agent-a');
      await expect(move({ statusId: 'nope' })).rejects.toMatchObject({ code: 'ticket-status-unknown' });
      await expect(move({ statusId: 'elsewhere' })).rejects.toMatchObject({ code: 'ticket-status-unknown' });
      await expect(move({ statusId: 'retired' })).rejects.toMatchObject({ code: 'ticket-status-inactive' });
      expect((await stored()).statusId).toBe(await defaultOf(TicketStatus.PENDING));
    });

    it('asks for one of the two', async () => {
      await seedTicket(TicketStatus.PENDING, 'agent-a');
      await expect(move({})).rejects.toMatchObject({ code: 'ticket-status-required' });
    });

    it('keeps the rules of the behaviour: a closed ticket is reopened, not moved to work', async () => {
      await seedTicket(TicketStatus.RESOLVED, 'agent-a');
      await expect(move({ statusId: 'testing' })).rejects.toThrow(/reopen/);
    });

    it('from one done status to another, it stays resolved by whoever resolved it and when', async () => {
      const ticket = await seedTicket(TicketStatus.RESOLVED, 'agent-a');
      const resolvedAt = new Date('2026-11-01T10:00:00Z');
      ticket.resolvedAt = resolvedAt;
      ticket.resolvedById = 'admin-a';
      await move({ statusId: 'deployed' });
      expect(await stored()).toMatchObject({ statusId: 'deployed', resolvedAt, resolvedById: 'admin-a' });
    });

    it('from one discarded status to another, the reason stays unless a new one is given', async () => {
      const ticket = await seedTicket(TicketStatus.DISCARDED, 'agent-a');
      ticket.discardReason = TicketDiscardReason.SPAM;
      // Moving a discarded ticket is for whoever may change discarded tickets
      await move({ statusId: 'duplicate', userId: 'admin-a' });
      expect(await stored()).toMatchObject({ statusId: 'duplicate', discardReason: TicketDiscardReason.SPAM });
    });

    it('a bulk change lands every ticket on the status asked for', async () => {
      await seedTicket(TicketStatus.PENDING, 'agent-a');
      const results = await new BulkChangeStatusCommand(statusCommand()).execute({
        ...base, ticketIds: ['ticket-a'], statusId: 'testing', userId: 'agent-a',
      });
      expect(results).toEqual([{ ticketId: 'ticket-a', success: true }]);
      expect((await stored()).statusId).toBe('testing');
    });

    it('tells the concrete statuses in its event', async () => {
      await seedTicket(TicketStatus.PENDING, 'agent-a');
      const events = new FakeEventPublisher();
      await statusCommand(events).execute({ ...base, ticketId: 'ticket-a', userId: 'agent-a', statusId: 'testing' });
      expect(events.events.find((e) => e.event === 'ticket.statusChanged')?.data)
        .toMatchObject({ oldStatusId: await defaultOf(TicketStatus.PENDING), newStatusId: 'testing' });
    });
  });

  it('a pickup goes to the status chosen', async () => {
    await seedTicket(TicketStatus.OPEN);
    const { ticket } = await new PickupTicket(w.tickets, w.statuses())
      .execute({ ticketId: 'ticket-a', workspaceId: WS_A, userId: 'agent-a', statusId: 'testing' });
    expect(ticket).toMatchObject({ status: TicketStatus.IN_PROGRESS, statusId: 'testing', assignees: agentAssignees('agent-a') });
  });

  it('a pickup refuses a status it cannot go to', async () => {
    await seedTicket(TicketStatus.OPEN);
    await expect(new PickupTicket(w.tickets, w.statuses())
      .execute({ ticketId: 'ticket-a', workspaceId: WS_A, userId: 'agent-a', statusId: 'duplicate' })).rejects.toThrow('Invalid pickup status');
  });

  it('a reopen goes back to the status chosen, and to the queue when nobody can take it', async () => {
    const ticket = await seedTicket(TicketStatus.RESOLVED, 'agent-a');
    ticket.resolvedAt = new Date();
    const reopen = new ReopenTicket(w.tickets, w.members, w.statuses());
    const props = { ticketId: 'ticket-a', workspaceId: WS_A, userId: 'admin-a', reason: TicketReopenReason.ISSUE_PERSISTS, note: 'The printer still prints blank pages.' };
    const { ticket: reopened } = await reopen.execute({ ...props, statusId: 'testing' });
    expect(reopened).toMatchObject({ status: TicketStatus.IN_PROGRESS, statusId: 'testing' });

    // Resolved again, and its assignee leaves the team: there is nobody for the status chosen
    reopened.status = TicketStatus.RESOLVED;
    reopened.statusId = await defaultOf(TicketStatus.RESOLVED);
    reopened.assignees = agentAssignees('gone');
    reopened.resolvedById = 'gone';
    const { ticket: queued } = await reopen.execute({ ...props, statusId: 'testing' });
    expect(queued).toMatchObject({ status: TicketStatus.OPEN, statusId: await defaultOf(TicketStatus.OPEN), assignees: [] });
  });

  it('the list filters by workspace statuses', () => {
    const dto = Object.assign(new TicketFilterDto(), { statusId: ['testing', 'deployed'] });
    expect(ticketFiltersOf(dto).statusIds).toEqual(['testing', 'deployed']);
  });

  describe('a comment sent as a status', () => {
    let comments: MockCommentRepository;
    let workspaces: MockWorkspaceRepository;

    beforeEach(async () => {
      comments = new MockCommentRepository();
      workspaces = new MockWorkspaceRepository();
      await workspaces.create(new Workspace({ id: WS_A, name: 'A', slug: 'a', description: '' }));
    });

    const send = (statusId: string | undefined, events = new FakeEventPublisher(), userId = 'agent-a') =>
      new CreateCommentCommand(
        new CreateComment(new FakeIdGenerator('comment'), comments),
        w.ensureTicketAccess(),
        w.tickets,
        workspaces,
        w.users,
        events,
        w.auditLog(),
        undefined,
        undefined,
        statusCommand(events),
      ).execute({ content: 'Deployed to production', ticketId: 'ticket-a', authorId: userId, workspaceSlug: 'a', isSystemAdmin: false, statusId });
    const commentsSaved = () => w.audit.entries.filter((e) => e.action === AuditAction.COMMENT_CREATED).length;

    it('moves the ticket once the comment is in, and tells it in that order', async () => {
      await seedTicket(TicketStatus.IN_PROGRESS, 'agent-a');
      const events = new FakeEventPublisher();
      const result = await send('deployed', events);
      expect(result.status).toMatchObject({ status: TicketStatus.RESOLVED, statusId: 'deployed' });
      expect(await stored()).toMatchObject({ statusId: 'deployed', resolvedById: 'agent-a' });
      const names = events.events.map((e) => e.event);
      expect(names.indexOf('comment.created')).toBeLessThan(names.indexOf('ticket.statusChanged'));
    });

    it('a refused status leaves no comment behind', async () => {
      await seedTicket(TicketStatus.IN_PROGRESS, 'agent-a');
      await expect(send('retired')).rejects.toMatchObject({ code: 'ticket-status-inactive' });
      await expect(send('duplicate')).rejects.toThrow('Discard reason is required');
      expect(commentsSaved()).toBe(0);
      expect((await stored()).status).toBe(TicketStatus.IN_PROGRESS);
    });

    it('somebody who cannot move the ticket cannot send a comment as a status either', async () => {
      w.member('client', WorkspaceRole.USER);
      const ticket = await seedTicket(TicketStatus.IN_PROGRESS, 'agent-a');
      ticket.reporterId = 'client';
      await expect(send('deployed', new FakeEventPublisher(), 'client')).rejects.toThrow();
      expect(commentsSaved()).toBe(0);
    });

    it('sent as the status it already has, nothing changes', async () => {
      await seedTicket(TicketStatus.IN_PROGRESS, 'agent-a', 'testing');
      const events = new FakeEventPublisher();
      const result = await send('testing', events);
      expect(result.status).toBeUndefined();
      expect(events.events.map((e) => e.event)).not.toContain('ticket.statusChanged');
    });

    it('a queued ticket sent as work goes to whoever answers it, when they may move it', async () => {
      await seedTicket(TicketStatus.OPEN);
      await send('testing', new FakeEventPublisher(), 'admin-a');
      expect(await stored()).toMatchObject({ statusId: 'testing', assignees: agentAssignees('admin-a') });
    });

    it('an agent who only sees their own tickets picks a queued one up instead: the comment is refused, not saved', async () => {
      await seedTicket(TicketStatus.OPEN);
      await expect(send('testing')).rejects.toThrow('Only the assignee can change the status of this ticket');
      expect(commentsSaved()).toBe(0);
    });
  });
});
