import { Team } from '../../src/team/domain/entities/team';
import { TeamMember } from '../../src/team/domain/entities/team-member';
import { TeamRepository } from '../../src/team/domain/repositories/team.repository';
import { TeamMemberRepository } from '../../src/team/domain/repositories/team-member.repository';

export class MockTeamRepository implements TeamRepository {
  teams: Team[] = [];

  async create(team: Team): Promise<void> {
    this.teams.push(team);
  }

  async findById(id: string): Promise<Team | null> {
    return this.teams.find((d) => d.getId() === id) ?? null;
  }

  async findByWorkspaceId(workspaceId: string): Promise<Team[]> {
    return this.teams.filter((d) => d.workspaceId === workspaceId);
  }

  async update(team: Team): Promise<void> {
    const i = this.teams.findIndex((d) => d.getId() === team.getId());
    if (i >= 0) this.teams[i] = team;
  }

  async softDelete(id: string): Promise<void> {
    this.teams = this.teams.filter((d) => d.getId() !== id);
  }
}

export class MockTeamMemberRepository implements TeamMemberRepository {
  members: TeamMember[] = [];

  async create(member: TeamMember): Promise<void> {
    this.members.push(member);
  }

  async delete(teamId: string, userId: string): Promise<void> {
    this.members = this.members.filter((m) => !(m.teamId === teamId && m.userId === userId));
  }

  async findByTeamId(teamId: string): Promise<TeamMember[]> {
    return this.members.filter((m) => m.teamId === teamId);
  }

  async findByUserId(userId: string): Promise<TeamMember[]> {
    return this.members.filter((m) => m.userId === userId);
  }

  async findByWorkspaceAndUser(_workspaceId: string, userId: string): Promise<TeamMember[]> {
    return this.members.filter((m) => m.userId === userId);
  }

  async deleteByWorkspaceAndUser(_workspaceId: string, userId: string): Promise<number> {
    const before = this.members.length;
    this.members = this.members.filter((m) => m.userId !== userId);
    return before - this.members.length;
  }
}

