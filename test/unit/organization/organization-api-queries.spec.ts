import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { Organization } from '../../../src/organization/domain/entities/organization';
import { ListOrganizationsPageQuery } from '../../../src/organization/application/queries/list-organizations-page.query';
import { GetOrganizationQuery } from '../../../src/organization/application/queries/get-organization.query';
import { FindOrganizationByReference } from '../../../src/organization/domain/services/organization-find-by-reference';
import { ListTicketsQuery } from '../../../src/ticket/application/queries/list-tickets.query';
import { TicketFilters } from '../../../src/ticket/domain/repositories/ticket.repository';
import { ApiTicketFilterDto } from '../../../src/api/infrastructure/nest/dto/api-ticket-filter.dto';
import { WorkspaceMember } from '../../../src/workspace/domain/entities/workspace-member';
import { WorkspaceRole } from '../../../src/workspace/domain/enums/workspace-role.enum';
import { EnsureWorkspacePermission } from '../../../src/workspace/domain/services/workspace-ensure-permission';
import { AccessDeniedError, EntityNotFoundError } from '../../../src/shared/domain/errors';
import { MockOrganizationRepository } from '../../mocks/mock-organization.repository';
import { MockTicketRepository } from '../../mocks/mock-ticket.repository';
import { MockWorkspaceMemberRepository } from '../../mocks/mock-workspace-member.repository';

const WS = 'ws-1';

const organization = (id: string, name: string, reference: string | null, domains: string[] = [], workspaceId = WS) =>
  new Organization({ id, name, description: null, notes: 'internal only', logo: null, domains, reference, workspaceId });

/** Records the filters the list was asked with. */
class RecordingTicketRepository extends MockTicketRepository {
  asked: TicketFilters[] = [];

  async findAll(workspaceId: string, filters: TicketFilters, page: number, limit: number) {
    this.asked.push(filters);
    return super.findAll(workspaceId, filters, page, limit);
  }
}

