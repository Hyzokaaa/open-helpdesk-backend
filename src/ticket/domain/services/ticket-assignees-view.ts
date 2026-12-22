import { SummarizeUsersWithPhoto } from '../../../user/domain/services/user-summarize-with-photo';
import { TeamRepository } from '../../../team/domain/repositories/team.repository';
import { TicketAssignee } from '../ticket-assignees';

/** An assignee as the agents' screens show it: an agent with their photo, or a team by name. */
export type TicketAssigneeView =
  | { type: 'agent'; id: string; firstName: string; lastName: string; avatarUrl: string | null }
  | { type: 'team'; id: string; name: string };

/**
 * The assignees of several tickets of one workspace, named in one lookup of people and one of
 * teams. Someone or a team that cannot be found any more is left out.
 */
export class ViewTicketAssignees {
  constructor(
    private readonly summarizeUsers: SummarizeUsersWithPhoto,
    private readonly teams: TeamRepository,
  ) {}

  async execute(workspaceId: string, lists: TicketAssignee[][]): Promise<TicketAssigneeView[][]> {
    const all = lists.flat();
    const people = await this.summarizeUsers.execute(all.filter((a) => a.type === 'agent').map((a) => a.id));
    const teamNames = all.some((a) => a.type === 'team')
      ? new Map((await this.teams.findByWorkspaceId(workspaceId)).map((t) => [t.getId(), t.name]))
      : new Map<string, string>();
    return lists.map((list) => list.flatMap((a): TicketAssigneeView[] => {
      if (a.type === 'agent') {
        const p = people.get(a.id);
        return p ? [{ type: 'agent', id: a.id, firstName: p.firstName, lastName: p.lastName, avatarUrl: p.avatarUrl }] : [];
      }
      const name = teamNames.get(a.id);
      return name ? [{ type: 'team', id: a.id, name }] : [];
    }));
  }
}
