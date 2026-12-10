import { LookupWorkspacePeopleQuery } from '../../../../src/workspace/application/queries/lookup-workspace-people.query';
import { EnsureWorkspacePermission } from '../../../../src/workspace/domain/services/workspace-ensure-permission';
import { WorkspaceMember } from '../../../../src/workspace/domain/entities/workspace-member';
import { WorkspaceRole } from '../../../../src/workspace/domain/enums/workspace-role.enum';
import { AccessDeniedError } from '../../../../src/shared/domain/errors';
import { MockWorkspaceMemberRepository } from '../../../mocks/mock-workspace-member.repository';
import { FakeS3Storage } from '../../../mocks/fake-s3-storage';

describe('Looking up anyone in the workspace for a contact picker', () => {
  let members: MockWorkspaceMemberRepository;
  let query: LookupWorkspacePeopleQuery;
  const ask = (userId: string, request: { search?: string; email?: string; limit?: number } = {}) =>
    query.execute({ workspaceId: 'ws', userId, isSystemAdmin: false, ...request });

  beforeEach(() => {
    members = new MockWorkspaceMemberRepository();
    const add = (userId: string, role: WorkspaceRole, firstName: string, workspaceId = 'ws') => {
      members.seed(new WorkspaceMember({ id: `m-${userId}`, workspaceId, userId, role } as any));
      members.setPerson(userId, { firstName, lastName: 'X', email: `${userId}@x.test`, avatarKey: userId === 'eva' ? 'users/eva.png' : null });
    };
    add('ana', WorkspaceRole.AGENT, 'Ana');
    add('bea', WorkspaceRole.ADMIN, 'Bea');
    add('eva', WorkspaceRole.USER, 'Eva');
    add('carla', WorkspaceRole.USER, 'Carla');
    add('otro', WorkspaceRole.USER, 'Otro', 'ws-2');
    query = new LookupWorkspacePeopleQuery(members, new EnsureWorkspacePermission(members), new FakeS3Storage());
  });

  it('offers the contacts first and then the staff, each with their role', async () => {
    const found = await ask('ana');
    expect(found.map((p) => [p.userId, p.role])).toEqual([['carla', 'user'], ['eva', 'user'], ['ana', 'agent'], ['bea', 'admin']]);
    expect(found.find((p) => p.userId === 'eva')?.avatarUrl).toBe('https://fake-s3.com/users/eva.png');
  });

  it('narrows by what was typed, within the workspace', async () => {
    expect((await ask('ana', { search: 'a' })).map((p) => p.userId)).toEqual(['carla', 'eva', 'ana', 'bea']);
    expect((await ask('ana', { search: 'otro' }))).toEqual([]);
    expect(await ask('ana', { limit: 1 })).toHaveLength(1);
  });

  it('finds who has an exact email, staff included, and nobody for an unknown one', async () => {
    expect((await ask('ana', { email: ' BEA@x.test ' })).map((p) => [p.userId, p.role])).toEqual([['bea', 'admin']]);
    expect(await ask('ana', { email: 'bea@x.tes' })).toEqual([]);
    expect(await ask('ana', { email: 'otro@x.test' })).toEqual([]);
    expect(await ask('ana', { email: '' })).toEqual([]);
  });

  it('is not for customers', async () => {
    await expect(ask('eva')).rejects.toThrow(AccessDeniedError);
  });
});
