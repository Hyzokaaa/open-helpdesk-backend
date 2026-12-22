import { EventPublisher } from '../../../shared/domain/event-publisher';
import { Command } from '../../../shared/domain/command';
import { EntityNotFoundError } from '../../../shared/domain/errors';
import { TicketRepository } from '../../domain/repositories/ticket.repository';
import { AssignTicket } from '../../domain/services/ticket-assign';
import { EnsureTicketAssignees } from '../../domain/services/ticket-ensure-assignees';
import { TicketAssignee, assigneeChanges, isDirectAssignee } from '../../domain/ticket-assignees';
import { EnsureWorkspacePermission } from '../../../workspace/domain/services/workspace-ensure-permission';
import { PERMISSIONS } from '../../../workspace/domain/permissions';
import { StatusChangedEvent, TicketAssignedEvent } from '../../../email/domain/events';
import { CreateAuditLogEntry } from '../../../audit-log/domain/services/audit-log-create';
import { AuditAction } from '../../../audit-log/domain/enums/audit-action.enum';
import { AuditCategory } from '../../../audit-log/domain/enums/audit-category.enum';
import { AuditLevel } from '../../../audit-log/domain/enums/audit-level.enum';

interface Props {
  ticketId: string;
  /** The whole list it ends up with: agents and teams. */
  assignees: TicketAssignee[];
  /** Names for the audit log: a ticket's assignees as people read them. */
  labelOf: (assignees: TicketAssignee[]) => Promise<string | null>;
  workspaceId: string;
  workspaceName: string;
  workspaceSlug: string;
  userId: string;
  isSystemAdmin: boolean;
  /** Set when the action came through the public API, with the key that made it. */
  apiKeyId?: string;
}

export interface AssignTicketResponse {
  id: string;
  assignees: TicketAssignee[];
}

export class AssignTicketCommand implements Command<Props, AssignTicketResponse> {
  constructor(
    private readonly assignTicket: AssignTicket,
    private readonly ticketRepository: TicketRepository,
    private readonly ensurePermission: EnsureWorkspacePermission,
    private readonly eventPublisher: EventPublisher,
    private readonly createAuditLog: CreateAuditLogEntry,
    private readonly ensureAssignees?: EnsureTicketAssignees,
  ) {}

  async execute(props: Props): Promise<AssignTicketResponse> {
    const ticket = await this.ticketRepository.findById(props.ticketId);

    // An agent may let go of their own ticket (only themselves taken out); anything else needs ticket.assign
    const change = ticket ? assigneeChanges(ticket.assignees, props.assignees) : null;
    const releasingOwn = !!ticket && !!change && change.added.length === 0 && change.removed.length === 1
      && change.removed[0].type === 'agent' && change.removed[0].id === props.userId && isDirectAssignee(ticket, props.userId);
    if (!releasingOwn) {
      await this.ensurePermission.execute({
        workspaceId: props.workspaceId,
        userId: props.userId,
        permission: PERMISSIONS.TICKET_ASSIGN,
        isSystemAdmin: props.isSystemAdmin,
      });
    }

    if (!ticket || ticket.workspaceId !== props.workspaceId) throw new EntityNotFoundError('Ticket not found');

    // Only who is added is checked: someone already on it whose role changed since can stay until taken out
    if (this.ensureAssignees && change) await this.ensureAssignees.execute(props.workspaceId, change.added);

    const previousAssignees = ticket.assignees;
    const previousStatus = ticket.status;
    const previousStatusId = ticket.statusId;

    const updated = await this.assignTicket.execute({
      ticketId: props.ticketId,
      assignees: props.assignees,
    });

    const event: TicketAssignedEvent = {
      ticketId: props.ticketId,
      ticketName: ticket.name,
      assignees: updated.assignees,
      previousAssignees,
      assignedById: props.userId,
      workspaceId: props.workspaceId,
      workspaceName: props.workspaceName,
      workspaceSlug: props.workspaceSlug,
      ...(updated.status !== previousStatus && { statusChange: { oldStatus: previousStatus, newStatus: updated.status, oldStatusId: previousStatusId, newStatusId: updated.statusId } }),
    };
    this.eventPublisher.emit('ticket.assigned', event);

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
        before: { assignee: await props.labelOf(previousAssignees) },
        after: { assignee: await props.labelOf(updated.assignees) },
        // Who came on and who went off, as the activity tells it
        added: await props.labelOf(assigneeChanges(previousAssignees, updated.assignees).added),
        removed: await props.labelOf(assigneeChanges(previousAssignees, updated.assignees).removed),
      },
    });

    // Assigning an open ticket makes it pending, and leaving one unassigned opens it again
    if (updated.status !== previousStatus) {
      const statusChanged: StatusChangedEvent = {
        ticketId: props.ticketId,
        ticketName: ticket.name,
        oldStatus: previousStatus,
        newStatus: updated.status,
        oldStatusId: previousStatusId,
        newStatusId: updated.statusId,
        changedById: props.userId,
        workspaceId: props.workspaceId,
        workspaceName: props.workspaceName,
        workspaceSlug: props.workspaceSlug,
        // The assignment already told people; only webhooks and open screens need this one
        quiet: true,
      };
      this.eventPublisher.emit('ticket.statusChanged', statusChanged);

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
          before: { status: previousStatus },
          after: { status: updated.status },
          beforeStatusId: previousStatusId,
          afterStatusId: updated.statusId,
          reason: updated.assignees.length ? 'assigned' : 'unassigned',
        },
      });
    }

    return {
      id: updated.getId(),
      assignees: updated.assignees,
    };
  }
}
