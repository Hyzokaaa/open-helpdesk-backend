import { TicketStatus } from '../../../src/ticket/domain/enums/ticket-status.enum';
import { SeedDefaultTicketStatuses } from '../../../src/ticket-status/domain/services/ticket-status-seed';
import { CreateTicketStatus } from '../../../src/ticket-status/domain/services/ticket-status-create';
import { UpdateTicketStatus } from '../../../src/ticket-status/domain/services/ticket-status-update';
import { ReorderTicketStatuses } from '../../../src/ticket-status/domain/services/ticket-status-reorder';
import { DeactivateTicketStatus } from '../../../src/ticket-status/domain/services/ticket-status-deactivate';
import { ActivateTicketStatus } from '../../../src/ticket-status/domain/services/ticket-status-activate';
import { DeleteTicketStatus } from '../../../src/ticket-status/domain/services/ticket-status-delete';
import { CreateTicketStatusCommand } from '../../../src/ticket-status/application/commands/create-ticket-status.command';
import { UpdateTicketStatusCommand } from '../../../src/ticket-status/application/commands/update-ticket-status.command';
import { ReorderTicketStatusesCommand } from '../../../src/ticket-status/application/commands/reorder-ticket-statuses.command';
import { DeactivateTicketStatusCommand } from '../../../src/ticket-status/application/commands/deactivate-ticket-status.command';
import { ActivateTicketStatusCommand } from '../../../src/ticket-status/application/commands/activate-ticket-status.command';
import { DeleteTicketStatusCommand } from '../../../src/ticket-status/application/commands/delete-ticket-status.command';
import { TicketStatusCatalog } from '../../../src/ticket-status/domain/ticket-status-catalog';
import { ListTicketStatusesQuery } from '../../../src/ticket-status/application/queries/list-ticket-statuses.query';
import { WorkspaceMember } from '../../../src/workspace/domain/entities/workspace-member';
import { WorkspaceRole } from '../../../src/workspace/domain/enums/workspace-role.enum';
import { EnsureWorkspacePermission } from '../../../src/workspace/domain/services/workspace-ensure-permission';
import { AccessDeniedError } from '../../../src/shared/domain/errors';
import { MockWorkspaceTicketStatusRepository } from '../../mocks/mock-workspace-ticket-status.repository';
import { MockWorkspaceMemberRepository } from '../../mocks/mock-workspace-member.repository';
import { FakeIdGenerator } from '../../mocks/fake-id-generator';
import { MockAuditLogRepository } from '../../mocks/mock-audit-log.repository';
import { AnnounceMovedTickets } from '../../../src/ticket-status/domain/services/ticket-status-announce-moves';

