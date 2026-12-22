import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { TicketPriority } from '../../../../ticket/domain/enums/ticket-priority.enum';
import { TicketStatus } from '../../../../ticket/domain/enums/ticket-status.enum';
import { SELECTABLE_STATUSES } from '../../../../ticket/domain/ticket-status-behaviour';
import { TicketSource } from '../../../../ticket/domain/enums/ticket-source.enum';
import { TicketDiscardReason } from '../../../../ticket/domain/enums/ticket-discard-reason.enum';
import { WorkspaceRole } from '../../../../workspace/domain/enums/workspace-role.enum';

/*
 * Schemas for the OpenAPI document only. The handlers return the DTOs of their use cases;
 * these classes mirror those shapes field by field so the document can describe them.
 * Keep them in step with the use case responses they name.
 */

const ULID = '01JABCDEF0123456789ABCDEFG';

/** Mirrors TicketListItem (list-tickets.query.ts). */
/** An agent or a team a ticket is assigned to. */
export class ApiTicketAssignee {
  @ApiProperty({ enum: ['agent', 'team'], description: '`agent`: a user id; `team`: a team id.' })
  type!: 'agent' | 'team';

  @ApiProperty({ example: ULID })
  id!: string;
}

export class ApiTicketListItem {
  @ApiProperty({ example: ULID })
  id!: string;

  @ApiProperty({ example: 'Cannot log in to the portal' })
  name!: string;

  @ApiProperty({ enum: TicketPriority, enumName: 'TicketPriority' })
  priority!: TicketPriority;

  @ApiProperty({ enum: SELECTABLE_STATUSES, enumName: 'TicketStatus', description: 'What its status does: `open` is the queue, `pending`, `in-progress` and `waiting` are somebody\'s work (`waiting` stops the SLA clock), `resolved` and `discarded` are closed.' })
  status!: TicketStatus;

  @ApiProperty({ example: ULID, description: 'The workspace status the ticket is in (see `GET /ticket-statuses`); `status` is what it does.' })
  statusId!: string;

  @ApiProperty({ example: 'Waiting on customer', description: 'The name of that status as written: the one the workspace gave it, or for a built-in status the name it got in the workspace\'s language. Never translated per reader; GET /ticket-statuses gives its translations.' })
  statusName!: string;

  @ApiProperty({ type: String, nullable: true })
  categoryId!: string | null;

  @ApiProperty({ type: String, nullable: true })
  projectId!: string | null;

  @ApiProperty({ description: 'User who opened the ticket.' })
  reporterId!: string;

  @ApiProperty({ type: () => [ApiTicketAssignee], description: 'Who it is assigned to: agents and teams, in the order they were added. Empty while it waits in the queue (`open`).' })
  assignees!: ApiTicketAssignee[];

  @ApiProperty({ example: 'TK-000042', description: 'Ticket reference, unique per workspace, in its format (sequential like TK-000042 or random like TK-7QX4M2K, with the reference of its organization after the prefix when the workspace adds it: TK-ACME-000042). Opaque: show it, do not parse it.' })
  ticketNumber!: string;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  createdAt!: string | null;

  @ApiProperty({ type: String, format: 'date-time', nullable: true, description: 'When a person last acted on the ticket: opened, answered, edited, moved, attached a file… Internal writes do not count.' })
  lastActivityAt!: string | null;

  @ApiProperty({ type: [String] })
  tagIds!: string[];

  @ApiProperty({ type: 'object', additionalProperties: true, description: 'Custom field values keyed by field definition id.' })
  customFields!: Record<string, unknown>;

  @ApiProperty({ type: String, nullable: true })
  departmentId!: string | null;

  @ApiProperty({ type: String, nullable: true })
  organizationId!: string | null;

  @ApiProperty()
  firstResponseBreached!: boolean;

  @ApiProperty()
  resolutionBreached!: boolean;

  @ApiProperty({ example: 0, description: 'How many times it was reopened.' })
  reopenCount!: number;
}

