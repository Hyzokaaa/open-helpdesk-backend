import { TeamMember } from '../entities/team-member';

export interface TeamMemberRepository {
  create(member: TeamMember): Promise<void>;
  delete(teamId: string, userId: string): Promise<void>;
  findByTeamId(teamId: string): Promise<TeamMember[]>;
  findByUserId(userId: string): Promise<TeamMember[]>;
  findByWorkspaceAndUser(workspaceId: string, userId: string): Promise<TeamMember[]>;
  /** Takes this person out of every team of the workspace (they left it); returns how many. */
  deleteByWorkspaceAndUser(workspaceId: string, userId: string): Promise<number>;
}
