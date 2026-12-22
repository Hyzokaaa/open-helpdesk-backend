import { agentAssignees } from '../../../../src/ticket/domain/ticket-assignees';
import { EnsureTicketAccess } from '../../../../src/ticket/domain/services/ticket-ensure-access';
import { EnsureWorkspacePermission } from '../../../../src/workspace/domain/services/workspace-ensure-permission';
import { Ticket } from '../../../../src/ticket/domain/entities/ticket';
import { TicketParticipant } from '../../../../src/ticket/domain/entities/ticket-participant';
import { WorkspaceMember } from '../../../../src/workspace/domain/entities/workspace-member';
import { WorkspaceRole } from '../../../../src/workspace/domain/enums/workspace-role.enum';
import { ParticipantRole } from '../../../../src/ticket/domain/enums/participant-role.enum';
import { AccessDeniedError, DomainValidationError, EntityNotFoundError } from '../../../../src/shared/domain/errors';
import { TicketPriority } from '../../../../src/ticket/domain/enums/ticket-priority.enum';
import { TicketStatus } from '../../../../src/ticket/domain/enums/ticket-status.enum';

import { MockTicketRepository } from '../../../mocks/mock-ticket.repository';
import { MockTicketParticipantRepository } from '../../../mocks/mock-ticket-participant.repository';
import { MockWorkspaceMemberRepository } from '../../../mocks/mock-workspace-member.repository';

function makeTicket(overrides: Partial<{ id: string; workspaceId: string; reporterId: string; assigneeId: string | null; status: string }> = {}) {
  return new Ticket({
    id: overrides.id ?? 'ticket-1',
    name: 'Test',
    description: '',
    priority: TicketPriority.MEDIUM,
    status: (overrides.status as TicketStatus) ?? TicketStatus.PENDING,
    statusId: 'status-seeded',
    categoryId: 'cat-issue',
    workspaceId: overrides.workspaceId ?? 'ws-1',
    reporterId: overrides.reporterId ?? 'creator-1',
    assignees: agentAssignees(overrides.assigneeId ?? null),
    ticketNumber: 1,
    tagIds: [],
    customFields: {},
    discardReason: null,
    firstResponseAt: null,
    resolvedAt: null,
    firstResponseBreached: false,
    resolutionBreached: false,
    resolvedById: null,
    createdAt: null,
    deletedAt: null,
  });
}

function makeMember(userId: string, role: WorkspaceRole, workspaceId = 'ws-1') {
  return new WorkspaceMember({ id: `mem-${userId}`, workspaceId, userId, role });
}

function makeParticipant(ticketId: string, userId: string, role = ParticipantRole.FOLLOWER) {
  return new TicketParticipant({ id: `part-${userId}`, ticketId, userId, role });
}