export class ApiTicketPage {
  @ApiProperty({ type: [ApiTicketListItem] })
  items!: ApiTicketListItem[];

  @ApiProperty({ example: 57, description: 'Total matching tickets across all pages.' })
  total!: number;

  @ApiProperty({ example: 1 })
  page!: number;

  @ApiProperty({ example: 20 })
  limit!: number;
}


/** Mirrors TicketDetailResponse (get-ticket.query.ts) as the public API returns it, without user summaries. */
export class ApiTicketDetail {
  @ApiProperty({ example: ULID })
  id!: string;

  @ApiProperty({ example: 'Cannot log in to the portal' })
  name!: string;

  @ApiProperty({ description: 'HTML body of the ticket.' })
  description!: string;

  @ApiProperty({ enum: TicketPriority, enumName: 'TicketPriority' })
  priority!: TicketPriority;

  @ApiProperty({ enum: SELECTABLE_STATUSES, enumName: 'TicketStatus', description: 'What its status does: `open` is the queue, `pending`, `in-progress` and `waiting` are somebody\'s work (`waiting` stops the SLA clock), `resolved` and `discarded` are closed.' })
  status!: TicketStatus;

  @ApiProperty({ example: ULID, description: 'The workspace status the ticket is in (see `GET /ticket-statuses`); `status` is what it does.' })
  statusId!: string;

  @ApiProperty({ example: 'Waiting on customer', description: 'The name of that status as written: the one the workspace gave it, or for a built-in status the name it got in the workspace\'s language. Never translated per reader; GET /ticket-statuses gives its translations.' })
  statusName!: string;

  @ApiProperty({ type: String, nullable: true })
  categoryId!: string | null;

  @ApiProperty({ type: String, nullable: true })
  projectId!: string | null;

  @ApiProperty()
  workspaceId!: string;

  @ApiProperty({ description: 'User who opened the ticket.' })
  reporterId!: string;

  @ApiProperty({ enum: TicketSource, enumName: 'TicketSource' })
  source!: TicketSource;

  @ApiProperty({ type: String, nullable: true, description: 'User who registered the ticket on behalf of the reporter.' })
  registeredById!: string | null;

  @ApiProperty({ type: () => [ApiTicketAssignee], description: 'Who it is assigned to: agents and teams, in the order they were added. Empty while it waits in the queue (`open`).' })
  assignees!: ApiTicketAssignee[];

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  firstResponseAt!: string | null;

  @ApiProperty({ type: String, format: 'date-time', nullable: true, description: 'The current resolution; empty while the ticket is open again after a reopen.' })
  resolvedAt!: string | null;

  @ApiProperty({ type: String, nullable: true })
  resolvedById!: string | null;

  @ApiProperty({ type: String, format: 'date-time', nullable: true, description: 'The first time it was resolved, kept through reopens.' })
  firstResolvedAt!: string | null;

  @ApiProperty({ example: 0, description: 'How many times it was reopened.' })
  reopenCount!: number;

  @ApiProperty({ example: 'TK-000042', description: 'Ticket reference in the workspace format. Opaque: show it, do not parse it.' })
  ticketNumber!: string;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  createdAt!: string | null;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  originDate!: string | null;

  @ApiProperty({ type: [String] })
  tagIds!: string[];

  @ApiProperty({ type: 'object', additionalProperties: true })
  customFields!: Record<string, unknown>;

  @ApiProperty({ enum: TicketDiscardReason, enumName: 'TicketDiscardReason', nullable: true })
  discardReason!: TicketDiscardReason | null;

  @ApiProperty({ type: String, nullable: true })
  departmentId!: string | null;

  @ApiProperty({ type: String, nullable: true })
  organizationId!: string | null;

  @ApiProperty()
  firstResponseBreached!: boolean;

  @ApiProperty()
  resolutionBreached!: boolean;

  @ApiProperty({ type: String, format: 'date-time', nullable: true, description: 'Since when the SLA clock is stopped, while the ticket is in a `waiting` status; null while it runs.' })
  slaPausedAt!: string | null;

