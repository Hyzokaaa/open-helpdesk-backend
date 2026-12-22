import { STAFF_ROLES } from '../../../workspace/domain/workspace-people';
import { Query } from '../../../shared/domain/query';
import { DepartmentRepository } from '../../domain/repositories/department.repository';
import { DepartmentMemberRepository } from '../../domain/repositories/department-member.repository';
import { SummarizeUsersWithPhoto } from '../../../user/domain/services/user-summarize-with-photo';
import { WorkspaceMemberRepository } from '../../../workspace/domain/repositories/workspace-member.repository';
import { WorkspaceRole } from '../../../workspace/domain/enums/workspace-role.enum';
import { EnsureWorkspacePermission } from '../../../workspace/domain/services/workspace-ensure-permission';
import { PERMISSIONS } from '../../../workspace/domain/permissions';
import { DepartmentTeamRepository } from '../../domain/repositories/department-team.repository';
import { TeamRepository } from '../../../team/domain/repositories/team.repository';
import { TeamMemberRepository } from '../../../team/domain/repositories/team-member.repository';

interface Props {
  workspaceId: string;
  userId: string;
  isSystemAdmin: boolean;
}

export interface DepartmentAgent {
  userId: string;
  firstName: string;
  lastName: string;
  /** Signed link to the profile photo; null for the generated avatar. */
  avatarUrl: string | null;
  /** Their role in the workspace now; null when they left it. */
  role: WorkspaceRole | null;
}

export interface DepartmentTeamItem {
  id: string;
  name: string;
  memberCount: number;
  /** How many of its members are staff now: a department whose teams have none is attended by nobody. Present when the query can read roles. */
  agentCount?: number;
}

export interface DepartmentListItem {
  id: string;
  name: string;
  description: string | null;
  memberCount: number;
  /** Its agents, for the avatars in the list and the picker's chips; present when the query can read users. */
  members?: DepartmentAgent[];
  /** The teams in it, whose agents count as its own; present when the query can read teams. */
  teams?: DepartmentTeamItem[];
  /** Who its new tickets go to, named; empty leaves them in the queue. */
  newTicketAssignees: { type: 'agent' | 'team'; id: string; name: string }[];
  /** Whether the caller is one of its agents ("My departments"), directly or through one of its teams. */
  isMember: boolean;
}

/** What the list needs to name the agents: their names and photos, and their role in the workspace. */
export interface DepartmentAgentReaders {
  summarize: SummarizeUsersWithPhoto;
  workspaceMembers: WorkspaceMemberRepository;
}

/** What the list needs to show a department's teams and count their agents in. */
export interface DepartmentTeamReaders {
  links: DepartmentTeamRepository;
  teams: TeamRepository;
  teamMembers: TeamMemberRepository;
}

export class ListDepartmentsQuery implements Query<Props, DepartmentListItem[]> {
  constructor(
    private readonly departmentRepository: DepartmentRepository,
    private readonly memberRepository: DepartmentMemberRepository,
    private readonly ensurePermission: EnsureWorkspacePermission,
    private readonly agents?: DepartmentAgentReaders,
    private readonly teamReaders?: DepartmentTeamReaders,
  ) {}

  async execute(props: Props): Promise<DepartmentListItem[]> {
    await this.ensurePermission.execute({
      workspaceId: props.workspaceId,
      userId: props.userId,
      permission: PERMISSIONS.DEPARTMENT_VIEW,
      isSystemAdmin: props.isSystemAdmin,
    });

    const departments = await this.departmentRepository.findByWorkspaceId(props.workspaceId);
    const membersOf = await Promise.all(departments.map((dept) => this.memberRepository.findByDepartmentId(dept.getId())));

    // Everyone named in any department, read once: names and photos, and their role here
    const ids = [...new Set(membersOf.flat().map((m) => m.userId))];
    const people = this.agents ? await this.agents.summarize.execute(ids) : new Map();
    const roles = this.agents
      ? new Map((await this.agents.workspaceMembers.findByWorkspaceAndUsers(props.workspaceId, ids)).map((m) => [m.userId, m.role]))
      : new Map<string, WorkspaceRole>();

    // Every team of the workspace with its agents, read once, and the teams of each department
    const teamsById = new Map<string, { item: DepartmentTeamItem; userIds: string[] }>();
    if (this.teamReaders) {
      for (const team of await this.teamReaders.teams.findByWorkspaceId(props.workspaceId)) {
        const userIds = (await this.teamReaders.teamMembers.findByTeamId(team.getId())).map((m) => m.userId);
        teamsById.set(team.getId(), { item: { id: team.getId(), name: team.name, memberCount: userIds.length }, userIds });
      }
    }
    // Who of the teams is still staff: members who became contacts work nothing
    if (this.agents && teamsById.size) {
      const teamPeople = [...new Set([...teamsById.values()].flatMap((t) => t.userIds))];
      const staffIds = new Set((await this.agents.workspaceMembers.findByWorkspaceAndUsers(props.workspaceId, teamPeople))
        .filter((m) => STAFF_ROLES.includes(m.role)).map((m) => m.userId));
      for (const t of teamsById.values()) t.item.agentCount = t.userIds.filter((id) => staffIds.has(id)).length;
    }
    const teamsOf = this.teamReaders
      ? await Promise.all(departments.map(async (dept) => (await this.teamReaders!.links.findByDepartmentId(dept.getId()))
        .flatMap((link) => teamsById.get(link.teamId) ?? [])))
      : departments.map(() => []);

    // The people its new tickets go to, named once for the whole list
    const defaultAgentIds = [...new Set(departments.flatMap((d) => d.newTicketAssignees.filter((a) => a.type === 'agent').map((a) => a.id)))];
    const defaultPeople = this.agents && defaultAgentIds.length ? await this.agents.summarize.execute(defaultAgentIds) : new Map();
    const staff = this.agents && defaultAgentIds.length
      ? new Set((await this.agents.workspaceMembers.findByWorkspaceAndUsers(props.workspaceId, defaultAgentIds)).filter((m) => m.role !== WorkspaceRole.USER).map((m) => m.userId))
      : new Set<string>();
    const teamNameOf = new Map([...teamsById.values()].map((t) => [t.item.id, t.item.name]));
    const named = (a: { type: 'agent' | 'team'; id: string }): DepartmentListItem['newTicketAssignees'] => {
      if (a.type === 'team') return teamNameOf.has(a.id) ? [{ type: 'team' as const, id: a.id, name: teamNameOf.get(a.id)! }] : [];
      const p = defaultPeople.get(a.id);
      // Someone who cannot take tickets any more gets none from it, so they are not shown
      return p && staff.has(a.id) ? [{ type: 'agent' as const, id: a.id, name: `${p.firstName} ${p.lastName}`.trim() }] : [];
    };

    return departments.map((dept, i) => {
      const members = membersOf[i];
      const teams = teamsOf[i];
      const item: DepartmentListItem = {
        id: dept.getId(),
        name: dept.name,
        description: dept.description,
        memberCount: members.length,
        newTicketAssignees: dept.newTicketAssignees.flatMap(named),
        isMember: members.some((m) => m.userId === props.userId) || teams.some((t) => t.userIds.includes(props.userId)),
      };
      if (this.teamReaders) item.teams = teams.map((t) => t.item);
      if (this.agents) {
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
