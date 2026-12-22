import { Ticket } from '../entities/ticket';
import { TicketStatus } from '../enums/ticket-status.enum';
import { TicketRepository } from '../repositories/ticket.repository';
import { TicketTeamParticipantRepository } from '../repositories/ticket-team-participant.repository';
import { statusForAssignee } from '../ticket-assignment-rule';
import { applyStatus } from '../ticket-status-apply';
import { TicketStatusCatalog } from '../../../ticket-status/domain/ticket-status-catalog';

export interface ReleasedTicket {
  ticket: Ticket;
  previousAssignees: Ticket['assignees'];
  previousStatus: TicketStatus;
  previousStatusId: string;
}

/**
 * A deleted team leaves every ticket it was assigned to; work left with nobody goes back to the
 * queue, as when the last assignee is taken out. It stops following and collaborating on tickets
 * too. Restoring the team gives back none of it: its people do not regain notes nobody chose again.
 */
export class ReleaseTeamTickets {
  constructor(
    private readonly repository: TicketRepository,
    private readonly statuses: TicketStatusCatalog,
    private readonly participants?: TicketTeamParticipantRepository,
  ) {}

  async execute(teamId: string): Promise<ReleasedTicket[]> {
    const released: ReleasedTicket[] = [];
    for (const id of await this.repository.findIdsAssignedToTeam(teamId)) {
      // Deleted tickets too: one restored later must not come back with a team that is gone
      const ticket = await this.repository.findByIdIncludingDeleted(id);
      if (!ticket) continue;
      const previousAssignees = ticket.assignees;
      const previousStatus = ticket.status;
      const previousStatusId = ticket.statusId;
      ticket.assignees = ticket.assignees.filter((a) => !(a.type === 'team' && a.id === teamId));
      const behaviour = statusForAssignee(ticket.status, ticket.assignees);
      if (behaviour !== ticket.status) applyStatus(ticket, await this.statuses.defaultFor(ticket.workspaceId, behaviour));
      await this.repository.update(ticket);
      released.push({ ticket, previousAssignees, previousStatus, previousStatusId });
    }
    await this.participants?.removeAllOfTeam(teamId);
    return released;
  }
}