  @ApiProperty({ example: 0, description: 'How long the SLA clock was stopped before, in seconds: the first response and resolution deadlines move this much later.' })
  slaPausedSeconds!: number;

  @ApiProperty({ enum: ['full', 'readonly'], description: 'What the key creator may do with this ticket.' })
  accessLevel!: 'full' | 'readonly';

  @ApiProperty({ description: 'Whether the key creator is the team on this ticket and sees its internal notes. False for an agent who asked for the ticket and does not have it assigned, unless they follow it.' })
  viewerIsTeam!: boolean;

  @ApiPropertyOptional({ enum: [true], description: 'Present when the key creator is an agent who asked for this ticket: they see it as its requester and cannot follow it themselves.' })
  viewerIsRequester?: true;

  @ApiPropertyOptional({ type: String, format: 'date-time', nullable: true, description: 'For that requester, while the ticket is resolved: until when they can reopen it themselves; null once the window has passed.' })
  requesterReopenUntil?: string | null;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  descriptionEditedAt!: string | null;

  @ApiProperty({
    type: 'object',
    description: 'Which emails the customer side of the ticket does not get. `muted` is `"all"` (nothing at all) or a list of `received`, `reply`, `status-changed`, `reopened`, `satisfaction-survey`; `mutedChannels`, when present, lists the ways that are off for every kind (`inApp`, `email`) and makes the muted kinds count in the app too (without it only emails are muted); `setBy` says who decided it (`mailbox`, `rule`, `agent`, `import` or `automatic-sender`, with `label`, `id` and `at`; `automatic-sender` means the email that opened the ticket was written by a machine, such as an out-of-office reply, a bounce or a report from a robot, and its `label` says how that was told: `auto-submitted`, `precedence`, `x-autoreply`, `null-return-path` or `mail-system`), absent when nothing is muted.',
    example: { muted: ['received'], setBy: { by: 'mailbox', label: 'abuse@example.com', id: ULID, at: '2026-11-28T10:15:00.000Z' } },
  })
  customerNotices!: { muted: string[] | 'all'; mutedChannels?: string[]; setBy?: { by: string; label?: string; id?: string; at: string } };

  @ApiProperty({
    type: 'object',
    description: 'Read-only. What the team does not hear of the ticket, set by an email rule or an agent, until an agent changes it on the ticket. `muted` is `"all"` (nothing at all) or the events that are off: `created`, `customer-reply`, `team-comment`, `assignment`, `mention`, `status-changed`, `reopened`, `transfer`, `sla-breached`; `mutedChannels` lists the ways that are off for every event: `inApp`, `email`, `matrix` (a person\'s own chat) and `rooms` (the workspace\'s chat rooms). A notice goes out only when both its event and its way are on. `setBy` says who decided it (`rule`, `agent` or `import`). A rule\'s "notify" always goes out, and so do webhooks.',
    example: { muted: ['created', 'customer-reply'], mutedChannels: ['email'], setBy: { by: 'rule', label: 'Backup reports', id: ULID, at: '2026-12-10T10:15:00.000Z' } },
  })
  teamNotices!: { muted: string[] | 'all'; mutedChannels: string[]; setBy?: { by: string; label?: string; id?: string; at: string } };

  @ApiProperty({ description: 'Read-only, kept for older integrations: true when no email at all goes to the customer side (`customerNotices.muted` is `"all"`, or its `mutedChannels` has `email`).' })
  emailsDisabled!: boolean;
}

/** Mirrors CreateTicketResponse (create-ticket.command.ts). */
export class ApiCreatedTicket {
  @ApiProperty({ example: ULID })
  id!: string;

  @ApiProperty({ example: 'Cannot log in to the portal' })
  name!: string;

  @ApiProperty({ enum: SELECTABLE_STATUSES, enumName: 'TicketStatus', example: TicketStatus.OPEN })
  status!: TicketStatus;
}

