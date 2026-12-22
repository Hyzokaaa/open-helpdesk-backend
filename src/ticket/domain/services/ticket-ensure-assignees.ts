import { ResolveAssigneePeople } from './ticket-assignee-people-resolve';
import { DomainValidationError } from '../../../shared/domain/errors';
import { TeamRepository } from '../../../team/domain/repositories/team.repository';
import { EnsureTicketAssignee } from './ticket-ensure-assignee';
import { TicketAssignee, normalizeAssignees } from '../ticket-assignees';

/** At most this many agents and teams on one ticket. */
export const MAX_TICKET_ASSIGNEES = 20;

/** A team none of whose members is staff of the workspace: nobody would work its tickets. */
export const TEAM_HAS_NO_AGENTS = 'team-has-no-agents';

/**
 * Who a ticket can be assigned to: agents who can take tickets in the workspace, and teams of the
 * workspace that are not deleted and have somebody on the staff in them: an empty team would take
 * the ticket out of the queue with nobody to do it. The list comes back without repeats, in its order.
 */
export class EnsureTicketAssignees {
  constructor(
    private readonly ensureAgent: EnsureTicketAssignee,
    private readonly teams: TeamRepository,
    /** Who works in a team; left out, an empty team is not noticed. */
    private readonly people?: ResolveAssigneePeople,
  ) {}

  async execute(workspaceId: string, assignees: TicketAssignee[]): Promise<TicketAssignee[]> {
    const list = normalizeAssignees(assignees);
    if (list.length > MAX_TICKET_ASSIGNEES) throw new DomainValidationError(`A ticket can have at most ${MAX_TICKET_ASSIGNEES} assignees`);
    for (const a of list) {
      if (a.type === 'agent') {
        await this.ensureAgent.execute({ workspaceId, userId: a.id });
      } else {
        const team = await this.teams.findById(a.id);
        if (!team || team.workspaceId !== workspaceId) throw new DomainValidationError('Team must be of this workspace');
        if (this.people && (await this.people.execute([a], workspaceId)).length === 0) {
          throw new DomainValidationError(`The team ${team.name} has no agents: add some before assigning it tickets`, TEAM_HAS_NO_AGENTS);
        }
      }
    }
    return list;
  }
}
