import { TicketAssignee } from '../../domain/ticket-assignees';
import { EnsureTicketAssignees } from '../../domain/services/ticket-ensure-assignees';
import { EventPublisher } from '../../../shared/domain/event-publisher';
import { Command } from '../../../shared/domain/command';
import { AccessDeniedError } from '../../../shared/domain/errors';
import { TicketReopenReason } from '../../domain/enums/ticket-reopen-reason.enum';
import { ReopenTicket } from '../../domain/services/ticket-reopen';
import { EnsureWorkspacePermission } from '../../../workspace/domain/services/workspace-ensure-permission';
import { PERMISSIONS, hasPermission } from '../../../workspace/domain/permissions';
import { StatusChangedEvent, TicketReopenedEvent } from '../../../email/domain/events';
import { CreateAuditLogEntry } from '../../../audit-log/domain/services/audit-log-create';
import { AuditAction } from '../../../audit-log/domain/enums/audit-action.enum';
import { AuditCategory } from '../../../audit-log/domain/enums/audit-category.enum';
import { AuditLevel } from '../../../audit-log/domain/enums/audit-level.enum';
import { TicketReopen } from '../../domain/ticket-reopen';
import { DescribeUser } from '../../../user/domain/user-audit-label';
import { TicketStatusRequest } from '../../../ticket-status/domain/ticket-status-catalog';
import { isQueueStatus } from '../../domain/ticket-status-behaviour';

interface Props extends TicketStatusRequest {
  ticketId: string;
  reason: TicketReopenReason;
  note: string;
  /** Who takes it (agents and teams); left out, whoever had it. Choosing needs the assign permission. */
  assignees?: TicketAssignee[];
  // status or statusId: where it goes back to (the queue, pending or in progress); left out, In progress
  workspaceId: string;
  workspaceName: string;
  workspaceSlug: string;
  userId: string;
  isSystemAdmin: boolean;
  /** The requester from the portal: no team permission, the portal rules apply. */
  byRequester?: boolean;
  /** The customer wrote to it by email: no team permission, the same rules as the portal. */
  byCustomerReply?: boolean;
  /** The workspace's window for the customer side, in days. */
  windowDays?: number;
  /** Set when the action came through the public API, with the key that made it. */
  apiKeyId?: string;
  /** Came in while its workspace was suspended and the installation takes that mail quietly: no email to the customer side. */
  withoutCustomerEmails?: boolean;
}

export interface ReopenTicketResponse {
  id: string;
  status: string;
  statusId: string;
  assignees: TicketAssignee[];
  reopenCount: number;
  lastReopen: TicketReopen;
}

export class ReopenTicketCommand implements Command<Props, ReopenTicketResponse> {
  constructor(
    private readonly reopenTicket: ReopenTicket,
    private readonly ensurePermission: EnsureWorkspacePermission,
    private readonly eventPublisher: EventPublisher,
    private readonly createAuditLog: CreateAuditLogEntry,
    private readonly describeUser: DescribeUser = async () => null,
    /** Checks the teams chosen are of the workspace; left out, teams chosen are not checked here. */
    private readonly ensureAssignees?: EnsureTicketAssignees,
    /** Names agents and teams for the audit log; left out, teams show by id. */
    private readonly describeAssignees?: (list: TicketAssignee[]) => Promise<string | null>,
  ) {}

