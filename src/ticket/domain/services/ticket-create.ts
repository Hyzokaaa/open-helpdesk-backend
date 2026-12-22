import { DepartmentNewTicketAssignees } from '../../../department/domain/services/department-new-ticket-assignees-resolver';
import { TicketAssignee, hasAssignees, normalizeAssignees } from '../ticket-assignees';
import { TicketDiscardReason } from "../enums/ticket-discard-reason.enum";
import { IdGenerator } from '../../../shared/domain/id-generator';
import { Ticket } from '../entities/ticket';
import { TicketPriority } from '../enums/ticket-priority.enum';
import { TicketStatus } from '../enums/ticket-status.enum';
import { TicketSource } from '../enums/ticket-source.enum';
import { TicketRepository } from '../repositories/ticket.repository';
import { sanitizeHtml } from '../../../shared/domain/sanitize-html';
import { TicketPortalAccess } from '../entities/ticket-portal-access';
import { EnsureTicketPortalAccess } from './ticket-portal-access-ensure';
import { TicketStatusCatalog } from '../../../ticket-status/domain/ticket-status-catalog';
import { WorkspaceTicketStatus } from '../../../ticket-status/domain/entities/workspace-ticket-status';
import { applyStatus } from '../ticket-status-apply';
import { CustomerNotices, noCustomerNoticesMuted } from '../customer-notices';
import { TeamNotices, noTeamNoticesMuted } from '../team-notices';
import { isDiscardedStatus, isDoneStatus, isQueueStatus, isWorkStatus } from '../ticket-status-behaviour';

interface CreateTicketProps {
  name: string;
  description: string;
  priority: TicketPriority;
  categoryId: string;
  workspaceId: string;
  reporterId: string;
  tagIds: string[];
  customFields?: Record<string, unknown>;
  departmentId?: string | null;
  organizationId?: string | null;
  projectId?: string | null;
  source?: TicketSource;
  registeredById?: string | null;
  mailboxId?: string | null;
  /** The address of that mailbox it was sent to. */
  receivedAddress?: string | null;
  originDate?: Date | null;
  /** The closed ticket it follows up, when its customer wrote to that one after the reopen window. */
  followUpOfId?: string | null;
  /** Born assigned (an email rule's assignees, already checked to be of the workspace). */
  assignees?: TicketAssignee[];
  /**
   * Born in this workspace status instead of the queue (an email rule). A resolved one is resolved
   * by nobody (see statusCountsInMetrics); a work status with nobody assigned stays in the queue
   * (see unassignedWork), and the queue with somebody assigned becomes Pending, as an assignment would.
   */
  statusId?: string | null;
  /** Born resolved by a rule: whether it still counts in the reports. Without it, it does not. */
  statusCountsInMetrics?: boolean;
  /** The emails its customer side does not get, taken from its mailbox or an email rule (see ResolveTicketCustomerNotices). */
  customerNotices?: CustomerNotices;
  /** What the team does not hear of it, when an email rule said so. */
  teamNotices?: TeamNotices;
  /** Why it was discarded, when it is born in a discarded status. */
  discardReason?: TicketDiscardReason | null;
}

export interface CreatedTicket {
  ticket: Ticket;
  /** The reporter's portal link: every ticket is born with one, whatever way it came in. */
  reporterAccess: TicketPortalAccess;
  /** The work status asked for that could not be taken for lack of an assignee: the ticket waits in the queue. */
  unassignedWork?: WorkspaceTicketStatus;
  /** Nobody was asked for and its department assigned it, as its "new tickets" setting says. */
  assignedByDepartment?: true;
  /** Named by its department's setting but not given it, because they asked for it (or are a team of only them). */
  departmentSkipped?: TicketAssignee[];
}

export class CreateTicket {
  constructor(
    private readonly idGenerator: IdGenerator,
    private readonly repository: TicketRepository,
    private readonly ensurePortalAccess: EnsureTicketPortalAccess,
    private readonly statuses: TicketStatusCatalog,
    /** Who a department's new tickets go to; left out, a department assigns nobody. */
    private readonly departmentAssignees?: DepartmentNewTicketAssignees,
  ) {}

