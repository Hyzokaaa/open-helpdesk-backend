import { Id } from '../../../shared/domain/id';
import { TicketPriority } from '../enums/ticket-priority.enum';
import { TicketDiscardReason } from '../enums/ticket-discard-reason.enum';
import { TicketSource } from '../enums/ticket-source.enum';
import { TicketStatus } from '../enums/ticket-status.enum';
import { TicketReopen } from '../ticket-reopen';
import { CustomerNotices, noCustomerNoticesMuted } from '../customer-notices';
import { TeamNotices, noTeamNoticesMuted } from '../team-notices';
import { TicketAssignee, normalizeAssignees } from '../ticket-assignees';

interface Props {
  id: string;
  name: string;
  description: string;
  priority: TicketPriority;
  status: TicketStatus;
  statusId: string;
  categoryId: string;
  workspaceId: string;
  reporterId: string;
  /** Agents and teams it is assigned to; none while it waits in the queue. */
  assignees?: TicketAssignee[];
  firstResponseAt?: Date | null;
  resolvedAt: Date | null;
  resolvedById: string | null;
  createdAt: Date | null;
  /** When a person last acted on it, from its history; read only (the history moves it). */
  lastActivityAt?: Date | null;
  deletedAt: Date | null;
  ticketNumber?: number;
  reference?: string | null;
  tagIds: string[];
  customFields: Record<string, unknown>;
  discardReason: TicketDiscardReason | null;
  customerNotices?: CustomerNotices;
  teamNotices?: TeamNotices;
  firstResponseBreached?: boolean;
  resolutionBreached?: boolean;
  slaPausedAt?: Date | null;
  slaPausedSeconds?: number;
  excludedFromMetrics?: boolean;
  source?: TicketSource;
  departmentId?: string | null;
  organizationId?: string | null;
  projectId?: string | null;
  registeredById?: string | null;
  mailboxId?: string | null;
  receivedAddress?: string | null;
  originDate?: Date | null;
  descriptionEditedAt?: Date | null;
  firstResolvedAt?: Date | null;
  reopenCount?: number;
  lastReopen?: TicketReopen | null;
  followUpOfId?: string | null;
}

export class Ticket {
  readonly id: Id;
  name: string;
  description: string;
  priority: TicketPriority;
  /** The behaviour of its status, copied so the queue, SLA and reports filter by it. Set with statusId, by applyStatus. */
  status: TicketStatus;
  /** The workspace status it is in. */
  statusId: string;
  categoryId: string;
  workspaceId: string;
  reporterId: string;
  /** Agents and teams it is assigned to, each once; empty while it waits in the queue. */
  assignees: TicketAssignee[];
  firstResponseAt: Date | null;
  resolvedAt: Date | null;
  resolvedById: string | null;
  createdAt: Date | null;
  lastActivityAt: Date | null;
  deletedAt: Date | null;
  ticketNumber: number;
  /** The reference people see, fixed at creation; null only for tickets not yet stored. */
  reference: string | null;
  tagIds: string[];
  customFields: Record<string, unknown>;
  discardReason: TicketDiscardReason | null;
  /**
   * The emails its customer side does not get: copied from its mailbox (or set by an email rule)
   * when it was created, changeable on the ticket. The team's notices go on.
   */
  customerNotices: CustomerNotices;
  /**
   * What the team does not hear of it: set by an email rule when it was created (a machine's alert,
   * say), changeable on the ticket. Its customer emails are apart, in customerNotices.
   */
  teamNotices: TeamNotices;
  firstResponseBreached: boolean;
  resolutionBreached: boolean;
  /** Since when the SLA clock is stopped (the ticket is waiting); null while it runs. */
  slaPausedAt: Date | null;
  /** How long the SLA clock was stopped before, in all: its deadlines move this much later. */
  slaPausedSeconds: number;
  /**
   * Left out of the reports (times, SLA, counts): an email rule resolved it the moment it arrived
   * and was told it does not count. Reopening it makes it real work again.
   */
  excludedFromMetrics: boolean;
  departmentId: string | null;
  organizationId: string | null;
  projectId: string | null;
  source: TicketSource;
  registeredById: string | null;
  mailboxId: string | null;
  /** The address of its mailbox the opening email was sent to (the mailbox's own, or one of its aliases). */
  receivedAddress: string | null;
  originDate: Date | null;
  descriptionEditedAt: Date | null;
  /** The first time it was resolved; kept when it is reopened and resolved again. */
  firstResolvedAt: Date | null;
  reopenCount: number;
  lastReopen: TicketReopen | null;
  /** The closed ticket this one follows up: its customer wrote to it again after the reopen window. */
  followUpOfId: string | null;

  constructor(props: Props) {
    this.id = new Id(props.id);
    this.name = props.name;
    this.description = props.description;
    this.priority = props.priority;
    this.status = props.status;
    this.statusId = props.statusId;
    this.categoryId = props.categoryId;
    this.workspaceId = props.workspaceId;
    this.reporterId = props.reporterId;
    this.assignees = normalizeAssignees(props.assignees ?? []);
    this.firstResponseAt = props.firstResponseAt ?? null;
    this.resolvedAt = props.resolvedAt;
    this.resolvedById = props.resolvedById ?? null;
    this.createdAt = props.createdAt;
    this.lastActivityAt = props.lastActivityAt ?? null;
    this.deletedAt = props.deletedAt;
    this.ticketNumber = props.ticketNumber ?? 0;
    this.reference = props.reference ?? null;
    this.tagIds = props.tagIds;
    this.customFields = props.customFields ?? {};
    this.customerNotices = props.customerNotices ?? noCustomerNoticesMuted();
    this.teamNotices = props.teamNotices ?? noTeamNoticesMuted();
    this.discardReason = props.discardReason ?? null;
    this.firstResponseBreached = props.firstResponseBreached ?? false;
    this.resolutionBreached = props.resolutionBreached ?? false;
    this.slaPausedAt = props.slaPausedAt ?? null;
    this.slaPausedSeconds = props.slaPausedSeconds ?? 0;
    this.excludedFromMetrics = props.excludedFromMetrics ?? false;
    this.departmentId = props.departmentId ?? null;
    this.organizationId = props.organizationId ?? null;
    this.projectId = props.projectId ?? null;
    this.source = props.source ?? TicketSource.UI;
    this.registeredById = props.registeredById ?? null;
    this.mailboxId = props.mailboxId ?? null;
    this.receivedAddress = props.receivedAddress ?? null;
    this.originDate = props.originDate ?? null;
    this.descriptionEditedAt = props.descriptionEditedAt ?? null;
    this.firstResolvedAt = props.firstResolvedAt ?? null;
    this.reopenCount = props.reopenCount ?? 0;
    this.lastReopen = props.lastReopen ?? null;
    this.followUpOfId = props.followUpOfId ?? null;
  }

  getId(): string {
    return this.id.get();
  }
}
