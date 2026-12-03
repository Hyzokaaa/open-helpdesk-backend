import { EventPublisher } from '../../../shared/domain/event-publisher';
import { Command } from '../../../shared/domain/command';
import { AccessDeniedError, EntityNotFoundError } from '../../../shared/domain/errors';
import { TicketDiscardReason } from '../../domain/enums/ticket-discard-reason.enum';
import { TicketRepository } from '../../domain/repositories/ticket.repository';
import { ChangeTicketStatus, StatusChange } from '../../domain/services/ticket-change-status';
import { Ticket } from '../../domain/entities/ticket';
import { TicketStatusRequest } from '../../../ticket-status/domain/ticket-status-catalog';
import { EnsureWorkspacePermission } from '../../../workspace/domain/services/workspace-ensure-permission';
import { PERMISSIONS, hasPermission } from '../../../workspace/domain/permissions';
import { WorkspaceRole } from '../../../workspace/domain/enums/workspace-role.enum';
import { StatusChangedEvent, TicketAssignedEvent } from '../../../email/domain/events';
import { EnsureTicketAssignee } from '../../domain/services/ticket-ensure-assignee';
import { DescribeUser } from '../../../user/domain/user-audit-label';
import { isDiscardedStatus, isQueueStatus, isWorkStatus } from '../../domain/ticket-status-behaviour';
import { CreateAuditLogEntry } from '../../../audit-log/domain/services/audit-log-create';
import { AuditAction } from '../../../audit-log/domain/enums/audit-action.enum';
import { AuditCategory } from '../../../audit-log/domain/enums/audit-category.enum';
import { AuditLevel } from '../../../audit-log/domain/enums/audit-level.enum';

export interface ChangeTicketStatusProps extends TicketStatusRequest {
  ticketId: string;
  discardReason?: TicketDiscardReason;
  workspaceId: string;
  workspaceName: string;
  workspaceSlug: string;
  userId: string;
  isSystemAdmin: boolean;
  /** Set when the action came through the public API, with the key that made it. */
  apiKeyId?: string;
  /**
   * Whether whoever moves an unassigned ticket to work takes it, as a pickup would (the default).
   * Bulk changes say no: those tickets are left out and flagged, rather than taken by the dozen.
   */
  takeIfUnassigned?: boolean;
}

export interface ChangeStatusResponse {
  id: string;
  status: string;
  statusId: string;
  assigneeId: string | null;
  resolvedAt: Date | null;
}

export class ChangeTicketStatusCommand implements Command<ChangeTicketStatusProps, ChangeStatusResponse> {
  constructor(
    private readonly changeStatus: ChangeTicketStatus,
    private readonly ticketRepository: TicketRepository,
    private readonly ensurePermission: EnsureWorkspacePermission,
    private readonly eventPublisher: EventPublisher,
    private readonly createAuditLog: CreateAuditLogEntry,
    /** Checks that whoever moves it can hold it; left out, they can. */
    private readonly ensureAssignee?: EnsureTicketAssignee,
    private readonly describeUser: DescribeUser = async () => null,
  ) {}

  /**
   * Refuses the change as execute would, without making it: a comment sent with a status asks
   * first, so a refused status leaves no comment behind.
   */
  async check(props: ChangeTicketStatusProps): Promise<void> {
    const { ticket, change } = await this.prepare(props);
    await this.changeStatus.plan(ticket, change);
  }