  async execute(props: CreateTicketProps): Promise<CreatedTicket> {
    // Every ticket starts in the queue, in the workspace's default status for it
    const status = await this.statuses.defaultFor(props.workspaceId, TicketStatus.OPEN);
    const ticket = new Ticket({
      id: this.idGenerator.create(),
      name: props.name,
      description: sanitizeHtml(props.description),
      priority: props.priority,
      status: status.behaviour,
      statusId: status.getId(),
      categoryId: props.categoryId,
      workspaceId: props.workspaceId,
      reporterId: props.reporterId,
      assignees: [],
      firstResponseAt: null,
      resolvedAt: null,
      resolvedById: null,
      createdAt: null,
      deletedAt: null,
      tagIds: props.tagIds,
      customFields: props.customFields ?? {},
      discardReason: null,
      departmentId: props.departmentId ?? null,
      organizationId: props.organizationId ?? null,
      projectId: props.projectId ?? null,
      customerNotices: props.customerNotices ?? noCustomerNoticesMuted(),
      teamNotices: props.teamNotices ?? noTeamNoticesMuted(),
      source: props.source,
      registeredById: props.registeredById ?? null,
      mailboxId: props.mailboxId ?? null,
      receivedAddress: props.receivedAddress ?? null,
      originDate: props.originDate ?? null,
      followUpOfId: props.followUpOfId ?? null,
    });

    const { unassignedWork, departmentSkipped } = await this.settle(ticket, props);

    await this.repository.create(ticket);
    const reporterAccess = await this.ensurePortalAccess.execute({ ticketId: ticket.getId(), userId: ticket.reporterId });
    return {
      ticket, reporterAccess,
      ...(unassignedWork && { unassignedWork }),
      ...(!props.assignees?.length && hasAssignees(ticket) && { assignedByDepartment: true as const }),
      ...(departmentSkipped.length && { departmentSkipped }),
    };
  }

  /** The assignee and the status asked for, fitted together like any assignment; returns a work status left unmet. */
  private async settle(ticket: Ticket, props: CreateTicketProps): Promise<{ unassignedWork?: WorkspaceTicketStatus; departmentSkipped: TicketAssignee[] }> {
    // Nobody asked for (a rule assigns, or whoever creates it chooses): its department says who, if anyone
    const asked = normalizeAssignees(props.assignees ?? []);
    const wanted = props.statusId ? await this.statuses.findById(props.workspaceId, props.statusId) : null;
    let target = wanted && wanted.isActive ? wanted : null;
    // A status asked for that is not work (the queue on purpose, or born resolved or discarded) has nobody to do it
    const open = !target || isWorkStatus(target.behaviour);
    // Never to the one who asked for it: compared with the reporter, not with whoever registered it for them
    const byDepartment = asked.length || !open || !this.departmentAssignees
      ? null
      : await this.departmentAssignees(props.workspaceId, props.departmentId, { reporterId: ticket.reporterId, source: ticket.source });
    ticket.assignees = byDepartment ? byDepartment.assignees : asked;
    let unassignedWork: WorkspaceTicketStatus | undefined;
    if (target && isWorkStatus(target.behaviour) && !hasAssignees(ticket)) {
      unassignedWork = target;
      target = null;
    }
    if ((!target || isQueueStatus(target.behaviour)) && hasAssignees(ticket)) {
      target = await this.statuses.defaultFor(props.workspaceId, TicketStatus.PENDING);
    }
    if (target) applyStatus(ticket, target);
    if (isDiscardedStatus(ticket.status)) ticket.discardReason = props.discardReason ?? null;
    if (isDoneStatus(ticket.status)) {
      // Nobody did the work: resolved by no one, and out of the reports unless the rule says it counts
      ticket.resolvedAt = new Date();
      ticket.firstResolvedAt = ticket.resolvedAt;
      ticket.excludedFromMetrics = props.statusCountsInMetrics !== true;
    }
    return { unassignedWork, departmentSkipped: byDepartment?.skippedForRequester ?? [] };
  }
}
