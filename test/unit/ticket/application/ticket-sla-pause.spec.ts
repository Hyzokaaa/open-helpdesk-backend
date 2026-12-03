import { TicketStatus } from '../../../../src/ticket/domain/enums/ticket-status.enum';
import { WorkspaceTicketStatus } from '../../../../src/ticket-status/domain/entities/workspace-ticket-status';
import { applyStatus } from '../../../../src/ticket/domain/ticket-status-apply';
import { RecordTicketReply } from '../../../../src/ticket/domain/services/ticket-record-reply';
import { RecordTicketReplyCommand } from '../../../../src/ticket/application/commands/record-ticket-reply.command';
import { IsWorkspaceTeamMember } from '../../../../src/workspace/domain/services/workspace-is-team-member';
import { WorkspaceRole } from '../../../../src/workspace/domain/enums/workspace-role.enum';
import { StatusChangedEvent } from '../../../../src/email/domain/events';
import { FakeEventPublisher } from '../../../mocks/fake-event-publisher';
import { TicketWorld, WS_A, makeTicket } from './ticket-security-fixtures';

/**
 * Waiting on the customer stops the SLA clock: the deadlines move by the time it was stopped. A
 * reply records the team's first response, or takes a ticket waiting on the customer back to work.
 */
describe('The SLA clock while a ticket waits', () => {
  let w: TicketWorld;
  const at = (minutes: number) => new Date(Date.UTC(2026, 10, 25, 10, minutes));
  const status = async (behaviour: TicketStatus) => w.statuses().defaultFor(WS_A, behaviour);
  const stored = async () => (await w.tickets.findById('ticket-a'))!;
  const seed = async (behaviour: TicketStatus, assigneeId: string | null = 'agent-a') => {
    await w.tickets.create(makeTicket({ id: 'ticket-a', status: behaviour, assigneeId, reporterId: 'client' }));
    const ticket = await stored();
    ticket.statusId = (await status(behaviour)).getId();
    return ticket;
  };

  beforeEach(async () => {
    w = new TicketWorld();
    w.member('agent-a', WorkspaceRole.AGENT);
    w.member('client', WorkspaceRole.USER);
    w.member('other-client', WorkspaceRole.USER);
    await w.statuses().all(WS_A);
  });

  describe('applyStatus', () => {
    it('stops the clock on entering waiting and adds the time stopped on leaving', async () => {
      const ticket = await seed(TicketStatus.IN_PROGRESS);
      applyStatus(ticket, await status(TicketStatus.WAITING), at(0));
      expect(ticket.slaPausedAt).toEqual(at(0));

      applyStatus(ticket, await status(TicketStatus.IN_PROGRESS), at(30));
      expect(ticket).toMatchObject({ slaPausedAt: null, slaPausedSeconds: 30 * 60 });

      // A second wait adds to the first
      applyStatus(ticket, await status(TicketStatus.WAITING), at(40));
      applyStatus(ticket, await status(TicketStatus.RESOLVED), at(50));
      expect(ticket).toMatchObject({ slaPausedAt: null, slaPausedSeconds: 40 * 60 });
    });

    it('keeps the clock stopped from one waiting status to another', async () => {
      const ticket = await seed(TicketStatus.IN_PROGRESS);
      const approval = new WorkspaceTicketStatus({
        id: 'approval', workspaceId: WS_A, behaviour: TicketStatus.WAITING, name: 'Pending approval', color: 'purple',
        position: 9, isDefault: false, isActive: true, isSystem: false,
      });
      applyStatus(ticket, await status(TicketStatus.WAITING), at(0));
      applyStatus(ticket, approval, at(20));
      expect(ticket).toMatchObject({ statusId: 'approval', slaPausedAt: at(0), slaPausedSeconds: 0 });
    });

    it('leaves the clock alone between statuses that do not wait', async () => {
      const ticket = await seed(TicketStatus.PENDING);
      applyStatus(ticket, await status(TicketStatus.IN_PROGRESS), at(5));
      expect(ticket).toMatchObject({ slaPausedAt: null, slaPausedSeconds: 0 });
    });
  });

  describe('a reply', () => {
    const record = (events = new FakeEventPublisher()) => new RecordTicketReplyCommand(
      new RecordTicketReply(w.tickets, new IsWorkspaceTeamMember(w.members, w.users), w.statuses()),
      events,
      w.auditLog(),
    );
    const reply = (authorId: string, events?: FakeEventPublisher) =>
      record(events).execute({ ticketId: 'ticket-a', authorId, workspaceName: 'A', workspaceSlug: 'a', source: 'portal' });

    it('from the team is the first response, once', async () => {
      await seed(TicketStatus.IN_PROGRESS);
      await reply('agent-a');
      const first = (await stored()).firstResponseAt;
      expect(first).toBeInstanceOf(Date);
      await reply('agent-a');
      expect((await stored()).firstResponseAt).toBe(first);
    });

    it('from a customer is never the first response, whoever of them writes', async () => {
      await seed(TicketStatus.IN_PROGRESS);
      await reply('client');
      await reply('other-client');
      // Somebody who is not a member (an email sender) is a customer too
      await reply('stranger');
      expect((await stored()).firstResponseAt).toBeNull();
    });

    it('from a customer takes a ticket waiting on them back to the default in-progress status, with the same assignee', async () => {
      const ticket = await seed(TicketStatus.IN_PROGRESS);
      applyStatus(ticket, await status(TicketStatus.WAITING), at(0));
      const events = new FakeEventPublisher();

      await reply('client', events);

      const after = await stored();
      expect(after).toMatchObject({ status: TicketStatus.IN_PROGRESS, statusId: (await status(TicketStatus.IN_PROGRESS)).getId(), assigneeId: 'agent-a', slaPausedAt: null });
      expect(after.slaPausedSeconds).toBeGreaterThan(0);
      const event = events.events.find((e) => e.event === 'ticket.statusChanged')!.data as StatusChangedEvent;
      expect(event).toMatchObject({ oldStatus: TicketStatus.WAITING, newStatus: TicketStatus.IN_PROGRESS, changedById: 'client' });
      expect(w.audit.entries.find((e) => e.action === 'ticket-status-changed')).toMatchObject({ source: 'portal', userId: 'client', metadata: { reason: 'customer-reply' } });
    });

    it('from the team leaves a waiting ticket waiting', async () => {
      const ticket = await seed(TicketStatus.IN_PROGRESS);
      applyStatus(ticket, await status(TicketStatus.WAITING), at(0));
      await reply('agent-a');
      expect((await stored()).status).toBe(TicketStatus.WAITING);
    });

    it('from a customer changes nothing on a ticket that is not waiting', async () => {
      await seed(TicketStatus.PENDING);
      const events = new FakeEventPublisher();
      await reply('client', events);
      expect((await stored()).status).toBe(TicketStatus.PENDING);
      expect(events.events).toEqual([]);
    });
  });
});
