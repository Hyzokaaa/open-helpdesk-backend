import { agentAssignees, isDirectAssignee } from '../../../ticket/domain/ticket-assignees';
import { Ticket } from '../../../ticket/domain/entities/ticket';
import { TicketRepository } from '../../../ticket/domain/repositories/ticket.repository';
import { TicketTeamParticipantRepository } from '../../../ticket/domain/repositories/ticket-team-participant.repository';
import { TicketParticipantRepository } from '../../../ticket/domain/repositories/ticket-participant.repository';
import { CommentRepository } from '../../../comment/domain/repositories/comment.repository';
import { ThreadIds } from '../../../email/domain/ticket-email-thread';
import { subjectTicketReferences } from '../subject-ticket-references';

interface FindRepliedTicketProps {
  thread: ThreadIds;
  subject: string;
  workspaceId: string;
  /** Who wrote the email, already resolved to a user. */
  senderId: string;
}

/**
 * The ticket an inbound email replies to, or null when it starts a new conversation.
 *
 * Mail clients carry the thread in In-Reply-To and References, so the ids of the ticket or of
 * the comment that was answered find it first. Some clients or forwards drop those headers;
 * then the reference in the subject is used, but only when the sender takes part in that
 * ticket, so writing someone else's reference in a subject never adds to their ticket.
 */
export class FindRepliedTicket {
  constructor(
    private readonly ticketRepository: TicketRepository,
    private readonly commentRepository?: CommentRepository,
    private readonly participantRepository?: TicketParticipantRepository,
    /** Teams following or collaborating: their staff take part in it too. */
    private readonly teamParticipants?: TicketTeamParticipantRepository,
  ) {}

  async execute(props: FindRepliedTicketProps): Promise<Ticket | null> {
    const inWorkspace = (ticket: Ticket | null) => (ticket && ticket.workspaceId === props.workspaceId ? ticket : null);

    for (const id of props.thread.ticketIds) {
      const ticket = inWorkspace(await this.ticketRepository.findById(id));
      if (ticket) return ticket;
    }

    if (this.commentRepository) {
      for (const id of props.thread.commentIds) {
        const comment = await this.commentRepository.findById(id);
        const ticket = comment ? inWorkspace(await this.ticketRepository.findById(comment.ticketId)) : null;
        if (ticket) return ticket;
      }
    }

    for (const reference of subjectTicketReferences(props.subject)) {
      const ticket = await this.ticketRepository.findByReference(props.workspaceId, reference);
      if (ticket && (await this.takesPart(ticket, props.senderId))) return ticket;
    }
    return null;
  }

  /**
   * Whether the email goes on from an internal note of this ticket: its thread names one, which only
   * the notice agents get of a note carries. Answering it by email must stay a note.
   */
  async answersInternalNote(thread: ThreadIds, ticketId: string): Promise<boolean> {
    if (!this.commentRepository) return false;
    for (const id of thread.commentIds) {
      const comment = await this.commentRepository.findById(id);
      if (comment && comment.ticketId === ticketId && comment.internal) return true;
    }
    return false;
  }

  private async takesPart(ticket: Ticket, userId: string): Promise<boolean> {
    if (ticket.reporterId === userId || isDirectAssignee(ticket, userId)) return true;
    // A member of a team it is assigned to has it too
    if (await this.ticketRepository.isAssignedTo(ticket.getId(), userId)) return true;
    if (await this.teamParticipants?.roleThroughTeams(ticket.getId(), userId)) return true;
    if (!this.participantRepository) return false;
    const participants = await this.participantRepository.findByTicketId(ticket.getId());
    return participants.some((p) => p.userId === userId);
  }
}
