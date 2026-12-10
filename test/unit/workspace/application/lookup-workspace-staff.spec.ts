import { LookupWorkspaceStaffQuery } from '../../../../src/workspace/application/queries/lookup-workspace-staff.query';
import { EnsureWorkspacePermission } from '../../../../src/workspace/domain/services/workspace-ensure-permission';
import { WorkspaceMember } from '../../../../src/workspace/domain/entities/workspace-member';
import { WorkspaceRole } from '../../../../src/workspace/domain/enums/workspace-role.enum';
import { AccessDeniedError } from '../../../../src/shared/domain/errors';
import { MockWorkspaceMemberRepository } from '../../../mocks/mock-workspace-member.repository';
import { FakeS3Storage } from '../../../mocks/fake-s3-storage';

describe('Looking up the staff for a picker', () => {
  let members: MockWorkspaceMemberRepository;
  let query: LookupWorkspaceStaffQuery;
  const ask = (userId: string, search = '', limit?: number) => query.execute({ workspaceId: 'ws', userId, isSystemAdmin: false, search, limit });

  beforeEach(() => {
    members = new MockWorkspaceMemberRepository();
    const add = (userId: string, role: WorkspaceRole, firstName: string, suspended = false) => {
      members.seed(new WorkspaceMember({ id: `m-${userId}`, workspaceId: 'ws', userId, role, suspended } as any));
      members.setPerson(userId, { firstName, lastName: 'X', email: `${userId}@x.test`, avatarKey: userId === 'ana' ? 'users/ana.png' : null });
    };
    add('ana', WorkspaceRole.AGENT, 'Ana');
    add('bea', WorkspaceRole.ADMIN, 'Bea');
    add('cris', WorkspaceRole.SUPERVISOR, 'Cris');
    add('dan', WorkspaceRole.AGENT, 'Dan', true);
    add('eva', WorkspaceRole.USER, 'Eva');
    query = new LookupWorkspaceStaffQuery(members, new EnsureWorkspacePermission(members), new FakeS3Storage());
  });

  it('offers the staff by name with nothing typed, without customers or suspended members', async () => {
    const found = await ask('ana');
    expect(found.map((p) => p.userId)).toEqual(['ana', 'bea', 'cris']);
    expect(found[0].avatarUrl).toBe('https://fake-s3.com/users/ana.png');
  });

  it('narrows by what was typed and keeps to the limit', async () => {
    expect((await ask('ana', 'cri')).map((p) => p.userId)).toEqual(['cris']);
    expect(await ask('ana', '', 2)).toHaveLength(2);
  });

  it('adds the contacts of a ticket\'s organization after the staff, for the "@" popup', async () => {
    members.seed(new WorkspaceMember({ id: 'm-fio', workspaceId: 'ws', userId: 'fio', role: WorkspaceRole.USER, organizationId: 'org-1' } as any));
    members.setPerson('fio', { firstName: 'Fio', lastName: 'X', email: 'fio@x.test', avatarKey: null });
    members.seed(new WorkspaceMember({ id: 'm-gus', workspaceId: 'ws', userId: 'gus', role: WorkspaceRole.USER, organizationId: 'org-2' } as any));
    members.setPerson('gus', { firstName: 'Gus', lastName: 'X', email: 'gus@x.test', avatarKey: null });
    const found = await query.execute({ workspaceId: 'ws', userId: 'ana', isSystemAdmin: false, search: '', organizationId: 'org-1' });
    expect(found.map((p) => p.userId)).toEqual(['ana', 'bea', 'cris', 'fio']);
    // Without an organization, contacts never come
    expect((await ask('ana')).map((p) => p.userId)).not.toContain('fio');
  });

  it('is not for customers', async () => {
    await expect(ask('eva')).rejects.toThrow(AccessDeniedError);
  });
});
