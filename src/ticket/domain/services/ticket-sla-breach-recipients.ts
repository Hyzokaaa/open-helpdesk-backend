import { Ticket } from '../entities/ticket';
import { TicketTeamNotice } from '../enums/ticket-team-notice.enum';
import { isRequesterOnly } from '../ticket-requester-side';
import { ResolveAssigneePeople } from './ticket-assignee-people-resolve';

/**
 * Who hears that a ticket missed its SLA: whoever has it (assigned by name, or a staff member of a
 * team it is assigned to), never who asked for it as its customer side. Nobody when the ticket's
 * agent notices leave this event out.
 */
export class FindSlaBreachRecipients {
  constructor(private readonly people: ResolveAssigneePeople) {}

  async execute(ticket: Ticket): Promise<string[]> {
    const muted = ticket.teamNotices.muted;
    if (muted === 'all' || muted.includes(TicketTeamNotice.SLA_BREACHED)) return [];
    const ids = await this.people.execute(ticket.assignees, ticket.workspaceId);
    return ids.filter((id) => !isRequesterOnly(ticket, id));
  }
}
