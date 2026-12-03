import { IdGenerator } from '../../../shared/domain/id-generator';
import { EventPublisher } from '../../../shared/domain/event-publisher';
import { AuditLogEntry } from '../../../audit-log/domain/entities/audit-log-entry';
import { AuditLogRepository } from '../../../audit-log/domain/repositories/audit-log.repository';
import { AuditAction } from '../../../audit-log/domain/enums/audit-action.enum';
import { AuditCategory } from '../../../audit-log/domain/enums/audit-category.enum';
import { AuditLevel } from '../../../audit-log/domain/enums/audit-level.enum';
import { WorkspaceTicketStatus } from '../entities/workspace-ticket-status';
import { MovedTicket } from '../repositories/workspace-ticket-status.repository';
import { publicStatusName } from '../ticket-status-public-name';

/** Why the tickets moved, as each ticket's history says it. */
export type TicketsMoveReason = 'status-deactivated' | 'status-deleted';

interface Props {
  from: WorkspaceTicketStatus;
  to: WorkspaceTicketStatus;
  moved: MovedTicket[];
  reason: TicketsMoveReason;
  userId: string;
  workspaceId: string;
  workspaceName: string;
  workspaceSlug: string;
}

/**
 * Tells about the tickets a status handed over when it was deactivated or deleted, as a status
 * change of each: an entry in each ticket's history, saved together, and a quiet
 * `ticket.statusChanged` so webhooks and open screens follow while nobody gets a notice per ticket.
 * The history keeps the names, since a deleted status can no longer be looked up.
 */
export class AnnounceMovedTickets {
  constructor(
    private readonly idGenerator: IdGenerator,
    private readonly auditLogRepository: AuditLogRepository,
    private readonly eventPublisher: EventPublisher,
  ) {}

  async execute(props: Props): Promise<void> {
    const { from, to, moved } = props;
    if (moved.length === 0) return;

    await this.auditLogRepository.createMany(moved.map((ticket) => new AuditLogEntry({
      id: this.idGenerator.create(),
      action: AuditAction.TICKET_STATUS_CHANGED,
      category: AuditCategory.TICKET,
      level: AuditLevel.INFO,
      source: 'ui',
      entityType: 'ticket',
      entityId: ticket.id,
      userId: props.userId,
      workspaceId: props.workspaceId,
      metadata: {
        ticketName: ticket.name,
        before: { status: from.behaviour },
        after: { status: to.behaviour },
        beforeStatusId: from.getId(),
        afterStatusId: to.getId(),
        // Null for an unnamed built-in one, which reads as its behaviour
        beforeStatusName: from.name,
        afterStatusName: to.name,
        reason: props.reason,
      },
    })));

    // A ticket in the trash moved too, but outside nobody knows it any more
    for (const ticket of moved.filter((t) => !t.deleted)) {
      this.eventPublisher.emit('ticket.statusChanged', {
        ticketId: ticket.id,
        ticketName: ticket.name,
        oldStatus: from.behaviour,
        newStatus: to.behaviour,
        oldStatusId: from.getId(),
        newStatusId: to.getId(),
        changedById: props.userId,
        workspaceId: props.workspaceId,
        workspaceName: props.workspaceName,
        workspaceSlug: props.workspaceSlug,
        // A change of the settings, not of the tickets: no notice, survey or Matrix message for each
        quiet: true,
        ...(props.reason === 'status-deleted' && { formerStatusName: publicStatusName(from) }),
      });
    }
  }
}
