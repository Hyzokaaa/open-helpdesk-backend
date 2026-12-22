import { TeamMemberRepository } from '../../../team/domain/repositories/team-member.repository';
import { WorkspaceMemberRepository } from '../../../workspace/domain/repositories/workspace-member.repository';
import { WorkspaceRole } from '../../../workspace/domain/enums/workspace-role.enum';
import { TicketAssignee } from '../ticket-assignees';

/** Who of a team works on its tickets: those still on the staff of the workspace. */
const STAFF_ROLES: string[] = [WorkspaceRole.ADMIN, WorkspaceRole.SUPERVISOR, WorkspaceRole.AGENT];

/**
 * The people a list of assignees stands for: the agents named, and the members of the teams named
 * who are still staff of the workspace (someone who became a contact has no team work), each once.
 */
export class ResolveAssigneePeople {
  /** Without the team members, only the agents named stand for anybody; without the members, every team member counts. */
  constructor(
    private readonly teamMembers?: TeamMemberRepository,
    private readonly members?: WorkspaceMemberRepository,
  ) {}

  async execute(assignees: readonly TicketAssignee[], workspaceId?: string): Promise<string[]> {
    const ids = new Set<string>();
    const fromTeams = new Set<string>();
    for (const a of assignees) {
      if (a.type === 'agent') ids.add(a.id);
      else if (this.teamMembers) for (const m of await this.teamMembers.findByTeamId(a.id)) fromTeams.add(m.userId);
    }
    const staff = await this.staffOf(workspaceId, [...fromTeams].filter((id) => !ids.has(id)));
    for (const id of fromTeams) if (ids.has(id) || staff.has(id)) ids.add(id);
    return [...ids];
  }

  /** Who starts and who stops having it when the list changes: someone on it both ways hears nothing. */
  async changes(before: readonly TicketAssignee[], after: readonly TicketAssignee[], workspaceId?: string): Promise<{ added: string[]; removed: string[] }> {
    const [was, is] = await Promise.all([this.execute(before, workspaceId), this.execute(after, workspaceId)]);
    return { added: is.filter((id) => !was.includes(id)), removed: was.filter((id) => !is.includes(id)) };
  }

  private async staffOf(workspaceId: string | undefined, userIds: string[]): Promise<Set<string>> {
    if (!userIds.length) return new Set();
    if (!this.members || !workspaceId) return new Set(userIds);
    const rows = await this.members.findByWorkspaceAndUsers(workspaceId, userIds);
    return new Set(rows.filter((m) => STAFF_ROLES.includes(m.role)).map((m) => m.userId));
  }
}
