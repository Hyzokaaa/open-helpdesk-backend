import { DepartmentNewTicketAssignees } from '../../../department/domain/services/department-new-ticket-assignees-resolver';
import { EventPublisher } from '../../../shared/domain/event-publisher';
import { CreateAuditLogEntry } from '../../../audit-log/domain/services/audit-log-create';
import { AuditAction } from '../../../audit-log/domain/enums/audit-action.enum';
import { AuditCategory } from '../../../audit-log/domain/enums/audit-category.enum';
import { AuditLevel } from '../../../audit-log/domain/enums/audit-level.enum';
import { StatusChangedEvent, TicketAssignedEvent } from '../../../email/domain/events';
import { AssignTicket } from '../../domain/services/ticket-assign';
import { Ticket } from '../../domain/entities/ticket';
import { TicketAssignee, hasAssignees } from '../../domain/ticket-assignees';
import { isQueueStatus } from '../../domain/ticket-status-behaviour';

interface Props {
  ticket: Ticket;
  workspaceId: string;
  workspaceName: string;
  workspaceSlug: string;
  /** Who moved it to the department. */
  userId: string;
}

/**
 * A ticket moved to a department while it waits in the queue goes to whoever the department sends
 * its new tickets to, as a ticket created there would. One already assigned, or out of the queue,
 * is left alone. It is the department's assignment, so whoever moved it needs no assign permission.
 */
export class AssignByDepartmentCommand {
  constructor(
    private readonly assignTicket: AssignTicket,
    private readonly departmentAssignees: DepartmentNewTicketAssignees,
    private readonly eventPublisher: EventPublisher,
    private readonly createAuditLog: CreateAuditLogEntry,
    private readonly labelOf: (assignees: TicketAssignee[]) => Promise<string | null>,
  ) {}

  async execute(props: Props): Promise<Ticket | null> {
    const { ticket } = props;
    if (hasAssignees(ticket) || !isQueueStatus(ticket.status) || !ticket.departmentId) return null;
    // Never to the one who asked for it, as when it is created there
    const { assignees, skippedForRequester } = await this.departmentAssignees(props.workspaceId, ticket.departmentId, { reporterId: ticket.reporterId, source: ticket.source });
    const skipped = skippedForRequester.length ? { skipped: await this.labelOf(skippedForRequester), requester: await this.labelOf([{ type: 'agent', id: ticket.reporterId }]) } : null;
    if (!assignees.length) {
      // Left in the queue: its history says why the department's setting gave it to nobody
      if (skipped) await this.recordSkipped(props, ticket, skipped);
      return null;
    }

    const previousStatus = ticket.status;
    const previousStatusId = ticket.statusId;
    const updated = await this.assignTicket.execute({ ticketId: ticket.getId(), assignees });
    const base = { ticketId: ticket.getId(), ticketName: ticket.name, workspaceId: props.workspaceId, workspaceName: props.workspaceName, workspaceSlug: props.workspaceSlug };
    const statusChange = updated.status !== previousStatus
      ? { oldStatus: previousStatus, newStatus: updated.status, oldStatusId: previousStatusId, newStatusId: updated.statusId }
      : undefined;
    const assigned: TicketAssignedEvent = { ...base, assignees: updated.assignees, previousAssignees: [], assignedById: props.userId, ...(statusChange && { statusChange }) };
    this.eventPublisher.emit('ticket.assigned', assigned);
    if (statusChange) {
      const changed: StatusChangedEvent = { ...base, ...statusChange, changedById: props.userId, quiet: true };
      this.eventPublisher.emit('ticket.statusChanged', changed);
    }
    await this.createAuditLog.execute({
      action: AuditAction.TICKET_ASSIGNED,
      category: AuditCategory.TICKET,
      level: AuditLevel.INFO,
      source: 'ui',
      entityType: 'ticket',
      entityId: ticket.getId(),
      userId: props.userId,
      workspaceId: props.workspaceId,
      metadata: {
        ticketName: ticket.name, before: { assignee: null }, after: { assignee: await this.labelOf(updated.assignees) }, added: await this.labelOf(updated.assignees), reason: 'department',
        ...(skipped && { skippedForRequester: skipped.skipped, requester: skipped.requester }),
      },
    });
    return updated;
  }

  private async recordSkipped(props: Props, ticket: Ticket, skipped: { skipped: string | null; requester: string | null }): Promise<void> {
    await this.createAuditLog.execute({
      action: AuditAction.TICKET_ASSIGNED,
      category: AuditCategory.TICKET,
      level: AuditLevel.INFO,
      source: 'ui',
      entityType: 'ticket',
      entityId: ticket.getId(),
      userId: props.userId,
      workspaceId: props.workspaceId,
      metadata: { ticketName: ticket.name, before: { assignee: null }, after: { assignee: null }, reason: 'department', skippedForRequester: skipped.skipped, requester: skipped.requester },
    });
  }
}
