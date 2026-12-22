import { TicketAssignee, directAgentIds } from '../../domain/ticket-assignees';
import { TeamRepository } from '../../../team/domain/repositories/team.repository';
import { requesterReopenUntil } from '../../domain/ticket-requester-reopen';
import { DEFAULT_REOPEN_WINDOW_DAYS } from '../../domain/ticket-reopen-window';
import { TicketStatus } from '../../domain/enums/ticket-status.enum';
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
  /** The workspace's window for its requester to reopen it; left out, the default. */
  reopenWindowDays?: number;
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
  /**
   * Who it is assigned to: agents and, for the staff only, teams. Named when the query can read
   * people (and teams); a customer never sees the teams that work on it.
   */
  assignees: TicketAssigneeDetail[];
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
  /**
   * Whether the viewer is the team on this ticket (sees and writes internal notes). False for an
   * agent who asked for it and does not have it, unless somebody made them follow it.
   */
  viewerIsTeam: boolean;
  /** Set when the viewer is an agent who asked for it: they cannot make themselves follow it. */
  viewerIsRequester?: true;
  /** For that requester, while resolved: until when they can reopen it themselves, or null past the window. */
  requesterReopenUntil?: string | null;
  descriptionEditedAt: Date | null;
  /** When a person last did anything to the ticket: a change, a comment, a file, an edit... */
  lastActivityAt?: Date | null;
  /** Lines of quoted text folded under the description (the opening email's signature). */
  descriptionQuotedLines?: number;
  reporter?: UserSummary | null;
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
    private readonly teams?: TeamRepository,
  ) {}

  async execute(props: Props): Promise<TicketDetailResponse> {
    const { level: accessLevel, isTeam, isStaff, asRequester } = await this.ensureTicketAccess.viewer(props);

    const ticket = await this.repository.findById(props.ticketId);
    if (!ticket || ticket.workspaceId !== props.workspaceId) {
      throw new EntityNotFoundError('Ticket not found');
    }

    const named = [
      ticket.reporterId, ...directAgentIds(ticket), ticket.registeredById, ticket.resolvedById,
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
      // Teams are named to all the staff (as in the list of tickets), never to a customer
      assignees: await this.assigneesFor(ticket.assignees, isStaff, person),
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
      viewerIsTeam: isTeam,
      ...(asRequester && { viewerIsRequester: true as const }),
      ...(asRequester && ticket.status === TicketStatus.RESOLVED && {
        requesterReopenUntil: requesterReopenUntil(ticket, props.userId, props.reopenWindowDays ?? DEFAULT_REOPEN_WINDOW_DAYS),
      }),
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
        registeredBy: person(ticket.registeredById),
        resolvedBy: person(ticket.resolvedById),
      }),
    };
  }

  /** The assignees as the viewer may see them: teams only for the staff, named when it can read them. */
  private async assigneesFor(
    assignees: TicketAssignee[],
    isStaff: boolean,
    person: (id: string | null) => { firstName: string; lastName: string } | null,
  ): Promise<TicketAssigneeDetail[]> {
    const out: TicketAssigneeDetail[] = [];
    for (const a of assignees) {
      if (a.type === 'agent') {
        const p = person(a.id);
        out.push(p ? { type: 'agent', id: a.id, firstName: p.firstName, lastName: p.lastName } : { type: 'agent', id: a.id });
      } else if (isStaff) {
        const team = this.teams ? await this.teams.findById(a.id) : null;
        out.push(team ? { type: 'team', id: a.id, name: team.name } : { type: 'team', id: a.id });
      }
    }
    return out;
  }
}

export type TicketAssigneeDetail =
  | { type: 'agent'; id: string; firstName?: string; lastName?: string }
  | { type: 'team'; id: string; name?: string };

function latest(...dates: (Date | null)[]): Date | null {
  const times = dates.filter((d): d is Date => d !== null).map((d) => d.getTime());
  return times.length > 0 ? new Date(Math.max(...times)) : null;
}