/**
 * PATCH /tickets/:id returns UpdateTicketResponse when a field other than status or assignee
 * changed, and only the id otherwise; the optional fields cover both.
 */
export class ApiReopenedTicket {
  @ApiProperty({ example: ULID })
  id!: string;

  @ApiProperty({ enum: [TicketStatus.OPEN, TicketStatus.PENDING, TicketStatus.IN_PROGRESS], description: 'The `status` asked for (`in-progress` when left out), with whoever had it; `open` (the queue) when asked for, or when nobody on the team can take it.' })
  status!: TicketStatus;

  @ApiProperty({ example: ULID, description: 'The workspace status it went back to.' })
  statusId!: string;

  @ApiProperty({ type: () => [ApiTicketAssignee], description: 'Who it is assigned to: agents and teams, in the order they were added. Empty while it waits in the queue (`open`).' })
  assignees!: ApiTicketAssignee[];

  @ApiProperty({ description: 'How many times it has been reopened, this one included.', example: 1 })
  reopenCount!: number;
}

export class ApiUpdatedTicket {
  @ApiProperty({ example: ULID })
  id!: string;

  @ApiPropertyOptional({ description: 'Present when name, description, priority, category, tags or custom fields were sent.' })
  name?: string;

  @ApiPropertyOptional({ enum: TicketPriority, enumName: 'TicketPriority', description: 'Present when name, description, priority, category, tags or custom fields were sent.' })
  priority?: TicketPriority;

  @ApiPropertyOptional({ type: String, nullable: true, description: 'Present when name, description, priority, category, tags or custom fields were sent.' })
  categoryId?: string | null;
}

/** A status of the workspace's tickets (GET /ticket-statuses). */
export class ApiTicketStatus {
  @ApiProperty({ example: ULID })
  id!: string;

  @ApiProperty({ example: 'Pending approval', description: "Its name as written, in the workspace's language for the built-in ones. The same name is in `statusName` on tickets and webhooks." })
  name!: string;

  @ApiProperty({
    type: 'object', additionalProperties: { type: 'string' }, example: { en: 'Waiting on customer', es: 'Esperando al cliente' },
    description: 'What it is called in other languages, by language code. A built-in status has one for each language the app is written in, until somebody renames it; one the workspace created has none and reads the same in every language.',
  })
  translations!: Record<string, string>;

  @ApiProperty({ enum: SELECTABLE_STATUSES, enumName: 'TicketStatus', description: 'What a ticket in it does; it never changes. Every behaviour has at least one active status, and one default.' })
  behaviour!: TicketStatus;

  @ApiProperty({ example: 'purple', description: 'A palette token: red, yellow, green, blue, purple, pink, teal, orange or gray.' })
  color!: string;

  @ApiProperty({ example: 3, description: 'Its place in the workspace\'s order.' })
  position!: number;

  @ApiProperty({ description: 'The status a ticket takes when only the behaviour (`status`) is sent.' })
  isDefault!: boolean;

  @ApiProperty({ description: 'A deactivated status cannot be chosen; tickets in it keep it.' })
  isActive!: boolean;

  @ApiProperty({ description: 'One every workspace starts with: it can be renamed or deactivated, not deleted.' })
  isBuiltIn!: boolean;
}

/** Mirrors CommentListItem (list-ticket-comments.query.ts) as the public API returns it, without author summaries. */
export class ApiCommentAutomation {
  @ApiProperty({ example: ULID })
  ruleId!: string;

  @ApiProperty({ example: '3CX notices', description: 'The rule\'s name when it added the message.' })
  ruleName!: string;
}

export class ApiComment {
  @ApiProperty({ example: ULID })
  id!: string;

  @ApiProperty({ description: 'HTML body of the comment.' })
  content!: string;

  @ApiProperty({ type: String, nullable: true, description: 'User who wrote the comment; null for an automatic message (see automatedBy).' })
  authorId!: string | null;

  @ApiProperty({ type: ApiCommentAutomation, nullable: true, description: 'The email rule that added an automatic message; null for a comment somebody wrote.' })
  automatedBy!: ApiCommentAutomation | null;

