import { WorkspaceFeature } from '../../../src/workspace/domain/workspace-features';
import { TypeOrmWorkspaceFeatureUseRepository } from '../../../src/workspace/infrastructure/typeorm/repositories/typeorm-workspace-feature-use.repository';

const NOW = new Date('2026-12-23T12:00:00Z');

/** What each workspace has of each feature. The queries themselves run on a real database, not here. */
describe('TypeOrmWorkspaceFeatureUseRepository', () => {
  const asked: Array<{ sql: string; params: unknown[] }> = [];
  const answering = (rows: (sql: string) => object[]) => new TypeOrmWorkspaceFeatureUseRepository({
    query: async (sql: string, params: unknown[]) => { asked.push({ sql, params }); return rows(sql); },
  } as any);
  beforeEach(() => { asked.length = 0; });

  it('asks about every feature there is, once for all the workspaces', async () => {
    await answering(() => []).findByWorkspaceIds(['a', 'b'], NOW);
    expect(asked).toHaveLength(Object.values(WorkspaceFeature).length);
    expect(asked.every(({ params }) => (params[0] as string[]).join() === 'a,b')).toBe(true);
    // As many values as the query names: PostgreSQL refuses one more
    for (const { sql, params } of asked) expect(params).toHaveLength(sql.includes('$2') ? 2 : 1);
  });

  it('gives each workspace what it has, and nothing to the one that has nothing', async () => {
    const uses = await answering((sql) => {
      if (sql.includes('FROM api_keys')) return [{ workspaceId: 'a', count: 2, signsPeopleIn: true }];
      if (sql.includes('AS domain')) return [{ workspaceId: 'a', count: 1, domain: 'help.acme.test', verified: true }];
      if (sql.includes('FROM webhooks')) return [{ workspaceId: 'b', count: 1 }];
      return [];
    }).findByWorkspaceIds(['a', 'b', 'c'], NOW);
    expect(uses.get('a')).toEqual([
      { feature: 'custom-domain', count: 1, domain: { name: 'help.acme.test', verified: true, redirectDays: 90 } },
      { feature: 'api', count: 2, signsPeopleIn: true },
    ]);
    expect(uses.get('b')).toEqual([{ feature: 'webhooks', count: 1 }]);
    expect(uses.get('c')).toEqual([]);
  });

  it('asks nothing without workspaces', async () => {
    expect((await answering(() => []).findByWorkspaceIds([], NOW)).size).toBe(0);
    expect(asked).toEqual([]);
  });
});
