import { CreateOrganization } from '../../../src/organization/domain/services/organization-create';
import { UpdateOrganization } from '../../../src/organization/domain/services/organization-update';
import { ListOrganizationsQuery } from '../../../src/organization/application/queries/list-organizations.query';
import { WorkspaceMember } from '../../../src/workspace/domain/entities/workspace-member';
import { WorkspaceRole } from '../../../src/workspace/domain/enums/workspace-role.enum';
import { EnsureWorkspacePermission } from '../../../src/workspace/domain/services/workspace-ensure-permission';
import { ConflictError, DomainValidationError } from '../../../src/shared/domain/errors';
import { FakeIdGenerator } from '../../mocks/fake-id-generator';
import { MockOrganizationRepository } from '../../mocks/mock-organization.repository';
import { MockWorkspaceMemberRepository } from '../../mocks/mock-workspace-member.repository';

const WS = 'ws-1';

describe('Organization reference', () => {
  let organizations: MockOrganizationRepository;
  let create: CreateOrganization;
  let update: UpdateOrganization;

  const newOrganization = (name: string, reference?: string | null, workspaceId = WS) =>
    create.execute({ name, description: null, domains: [], reference, workspaceId });

  const codeOf = async (promise: Promise<unknown>) => {
    try {
      await promise;
      return null;
    } catch (error) {
      return (error as { code?: string }).code;
    }
  };

  beforeEach(() => {
    organizations = new MockOrganizationRepository();
    create = new CreateOrganization(new FakeIdGenerator('org'), organizations);
    update = new UpdateOrganization(organizations);
  });

  describe('on create', () => {
    it('is stored in upper case, without spaces around it', async () => {
      expect((await newOrganization('AVM Storage', ' avm ')).reference).toBe('AVM');
    });

    it('is none when absent or empty', async () => {
      expect((await newOrganization('Acme')).reference).toBeNull();
      expect((await newOrganization('Beta', '   ')).reference).toBeNull();
      expect((await newOrganization('Gamma', null)).reference).toBeNull();
    });

    it('refuses anything but 1 to 10 letters or digits', async () => {
      await expect(newOrganization('Acme', 'AC-ME')).rejects.toThrow(DomainValidationError);
      expect(await codeOf(newOrganization('Acme', 'ÁCME'))).toBe('organization-reference-invalid');
      expect(await codeOf(newOrganization('Acme', 'ELEVENCHARS'))).toBe('organization-reference-invalid');
      expect(organizations.organizations).toHaveLength(0);
    });

    it('is unique in the workspace, in any case, but may repeat in another workspace', async () => {
      await newOrganization('AVM Storage', 'AVM');
      await expect(newOrganization('AVM Logistics', 'avm')).rejects.toThrow(ConflictError);
      expect(await codeOf(newOrganization('AVM Logistics', 'AVM'))).toBe('organization-reference-taken');
      expect((await newOrganization('AVM Elsewhere', 'AVM', 'ws-2')).reference).toBe('AVM');
    });
  });

  describe('on update', () => {
    it('is set, changed and removed', async () => {
      const org = await newOrganization('Acme');
      expect((await update.execute({ id: org.getId(), workspaceId: WS, reference: 'ac' })).reference).toBe('AC');
      expect((await update.execute({ id: org.getId(), workspaceId: WS, reference: 'ACME' })).reference).toBe('ACME');
      expect((await update.execute({ id: org.getId(), workspaceId: WS, reference: '' })).reference).toBeNull();
      await update.execute({ id: org.getId(), workspaceId: WS, reference: 'ACME' });
      expect((await update.execute({ id: org.getId(), workspaceId: WS, reference: null })).reference).toBeNull();
    });

    it('is left alone when not sent', async () => {
      const org = await newOrganization('Acme', 'ACME');
      expect((await update.execute({ id: org.getId(), workspaceId: WS, name: 'Acme Ltd' })).reference).toBe('ACME');
    });

    it('may keep its own reference but not take another organization\'s', async () => {
      const acme = await newOrganization('Acme', 'ACME');
      await newOrganization('Beta', 'BETA');
      expect((await update.execute({ id: acme.getId(), workspaceId: WS, reference: 'acme' })).reference).toBe('ACME');
      expect(await codeOf(update.execute({ id: acme.getId(), workspaceId: WS, reference: 'beta' }))).toBe('organization-reference-taken');
      expect(await codeOf(update.execute({ id: acme.getId(), workspaceId: WS, reference: 'B ETA' }))).toBe('organization-reference-invalid');
      expect((await organizations.findById(acme.getId()))?.reference).toBe('ACME');
    });
  });

  describe('listing by reference', () => {
    const list = (reference?: string) => {
      const members = new MockWorkspaceMemberRepository();
      members.create(new WorkspaceMember({ id: 'm-1', workspaceId: WS, userId: 'agent', role: WorkspaceRole.ADMIN }));
      return new ListOrganizationsQuery(organizations, new EnsureWorkspacePermission(members))
        .execute({ workspaceId: WS, userId: 'agent', isSystemAdmin: false, reference });
    };

    beforeEach(async () => {
      await newOrganization('AVM Storage', 'AVM');
      await newOrganization('Acme');
      await newOrganization('Other workspace', 'OTHER', 'ws-2');
    });

    it('returns every organization, with its reference, when no reference is asked for', async () => {
      expect((await list()).map((o) => [o.name, o.reference])).toEqual([['AVM Storage', 'AVM'], ['Acme', null]]);
    });

    it('reads an empty reference as no filter', async () => {
      expect(await list('')).toHaveLength(2);
      expect(await list('  ')).toHaveLength(2);
    });

    it('returns only the organization with that exact reference, in any case', async () => {
      expect((await list('avm')).map((o) => o.name)).toEqual(['AVM Storage']);
      expect(await list('AV')).toEqual([]);
      expect(await list('OTHER')).toEqual([]);
      expect(await list('not valid')).toEqual([]);
    });
  });
});
