import { ListAuditLogQuery } from '../../../src/audit-log/application/queries/list-audit-log.query';
import { LookupAuditActorsQuery } from '../../../src/audit-log/application/queries/lookup-audit-actors.query';
import { AuditLogEntry } from '../../../src/audit-log/domain/entities/audit-log-entry';
import { AuditActorEntry, AuditActorRepository } from '../../../src/audit-log/domain/repositories/audit-actor.repository';
import { EnsureWorkspacePermission } from '../../../src/workspace/domain/services/workspace-ensure-permission';
import { WorkspaceMember } from '../../../src/workspace/domain/entities/workspace-member';
import { WorkspaceRole } from '../../../src/workspace/domain/enums/workspace-role.enum';
import { MockWorkspaceMemberRepository } from '../../mocks/mock-workspace-member.repository';
import { MockAuditLogRepository } from '../../mocks/mock-audit-log.repository';

const actor = (userId: string, role: string | null, isSystemAdmin = false): AuditActorEntry =>
  ({ userId, firstName: userId, lastName: 'X', email: `${userId}@x.test`, role, isSystemAdmin });

// Everyone the installation knows; role is their role in "ws" now (null: not a member)
const people: Record<string, AuditActorEntry> = {
  ana: actor('ana', 'agent'),
  gone: actor('gone', null),
  root: actor('root', null, true),
};

class FakeActors implements AuditActorRepository {
  searched: { search: string; limit: number }[] = [];
  async lookupActors(_workspaceId: string, search: string, limit: number) {
    this.searched.push({ search, limit });
    return Object.values(people);
  }
  async findActors(_workspaceId: string, userIds: string[]) {
    return userIds.map((id) => people[id]).filter(Boolean);
  }
}

const entry = (id: string, userId: string | null) =>
  new AuditLogEntry({ id, action: 'ticket.created', entityType: 'ticket', entityId: 't1', userId, workspaceId: 'ws', metadata: null, category: 'ticket', level: 'info', source: 'web', createdAt: new Date() } as any);

describe('Who acted in the audit log', () => {
  let members: MockWorkspaceMemberRepository;
  let actors: FakeActors;

  beforeEach(() => {
    members = new MockWorkspaceMemberRepository();
    members.seed(new WorkspaceMember({ id: 'm-boss', workspaceId: 'ws', userId: 'boss', role: WorkspaceRole.ADMIN } as any));
    members.seed(new WorkspaceMember({ id: 'm-ana', workspaceId: 'ws', userId: 'ana', role: WorkspaceRole.AGENT } as any));
    actors = new FakeActors();
  });

  it('names each actor of the page once, also who left and a system admin from outside, and the system as nobody', async () => {
    const log = new MockAuditLogRepository();
    for (const [id, userId] of [['e1', 'ana'], ['e2', 'gone'], ['e3', 'ana'], ['e4', null], ['e5', 'root']] as const) await log.create(entry(id, userId));
    const page = await new ListAuditLogQuery(log, new EnsureWorkspacePermission(members), actors)
      .execute({ workspaceId: 'ws', userId: 'boss', isSystemAdmin: false, filters: {}, page: 1, limit: 50 });

    expect(Object.keys(page.actors!).sort()).toEqual(['ana', 'gone', 'root']);
    expect(page.actors!.ana).toEqual({ userId: 'ana', firstName: 'ana', lastName: 'X', email: 'ana@x.test', role: 'agent', isMember: true, isSystemAdmin: false });
    expect(page.actors!.gone).toMatchObject({ role: null, isMember: false, isSystemAdmin: false });
    expect(page.actors!.root).toMatchObject({ isMember: false, isSystemAdmin: true });
    expect(page.items.map((i) => i.userName)).toEqual(['ana X', 'gone X', 'ana X', null, 'root X']);
  });

  it('searches the actors for whoever may read the log, capping what is asked', async () => {
    const lookup = new LookupAuditActorsQuery(actors, new EnsureWorkspacePermission(members));
    const found = await lookup.execute({ workspaceId: 'ws', userId: 'boss', isSystemAdmin: false, search: 'a'.repeat(300), limit: 500 });

    expect(found.map((a) => [a.userId, a.isMember])).toEqual([['ana', true], ['gone', false], ['root', false]]);
    expect(actors.searched).toEqual([{ search: 'a'.repeat(200), limit: 20 }]);
  });

  it('refuses the search to whoever may not read the log', async () => {
    const lookup = new LookupAuditActorsQuery(actors, new EnsureWorkspacePermission(members));
    await expect(lookup.execute({ workspaceId: 'ws', userId: 'ana', isSystemAdmin: false, search: '' })).rejects.toThrow();
    expect(actors.searched).toEqual([]);
  });
});
