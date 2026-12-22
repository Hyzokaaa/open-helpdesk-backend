import { PaginatedResult } from '../../../shared/domain/paginated-result';
import { Ticket } from '../entities/ticket';
import { TicketPriority } from '../enums/ticket-priority.enum';
import { TicketStatus } from '../enums/ticket-status.enum';
import { CustomerNotices } from '../customer-notices';
import { TeamNotices } from '../team-notices';

export interface TicketFilters {
  search?: string;
  /**
   * The search term already read as a ticket reference with the workspace's format: the counter
   * it points to, or null when it is not a reference. Left out, the default format reads it.
   */
  ticketNumber?: number | null;
  /** Spellings of the term as a stored reference (with and without the workspace prefix). */
  referenceCandidates?: string[];
  /** Tickets in any of these statuses. */
  statuses?: TicketStatus[];
  /** Tickets in any of these workspace statuses. */
  statusIds?: string[];
  excludeStatus?: string;
  priorities?: TicketPriority[];
  /** Tickets with any of these tags. */
  tagIds?: string[];
  /** In these lists, null stands for "has none". */
  departmentIds?: (string | null)[];
  /** Also the tickets of the departments this user is an agent of ("My departments"). */
  departmentsOfUserId?: string;
  organizationIds?: (string | null)[];
  projectId?: string;
  categoryIds?: (string | null)[];
  /** Only the tickets reopened at least once. */
  reopened?: boolean;
  /** Tickets assigned to any of these teams. */
  assignedTeamIds?: string[];
  /** With assignedTeamIds or alone: also the tickets assigned to a team this person is in. */
  teamsOfUserId?: string;
  /** Who has it, either matching: this person (directly or through a team of theirs), or nobody (the queue). */
  assigned?: { toUserId?: string; nobody?: boolean };
  /** Tickets this person has: assigned directly or through a team of theirs. */
  assigneeId?: string;
  /** With assigneeId: only assigned to them directly, not through a team. */
  assignedDirectly?: boolean;
  reporterId?: string;
  registeredById?: string;
  agentUserId?: string;
  sortBy?: string;
  sortOrder?: 'ASC' | 'DESC';
}

export interface TicketRepository {
  create(ticket: Ticket): Promise<void>;
  findById(id: string): Promise<Ticket | null>;
  /** Deleted ones too: for system administrators, who can read and restore them. */
  findByIdIncludingDeleted(id: string): Promise<Ticket | null>;
  findAll(
    workspaceId: string,
    filters: TicketFilters,
    page: number,
    limit: number,
  ): Promise<PaginatedResult<Ticket>>;
  update(ticket: Ticket): Promise<void>;
  /**
   * Whether this person has the ticket: assigned to it directly, or a member of a team (not deleted)
   * it is assigned to.
   */
  isAssignedTo(ticketId: string, userId: string): Promise<boolean>;
  /** The tickets a team is assigned to, deleted ones too. */
  findIdsAssignedToTeam(teamId: string): Promise<string[]>;
  softDelete(id: string): Promise<void>;
  countByWorkspaceIdSince(workspaceId: string, since: Date): Promise<number>;
  /** The ticket of a workspace with this reference as stored (TK-000042), or null. */
  findByReference(workspaceId: string, reference: string): Promise<Ticket | null>;
  /**
   * Gives every open ticket (status behaviour not in CLOSED_STATUSES, not deleted) that came in
   * through this mailbox of this workspace these customer notices, in one statement. Returns how
   * many tickets it changed. Closed tickets are never touched.
   */
  setCustomerNoticesOfOpenByMailbox(workspaceId: string, mailboxId: string, notices: CustomerNotices): Promise<number>;
  /**
   * Writes only the ticket's team notices, so a change made at the same time by someone else (an
   * assignment, a status) is never overwritten with an older copy of the ticket.
   */
  setTeamNotices(ticketId: string, notices: TeamNotices): Promise<void>;
  /** How many open tickets (same meaning as above) each mailbox of the workspace has; mailboxes with none are left out. */
  countOpenByMailbox(workspaceId: string): Promise<Map<string, number>>;
}
