import { TicketAssignee, agentAssignees, normalizeAssignees } from '../ticket-assignees';
import { AccessDeniedError, DomainValidationError, EntityNotFoundError } from '../../../shared/domain/errors';
import { Ticket } from '../entities/ticket';
import { TicketReopenReason } from '../enums/ticket-reopen-reason.enum';
import { TicketStatus } from '../enums/ticket-status.enum';
import { TicketRepository } from '../repositories/ticket.repository';
import { TicketReopen } from '../ticket-reopen';
import { settleAssignment } from '../ticket-assignment-rule';
import { isClosedStatus, isDoneStatus, isQueueStatus } from '../ticket-status-behaviour';
import { applyStatus } from '../ticket-status-apply';
import { TicketStatusCatalog, TicketStatusRequest } from '../../../ticket-status/domain/ticket-status-catalog';
import { WorkspaceTicketStatus } from '../../../ticket-status/domain/entities/workspace-ticket-status';
import { WorkspaceMemberRepository } from '../../../workspace/domain/repositories/workspace-member.repository';
import { WorkspaceRole } from '../../../workspace/domain/enums/workspace-role.enum';
import { DEFAULT_REOPEN_WINDOW_DAYS, customerReplyReopens } from '../ticket-reopen-window';

/** The team explains a reopen in at least this many characters, so "no" or "wrong" do not pass. */
export const REOPEN_NOTE_MIN_LENGTH = 20;

/** Where the team can send a reopened ticket: the queue, or back to somebody's work. */
export const REOPEN_TARGETS: TicketStatus[] = [TicketStatus.OPEN, TicketStatus.PENDING, TicketStatus.IN_PROGRESS];

const TEAM_ROLES = [WorkspaceRole.ADMIN, WorkspaceRole.SUPERVISOR, WorkspaceRole.AGENT];
const TEAM_REASONS = [
  TicketReopenReason.ISSUE_PERSISTS,
  TicketReopenReason.CLOSED_WITHOUT_CONFIRMATION,
  TicketReopenReason.WORK_MISSING,
  TicketReopenReason.OTHER,
];

interface ReopenTicketProps extends TicketStatusRequest {
  ticketId: string;
  workspaceId: string;
  userId: string;
  /** The requester from the portal, instead of the team. */
  byRequester?: boolean;
  /**
   * The customer wrote to it by email: whoever wrote, the reply is the note. Like the requester,
   * only within the workspace's window; past it the email opens a follow-up instead.
   */
  byCustomerReply?: boolean;
  /** The workspace's window for the customer side, in days. */
  windowDays?: number;
  reason: TicketReopenReason;
  note: string;
  /** Who takes it (agents and teams); left out, whoever had it (or who resolved it). Only the team chooses. */
  assignees?: TicketAssignee[];
  now?: Date;
}

export interface ReopenTicketResult {
  ticket: Ticket;
  previousStatus: TicketStatus;
  previousStatusId: string;
  previousAssignees: TicketAssignee[];
  reopen: TicketReopen;
}

/**
 * Reopens a resolved or discarded ticket: it goes back to In progress (or the status the team
 * chooses) with whoever had it, or to the queue when that person is no longer on the team, as
 * settleAssignment says. Who had resolved it is kept on the ticket
 * (in its last reopen), while the current resolution empties, so reports and SLA count it as open.
 */
export class ReopenTicket {
  constructor(
    private readonly repository: TicketRepository,
    private readonly memberRepository: WorkspaceMemberRepository,
    private readonly statuses: TicketStatusCatalog,
  ) {}