  @ApiProperty({ type: [String], description: 'The people the comment mentions by name (teams mentioned are in its text as `team:<id>`).' })
  mentionedUserIds!: string[];

  @ApiProperty({ description: 'An internal note, for agents only: the customer side never reads it.' })
  internal!: boolean;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  createdAt!: string | null;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  editedAt!: string | null;
}

export class ApiCommentPage {
  @ApiProperty({ type: [ApiComment] })
  items!: ApiComment[];

  @ApiProperty({ example: 3 })
  total!: number;

  @ApiProperty({ example: 1 })
  page!: number;

  @ApiProperty({ example: 20 })
  limit!: number;
}

/** Mirrors CreateCommentResponse (create-comment.command.ts). */
export class ApiCreatedComment {
  @ApiProperty({ example: ULID })
  id!: string;

  @ApiProperty()
  content!: string;

  @ApiProperty()
  ticketId!: string;

  @ApiProperty()
  authorId!: string;
}

/** Mirrors the object GET /members builds in the controller. */
export class ApiMember {
  @ApiProperty({ description: 'Membership id.' })
  id!: string;

  @ApiProperty()
  userId!: string;

  @ApiProperty({ example: 'jane@example.com' })
  email!: string;

  @ApiProperty({ example: 'Jane' })
  firstName!: string;

  @ApiProperty({ example: 'Doe' })
  lastName!: string;

  @ApiProperty({ enum: WorkspaceRole, enumName: 'WorkspaceRole' })
  role!: WorkspaceRole;
}

export class ApiMemberPage {
  @ApiProperty({ type: [ApiMember] })
  items!: ApiMember[];

  @ApiProperty({ example: 42, description: 'Total matching members across all pages.' })
  total!: number;

  @ApiProperty({ example: 1 })
  page!: number;

  @ApiProperty({ example: 20 })
  limit!: number;
}

/** Mirrors OrganizationSummary (organization-summary.ts). */
export class ApiOrganization {
  @ApiProperty({ example: ULID })
  id!: string;

  @ApiProperty({ example: 'AVM Storage & Shipping Ltd' })
  name!: string;

  @ApiProperty({ type: String, nullable: true, example: 'AVM', description: 'Short code, unique in the workspace: 1 to 10 upper-case letters or digits. Null when the organization has none. Ticket references can carry it (TK-AVM-000042).' })
  reference!: string | null;

  @ApiProperty({ type: String, nullable: true, example: 'Storage and shipping customer' })
  description!: string | null;

  @ApiProperty({ type: [String], example: ['avm.example'], description: 'Email domains whose senders join the organization.' })
  domains!: string[];
}

export class ApiOrganizationPage {
  @ApiProperty({ type: [ApiOrganization] })
  items!: ApiOrganization[];

  @ApiProperty({ example: 12, description: 'Total matching organizations across all pages.' })
  total!: number;

  @ApiProperty({ example: 1 })
  page!: number;

  @ApiProperty({ example: 20 })
  limit!: number;
}

class ApiExchangedUser {
  @ApiProperty()
  id!: string;

  @ApiProperty({ example: 'jane@example.com' })
  email!: string;
}

/** Mirrors ExchangeTokenResponse (exchange-token.command.ts). */
export class ApiExchangedToken {
  @ApiProperty({ description: 'Signed-in session token for the user (JWT). No refresh token is issued.' })
  accessToken!: string;

  @ApiProperty({ type: ApiExchangedUser })
  user!: ApiExchangedUser;
}

/** Body of every error response. */
export class ApiErrorBody {
  @ApiProperty({ example: 404 })
  statusCode!: number;

  @ApiProperty({
    oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }],
    example: 'Ticket not found',
    description: 'A sentence, or a list of sentences for validation errors.',
  })
  message!: string | string[];

  @ApiPropertyOptional({ example: 'EntityNotFoundError' })
  error?: string;
}

export const API_RESPONSE_EXTRA_MODELS: Function[] = [];