describe('Ticket status permissions', () => {
  let statuses: MockWorkspaceTicketStatusRepository;
  let ensurePermission: EnsureWorkspacePermission;

  beforeEach(async () => {
    statuses = new MockWorkspaceTicketStatusRepository();
    await new SeedDefaultTicketStatuses(new FakeIdGenerator('seeded'), statuses).execute('ws-1');
    const members = new MockWorkspaceMemberRepository();
    for (const role of Object.values(WorkspaceRole)) {
      await members.create(new WorkspaceMember({ id: `m-${role}`, workspaceId: 'ws-1', userId: role, role }));
    }
    ensurePermission = new EnsureWorkspacePermission(members);
  });

  const as = (userId: string) => ({ workspaceId: 'ws-1', userId, isSystemAdmin: false });
  const workspace = { workspaceName: 'Acme', workspaceSlug: 'acme' };
  const announce = () => new AnnounceMovedTickets(new FakeIdGenerator('audit'), new MockAuditLogRepository(), { emit: () => undefined });

  /** Every change, as somebody: none may go through without managing the workspace's settings. */
  const changes = (userId: string) => [
    () => new CreateTicketStatusCommand(new CreateTicketStatus(new FakeIdGenerator('new'), statuses), ensurePermission)
      .execute({ ...as(userId), behaviour: TicketStatus.OPEN, name: 'Triage', color: 'red' }),
    () => new UpdateTicketStatusCommand(new UpdateTicketStatus(statuses), ensurePermission).execute({ ...as(userId), id: 'seeded-1', name: 'Inbox' }),
    () => new ReorderTicketStatusesCommand(new ReorderTicketStatuses(statuses), ensurePermission)
      .execute({ ...as(userId), ids: ['seeded-1', 'seeded-2', 'seeded-3', 'seeded-4', 'seeded-5', 'seeded-6'] }),
    () => new DeactivateTicketStatusCommand(new DeactivateTicketStatus(statuses), ensurePermission, announce()).execute({ ...as(userId), ...workspace, id: 'seeded-1' }),
    () => new ActivateTicketStatusCommand(new ActivateTicketStatus(statuses), ensurePermission).execute({ ...as(userId), id: 'seeded-1' }),
    () => new DeleteTicketStatusCommand(new DeleteTicketStatus(statuses), ensurePermission, announce()).execute({ ...as(userId), ...workspace, id: 'seeded-1' }),
  ];

  it.each([WorkspaceRole.SUPERVISOR, WorkspaceRole.AGENT, WorkspaceRole.USER, 'stranger'])('refuses every change to %s', async (userId) => {
    for (const change of changes(userId)) await expect(change()).rejects.toThrow(AccessDeniedError);
    expect(statuses.statuses.find((s) => s.getId() === 'seeded-1')!.name).toBe('Open');
  });

  it('lets an admin and a system admin manage them', async () => {
    await expect(changes(WorkspaceRole.ADMIN)[0]()).resolves.toBeDefined();
    await expect(new UpdateTicketStatusCommand(new UpdateTicketStatus(statuses), ensurePermission)
      .execute({ workspaceId: 'ws-1', userId: 'not-a-member', isSystemAdmin: true, id: 'seeded-1', name: 'Inbox' })).resolves.toBeDefined();
  });

  it('lists them for every member, and the ticket counts only for those who manage them', async () => {
    statuses.tickets.push({ id: 't-1', workspaceId: 'ws-1', statusId: 'seeded-1' });
    const list = new ListTicketStatusesQuery(statuses, new TicketStatusCatalog(statuses, new FakeIdGenerator('late')), ensurePermission);

    const forUser = await list.execute(as(WorkspaceRole.USER));
    expect(forUser.map((s) => s.behaviour)).toEqual([
      TicketStatus.OPEN, TicketStatus.PENDING, TicketStatus.IN_PROGRESS, TicketStatus.WAITING, TicketStatus.RESOLVED, TicketStatus.DISCARDED,
    ]);
    expect(forUser[0]).not.toHaveProperty('ticketCount');

    const forAdmin = await list.execute(as(WorkspaceRole.ADMIN));
    expect(forAdmin.map((s) => s.ticketCount)).toEqual([1, 0, 0, 0, 0, 0]);

    await expect(list.execute(as('stranger'))).rejects.toThrow(AccessDeniedError);
  });

  it('gives a workspace made without its statuses the defaults when they are listed', async () => {
    const members = new MockWorkspaceMemberRepository();
    await members.create(new WorkspaceMember({ id: 'm', workspaceId: 'ws-new', userId: 'admin', role: WorkspaceRole.ADMIN }));
    const list = new ListTicketStatusesQuery(statuses, new TicketStatusCatalog(statuses, new FakeIdGenerator('late')), new EnsureWorkspacePermission(members));

    const listed = await list.execute({ workspaceId: 'ws-new', userId: 'admin', isSystemAdmin: false });

    expect(listed.map((s) => s.behaviour)).toEqual([
      TicketStatus.OPEN, TicketStatus.PENDING, TicketStatus.IN_PROGRESS, TicketStatus.WAITING, TicketStatus.RESOLVED, TicketStatus.DISCARDED,
    ]);
    expect(listed.every((s) => s.isDefault && s.isSystem)).toBe(true);
    await list.execute({ workspaceId: 'ws-new', userId: 'admin', isSystemAdmin: false });
    expect(statuses.statuses.filter((s) => s.workspaceId === 'ws-new')).toHaveLength(6);
  });
});
