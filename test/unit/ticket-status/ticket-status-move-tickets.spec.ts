import { TicketStatus } from '../../../src/ticket/domain/enums/ticket-status.enum';
import { SeedDefaultTicketStatuses } from '../../../src/ticket-status/domain/services/ticket-status-seed';
import { CreateTicketStatus } from '../../../src/ticket-status/domain/services/ticket-status-create';
import { DeactivateTicketStatus } from '../../../src/ticket-status/domain/services/ticket-status-deactivate';
import { DeleteTicketStatus } from '../../../src/ticket-status/domain/services/ticket-status-delete';
import { AnnounceMovedTickets } from '../../../src/ticket-status/domain/services/ticket-status-announce-moves';
import { DeactivateTicketStatusCommand } from '../../../src/ticket-status/application/commands/deactivate-ticket-status.command';
import { DeleteTicketStatusCommand } from '../../../src/ticket-status/application/commands/delete-ticket-status.command';
import { WorkspaceMember } from '../../../src/workspace/domain/entities/workspace-member';
import { WorkspaceRole } from '../../../src/workspace/domain/enums/workspace-role.enum';
import { EnsureWorkspacePermission } from '../../../src/workspace/domain/services/workspace-ensure-permission';
import { AuditAction } from '../../../src/audit-log/domain/enums/audit-action.enum';
import { MockWorkspaceTicketStatusRepository } from '../../mocks/mock-workspace-ticket-status.repository';
import { MockWorkspaceMemberRepository } from '../../mocks/mock-workspace-member.repository';
import { MockAuditLogRepository } from '../../mocks/mock-audit-log.repository';
import { FakeIdGenerator } from '../../mocks/fake-id-generator';

// ws-1 starts with the six seeded statuses ("seeded-1" open ... "seeded-5" resolved, "seeded-6" discarded)
const OPEN = 'seeded-1';
const RESOLVED = 'seeded-5';