describe('Organizations for integrations', () => {
  let organizations: MockOrganizationRepository;
  let members: MockWorkspaceMemberRepository;
  const ensurePermission = () => new EnsureWorkspacePermission(members);
  const caller = { workspaceId: WS, userId: 'agent', isSystemAdmin: false };

  beforeEach(async () => {
    organizations = new MockOrganizationRepository();
    members = new MockWorkspaceMemberRepository();
    await members.create(new WorkspaceMember({ id: 'm-agent', workspaceId: WS, userId: 'agent', role: WorkspaceRole.AGENT }));
    await members.create(new WorkspaceMember({ id: 'm-customer', workspaceId: WS, userId: 'customer', role: WorkspaceRole.USER }));
    organizations.organizations.push(
      organization('o-avm', 'AVM Storage & Shipping Ltd', 'AVM', ['avm.example']),
      organization('o-acme', 'Acme', null, ['acme.example', 'acme.test']),
      organization('o-beta', 'Beta Storage', 'BETA'),
      organization('o-other', 'AVM elsewhere', 'AVM', ['avm.example'], 'ws-2'),
    );
  });

  describe('ListOrganizationsPageQuery', () => {
    const list = (filters: { reference?: string; search?: string; domain?: string } = {}, page = 1, limit = 20) =>
      new ListOrganizationsPageQuery(organizations, ensurePermission()).execute({ ...caller, ...filters, page, limit });

    it('pages the workspace organizations by name, without their internal notes', async () => {
      const result = await list({}, 1, 2);
      expect(result.total).toBe(3);
      expect(result.items).toEqual([
        { id: 'o-acme', name: 'Acme', reference: null, description: null, domains: ['acme.example', 'acme.test'] },
        { id: 'o-avm', name: 'AVM Storage & Shipping Ltd', reference: 'AVM', description: null, domains: ['avm.example'] },
      ]);
      expect((await list({}, 2, 2)).items.map((o) => o.id)).toEqual(['o-beta']);
    });

    it('finds one by its reference, in any case', async () => {
      expect((await list({ reference: ' avm ' })).items.map((o) => o.id)).toEqual(['o-avm']);
      expect((await list({ reference: 'AV' })).items).toEqual([]);
    });

    it('reads an empty reference as no filter', async () => {
      expect((await list({ reference: '' })).total).toBe(3);
      expect((await list({ reference: '   ' })).total).toBe(3);
    });

    it('matches nothing for a term that cannot be a reference', async () => {
      expect(await list({ reference: 'not a reference' })).toEqual({ items: [], total: 0, page: 1, limit: 20 });
    });

    it('searches the name and finds by email domain', async () => {
      expect((await list({ search: 'storage' })).items.map((o) => o.id)).toEqual(['o-avm', 'o-beta']);
      expect((await list({ domain: 'ACME.test ' })).items.map((o) => o.id)).toEqual(['o-acme']);
      expect((await list({ search: 'storage', domain: 'avm.example' })).items.map((o) => o.id)).toEqual(['o-avm']);
    });

    it('needs a role that sees organizations', async () => {
      await expect(new ListOrganizationsPageQuery(organizations, ensurePermission())
        .execute({ ...caller, userId: 'customer', page: 1, limit: 20 })).rejects.toThrow(AccessDeniedError);
    });
  });

  describe('GetOrganizationQuery', () => {
    const get = (id: string) => new GetOrganizationQuery(organizations, ensurePermission()).execute({ ...caller, id });

    it('reads one of the workspace, without its internal notes', async () => {
      expect(await get('o-avm')).toEqual({ id: 'o-avm', name: 'AVM Storage & Shipping Ltd', reference: 'AVM', description: null, domains: ['avm.example'] });
    });

    it('does not find one of another workspace, or none', async () => {
      await expect(get('o-other')).rejects.toThrow(EntityNotFoundError);
      await expect(get('o-gone')).rejects.toThrow(EntityNotFoundError);
    });
  });

  describe('tickets by organization reference', () => {
    let tickets: RecordingTicketRepository;
    const list = (organizationReference: string | undefined, filters: TicketFilters = {}) =>
      new ListTicketsQuery(tickets, ensurePermission(), undefined, new FindOrganizationByReference(organizations))
        .execute({ ...caller, filters, organizationReference, page: 1, limit: 20 });

    beforeEach(() => {
      tickets = new RecordingTicketRepository();
    });

    it('lists the tickets of the organization with that reference, in any case', async () => {
      await list('avm');
      expect(tickets.asked[0].organizationIds).toEqual(['o-avm']);
    });

    it('reads an empty reference as no filter', async () => {
      await list('');
      await list('  ', { organizationIds: ['o-acme'] });
      expect(tickets.asked.map((f) => f.organizationIds)).toEqual([undefined, ['o-acme']]);
    });

    it('lists no ticket for a reference no organization of the workspace has', async () => {
      expect(await list('NOPE')).toEqual({ items: [], total: 0, page: 1, limit: 20 });
      expect(await list('not valid')).toEqual({ items: [], total: 0, page: 1, limit: 20 });
      expect(tickets.asked).toEqual([]);
    });

    it('needs the organization ids filter, when given too, to agree', async () => {
      await list('AVM', { organizationIds: ['o-acme', 'o-avm'] });
      expect(tickets.asked[0].organizationIds).toEqual(['o-avm']);
      expect((await list('AVM', { organizationIds: ['o-acme'] })).total).toBe(0);
      expect(tickets.asked).toHaveLength(1);
    });

    it('leaves the organization alone without a reference', async () => {
      await list(undefined, { organizationIds: ['o-acme', null] });
      expect(tickets.asked[0].organizationIds).toEqual(['o-acme', null]);
    });

    it('is read from the query string of the public API', async () => {
      const dto = plainToInstance(ApiTicketFilterDto, { organizationReference: 'avm', organizationId: 'o-1,none' });
      expect(await validate(dto, { whitelist: true })).toEqual([]);
      expect(dto.organizationReference).toBe('avm');
      expect(dto.organizationId).toEqual(['o-1', 'none']);
    });
  });
});
