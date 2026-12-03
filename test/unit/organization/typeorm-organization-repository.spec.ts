import { QueryFailedError } from 'typeorm';
import { TypeOrmOrganizationRepository } from '../../../src/organization/infrastructure/typeorm/repositories/typeorm-organization.repository';
import { Organization } from '../../../src/organization/domain/entities/organization';
import { ConflictError } from '../../../src/shared/domain/errors';

const organization = () => new Organization({
  id: 'org-1', name: 'AVM', description: null, notes: null, logo: null, domains: [], reference: 'AVM', workspaceId: 'ws-1',
});

/** Records the conditions of a page query; the page itself is empty. */
class RecordingQueryBuilder {
  conditions: { sql: string; params?: Record<string, unknown> }[] = [];
  where(sql: string, params?: Record<string, unknown>) { this.conditions.push({ sql, params }); return this; }
  andWhere(sql: string, params?: Record<string, unknown>) { return this.where(sql, params); }
  orderBy() { return this; }
  addOrderBy() { return this; }
  skip() { return this; }
  take() { return this; }
  async getManyAndCount() { return [[], 0]; }
}

describe('TypeOrmOrganizationRepository', () => {
  it('reports two saves meeting at the reference index as the reference being taken', async () => {
    const duplicate = new QueryFailedError('INSERT', [], Object.assign(new Error('duplicate key'), { code: '23505' }));
    for (const write of ['create', 'update'] as const) {
      const repository = new TypeOrmOrganizationRepository({ save: async () => { throw duplicate; } } as any);
      const error = await repository[write](organization()).catch((e) => e);
      expect(error).toBeInstanceOf(ConflictError);
      expect(error.code).toBe('organization-reference-taken');
    }
  });

  it('lets any other failure through', async () => {
    const failure = new Error('connection lost');
    const repository = new TypeOrmOrganizationRepository({ save: async () => { throw failure; } } as any);
    await expect(repository.update(organization())).rejects.toBe(failure);
  });

  it('searches % and _ in a name as typed, not as wildcards', async () => {
    const qb = new RecordingQueryBuilder();
    const repository = new TypeOrmOrganizationRepository({ createQueryBuilder: () => qb } as any);
    await repository.findPage('ws-1', { search: '50%_off\\' }, 1, 20);
    const search = qb.conditions.find((c) => c.sql.includes('ILIKE'))!;
    expect(search.sql).toBe("org.name ILIKE :search ESCAPE '\\'");
    expect(search.params).toEqual({ search: '%50\\%\\_off\\\\%' });
  });
});
