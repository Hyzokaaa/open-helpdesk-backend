import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ListWorkspaceMembersPageQuery } from '../../../../src/workspace/application/queries/list-workspace-members-page.query';
import { ApiMemberFilterDto } from '../../../../src/api/infrastructure/nest/dto/api-member-filter.dto';
import { WorkspaceMember } from '../../../../src/workspace/domain/entities/workspace-member';
import { WorkspaceRole } from '../../../../src/workspace/domain/enums/workspace-role.enum';
import { EnsureWorkspacePermission } from '../../../../src/workspace/domain/services/workspace-ensure-permission';
import { AccessDeniedError } from '../../../../src/shared/domain/errors';
import { MockWorkspaceMemberRepository } from '../../../mocks/mock-workspace-member.repository';

const WS = 'ws-1';

describe('The members for integrations, a page at a time', () => {
  let members: MockWorkspaceMemberRepository;
  const list = (filters: { search?: string; role?: WorkspaceRole } = {}, page = 1, limit = 20, userId = 'boss') =>
    new ListWorkspaceMembersPageQuery(members, new EnsureWorkspacePermission(members))
      .execute({ workspaceId: WS, userId, isSystemAdmin: false, ...filters, page, limit });

  beforeEach(() => {
    members = new MockWorkspaceMemberRepository();
    const add = (userId: string, firstName: string, role: WorkspaceRole, workspaceId = WS) => {
      members.seed(new WorkspaceMember({ id: `m-${userId}`, workspaceId, userId, role } as any));
      members.setPerson(userId, { firstName, lastName: 'X', email: `${userId}@x.test` });
    };
    add('boss', 'Bea', WorkspaceRole.ADMIN);
    add('ana', 'Ana', WorkspaceRole.AGENT);
    add('carla', 'Carla', WorkspaceRole.USER);
    add('dani', 'Dani', WorkspaceRole.USER);
    add('eli', 'Eli', WorkspaceRole.USER, 'ws-2');
  });

  it('pages staff and contacts of the workspace by name, with the total', async () => {
    const first = await list({}, 1, 2);
    expect(first.total).toBe(4);
    expect(first.items).toEqual([
      { id: 'm-ana', userId: 'ana', email: 'ana@x.test', firstName: 'Ana', lastName: 'X', role: WorkspaceRole.AGENT },
      { id: 'm-boss', userId: 'boss', email: 'boss@x.test', firstName: 'Bea', lastName: 'X', role: WorkspaceRole.ADMIN },
    ]);
    expect((await list({}, 2, 2)).items.map((m) => m.userId)).toEqual(['carla', 'dani']);
  });

  it('narrows by role and by text in the name or email', async () => {
    expect((await list({ role: WorkspaceRole.USER })).items.map((m) => m.userId)).toEqual(['carla', 'dani']);
    expect((await list({ search: '  DANI@ ' })).items.map((m) => m.userId)).toEqual(['dani']);
  });

  it('refuses a key whose owner may not see the members', async () => {
    await expect(list({}, 1, 20, 'carla')).rejects.toThrow(AccessDeniedError);
  });

  it('rejects an unknown role and a page size over 100', async () => {
    const errors = async (query: Record<string, unknown>) =>
      (await validate(plainToInstance(ApiMemberFilterDto, query))).map((e) => e.property);
    expect(await errors({ role: 'owner' })).toEqual(['role']);
    expect(await errors({ limit: '500' })).toEqual(['limit']);
    expect(await errors({ role: 'user', search: 'ana', page: '2', limit: '50' })).toEqual([]);
  });
});
