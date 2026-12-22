import { STAFF_ROLES } from '../../../workspace/domain/workspace-people';
import { Query } from '../../../shared/domain/query';
import { TeamRepository } from '../../domain/repositories/team.repository';
import { TeamMemberRepository } from '../../domain/repositories/team-member.repository';
import { SummarizeUsersWithPhoto } from '../../../user/domain/services/user-summarize-with-photo';
import { WorkspaceMemberRepository } from '../../../workspace/domain/repositories/workspace-member.repository';
import { WorkspaceRole } from '../../../workspace/domain/enums/workspace-role.enum';
import { EnsureWorkspacePermission } from '../../../workspace/domain/services/workspace-ensure-permission';
import { PERMISSIONS } from '../../../workspace/domain/permissions';

interface Props {
  workspaceId: string;
  userId: string;
  isSystemAdmin: boolean;
}

export interface TeamAgent {
  userId: string;
  firstName: string;
  lastName: string;
  /** Signed link to the profile photo; null for the generated avatar. */
  avatarUrl: string | null;
  /** Their role in the workspace now; null when they left it. */
  role: WorkspaceRole | null;
}

export interface TeamListItem {
  id: string;
  name: string;
  description: string | null;
  memberCount: number;
  /** How many of its members are still staff of the workspace (admins, supervisors, agents): a team with none cannot take tickets. Present when the query can read roles. */
  agentCount?: number;
  /** Its agents, for the avatars in the list and the picker's chips; present when the query can read users. */
  members?: TeamAgent[];
  /** Whether the caller is one of its agents ("My teams"). */
  isMember: boolean;
}

/** What the list needs to name the agents: their names and photos, and their role in the workspace. */
export interface TeamAgentReaders {
  summarize: SummarizeUsersWithPhoto;
  workspaceMembers: WorkspaceMemberRepository;
}

export class ListTeamsQuery implements Query<Props, TeamListItem[]> {
  constructor(
    private readonly teamRepository: TeamRepository,
    private readonly memberRepository: TeamMemberRepository,
    private readonly ensurePermission: EnsureWorkspacePermission,
    private readonly agents?: TeamAgentReaders,
  ) {}

  async execute(props: Props): Promise<TeamListItem[]> {
    await this.ensurePermission.execute({
      workspaceId: props.workspaceId,
      userId: props.userId,
      permission: PERMISSIONS.TEAM_VIEW,
      isSystemAdmin: props.isSystemAdmin,
    });

    const teams = await this.teamRepository.findByWorkspaceId(props.workspaceId);
    const membersOf = await Promise.all(teams.map((dept) => this.memberRepository.findByTeamId(dept.getId())));

    // Everyone named in any team, read once: names and photos, and their role here
    const ids = [...new Set(membersOf.flat().map((m) => m.userId))];
    const people = this.agents ? await this.agents.summarize.execute(ids) : new Map();
    const roles = this.agents
      ? new Map((await this.agents.workspaceMembers.findByWorkspaceAndUsers(props.workspaceId, ids)).map((m) => [m.userId, m.role]))
      : new Map<string, WorkspaceRole>();

    return teams.map((dept, i) => {
      const members = membersOf[i];
      const item: TeamListItem = {
        id: dept.getId(),
        name: dept.name,
        description: dept.description,
        memberCount: members.length,
        isMember: members.some((m) => m.userId === props.userId),
      };
      if (this.agents) {
        item.agentCount = members.filter((m) => STAFF_ROLES.includes(roles.get(m.userId) as WorkspaceRole)).length;
        item.members = members.flatMap((m) => {
          const person = people.get(m.userId);
          return person
            ? [{ userId: m.userId, firstName: person.firstName, lastName: person.lastName, avatarUrl: person.avatarUrl, role: roles.get(m.userId) ?? null }]
            : [];
        });
      }
      return item;
    });
  }
}
