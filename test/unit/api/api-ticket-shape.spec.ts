import { EVERY_FEATURE } from '../../helpers/workspace-features';
import { MockDepartmentRepository } from '../../mocks/mock-department.repository';
import { MockTicketTeamParticipantRepository } from '../../mocks/mock-ticket-participant.repository';
import { MockTeamMemberRepository, MockTeamRepository } from '../../mocks/mock-team.repository';
import { MockTicketAiResultRepository } from '../../mocks/mock-ticket-ai-result.repository';
import { ApiController } from '../../../src/api/infrastructure/nest/controllers/api.controller';
import { Workspace } from '../../../src/workspace/domain/entities/workspace';
import { WorkspaceRole } from '../../../src/workspace/domain/enums/workspace-role.enum';
import { TicketStatus } from '../../../src/ticket/domain/enums/ticket-status.enum';
import { AuthUser } from '../../../src/shared/nest/strategies/jwt.strategy';
import { MockOrganizationRepository } from '../../mocks/mock-organization.repository';
import { MockWorkspaceRepository } from '../../mocks/mock-workspace.repository';
import { MockSystemLanguageSettingsRepository } from '../../mocks/mock-system-language-settings.repository';
import { FakeEventPublisher } from '../../mocks/fake-event-publisher';
import { FakePasswordHasher } from '../../mocks/fake-password-hasher';
import { TicketWorld, WS_A, makeTicket } from '../ticket/application/ticket-security-fixtures';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { UpdateApiTicketRequest } from '../../../src/api/infrastructure/nest/dto/update-api-ticket.request';
import { TicketCustomerNotice } from '../../../src/ticket/domain/enums/ticket-customer-notice.enum';

/** GET /api/v1/tickets and /tickets/:id keep the shape they are documented with. */
describe('Public API: the shape of a ticket', () => {
  let w: TicketWorld;
  let api: ApiController;

  const key: AuthUser = {
    userId: 'admin-a', email: 'admin-a@example.com', isSystemAdmin: false, isEmailVerified: true,
    workspaceId: WS_A, apiKeyId: 'key-1', apiKeyScopes: ['tickets:read'],
  };

  beforeEach(async () => {
    w = new TicketWorld();
    const workspaces = new MockWorkspaceRepository();
    await workspaces.create(new Workspace({ id: WS_A, name: 'Acme Support', slug: 'acme', description: '' }));
    w.member('admin-a', WorkspaceRole.ADMIN);
    await w.tickets.create(makeTicket({ id: 'ticket-a', status: TicketStatus.OPEN }));
    // In the workspace's open status, renamed
    const open = await w.statuses().defaultFor(WS_A, TicketStatus.OPEN);
    w.ticketStatuses.statuses.find((s) => s.getId() === open.getId())!.name = 'Triage';
    (await w.tickets.findById('ticket-a'))!.statusId = open.getId();

    const stub = {} as any;
    api = new ApiController(
      w.tickets as any, w.ticketStatuses as any, w.portalAccesses as any, stub, workspaces as any,
      { findByWorkspaceId: async () => null } as any, w.members as any, w.users as any,
      new MockSystemLanguageSettingsRepository() as any, w.ids as any, new FakeEventPublisher() as any, w.audit as any,
      { findByWorkspaceId: async () => [] } as any, stub, new FakePasswordHasher() as any, w.participants as any,
      stub, stub, new MockOrganizationRepository() as any, { get: () => undefined } as any,
      new MockTicketAiResultRepository() as any,
      new MockTeamRepository() as any,
      new MockTeamMemberRepository() as any,
      new MockTicketTeamParticipantRepository() as any,
      new MockDepartmentRepository() as any,
      EVERY_FEATURE,
    );
  });

  it('a ticket says what its status does, which workspace status it is and its name, and the SLA pause', async () => {
    const ticket = await api.getTicket('ticket-a', key);
    expect(ticket).toMatchObject({ status: TicketStatus.OPEN, statusName: 'Triage', slaPausedAt: null, slaPausedSeconds: 0 });
    expect(ticket.statusId).toBe((await w.statuses().defaultFor(WS_A, TicketStatus.OPEN)).getId());
  });

  it('a ticket and the list carry who it is assigned to, agents and teams, as references', async () => {
    const stored = (await w.tickets.findById('ticket-a'))!;
    stored.assignees = [{ type: 'agent', id: 'admin-a' }, { type: 'team', id: 'level-1' }];
    await w.tickets.update(stored);
    expect((await api.getTicket('ticket-a', key)).assignees).toEqual([{ type: 'agent', id: 'admin-a' }, { type: 'team', id: 'level-1' }]);
    const page = await api.listTickets({ page: 1, limit: 20 } as any, key);
    expect(page.items[0].assignees).toEqual([{ type: 'agent', id: 'admin-a' }, { type: 'team', id: 'level-1' }]);
  });

  it('so does a ticket of the list', async () => {
    const page = await api.listTickets({ page: 1, limit: 20 } as any, key);
    expect(page.items).toHaveLength(1);
    expect(page.items[0]).toMatchObject({ status: TicketStatus.OPEN, statusName: 'Triage' });
  });

  it('lists the workspace statuses, a built-in one by the name it has in its workspace language (English when it has none)', async () => {
    const statuses = await api.listTicketStatuses(key);
    expect(statuses.map((s) => [s.behaviour, s.name])).toEqual([
      [TicketStatus.OPEN, 'Triage'],
      [TicketStatus.PENDING, 'Assigned'],
      [TicketStatus.IN_PROGRESS, 'In Progress'],
      [TicketStatus.WAITING, 'Waiting on customer'],
      [TicketStatus.RESOLVED, 'Resolved'],
      [TicketStatus.DISCARDED, 'Discarded'],
    ]);
    expect(statuses.every((s) => s.isBuiltIn && s.isDefault && s.isActive)).toBe(true);
  });

  describe('emailsDisabled, kept for older integrations', () => {
    const SET_BY = { by: 'rule' as const, label: 'Robots', id: 'r-1', at: '2026-11-28T10:00:00.000Z' };

    it('is true only when every customer email is muted, and comes with customerNotices', async () => {
      (await w.tickets.findById('ticket-a'))!.customerNotices = { muted: 'all', setBy: SET_BY };
      const ticket = await api.getTicket('ticket-a', key);
      expect(ticket.emailsDisabled).toBe(true);
      expect(ticket.customerNotices).toEqual({ muted: 'all', setBy: SET_BY });
    });

    it('is false when every kind is listed one by one: only "all" counts', async () => {
      (await w.tickets.findById('ticket-a'))!.customerNotices = { muted: [...Object.values(TicketCustomerNotice)], setBy: SET_BY };
      expect((await api.getTicket('ticket-a', key)).emailsDisabled).toBe(false);
    });

    it('is false when nothing is muted', async () => {
      expect((await api.getTicket('ticket-a', key)).emailsDisabled).toBe(false);
    });

    it('cannot be written: an update drops it, and customerNotices too', async () => {
      const dto = plainToInstance(UpdateApiTicketRequest, { name: 'Renamed', emailsDisabled: true, customerNotices: { muted: 'all' } });
      expect(await validate(dto, { whitelist: true })).toEqual([]);
      expect(dto).not.toHaveProperty('emailsDisabled');
      expect(dto).not.toHaveProperty('customerNotices');
      expect(dto.name).toBe('Renamed');
    });
  });
});
