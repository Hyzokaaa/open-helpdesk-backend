import { EmailOptOuts } from '../../../email/domain/services/email-opt-outs';
import { EmailQuoteRepository } from '../../domain/repositories/email-quote.repository';
import { EntityNotFoundError } from '../../../shared/domain/errors';
import { Query } from '../../../shared/domain/query';
import { TicketRepository } from '../../domain/repositories/ticket.repository';
import { EnsureTicketAccess, TicketAccessLevel } from '../../domain/services/ticket-ensure-access';
import { ticketReferenceOf } from '../../domain/ticket-reference';
import { SummarizeUsers, UserSummary } from '../../../user/domain/services/user-summarize';
import { AuditActivityRepository } from '../../../audit-log/domain/repositories/audit-activity.repository';
import { CommentRepository } from '../../../comment/domain/repositories/comment.repository';
import { TicketReopen } from '../../domain/ticket-reopen';
import { CustomerNotices, customerNoticesForViewer } from '../../domain/customer-notices';
import { TeamNotices } from '../../domain/team-notices';
import { DescribeWorkspacePeople } from '../../../workspace/domain/services/workspace-people-describe';
import { WorkspacePersonView } from '../../../workspace/domain/workspace-people';

/** A comment by whoever resolved it this close to resolving counts as its closing comment. */
const CLOSING_COMMENT_BEFORE_MS = 10 * 60 * 1000;
const CLOSING_COMMENT_AFTER_MS = 2 * 60 * 1000;

interface Props {
  ticketId: string;
  workspaceId: string;
  userId: string;
  isSystemAdmin: boolean;
}

export interface TicketDetailResponse {
  id: string;
  name: string;
  description: string;
  priority: string;
  status: string;
  /** The workspace status; status is its behaviour. */
  statusId: string;
  categoryId: string | null;
  projectId: string | null;
  workspaceId: string;
  reporterId: string;
  source: string;
  registeredById: string | null;
  assigneeId: string | null;
  firstResponseAt: Date | null;
  resolvedAt: Date | null;
  resolvedById: string | null;
  ticketNumber: string;
  createdAt: Date | null;
  originDate: Date | null;
  tagIds: string[];
  customFields: Record<string, unknown>;
  discardReason: string | null;
  departmentId: string | null;
  organizationId: string | null;
  firstResponseBreached: boolean;
  resolutionBreached: boolean;
  /** Since when the SLA clock is stopped (waiting); null while it runs. */
  slaPausedAt: Date | null;
  /** How long it was stopped before, in seconds: the deadlines move this much later. */
  slaPausedSeconds: number;
  accessLevel: TicketAccessLevel;
  descriptionEditedAt: Date | null;
  /** When a person last did anything to the ticket: a change, a comment, a file, an edit... */
  lastActivityAt?: Date | null;
  /** Lines of quoted text folded under the description (the opening email's signature). */
  descriptionQuotedLines?: number;
  reporter?: UserSummary | null;
  assignee?: UserSummary | null;
  registeredBy?: UserSummary | null;
  resolvedBy?: UserSummary | null;
  /** The first time it was resolved; resolvedAt is the current resolution, empty while reopened. */
  firstResolvedAt: Date | null;
  reopenCount: number;
  /** The last reopen, with the people by name; the note is left out for the requester. */
  /**
   * The ticket's people who are still in the workspace, by id, with role and photo (for their card);
   * their email only for the team. Who left keeps the name above.
   */
  people?: Record<string, WorkspacePersonView>;
  lastReopen: (TicketReopen & { by?: UserSummary | null; previousResolvedBy?: UserSummary | null }) | null;
  /** While resolved: whether whoever resolved it left a comment then. Absent when unknown. */
  resolvedWithComment?: boolean;
  /**
   * The requester as a person must not be emailed (an admin or a "sender" rule flagged the contact):
   * replies stay on the ticket and the portal. What the ticket itself mutes is in customerNotices.
   */
  reporterEmailsDisabled?: boolean;
  /** Which emails the customer side of this ticket does not get; who decided it (setBy) only for the team. */
  customerNotices: CustomerNotices;
  /** What the team does not hear of it, and who decided it; only for the team, never for the customer side. */
  teamNotices?: TeamNotices;
  /** The closed ticket this one follows up, by its reference, when it is in the same workspace. */
  followUpOf: { id: string; reference: string; name: string } | null;
}

export class GetTicketQuery implements Query<Props, TicketDetailResponse> {
  constructor(
    private readonly repository: TicketRepository,
    private readonly ensureTicketAccess: EnsureTicketAccess,
    private readonly summarizeUsers?: SummarizeUsers,
    private readonly activity?: AuditActivityRepository,
    private readonly emailQuotes?: EmailQuoteRepository,
    private readonly comments?: CommentRepository,
    private readonly optOuts?: EmailOptOuts,
    private readonly describePeople?: DescribeWorkspacePeople,
  ) {}

