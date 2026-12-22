import { CreateTeam, TEAM_NAME_TAKEN } from '../../../src/team/domain/services/team-create';
import { UpdateTeam } from '../../../src/team/domain/services/team-update';
import { CreateDepartment, DEPARTMENT_NAME_TAKEN } from '../../../src/department/domain/services/department-create';
import { UpdateDepartment } from '../../../src/department/domain/services/department-update';
import { DomainValidationError } from '../../../src/shared/domain/errors';
import { freeName, sameName } from '../../../src/shared/domain/unique-name';
import { FakeIdGenerator } from '../../mocks/fake-id-generator';
import { MockTeamRepository } from '../../mocks/mock-team.repository';
import { MockDepartmentRepository } from '../../mocks/mock-department.repository';

const taken = (code: string) => expect.objectContaining({ constructor: DomainValidationError, code });

describe('Names of teams and departments', () => {
  it('are the same without the spaces around them and in any case', () => {
    expect(sameName(' Level 1 ', 'level 1')).toBe(true);
    expect(sameName('Level 1', 'Level 2')).toBe(false);
    expect(freeName('Level 1', ['Night'])).toBe('Level 1');
    expect(freeName('Level 1', ['level 1', 'Level 1 (2)'])).toBe('Level 1 (3)');
  });

  describe('a team', () => {
    let teams: MockTeamRepository;
    let create: CreateTeam;
    beforeEach(async () => {
      teams = new MockTeamRepository();
      create = new CreateTeam(new FakeIdGenerator('team'), teams);
      await create.execute({ name: 'Level 1', description: null, workspaceId: 'ws-1' });
    });

    it('is refused with a name another team of the workspace has', async () => {
      await expect(create.execute({ name: ' level 1', description: null, workspaceId: 'ws-1' })).rejects.toEqual(taken(TEAM_NAME_TAKEN));
      expect(teams.teams).toHaveLength(1);
    });

    it('may share it with a team of another workspace', async () => {
      await create.execute({ name: 'Level 1', description: null, workspaceId: 'ws-2' });
      expect(teams.teams).toHaveLength(2);
    });

    it('cannot be renamed to another team\'s name, but keeps its own (case changes too)', async () => {
      const l2 = await create.execute({ name: 'Level 2', description: null, workspaceId: 'ws-1' });
      const update = new UpdateTeam(teams);
      await expect(update.execute({ id: l2.getId(), workspaceId: 'ws-1', name: 'LEVEL 1' })).rejects.toEqual(taken(TEAM_NAME_TAKEN));
      expect((await update.execute({ id: l2.getId(), workspaceId: 'ws-1', name: 'level 2' })).name).toBe('level 2');
      expect((await update.execute({ id: l2.getId(), workspaceId: 'ws-1', description: 'x' })).description).toBe('x');
    });

    it('frees its name when it is deleted', async () => {
      await teams.softDelete(teams.teams[0].getId());
      await create.execute({ name: 'Level 1', description: null, workspaceId: 'ws-1' });
      expect(teams.teams.map((t) => t.name)).toEqual(['Level 1']);
    });
  });

  describe('a department', () => {
    it('is refused with a name another department of the workspace has, also when renamed', async () => {
      const departments = new MockDepartmentRepository();
      const create = new CreateDepartment(new FakeIdGenerator('dep'), departments);
      await create.execute({ name: 'Support', description: null, workspaceId: 'ws-1' });
      const sales = await create.execute({ name: 'Sales', description: null, workspaceId: 'ws-1' });

      await expect(create.execute({ name: 'support ', description: null, workspaceId: 'ws-1' })).rejects.toEqual(taken(DEPARTMENT_NAME_TAKEN));
      await expect(new UpdateDepartment(departments).execute({ id: sales.getId(), workspaceId: 'ws-1', name: 'SUPPORT' })).rejects.toEqual(taken(DEPARTMENT_NAME_TAKEN));
      expect(departments.departments.map((d) => d.name)).toEqual(['Support', 'Sales']);
    });
  });
});
