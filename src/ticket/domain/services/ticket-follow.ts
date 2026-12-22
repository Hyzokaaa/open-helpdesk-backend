import { TicketParticipantRepository } from '../repositories/ticket-participant.repository';
import { CreateAuditLogEntry } from '../../../audit-log/domain/services/audit-log-create';
import { AuditAction } from '../../../audit-log/domain/enums/audit-action.enum';
import { AuditCategory } from '../../../audit-log/domain/enums/audit-category.enum';
import { AuditLevel } from '../../../audit-log/domain/enums/audit-level.enum';
import { UserRepository } from '../../../user/domain/repositories/user.repository';
import { ParticipantRole } from '../enums/participant-role.enum';
import { AddTicketParticipant } from './ticket-add-participant';

/** Why someone started following a ticket without anyone adding them by hand. */
export type FollowReason = 'comment' | 'mention' | 'note-mention' | 'transfer-request';

interface FollowTicketProps {
  ticketId: string;
  workspaceId: string;
  /** Who starts following. */
  userId: string;
  /** Who caused it: the author of the comment or the mention, the agent asking for the transfer. */
  actorId: string;
  reason: FollowReason;
  source: string;
  /** Collaborating (internal notes too); left out, following. A follower asked to collaborate becomes a collaborator. */
  role?: ParticipantRole;
}

/**
 * Makes someone a follower (or a collaborator) as a side effect of another action, and leaves it in
 * the audit log, so the ticket's story tells why they receive its emails. Doing it twice does nothing,
 * and a collaborator never goes back to following.
 */
export class FollowTicket {
  constructor(
    private readonly addParticipant: AddTicketParticipant,
    private readonly createAuditLog: CreateAuditLogEntry,
    private readonly userRepository: UserRepository,
    /** To turn a follower into a collaborator; left out, someone already on it stays as they are. */
    private readonly participants?: TicketParticipantRepository,
  ) {}

  async execute(props: FollowTicketProps): Promise<boolean> {
    const role = props.role ?? ParticipantRole.FOLLOWER;
    const participant = await this.addParticipant.execute({ ticketId: props.ticketId, userId: props.userId, role });
    if (!participant) {
      // Already on it: only following and now collaborating changes anything
      if (role !== ParticipantRole.COLLABORATOR || !this.participants) return false;
      const current = (await this.participants.findByTicketId(props.ticketId)).find((p) => p.userId === props.userId);
      if (!current || current.role === ParticipantRole.COLLABORATOR) return false;
      await this.participants.setRole(props.ticketId, props.userId, ParticipantRole.COLLABORATOR);
    }

    const user = await this.userRepository.findById(props.userId);
    await this.createAuditLog.execute({
      action: AuditAction.PARTICIPANT_ADDED,
      category: AuditCategory.TICKET,
      level: AuditLevel.INFO,
      source: props.source,
      entityType: 'ticket',
      entityId: props.ticketId,
      userId: props.actorId,
      workspaceId: props.workspaceId,
      metadata: {
        participantUserId: props.userId,
        target: user ? `${user.firstName} ${user.lastName} (${user.email})` : undefined,
        role,
        reason: props.reason,
      },
    });
    return true;
  }
}