  async execute(props: Props): Promise<ReopenTicketResponse> {
    const byCustomer = !!props.byRequester || !!props.byCustomerReply;
    if (!byCustomer) {
      const ctx = await this.ensurePermission.execute({
        workspaceId: props.workspaceId,
        userId: props.userId,
        permission: PERMISSIONS.TICKET_REOPEN,
        isSystemAdmin: props.isSystemAdmin,
      });
      // Sending it to the queue is choosing nobody, so it needs the same permission
      const choosesWho = props.assignees !== undefined
        || ((!!props.status || !!props.statusId) && isQueueStatus((await this.reopenTicket.target(props.workspaceId, props)).behaviour));
      if (choosesWho && !props.isSystemAdmin && !hasPermission(ctx.role, PERMISSIONS.TICKET_ASSIGN)) {
        throw new AccessDeniedError('Choosing who takes it needs the assign permission');
      }
      if (props.assignees && this.ensureAssignees) {
        // Teams must be of the workspace; agents who cannot take tickets drop out in the service, as before
        await this.ensureAssignees.execute(props.workspaceId, props.assignees.filter((a) => a.type === 'team'));
      }
    }

    const { ticket, previousStatus, previousStatusId, previousAssignees, reopen } = await this.reopenTicket.execute({
      ticketId: props.ticketId,
      workspaceId: props.workspaceId,
      userId: props.userId,
      byRequester: props.byRequester,
      byCustomerReply: props.byCustomerReply,
      windowDays: props.windowDays,
      reason: props.reason,
      note: props.note,
      assignees: byCustomer ? undefined : props.assignees,
      status: byCustomer ? undefined : props.status,
      statusId: byCustomer ? undefined : props.statusId,
    });

    const workspace = { workspaceId: props.workspaceId, workspaceName: props.workspaceName, workspaceSlug: props.workspaceSlug };
    // Quiet: screens and webhooks follow the status, while the people are told by the reopen itself
    const statusChanged: StatusChangedEvent = {
      ticketId: props.ticketId,
      ticketName: ticket.name,
      oldStatus: previousStatus,
      newStatus: ticket.status,
      oldStatusId: previousStatusId,
      newStatusId: ticket.statusId,
      changedById: props.userId,
      ...workspace,
      quiet: true,
    };
    this.eventPublisher.emit('ticket.statusChanged', statusChanged);
    const reopened: TicketReopenedEvent = {
      ticketId: props.ticketId,
      ticketName: ticket.name,
      oldStatus: previousStatus,
      newStatus: ticket.status,
      oldStatusId: previousStatusId,
      newStatusId: ticket.statusId,
      reopenedById: props.userId,
      byRequester: byCustomer,
      reason: reopen.reason,
      note: reopen.note,
      previousResolvedById: reopen.previousResolvedById,
      assignees: ticket.assignees,
      reopenCount: ticket.reopenCount,
      ...workspace,
      ...(props.withoutCustomerEmails && { withoutCustomerEmails: true }),
    };
    this.eventPublisher.emit('ticket.reopened', reopened);

    // People by name, as the other ticket entries store them: the log reads without lookups
    const label = async (id: string | null) => (id ? await this.describeUser(id) : null);
    const labels = async (list: TicketAssignee[]) => {
      if (this.describeAssignees) return this.describeAssignees(list);
      const names = await Promise.all(list.map((a) => (a.type === 'agent' ? this.describeUser(a.id) : Promise.resolve(`${a.id} (team)`))));
      return names.filter(Boolean).join(', ') || null;
    };
    await this.createAuditLog.execute({
      action: AuditAction.TICKET_REOPENED,
      category: AuditCategory.TICKET,
      level: AuditLevel.WARNING,
      source: props.apiKeyId ? 'api' : props.byRequester ? 'portal' : props.byCustomerReply ? 'email' : 'ui',
      entityType: 'ticket',
      entityId: props.ticketId,
      userId: props.userId,
      workspaceId: props.workspaceId,
      metadata: {
        ...(props.apiKeyId ? { apiKeyId: props.apiKeyId } : {}),
        ticketName: ticket.name,
        before: { status: previousStatus, assignee: await labels(previousAssignees) },
        after: { status: ticket.status, assignee: await labels(ticket.assignees) },
        beforeStatusId: previousStatusId,
        afterStatusId: ticket.statusId,
        reason: reopen.reason,
        note: reopen.note,
        previousResolvedBy: await label(reopen.previousResolvedById),
        previousResolvedAt: reopen.previousResolvedAt,
        reopenCount: ticket.reopenCount,
      },
    });

    return {
      id: ticket.getId(),
      status: ticket.status,
      statusId: ticket.statusId,
      assignees: ticket.assignees,
      reopenCount: ticket.reopenCount,
      lastReopen: reopen,
    };
  }
}
