import { DepartmentTeam } from '../../src/department/domain/entities/department-team';
import { DepartmentTeamRepository } from '../../src/department/domain/repositories/department-team.repository';
import { FindDepartmentAgents } from '../../src/department/domain/services/department-agents-find';
import { TeamMemberRepository } from '../../src/team/domain/repositories/team-member.repository';
import { MockTeamMemberRepository } from './mock-team.repository';
import { Department } from '../../src/department/domain/entities/department';
import { DepartmentMember } from '../../src/department/domain/entities/department-member';
import { DepartmentRepository } from '../../src/department/domain/repositories/department.repository';
import { DepartmentMemberRepository } from '../../src/department/domain/repositories/department-member.repository';

export class MockDepartmentRepository implements DepartmentRepository {
  departments: Department[] = [];

  async create(department: Department): Promise<void> {
    this.departments.push(department);
  }

  async findById(id: string): Promise<Department | null> {
    return this.departments.find((d) => d.getId() === id) ?? null;
  }

  async findByWorkspaceId(workspaceId: string): Promise<Department[]> {
    return this.departments.filter((d) => d.workspaceId === workspaceId);
  }

  async update(department: Department): Promise<void> {
    const i = this.departments.findIndex((d) => d.getId() === department.getId());
    if (i >= 0) this.departments[i] = department;
  }

  async softDelete(id: string): Promise<void> {
    this.departments = this.departments.filter((d) => d.getId() !== id);
  }
}

export class MockDepartmentMemberRepository implements DepartmentMemberRepository {
  members: DepartmentMember[] = [];

  async create(member: DepartmentMember): Promise<void> {
    this.members.push(member);
  }

  async delete(departmentId: string, userId: string): Promise<void> {
    this.members = this.members.filter((m) => !(m.departmentId === departmentId && m.userId === userId));
  }

  async findByDepartmentId(departmentId: string): Promise<DepartmentMember[]> {
    return this.members.filter((m) => m.departmentId === departmentId);
  }

  async findByUserId(userId: string): Promise<DepartmentMember[]> {
    return this.members.filter((m) => m.userId === userId);
  }

  async findByWorkspaceAndUser(_workspaceId: string, userId: string): Promise<DepartmentMember[]> {
    return this.members.filter((m) => m.userId === userId);
  }
}

export class MockDepartmentTeamRepository implements DepartmentTeamRepository {
  links: DepartmentTeam[] = [];

  async create(link: DepartmentTeam): Promise<void> {
    this.links.push(link);
  }

  async delete(departmentId: string, teamId: string): Promise<void> {
    this.links = this.links.filter((l) => !(l.departmentId === departmentId && l.teamId === teamId));
  }

  async findByDepartmentId(departmentId: string): Promise<DepartmentTeam[]> {
    return this.links.filter((l) => l.departmentId === departmentId);
  }

  async findByTeamId(teamId: string): Promise<DepartmentTeam[]> {
    return this.links.filter((l) => l.teamId === teamId);
  }
}

/** The agents of a department with mocks: its direct agents, plus those of the teams given. */
export function departmentAgentsOf(
  members: DepartmentMemberRepository,
  teams: DepartmentTeamRepository = new MockDepartmentTeamRepository(),
  teamMembers: TeamMemberRepository = new MockTeamMemberRepository(),
): FindDepartmentAgents {
  return new FindDepartmentAgents(members, teams, teamMembers);
}
