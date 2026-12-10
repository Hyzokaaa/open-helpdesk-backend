import { ListWorkspaceStaffQuery, StaffDirectoryRequest } from '../../../../src/workspace/application/queries/list-workspace-staff.query';
import { ContactDirectoryRequest, ListWorkspaceContactsQuery } from '../../../../src/workspace/application/queries/list-workspace-contacts.query';
import { LookupMemberCandidatesQuery } from '../../../../src/workspace/application/queries/lookup-member-candidates.query';
import { LookupUsersQuery } from '../../../../src/user/application/queries/lookup-users.query';
import { EnsureWorkspacePermission } from '../../../../src/workspace/domain/services/workspace-ensure-permission';
import { WorkspaceMember } from '../../../../src/workspace/domain/entities/workspace-member';
import { WorkspaceRole } from '../../../../src/workspace/domain/enums/workspace-role.enum';
import { AccessDeniedError, DomainValidationError } from '../../../../src/shared/domain/errors';
import { MockWorkspaceMemberRepository } from '../../../mocks/mock-workspace-member.repository';
import { FakeS3Storage } from '../../../mocks/fake-s3-storage';

describe('Members and Contacts, a page at a time', () => {
  let members: MockWorkspaceMemberRepository;
  const add = (userId: string, role: WorkspaceRole, firstName: string, extra: Partial<{ suspended: boolean; organizationId: string; emailsDisabled: boolean; autoCreated: boolean; organizationName: string }> = {}) => {
    members.seed(new WorkspaceMember({
      id: `m-${userId}`, workspaceId: 'ws', userId, role,
      suspended: extra.suspended, organizationId: extra.organizationId ?? null, emailsDisabled: extra.emailsDisabled,
    } as any));
    members.setPerson(userId, {
      firstName, lastName: 'X', email: `${userId}@x.test`, avatarKey: userId === 'ana' ? 'users/ana.png' : null,
      autoCreated: extra.autoCreated, organizationName: extra.organizationName,
    });
  };

  beforeEach(() => {
    members = new MockWorkspaceMemberRepository();
    add('dan', WorkspaceRole.AGENT, 'Dan', { suspended: true });
    add('bea', WorkspaceRole.ADMIN, 'Bea');
    add('ana', WorkspaceRole.AGENT, 'Ana');
    add('cris', WorkspaceRole.SUPERVISOR, 'Cris');
    add('eva', WorkspaceRole.USER, 'Eva', { autoCreated: true, organizationId: 'o1', organizationName: 'Acme' });
    add('fer', WorkspaceRole.USER, 'Fer', { emailsDisabled: true });
    add('gil', WorkspaceRole.USER, 'Gil', { organizationId: 'o1', organizationName: 'Acme' });
  });

  describe('Members: the staff', () => {
    const ask = (request: Partial<StaffDirectoryRequest>, userId = 'ana') =>
      new ListWorkspaceStaffQuery(members, new EnsureWorkspacePermission(members), new FakeS3Storage())
        .execute({ workspaceId: 'ws', userId, isSystemAdmin: false, request: { page: 1, limit: 20, ...request } });

    it('lists the staff by name, without contacts, with the photo signed', async () => {
      const page = await ask({});
      expect(page.items.map((p) => p.userId)).toEqual(['ana', 'bea', 'cris', 'dan']);
      expect(page.total).toBe(4);
      expect(page.items[0].avatarUrl).toBe('https://fake-s3.com/users/ana.png');
    });

    it('searches, filters by role and status, and pages', async () => {
      expect((await ask({ search: 'cri' })).items.map((p) => p.userId)).toEqual(['cris']);
      expect((await ask({ role: 'agent' })).items.map((p) => p.userId)).toEqual(['ana', 'dan']);
      expect((await ask({ status: 'suspended' })).items.map((p) => p.userId)).toEqual(['dan']);
      expect((await ask({ status: 'active' })).total).toBe(3);
      const second = await ask({ page: 2, limit: 3 });
      expect(second.items.map((p) => p.userId)).toEqual(['dan']);
      expect(second.total).toBe(4);
    });

    it('sorts by role by rank, and newest first when sorting by when they joined', async () => {
      expect((await ask({ sortBy: 'role' })).items.map((p) => p.userId)).toEqual(['bea', 'cris', 'ana', 'dan']);
      expect((await ask({ sortBy: 'joinedAt' })).items.map((p) => p.userId)).toEqual(['cris', 'ana', 'bea', 'dan']);
    });

    it('refuses a role that is not staff, an unknown sort, and customers', async () => {
      await expect(ask({ role: 'user' })).rejects.toThrow(DomainValidationError);
      await expect(ask({ sortBy: 'password' })).rejects.toThrow(DomainValidationError);
      await expect(ask({}, 'eva')).rejects.toThrow(AccessDeniedError);
    });
  });

  describe('Contacts: the User role', () => {
    const ask = (request: Partial<ContactDirectoryRequest>) =>
      new ListWorkspaceContactsQuery(members, new EnsureWorkspacePermission(members))
        .execute({ workspaceId: 'ws', userId: 'bea', isSystemAdmin: false, request: { page: 1, limit: 20, ...request } });

    it('lists the newest first, with the name of their organization', async () => {
      const page = await ask({});
      expect(page.items.map((p) => p.userId)).toEqual(['gil', 'fer', 'eva']);
      expect(page.items[0]).toMatchObject({ organizationId: 'o1', organizationName: 'Acme', role: 'user' });
    });

    it('filters by organization, origin and stopped emails', async () => {
      expect((await ask({ organizationId: 'o1' })).items.map((p) => p.userId)).toEqual(['gil', 'eva']);
      expect((await ask({ origin: 'email' })).items.map((p) => p.userId)).toEqual(['eva']);
      expect((await ask({ origin: 'invited' })).total).toBe(2);
      expect((await ask({ emails: 'stopped' })).items.map((p) => p.userId)).toEqual(['fer']);
      expect((await ask({ sortBy: 'name' })).items.map((p) => p.userId)).toEqual(['eva', 'fer', 'gil']);
      await expect(ask({ origin: 'web' })).rejects.toThrow(DomainValidationError);
    });
  });

  describe('Add member: who could be added', () => {
    const users = ['ana', 'zoe', 'eva', 'yan'].map((id) => ({
      getId: () => id, firstName: id, lastName: 'X', email: `${id}@x.test`, avatarKey: null, isActive: true,
    }));
    const lookup = new LookupUsersQuery({ lookup: async () => users } as never);

    it('leaves out those already in the workspace, staff or contacts', async () => {
      const found = await new LookupMemberCandidatesQuery(lookup, members).execute({ workspaceId: 'ws', search: 'x', requestingUserIsAdmin: true });
      expect(found.map((u) => u.id)).toEqual(['zoe', 'yan']);
    });

    it('is for system administrators only', async () => {
      await expect(new LookupMemberCandidatesQuery(lookup, members).execute({ workspaceId: 'ws', search: 'x', requestingUserIsAdmin: false }))
        .rejects.toThrow(AccessDeniedError);
    });
  });
});
