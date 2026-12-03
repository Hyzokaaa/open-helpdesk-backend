import { Command } from '../../../shared/domain/command';
import { EventPublisher } from '../../../shared/domain/event-publisher';
import { StatusChangedEvent } from '../../../email/domain/events';
import { CreateAuditLogEntry } from '../../../audit-log/domain/services/audit-log-create';
import { AuditAction } from '../../../audit-log/domain/enums/audit-action.enum';
import { AuditCategory } from '../../../audit-log/domain/enums/audit-category.enum';
import { AuditLevel } from '../../../audit-log/domain/enums/audit-level.enum';
import { RecordTicketReply, RecordTicketReplyResult, TicketReplyRecorder } from '../../domain/services/ticket-record-reply';

interface Props {
  ticketId: string;
  authorId: string;
  workspaceName: string;
  workspaceSlug: string;
  /** Where the reply came from, for the log: ui, api, portal or email. */
  source: string;
}

/**
 * After a reply is in: records the team's first response, or takes a ticket waiting on the
 * customer back to work when they answer, told as any status change (people, webhooks, screens)
 * and logged as caused by the reply.
 */
export class RecordTicketReplyCommand implements Command<Props, RecordTicketReplyResult | null>, TicketReplyRecorder {
  constructor(
    private readonly recordReply: RecordTicketReply,
    private readonly eventPublisher: EventPublisher,
    private readonly createAuditLog: CreateAuditLogEntry,
  ) {}

  async execute(props: Props): Promise<RecordTicketReplyResult | null> {
    const result = await this.recordReply.execute({ ticketId: props.ticketId, authorId: props.authorId });
    if (!result?.resumedFrom) return result;

    const { ticket, resumedFrom } = result;
    const event: StatusChangedEvent = {
      ticketId: props.ticketId,
      ticketName: ticket.name,
      oldStatus: resumedFrom.status,
      newStatus: ticket.status,
      oldStatusId: resumedFrom.statusId,
      newStatusId: ticket.statusId,
      changedById: props.authorId,
      workspaceId: ticket.workspaceId,
      workspaceName: props.workspaceName,
      workspaceSlug: props.workspaceSlug,
    };
    this.eventPublisher.emit('ticket.statusChanged', event);

    await this.createAuditLog.execute({
      action: AuditAction.TICKET_STATUS_CHANGED,
      category: AuditCategory.TICKET,
      level: AuditLevel.INFO,
      source: props.source,
      entityType: 'ticket',
      entityId: props.ticketId,
      userId: props.authorId,
      workspaceId: ticket.workspaceId,
      metadata: {
        ticketName: ticket.name,
        before: { status: resumedFrom.status },
        after: { status: ticket.status },
        beforeStatusId: resumedFrom.statusId,
        afterStatusId: ticket.statusId,
        reason: 'customer-reply',
      },
    });
    return result;
  }
}
