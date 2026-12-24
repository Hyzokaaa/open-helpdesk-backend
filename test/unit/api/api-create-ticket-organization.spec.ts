import { EVERY_FEATURE } from '../../helpers/workspace-features';
import { MockDepartmentRepository } from '../../mocks/mock-department.repository';
import { MockTicketTeamParticipantRepository } from '../../mocks/mock-ticket-participant.repository';
import { MockTeamMemberRepository, MockTeamRepository } from '../../mocks/mock-team.repository';
import { MockTicketAiResultRepository } from '../../mocks/mock-ticket-ai-result.repository';
import { ApiController } from '../../../src/api/infrastructure/nest/controllers/api.controller';
import { Organization } from '../../../src/organization/domain/entities/organization';
import { Workspace } from '../../../src/workspace/domain/entities/workspace';
import { WorkspaceRole } from '../../../src/workspace/domain/enums/workspace-role.enum';
import { TicketPriority } from '../../../src/ticket/domain/enums/ticket-priority.enum';
import { AuthUser } from '../../../src/shared/nest/strategies/jwt.strategy';
import { MockOrganizationRepository } from '../../mocks/mock-organization.repository';
import { MockWorkspaceRepository } from '../../mocks/mock-workspace.repository';
import { MockSystemLanguageSettingsRepository } from '../../mocks/mock-system-language-settings.repository';
import { FakeEventPublisher } from '../../mocks/fake-event-publisher';
import { FakePasswordHasher } from '../../mocks/fake-password-hasher';
import { TicketWorld, WS_A, makeMember, makeUser } from '../ticket/application/ticket-security-fixtures';

/** POST /api/v1/tickets, with in-memory repositories behind the controller. */
describe('Public API: the organization of a new ticket', () => {
  let w: TicketWorld;
  let organizations: MockOrganizationRepository;
  let api: ApiController;

  const key: AuthUser = {
    userId: 'agent-a', email: 'agent-a@example.com', isSystemAdmin: false, isEmailVerified: true,
    workspaceId: WS_A, apiKeyId: 'key-1', apiKeyScopes: ['tickets:write'],
  };

  const create = (body: { onBehalfOf?: string } = {}) =>
    api.createTicket({ name: 'Printer on fire', priority: TicketPriority.MEDIUM, categoryId: '', ...body } as any, key);

  const ticketOf = async (result: { id: string }) => (await w.tickets.findById(result.id))!;

  beforeEach(async () => {
    w = new TicketWorld();
    organizations = new MockOrganizationRepository();
    const workspaces = new MockWorkspaceRepository();
    await workspaces.create(new Workspace({ id: WS_A, name: 'Acme Support', slug: 'acme', description: '' }));
    w.member('agent-a', WorkspaceRole.AGENT);
    w.users.seed(makeUser('carla', 'carla@avm.example'));
    w.members.seed(makeMember('carla', WorkspaceRole.USER));
    organizations.organizations.push(
      new Organization({ id: 'org-avm', name: 'AVM', description: null, notes: null, logo: null, domains: ['avm.example'], reference: 'AVM', workspaceId: WS_A }),
      new Organization({ id: 'org-example', name: 'Example', description: null, notes: null, logo: null, domains: ['example.com'], reference: null, workspaceId: WS_A }),
      new Organization({ id: 'org-elsewhere', name: 'Elsewhere', description: null, notes: null, logo: null, domains: ['new.example'], reference: null, workspaceId: 'ws-b' }),
    );

    const stub = {} as any;
    api = new ApiController(
      w.tickets as any, w.ticketStatuses as any, w.portalAccesses as any, stub, workspaces as any, stub, w.members as any, w.users as any,
      new MockSystemLanguageSettingsRepository() as any, w.ids as any, new FakeEventPublisher() as any, w.audit as any,
      { findByWorkspaceId: async () => [] } as any, stub, new FakePasswordHasher() as any, w.participants as any,
      stub, stub, organizations as any, { get: () => undefined } as any, new MockTicketAiResultRepository() as any,
      new MockTeamRepository() as any,
      new MockTeamMemberRepository() as any,
      new MockTicketTeamParticipantRepository() as any,
      new MockDepartmentRepository() as any,
      EVERY_FEATURE,
    );
  });

  it('gives a ticket opened on behalf of a customer the organization of their email domain, before it is stored', async () => {
    const ticket = await ticketOf(await create({ onBehalfOf: 'carla@avm.example' }));
    expect(ticket.organizationId).toBe('org-avm');
    expect(ticket.reporterId).toBe('carla');
  });

  it('puts the customer in that organization when they had none, and leaves another one alone', async () => {
    await create({ onBehalfOf: 'carla@avm.example' });
    expect((await w.members.findByWorkspaceAndUser(WS_A, 'carla'))!.organizationId).toBe('org-avm');

    const member = (await w.members.findByWorkspaceAndUser(WS_A, 'carla'))!;
    member.organizationId = 'org-example';
    await w.members.update(member);
    const ticket = await ticketOf(await create({ onBehalfOf: 'carla@avm.example' }));
    expect(ticket.organizationId).toBe('org-avm');
    expect((await w.members.findByWorkspaceAndUser(WS_A, 'carla'))!.organizationId).toBe('org-example');
  });

  it('uses the key creator\'s domain without onBehalfOf, like the web app', async () => {
    const ticket = await ticketOf(await create());
    expect(ticket.organizationId).toBe('org-example');
    expect((await w.members.findByWorkspaceAndUser(WS_A, 'agent-a'))!.organizationId).toBe('org-example');
  });

  it('leaves the ticket without organization when no organization of the workspace has the domain', async () => {
    const ticket = await ticketOf(await create({ onBehalfOf: 'someone@new.example' }));
    expect(ticket.organizationId).toBeNull();
  });
});
