import { hasAssignees, isDirectAssignee } from '../ticket-assignees';
import { Ticket } from '../entities/ticket';
import { TicketStatus } from '../enums/ticket-status.enum';
import { TicketRepository } from '../repositories/ticket.repository';
import { applyStatus } from '../ticket-status-apply';
import { pausesSla } from '../ticket-status-behaviour';
import { TicketStatusCatalog } from '../../../ticket-status/domain/ticket-status-catalog';
import { IsWorkspaceTeamMember } from '../../../workspace/domain/services/workspace-is-team-member';
import { isRequesterOnly } from '../ticket-requester-side';

export interface RecordTicketReplyProps {
  ticketId: string;
  /** Who wrote the reply, from any channel: the app, the portal, email or the API. */
  authorId: string;
  at?: Date;
}

/** Whatever records a reply and tells what it changed (the application's RecordTicketReplyCommand). */
export interface TicketReplyRecorder {
  execute(props: { ticketId: string; authorId: string; workspaceName: string; workspaceSlug: string; source: string }): Promise<unknown>;
}

export interface RecordTicketReplyResult {
  ticket: Ticket;
  /** The ticket was waiting on the customer, who answered: it went back to work from this status. */
  resumedFrom: { status: TicketStatus; statusId: string } | null;
}

/**
 * What a reply to a ticket does, wherever it was written. The team's first one is the first
 * response the SLA measures: its assignee's once it has one, anyone's of the team while it has none
 * (a customer's never is, nor its requester's, also when on the team). A customer's answer to a ticket waiting on
 * them takes it back to the workspace's default in-progress status, with the same assignee, and
 * the SLA clock runs again.
 */
export class RecordTicketReply {
  constructor(
    private readonly repository: TicketRepository,
    private readonly isTeamMember: IsWorkspaceTeamMember,
    private readonly statuses: TicketStatusCatalog,
  ) {}

  async execute(props: RecordTicketReplyProps): Promise<RecordTicketReplyResult | null> {
    const ticket = await this.repository.findById(props.ticketId);
    if (!ticket) return null;
    const at = props.at ?? new Date();

    // Its requester answers as anyone who asks, also when on the team
    const fromTeam = !isRequesterOnly(ticket, props.authorId)
      && (await this.isTeamMember.execute({ workspaceId: ticket.workspaceId, userId: props.authorId }));
    if (fromTeam) {
      if (ticket.firstResponseAt !== null) return { ticket, resumedFrom: null };
      // Owned, only who has it answers it (assigned directly or through a team); with nobody yet, anyone of the team who answers does
      if (hasAssignees(ticket) && !isDirectAssignee(ticket, props.authorId) && !(await this.repository.isAssignedTo(ticket.getId(), props.authorId))) {
        return { ticket, resumedFrom: null };
      }
      ticket.firstResponseAt = at;
      await this.repository.update(ticket);
      return { ticket, resumedFrom: null };
    }

    if (!pausesSla(ticket.status)) return { ticket, resumedFrom: null };
    const resumedFrom = { status: ticket.status, statusId: ticket.statusId };
    applyStatus(ticket, await this.statuses.defaultFor(ticket.workspaceId, TicketStatus.IN_PROGRESS), at);
    await this.repository.update(ticket);
    return { ticket, resumedFrom };
  }
}
