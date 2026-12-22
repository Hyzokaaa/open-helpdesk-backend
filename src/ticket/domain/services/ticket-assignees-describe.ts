import { UserRepository } from '../../../user/domain/repositories/user.repository';
import { TeamRepository } from '../../../team/domain/repositories/team.repository';
import { TicketAssignee } from '../ticket-assignees';

/** A ticket's assignees as people read them in the audit log: "Ana López (ana@…), Level 1 (team)"; null for none. */
export class DescribeTicketAssignees {
  constructor(
    private readonly users: UserRepository,
    private readonly teams: TeamRepository,
  ) {}

  async execute(assignees: TicketAssignee[]): Promise<string | null> {
    const names: string[] = [];
    for (const a of assignees) {
      if (a.type === 'agent') {
        const user = await this.users.findById(a.id);
        names.push(user ? `${user.firstName} ${user.lastName} (${user.email})` : a.id);
      } else {
        const team = await this.teams.findById(a.id);
        names.push(`${team?.name ?? a.id} (team)`);
      }
    }
    return names.length ? names.join(', ') : null;
  }
}