  async execute(props: ChangeTicketStatusProps): Promise<ChangeStatusResponse> {
    const { ticket, change } = await this.prepare(props);

    const oldStatus = ticket.status;
    const oldStatusId = ticket.statusId;
    const previousAssigneeId = ticket.assigneeId;
    const updated = await this.changeStatus.execute({ ...change, ticketId: props.ticketId, userId: props.userId });

    const event: StatusChangedEvent = {
      ticketId: props.ticketId,
      ticketName: ticket.name,
      oldStatus,
      newStatus: updated.status,
      oldStatusId,
      newStatusId: updated.statusId,
      changedById: props.userId,
      workspaceId: props.workspaceId,
      workspaceName: props.workspaceName,
      workspaceSlug: props.workspaceSlug,
      ...(updated.assigneeId !== previousAssigneeId && { assigneeChange: { newAssigneeId: updated.assigneeId } }),
    };
    this.eventPublisher.emit('ticket.statusChanged', event);

    await this.createAuditLog.execute({
      action: AuditAction.TICKET_STATUS_CHANGED,
      category: AuditCategory.TICKET,
      level: AuditLevel.INFO,
      source: props.apiKeyId ? 'api' : 'ui',
      entityType: 'ticket',
      entityId: props.ticketId,
      userId: props.userId,
      workspaceId: props.workspaceId,
      metadata: {
        ...(props.apiKeyId ? { apiKeyId: props.apiKeyId } : {}),
        ticketName: ticket.name,
        before: { status: oldStatus },
        after: { status: updated.status },
        beforeStatusId: oldStatusId,
        afterStatusId: updated.statusId,
        ...(isDiscardedStatus(updated.status) && { discardReason: updated.discardReason }),
      },
    });

    // The status moved the assignee (to the queue lets go, to work takes): told as an assignment,
    // the mirror of AssignTicketCommand, so notifications, webhooks and the log see it
    if (updated.assigneeId !== previousAssigneeId) {
      const assigned: TicketAssignedEvent = {
        ticketId: props.ticketId,
        ticketName: ticket.name,
        newAssigneeId: updated.assigneeId,
        previousAssigneeId,
        assignedById: props.userId,
        workspaceId: props.workspaceId,
        workspaceName: props.workspaceName,
        workspaceSlug: props.workspaceSlug,
        followsStatusChange: true,
      };
      this.eventPublisher.emit('ticket.assigned', assigned);

      const label = async (id: string | null) => (id ? await this.describeUser(id) : null);
      await this.createAuditLog.execute({
        action: AuditAction.TICKET_ASSIGNED,
        category: AuditCategory.TICKET,
        level: AuditLevel.INFO,
        source: props.apiKeyId ? 'api' : 'ui',
        entityType: 'ticket',
        entityId: props.ticketId,
        userId: props.userId,
        workspaceId: props.workspaceId,
        metadata: {
          ...(props.apiKeyId ? { apiKeyId: props.apiKeyId } : {}),
          ticketName: ticket.name,
          before: { assignee: await label(previousAssigneeId) },
          after: { assignee: await label(updated.assigneeId) },
          reason: 'status-changed',
        },
      });
    }

    return {
      id: updated.getId(),
      status: updated.status,
      statusId: updated.statusId,
      assigneeId: updated.assigneeId,
      resolvedAt: updated.resolvedAt,
    };
  }

  /** The ticket, whether whoever asks may move it, and the change as the service takes it. */
  private async prepare(props: ChangeTicketStatusProps): Promise<{ ticket: Ticket; change: StatusChange }> {
    const ticket = await this.ticketRepository.findById(props.ticketId);
    if (!ticket || ticket.workspaceId !== props.workspaceId) throw new EntityNotFoundError('Ticket not found');

    const permission = isDiscardedStatus(ticket.status)
      ? PERMISSIONS.TICKET_CHANGE_STATUS_DISCARDED
      : PERMISSIONS.TICKET_CHANGE_STATUS;

    const ctx = await this.ensurePermission.execute({
      workspaceId: props.workspaceId,
      userId: props.userId,
      permission,
      isSystemAdmin: props.isSystemAdmin,
    });

    // Roles scoped to their own tickets may only move tickets assigned to them. Open tickets are
    // visible to every agent, so without this an agent could push one out of the queue without
    // taking it, leaving it unassigned and out of their own reach. Pickup is the way to take it.
    // The one exception is discarding straight from the queue (spam, duplicates); the audit entry
    // below records who did it.
    const seesAllTickets = props.isSystemAdmin || hasPermission(ctx.role, PERMISSIONS.TICKET_VIEW);
    const wanted = (await this.changeStatus.target(ticket, props))?.behaviour ?? ticket.status;
    const discardsFromQueue = isQueueStatus(ticket.status) && !ticket.assigneeId && isDiscardedStatus(wanted);
    if (!seesAllTickets && ticket.assigneeId !== props.userId && !discardsFromQueue) {
      throw new AccessDeniedError('Only the assignee can change the status of this ticket');
    }

    const canMoveToOpen = ctx.role === WorkspaceRole.ADMIN || ctx.role === WorkspaceRole.SUPERVISOR;
    const change: StatusChange = {
      status: props.status,
      statusId: props.statusId,
      discardReason: props.discardReason,
      canMoveToOpen,
      // Only work with nobody assigned needs somebody to take it
      takerId: props.takeIfUnassigned === false || ticket.assigneeId || !isWorkStatus(wanted) ? null : await this.takerFor(props),
    };
    return { ticket, change };
  }

  /** Whoever moves it, if they can hold tickets; otherwise nobody, and work with nobody is refused. */
  private async takerFor(props: ChangeTicketStatusProps): Promise<string | null> {
    if (!this.ensureAssignee) return props.userId;
    try {
      await this.ensureAssignee.execute({ workspaceId: props.workspaceId, userId: props.userId });
      return props.userId;
    } catch {
      return null;
    }
  }
}