  async execute(props: ReopenTicketProps): Promise<ReopenTicketResult> {
    const ticket = await this.repository.findById(props.ticketId);
    if (!ticket || ticket.workspaceId !== props.workspaceId) throw new EntityNotFoundError('Ticket not found');
    if (!isClosedStatus(ticket.status)) throw new DomainValidationError('Only resolved or discarded tickets can be reopened');

    const now = props.now ?? new Date();
    const note = props.note?.trim() ?? '';
    const byCustomer = props.byRequester || props.byCustomerReply;
    if (byCustomer) {
      if (props.byRequester && ticket.reporterId !== props.userId) throw new AccessDeniedError('Only the requester can reopen it from the portal');
      if (!isDoneStatus(ticket.status) || !ticket.resolvedAt) {
        throw new DomainValidationError('Only resolved tickets can be reopened by the customer');
      }
      const windowDays = props.windowDays ?? DEFAULT_REOPEN_WINDOW_DAYS;
      if (!customerReplyReopens(ticket, windowDays, now)) {
        throw new DomainValidationError(`It was resolved more than ${windowDays} days ago; open a new ticket`);
      }
      if (!note) throw new DomainValidationError('Say what is still wrong');
    } else {
      if (!TEAM_REASONS.includes(props.reason)) throw new DomainValidationError('Choose why it is reopened');
      if (note.length < REOPEN_NOTE_MIN_LENGTH) {
        throw new DomainValidationError(`Explain it in at least ${REOPEN_NOTE_MIN_LENGTH} characters`);
      }
    }

    const chosen = await this.target(ticket.workspaceId, { ...props, byRequester: byCustomer });
    const target = chosen.behaviour;
    if (!REOPEN_TARGETS.includes(target)) throw new DomainValidationError('A reopened ticket goes back to open, pending or in-progress');

    const previousStatus = ticket.status;
    const previousStatusId = ticket.statusId;
    const previousAssignees = ticket.assignees;
    // Back to the queue takes nobody unless asked; back to work takes whoever had it, or who resolved it
    const wanted: TicketAssignee[] = !byCustomer && props.assignees !== undefined
      ? normalizeAssignees(props.assignees)
      : isQueueStatus(target) ? [] : ticket.assignees.length ? ticket.assignees : agentAssignees(ticket.resolvedById);
    // Agents who left the team drop out; teams stay (a deleted team has already left its tickets)
    const assignees: TicketAssignee[] = [];
    for (const a of wanted) if (a.type === 'team' || (await this.isOnTeam(ticket.workspaceId, a.id))) assignees.push(a);
    // The queue is checked against who was asked for; work against who can take it
    const status = settleAssignment(target, isQueueStatus(target) ? wanted : assignees);

    const reopen: TicketReopen = {
      byId: props.userId,
      at: now.toISOString(),
      reason: props.byRequester ? TicketReopenReason.REQUESTER : props.byCustomerReply ? TicketReopenReason.CUSTOMER_REPLY : props.reason,
      note,
      fromStatus: previousStatus as TicketReopen['fromStatus'],
      previousResolvedById: ticket.resolvedById,
      previousResolvedAt: ticket.resolvedAt ? ticket.resolvedAt.toISOString() : null,
    };

    // The status chosen, unless nobody can take it and it falls back to the queue
    applyStatus(ticket, status === target ? chosen : await this.statuses.defaultFor(ticket.workspaceId, status));
    ticket.assignees = assignees;
    ticket.resolvedAt = null;
    ticket.resolvedById = null;
    ticket.discardReason = null;
    // Reopened, it is real work: it counts in the reports from now on
    ticket.excludedFromMetrics = false;
    ticket.reopenCount += 1;
    ticket.lastReopen = reopen;

    await this.repository.update(ticket);
    return { ticket, previousStatus, previousStatusId, previousAssignees, reopen };
  }

  /** Where it goes back to (status or statusId); left out, In progress. Only the team chooses. */
  async target(workspaceId: string, props: TicketStatusRequest & { byRequester?: boolean }): Promise<WorkspaceTicketStatus> {
    if (props.byRequester || (!props.status && !props.statusId)) return this.statuses.defaultFor(workspaceId, TicketStatus.IN_PROGRESS);
    return this.statuses.requested(workspaceId, { status: props.status, statusId: props.statusId });
  }

  private async isOnTeam(workspaceId: string, userId: string): Promise<boolean> {
    const member = await this.memberRepository.findByWorkspaceAndUser(workspaceId, userId);
    return !!member && TEAM_ROLES.includes(member.role);
  }
}