  async execute(props: Props): Promise<TicketDetailResponse> {
    const { level: accessLevel, isTeam } = await this.ensureTicketAccess.viewer(props);

    const ticket = await this.repository.findById(props.ticketId);
    if (!ticket || ticket.workspaceId !== props.workspaceId) {
      throw new EntityNotFoundError('Ticket not found');
    }

    const named = [
      ticket.reporterId, ticket.assigneeId, ticket.registeredById, ticket.resolvedById,
      ticket.lastReopen?.byId ?? null, ticket.lastReopen?.previousResolvedById ?? null,
    ];
    const people = this.summarizeUsers ? await this.summarizeUsers.execute(named) : null;
    const cards = this.describePeople
      ? await this.describePeople.execute(ticket.workspaceId, named, { withEmail: isTeam })
      : undefined;
    const person = (id: string | null) => (id ? people?.get(id) ?? null : null);

    // Its creation counts too, so a ticket always has one, also once retention removed its entries
    const lastActivityAt = this.activity
      ? latest(await this.activity.findLastActivityAt(props.workspaceId, 'ticket', ticket.getId()), ticket.createdAt)
      : undefined;

    const descriptionQuote = this.emailQuotes
      ? (await this.emailQuotes.findSummariesByTicketId(ticket.getId())).find((q) => q.commentId === null)
      : undefined;

    const resolvedWithComment = this.comments && ticket.resolvedAt && ticket.resolvedById
      ? await this.comments.hasCommentBy(
        ticket.getId(), ticket.resolvedById,
        new Date(ticket.resolvedAt.getTime() - CLOSING_COMMENT_BEFORE_MS), new Date(ticket.resolvedAt.getTime() + CLOSING_COMMENT_AFTER_MS),
      )
      : undefined;
    // Only for the team, so the reply box can say a reply will not be emailed
    const reporterEmailsDisabled = this.optOuts && props.userId !== ticket.reporterId
      ? !(await this.optOuts.allowsUserId(ticket.workspaceId, ticket.reporterId))
      : undefined;
    // The team's note is not for the requester, unless it is their own message from the portal
    // The ticket it follows up, named as people know it; one of another workspace (or deleted) is not shown
    const previous = ticket.followUpOfId ? await this.repository.findById(ticket.followUpOfId) : null;
    const followUpOf = previous && previous.workspaceId === ticket.workspaceId
      ? { id: previous.getId(), reference: ticketReferenceOf(previous), name: previous.name }
      : null;
    const reopen = ticket.lastReopen;
    const hideNote = !!reopen && props.userId === ticket.reporterId && reopen.byId !== props.userId;
    const lastReopen = reopen
      ? {
        ...reopen,
        ...(hideNote && { note: '' }),
        ...(people && { by: person(reopen.byId), previousResolvedBy: person(reopen.previousResolvedById) }),
      }
      : null;

    return {
      id: ticket.getId(),
      name: ticket.name,
      description: ticket.description,
      priority: ticket.priority,
      status: ticket.status,
      statusId: ticket.statusId,
      categoryId: ticket.categoryId,
      projectId: ticket.projectId,
      workspaceId: ticket.workspaceId,
      reporterId: ticket.reporterId,
      source: ticket.source,
      registeredById: ticket.registeredById,
      assigneeId: ticket.assigneeId,
      firstResponseAt: ticket.firstResponseAt,
      resolvedAt: ticket.resolvedAt,
      resolvedById: ticket.resolvedById,
      ticketNumber: ticketReferenceOf(ticket),
      createdAt: ticket.createdAt,
      originDate: ticket.originDate,
      tagIds: ticket.tagIds,
      customFields: ticket.customFields,
      discardReason: ticket.discardReason,
      departmentId: ticket.departmentId,
      organizationId: ticket.organizationId,
      firstResponseBreached: ticket.firstResponseBreached,
      resolutionBreached: ticket.resolutionBreached,
      slaPausedAt: ticket.slaPausedAt,
      slaPausedSeconds: ticket.slaPausedSeconds,
      accessLevel,
      // Deprecated: the shared AI results of the description as it is now, in the shape this field had; agents only
      descriptionEditedAt: ticket.descriptionEditedAt,
      firstResolvedAt: ticket.firstResolvedAt,
      reopenCount: ticket.reopenCount,
      lastReopen,
      followUpOf,
      ...(resolvedWithComment !== undefined && { resolvedWithComment }),
      ...(reporterEmailsDisabled !== undefined && { reporterEmailsDisabled }),
      // A rule's name or an agent's is the team's business, not the customer's
      customerNotices: customerNoticesForViewer(ticket.customerNotices, isTeam),
      ...(isTeam && { teamNotices: ticket.teamNotices }),
      ...(lastActivityAt !== undefined && { lastActivityAt }),
      ...(descriptionQuote && { descriptionQuotedLines: descriptionQuote.lineCount }),
      ...(cards && { people: cards }),
      ...(people && {
        reporter: person(ticket.reporterId),
        assignee: person(ticket.assigneeId),
        registeredBy: person(ticket.registeredById),
        resolvedBy: person(ticket.resolvedById),
      }),
    };
  }
}

function latest(...dates: (Date | null)[]): Date | null {
  const times = dates.filter((d): d is Date => d !== null).map((d) => d.getTime());
  return times.length > 0 ? new Date(Math.max(...times)) : null;
}