describe('EnsureTicketAccess', () => {
  let ticketRepo: MockTicketRepository;
  let participantRepo: MockTicketParticipantRepository;
  let memberRepo: MockWorkspaceMemberRepository;
  let service: EnsureTicketAccess;

  beforeEach(() => {
    ticketRepo = new MockTicketRepository();
    participantRepo = new MockTicketParticipantRepository();
    memberRepo = new MockWorkspaceMemberRepository();
    const ensurePermission = new EnsureWorkspacePermission(memberRepo);
    service = new EnsureTicketAccess(ticketRepo, ensurePermission, participantRepo);
  });

  it('should return full for system admin', async () => {
    await ticketRepo.create(makeTicket());

    const result = await service.execute({
      ticketId: 'ticket-1', userId: 'admin', workspaceId: 'ws-1', isSystemAdmin: true,
    });
    expect(result).toBe('full');
  });

  it('should return full for admin/supervisor role (TICKET_VIEW permission)', async () => {
    memberRepo.seed(makeMember('admin-user', WorkspaceRole.ADMIN));
    await ticketRepo.create(makeTicket());

    const result = await service.execute({
      ticketId: 'ticket-1', userId: 'admin-user', workspaceId: 'ws-1', isSystemAdmin: false,
    });
    expect(result).toBe('full');
  });

  it('should return full for agent assigned to ticket', async () => {
    memberRepo.seed(makeMember('agent-1', WorkspaceRole.AGENT));
    await ticketRepo.create(makeTicket({ assigneeId: 'agent-1' }));

    const result = await service.execute({
      ticketId: 'ticket-1', userId: 'agent-1', workspaceId: 'ws-1', isSystemAdmin: false,
    });
    expect(result).toBe('full');
  });

  it('should return full for agent when ticket is open', async () => {
    memberRepo.seed(makeMember('agent-1', WorkspaceRole.AGENT));
    await ticketRepo.create(makeTicket({ status: 'open' }));

    const result = await service.execute({
      ticketId: 'ticket-1', userId: 'agent-1', workspaceId: 'ws-1', isSystemAdmin: false,
    });
    expect(result).toBe('full');
  });

  it('should return full for reporter who created the ticket', async () => {
    memberRepo.seed(makeMember('reporter-1', WorkspaceRole.USER));
    await ticketRepo.create(makeTicket({ reporterId: 'reporter-1' }));

    const result = await service.execute({
      ticketId: 'ticket-1', userId: 'reporter-1', workspaceId: 'ws-1', isSystemAdmin: false,
    });
    expect(result).toBe('full');
  });

  it('should return readonly for agent who is only a follower', async () => {
    memberRepo.seed(makeMember('agent-2', WorkspaceRole.AGENT));
    await ticketRepo.create(makeTicket({ assigneeId: 'agent-1' }));
    participantRepo.seed(makeParticipant('ticket-1', 'agent-2'));

    const result = await service.execute({
      ticketId: 'ticket-1', userId: 'agent-2', workspaceId: 'ws-1', isSystemAdmin: false,
    });
    expect(result).toBe('readonly');
  });

  it('should throw AccessDeniedError for agent with no access at all', async () => {
    memberRepo.seed(makeMember('agent-3', WorkspaceRole.AGENT));
    await ticketRepo.create(makeTicket({ assigneeId: 'agent-1' }));

    await expect(
      service.execute({ ticketId: 'ticket-1', userId: 'agent-3', workspaceId: 'ws-1', isSystemAdmin: false }),
    ).rejects.toThrow(AccessDeniedError);
  });

  it('ensureFull should pass for full access', async () => {
    memberRepo.seed(makeMember('agent-1', WorkspaceRole.AGENT));
    await ticketRepo.create(makeTicket({ assigneeId: 'agent-1' }));

    await expect(
      service.ensureFull({ ticketId: 'ticket-1', userId: 'agent-1', workspaceId: 'ws-1', isSystemAdmin: false }),
    ).resolves.toBeUndefined();
  });

  it('ensureFull should throw for readonly access', async () => {
    memberRepo.seed(makeMember('agent-2', WorkspaceRole.AGENT));
    await ticketRepo.create(makeTicket({ assigneeId: 'agent-1' }));
    participantRepo.seed(makeParticipant('ticket-1', 'agent-2'));

    await expect(
      service.ensureFull({ ticketId: 'ticket-1', userId: 'agent-2', workspaceId: 'ws-1', isSystemAdmin: false }),
    ).rejects.toThrow(AccessDeniedError);
  });

  it('gives collaborators what followers get until their role is decided', async () => {
    memberRepo.seed(makeMember('agent-2', WorkspaceRole.AGENT));
    await ticketRepo.create(makeTicket({ assigneeId: 'agent-1' }));
    participantRepo.seed(makeParticipant('ticket-1', 'agent-2', ParticipantRole.COLLABORATOR));

    const result = await service.execute({ ticketId: 'ticket-1', userId: 'agent-2', workspaceId: 'ws-1', isSystemAdmin: false });
    expect(result).toBe('readonly');
  });

  it('lets read-only participants contribute, but not anyone without access', async () => {
    memberRepo.seed(makeMember('agent-2', WorkspaceRole.AGENT));
    memberRepo.seed(makeMember('agent-3', WorkspaceRole.AGENT));
    await ticketRepo.create(makeTicket({ assigneeId: 'agent-1' }));
    participantRepo.seed(makeParticipant('ticket-1', 'agent-2'));

    await expect(
      service.ensureCanContribute({ ticketId: 'ticket-1', userId: 'agent-2', workspaceId: 'ws-1', isSystemAdmin: false }),
    ).resolves.toBe('readonly');
    await expect(
      service.ensureCanContribute({ ticketId: 'ticket-1', userId: 'agent-3', workspaceId: 'ws-1', isSystemAdmin: false }),
    ).rejects.toThrow(AccessDeniedError);
  });

  describe('tickets outside the workspace', () => {
    it('does not grant a workspace admin access to a ticket of another workspace', async () => {
      memberRepo.seed(makeMember('admin-user', WorkspaceRole.ADMIN));
      await ticketRepo.create(makeTicket({ workspaceId: 'ws-2' }));

      await expect(
        service.execute({ ticketId: 'ticket-1', userId: 'admin-user', workspaceId: 'ws-1', isSystemAdmin: false }),
      ).rejects.toThrow(EntityNotFoundError);
    });

    it('does not grant a user access to a ticket of another workspace', async () => {
      memberRepo.seed(makeMember('user-1', WorkspaceRole.USER));
      await ticketRepo.create(makeTicket({ workspaceId: 'ws-2', reporterId: 'someone-else' }));

      await expect(
        service.execute({ ticketId: 'ticket-1', userId: 'user-1', workspaceId: 'ws-1', isSystemAdmin: false }),
      ).rejects.toThrow(EntityNotFoundError);
    });

    it('does not grant access to a ticket that does not exist', async () => {
      memberRepo.seed(makeMember('user-1', WorkspaceRole.USER));

      await expect(
        service.execute({ ticketId: 'missing', userId: 'user-1', workspaceId: 'ws-1', isSystemAdmin: false }),
      ).rejects.toThrow(EntityNotFoundError);
    });
  });
  describe('a ticket asked for by someone of the team', () => {
    const viewer = (userId: string) => service.viewer({ ticketId: 'ticket-1', userId, workspaceId: 'ws-1', isSystemAdmin: false });

    it('an agent who asked for it reads and answers it, without editing it or seeing its internal notes', async () => {
      memberRepo.seed(makeMember('asker', WorkspaceRole.AGENT));
      await ticketRepo.create(makeTicket({ reporterId: 'asker', assigneeId: 'agent-2', status: TicketStatus.IN_PROGRESS }));
      expect(await viewer('asker')).toEqual({ level: 'readonly', isTeam: false, isStaff: true, asRequester: true });
    });

    it('still sees no internal notes when following it; sees them when collaborating on it', async () => {
      memberRepo.seed(makeMember('asker', WorkspaceRole.AGENT));
      await ticketRepo.create(makeTicket({ reporterId: 'asker', assigneeId: 'agent-2', status: TicketStatus.IN_PROGRESS }));
      participantRepo.seed(makeParticipant('ticket-1', 'asker'));
      expect(await viewer('asker')).toMatchObject({ level: 'readonly', isTeam: false });
      await ticketRepo.create(makeTicket({ id: 'ticket-2', reporterId: 'asker', assigneeId: 'agent-2', status: TicketStatus.IN_PROGRESS }));
      participantRepo.seed(makeParticipant('ticket-2', 'asker', ParticipantRole.COLLABORATOR));
      expect(await service.viewer({ ticketId: 'ticket-2', userId: 'asker', workspaceId: 'ws-1', isSystemAdmin: false })).toMatchObject({ isTeam: true });
    });

    it('can take it while it waits in the queue, still without its internal notes', async () => {
      memberRepo.seed(makeMember('asker', WorkspaceRole.AGENT));
      await ticketRepo.create(makeTicket({ reporterId: 'asker', assigneeId: null, status: TicketStatus.OPEN }));
      expect(await viewer('asker')).toMatchObject({ level: 'full', isTeam: false });
    });

    it('is the team on it once it is assigned to them', async () => {
      memberRepo.seed(makeMember('asker', WorkspaceRole.AGENT));
      await ticketRepo.create(makeTicket({ reporterId: 'asker', assigneeId: 'asker', status: TicketStatus.IN_PROGRESS }));
      expect(await viewer('asker')).toEqual({ level: 'full', isTeam: true, isStaff: true });
    });

    it.each([WorkspaceRole.ADMIN, WorkspaceRole.SUPERVISOR])('a %s who asked for it keeps seeing and managing everything', async (role) => {
      memberRepo.seed(makeMember('asker', role));
      await ticketRepo.create(makeTicket({ reporterId: 'asker', assigneeId: 'agent-2', status: TicketStatus.IN_PROGRESS }));
      expect(await viewer('asker')).toEqual({ level: 'full', isTeam: true, isStaff: true });
    });

    it('an agent who asked for it cannot make themselves follow it; an admin who asked for it can', async () => {
      memberRepo.seed(makeMember('asker', WorkspaceRole.AGENT));
      memberRepo.seed(makeMember('boss', WorkspaceRole.ADMIN));
      await ticketRepo.create(makeTicket({ reporterId: 'asker', assigneeId: 'agent-2', status: TicketStatus.IN_PROGRESS }));
      await expect(service.ensureCanFollowThemselves({ ticketId: 'ticket-1', userId: 'asker', workspaceId: 'ws-1', isSystemAdmin: false }))
        .rejects.toThrow(DomainValidationError);
      await ticketRepo.create(makeTicket({ id: 'ticket-2', reporterId: 'boss', assigneeId: 'agent-2', status: TicketStatus.IN_PROGRESS }));
      await expect(service.ensureCanFollowThemselves({ ticketId: 'ticket-2', userId: 'boss', workspaceId: 'ws-1', isSystemAdmin: false }))
        .resolves.toBeUndefined();
    });
  });
});