describe('Moving the tickets of a status deactivated or deleted', () => {
  let repository: MockWorkspaceTicketStatusRepository;
  let audit: MockAuditLogRepository;
  let events: { name: string; data: Record<string, unknown> }[];
  let ensurePermission: EnsureWorkspacePermission;
  let ids: FakeIdGenerator;

  beforeEach(async () => {
    repository = new MockWorkspaceTicketStatusRepository();
    await new SeedDefaultTicketStatuses(new FakeIdGenerator('seeded'), repository).execute('ws-1');
    audit = new MockAuditLogRepository();
    ids = new FakeIdGenerator('new');
    events = [];
    const members = new MockWorkspaceMemberRepository();
    await members.create(new WorkspaceMember({ id: 'm-1', workspaceId: 'ws-1', userId: 'admin', role: WorkspaceRole.ADMIN }));
    ensurePermission = new EnsureWorkspacePermission(members);
  });

  const add = (behaviour: TicketStatus, name: string) =>
    new CreateTicketStatus(ids, repository).execute({ workspaceId: 'ws-1', behaviour, name, color: 'teal' });
  const announce = () => new AnnounceMovedTickets(new FakeIdGenerator('audit'), audit, {
    emit: (name: string, data: unknown) => { events.push({ name, data: data as Record<string, unknown> }); },
  });
  const caller = { workspaceId: 'ws-1', userId: 'admin', isSystemAdmin: false, workspaceName: 'Acme', workspaceSlug: 'acme' };
  const deactivate = (id: string, moveTo?: string) =>
    new DeactivateTicketStatusCommand(new DeactivateTicketStatus(repository), ensurePermission, announce()).execute({ ...caller, id, moveTo });
  const remove = (id: string, moveTo?: string) =>
    new DeleteTicketStatusCommand(new DeleteTicketStatus(repository), ensurePermission, announce()).execute({ ...caller, id, moveTo });

  /** "Deployed" (resolved) with two tickets, one of them in the trash, and another resolved status to move them to. */
  const withTickets = async () => {
    const mine = await add(TicketStatus.RESOLVED, 'Deployed');
    const other = await add(TicketStatus.RESOLVED, 'Shipped');
    repository.tickets.push(
      { id: 't-1', workspaceId: 'ws-1', statusId: mine.getId(), name: 'Printer' },
      { id: 't-2', workspaceId: 'ws-1', statusId: mine.getId(), name: 'Old one', deleted: true },
      { id: 't-3', workspaceId: 'ws-1', statusId: OPEN, name: 'Untouched' },
    );
    return { mine, other };
  };

  describe('deactivating', () => {
    it('keeps the tickets on it when no status is given, and tells nothing about them', async () => {
      const { mine } = await withTickets();
      const result = await deactivate(mine.getId());

      expect(result).toMatchObject({ movedTo: null, moved: [] });
      expect(repository.tickets.map((t) => t.statusId)).toEqual([mine.getId(), mine.getId(), OPEN]);
      expect(audit.entries).toHaveLength(0);
      expect(events).toHaveLength(0);
    });

    it('moves them to the status given, then takes it out of use', async () => {
      const { mine, other } = await withTickets();
      const result = await deactivate(mine.getId(), other.getId());

      expect(result.movedTo!.getId()).toBe(other.getId());
      expect(result.moved.map((t) => t.id)).toEqual(['t-1', 't-2']);
      expect(repository.tickets.map((t) => t.statusId)).toEqual([other.getId(), other.getId(), OPEN]);
      expect((await repository.findById(mine.getId()))!.isActive).toBe(false);
    });

    it('moves them only to another active status of the same behaviour', async () => {
      const { mine } = await withTickets();
      const inactive = await add(TicketStatus.RESOLVED, 'Archived');
      await deactivate(inactive.getId());

      for (const moveTo of [OPEN, inactive.getId(), mine.getId(), 'missing']) {
        await expect(deactivate(mine.getId(), moveTo)).rejects.toMatchObject({ code: 'ticket-status-move-invalid' });
      }
      expect(repository.tickets[0].statusId).toBe(mine.getId());
      expect((await repository.findById(mine.getId()))!.isActive).toBe(true);
    });

    it('does not move them to a status deactivated meanwhile', async () => {
      const { mine, other } = await withTickets();
      const stale = (await repository.findById(mine.getId()))!;
      await deactivate(other.getId());

      await expect(repository.deactivate(stale, other.getId())).rejects.toMatchObject({ code: 'ticket-status-move-unavailable' });
      expect(repository.tickets[0].statusId).toBe(mine.getId());
    });
  });

  describe('the history and the webhooks', () => {
    it('writes a status change in the history of every ticket moved, the one in the trash too', async () => {
      const { mine, other } = await withTickets();
      await deactivate(mine.getId(), other.getId());

      expect(audit.entries.map((e) => [e.action, e.entityType, e.entityId, e.userId, e.category])).toEqual([
        [AuditAction.TICKET_STATUS_CHANGED, 'ticket', 't-1', 'admin', 'ticket'],
        [AuditAction.TICKET_STATUS_CHANGED, 'ticket', 't-2', 'admin', 'ticket'],
      ]);
      expect(audit.entries[0].metadata).toEqual({
        ticketName: 'Printer',
        before: { status: TicketStatus.RESOLVED },
        after: { status: TicketStatus.RESOLVED },
        beforeStatusId: mine.getId(),
        afterStatusId: other.getId(),
        beforeStatusName: 'Deployed',
        afterStatusName: 'Shipped',
        reason: 'status-deactivated',
      });
    });

    it('tells webhooks and open screens about each ticket not in the trash, quietly', async () => {
      const { mine, other } = await withTickets();
      await deactivate(mine.getId(), other.getId());

      expect(events).toHaveLength(1);
      expect(events[0]).toEqual({
        name: 'ticket.statusChanged',
        data: {
          ticketId: 't-1',
          ticketName: 'Printer',
          oldStatus: TicketStatus.RESOLVED,
          newStatus: TicketStatus.RESOLVED,
          oldStatusId: mine.getId(),
          newStatusId: other.getId(),
          changedById: 'admin',
          workspaceId: 'ws-1',
          workspaceName: 'Acme',
          workspaceSlug: 'acme',
          quiet: true,
        },
      });
    });

    it('keeps the name of a deleted status, which can no longer be looked up', async () => {
      const { mine, other } = await withTickets();
      const result = await remove(mine.getId(), other.getId());

      expect(result.moved).toHaveLength(2);
      expect(audit.entries.map((e) => e.metadata?.reason)).toEqual(['status-deleted', 'status-deleted']);
      expect(audit.entries[0].metadata).toMatchObject({ beforeStatusName: 'Deployed', afterStatusName: 'Shipped' });
      expect(events[0].data).toMatchObject({ formerStatusName: 'Deployed', quiet: true });
    });

    it('keeps the name a built-in status has', async () => {
      const mine = await add(TicketStatus.RESOLVED, 'Deployed');
      repository.tickets.push({ id: 't-1', workspaceId: 'ws-1', statusId: mine.getId(), name: 'Printer' });
      await remove(mine.getId(), RESOLVED);

      expect(audit.entries[0].metadata).toMatchObject({ beforeStatusName: 'Deployed', afterStatusName: 'Resolved' });
    });

    it('tells nothing when the status had no tickets', async () => {
      const mine = await add(TicketStatus.RESOLVED, 'Deployed');
      await remove(mine.getId());
      const other = await add(TicketStatus.RESOLVED, 'Shipped');
      await deactivate(other.getId(), RESOLVED);

      expect(audit.entries).toHaveLength(0);
      expect(events).toHaveLength(0);
    });
  });
});
