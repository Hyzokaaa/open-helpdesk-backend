import { TicketAssignee, hasAssignees } from '../../../ticket/domain/ticket-assignees';
import { TeamRepository } from '../../../team/domain/repositories/team.repository';
import { commentPreview } from '../../../comment/domain/comment-preview';
import { isRequesterOnly } from '../../../ticket/domain/ticket-requester-side';
import { LocalizedName, nameIn } from '../../../shared/domain/localized-name';
import { TicketRepository } from '../../../ticket/domain/repositories/ticket.repository';
import { Ticket } from '../../../ticket/domain/entities/ticket';
import { ticketReferenceOf } from '../../../ticket/domain/ticket-reference';
import { UserRepository } from '../../../user/domain/repositories/user.repository';
import { User } from '../../../user/domain/entities/user';
import { DepartmentRepository } from '../../../department/domain/repositories/department.repository';
import { WorkspaceRepository } from '../../../workspace/domain/repositories/workspace.repository';
import { WorkspaceMemberRepository } from '../../../workspace/domain/repositories/workspace-member.repository';
import { WorkspaceRole } from '../../../workspace/domain/enums/workspace-role.enum';
import { MatrixRoom } from '../entities/matrix-room';
import { MatrixBot } from '../entities/matrix-bot';
import { MatrixNoticeEvent } from '../enums/matrix-notice-event.enum';
import { MatrixNotice, matrixNoticeContent, matrixReplyNoteContent } from '../matrix-notice-content';
import { MatrixFileSource, MatrixNoticeFile, matrixFilesToSend } from '../matrix-notice-files';
import { matrixText } from '../matrix-notice-texts';
import { MatrixNoticeThrottle } from '../matrix-notice-throttle';
import { matrixRoomCovers, matrixRoomsToTell } from '../matrix-room-scope';
import { MatrixBotRepository } from '../repositories/matrix-bot.repository';
import { MatrixRoomRepository } from '../repositories/matrix-room.repository';
import { ResolveMatrixBot } from './matrix-bot-resolve';
import { DeliverMatrixNotice } from './matrix-notice-deliver';

import { WorkspaceLinks } from '../../../shared/domain/workspace-links';
import { TeamNoticeChannel, TicketTeamNotice } from '../../../ticket/domain/enums/ticket-team-notice.enum';
import { isTeamNoticeMuted } from '../../../ticket/domain/team-notices';
/** How much of a ticket's or reply's text a notice carries, when its room includes text. */
export const MATRIX_EXCERPT_LENGTH = 300;
/** A new ticket from an older email (a mailbox read for the first time) is not news to announce. */
const HISTORICAL_AFTER_MS = 60 * 60 * 1000;

const TEAM_ROLES = new Set<WorkspaceRole>([WorkspaceRole.ADMIN, WorkspaceRole.SUPERVISOR, WorkspaceRole.AGENT]);

/** Behaviours, and the names of the statuses when somebody named them (null: worded as the behaviour). */
export interface StatusMove {
  oldStatus: string;
  newStatus: string;
  /** Read in the room's language; null words the behaviour. */
  oldStatusName?: LocalizedName | null;
  newStatusName?: LocalizedName | null;
}

export type MatrixTicketChange =
  | { event: MatrixNoticeEvent.TICKET_CREATED }
  /** statusChange: the same assignment also moved the status. */
  | { event: MatrixNoticeEvent.TICKET_ASSIGNED; assignees: TicketAssignee[]; previousAssignees?: TicketAssignee[]; statusChange?: StatusMove }
  /** assigneeChange: the same status change also moved the assignee. */
  | ({ event: MatrixNoticeEvent.STATUS_CHANGED; reopened: boolean; actorId: string | null; assigneeChange?: { assignees: TicketAssignee[]; previousAssignees?: TicketAssignee[] } } & StatusMove)
  /** Any comment: told as a customer reply or a team comment depending on who wrote it. */
  | { event: MatrixNoticeEvent.CUSTOMER_REPLY; authorId: string; commentId: string; commentText: string; /** An internal note: always the team's. */ internal?: boolean }
  | { event: MatrixNoticeEvent.SLA_BREACHED; target: 'first-response' | 'resolution' };

interface Target {
  workspaceId: string;
  ticketId: string;
  /** Tells this occurrence apart from others of the same kind (a comment ID, the time of a change). */
  occurrence: string;
}

type Props = MatrixTicketChange & Target;

/** A change once its author is known: a comment by the team is not a customer reply. */
type Change = (MatrixTicketChange | { event: MatrixNoticeEvent.TEAM_COMMENT; authorId: string; commentId: string; commentText: string; internal?: boolean }) & Target;

/**
 * Tells the workspace's rooms that hear of this kind of change about it, in the workspace's
 * language, replying to the ticket's first notice. Never the ticket's text unless the room asked for it.
 */
export class NotifyMatrixRooms {
  constructor(
    private readonly roomRepository: MatrixRoomRepository,
    private readonly botRepository: MatrixBotRepository,
    private readonly ticketRepository: TicketRepository,
    private readonly userRepository: UserRepository,
    private readonly departmentRepository: DepartmentRepository,
    private readonly workspaceRepository: WorkspaceRepository,
    private readonly memberRepository: WorkspaceMemberRepository,
    /** The workspace's links: short on its own domain, with its slug on the installation's address. */
    private readonly workspaceLinks: (workspaceId: string, slug: string) => Promise<WorkspaceLinks>,
    private readonly throttle: MatrixNoticeThrottle,
    private readonly deliver: DeliverMatrixNotice,
    private readonly files: MatrixFileSource,
    /** Names the teams a ticket is assigned to; without it they show as "a team". */
    private readonly teamRepository?: TeamRepository,
  ) {}

  async execute(given: Props): Promise<number> {
    const rooms = (await this.roomRepository.findByWorkspaceId(given.workspaceId)).filter((r) => r.isActive);
    if (rooms.length === 0) return 0;

    const ticket = await this.ticketRepository.findById(given.ticketId);
    if (!ticket || ticket.workspaceId !== given.workspaceId || ticket.deletedAt) return 0;
    const props = await this.classify(given, ticket);
    // What the ticket turns off for its team stays out of the rooms too
    const kind = this.teamNoticeOf(props);
    if (kind && isTeamNoticeMuted(ticket.teamNotices, TeamNoticeChannel.ROOMS, kind)) return 0;
    const targets = matrixRoomsToTell(rooms.filter((r) => matrixRoomCovers(r, ticket, leavingOf(props)) && hears(r, props, ticket)));
    if (targets.length === 0 || !isNews(props, ticket)) return 0;

    const bot = await new ResolveMatrixBot(this.botRepository).execute(props.workspaceId);
    const workspace = await this.workspaceRepository.findById(props.workspaceId);
    if (!bot || !workspace) return 0;

    const lang = workspace.defaultLanguage ?? 'en';
    const url = (await this.workspaceLinks(props.workspaceId, workspace.slug)).team(`tickets/${ticket.getId()}`);
    const files = await this.filesOf(props, ticket);
    const txnId = `ohd-${props.event}-${ticket.getId()}-${props.occurrence}`;
    let sent = 0;
    for (const room of targets) {
      if (!this.throttle.take(room.getId())) continue;
      // An internal note's text and files only reach the room of a team that has the ticket: its
      // people read its notes. Any other room hears that there is one, and nothing of it
      const roomFiles = showsNote(room, props, ticket) ? files : [];
      const notice = await this.notice(props, ticket, room, lang, url);
      if (roomFiles.length > 0) notice.details.push(matrixText(lang, roomFiles.length === 1 ? 'filesOne' : 'filesMany', { count: roomFiles.length }));
      const result = await this.deliver.execute({
        room,
        bot,
        content: (root) => matrixNoticeContent(notice, root),
        txnId,
        ticketId: ticket.getId(),
        opensThread: props.event === MatrixNoticeEvent.TICKET_CREATED,
      });
      if (!result.sent) continue;
      sent++;
      if (room.includeFiles && roomFiles.length > 0) await this.sendFiles(room, bot, result.eventId, roomFiles, txnId, lang);
    }
    return sent;
  }

  /** What the change is for the ticket's team notices. */
  private teamNoticeOf(props: Change): TicketTeamNotice | null {
    switch (props.event) {
      case MatrixNoticeEvent.TICKET_CREATED: return TicketTeamNotice.CREATED;
      case MatrixNoticeEvent.TICKET_ASSIGNED: return TicketTeamNotice.ASSIGNMENT;
      case MatrixNoticeEvent.CUSTOMER_REPLY: return TicketTeamNotice.CUSTOMER_REPLY;
      case MatrixNoticeEvent.TEAM_COMMENT: return TicketTeamNotice.TEAM_COMMENT;
      case MatrixNoticeEvent.SLA_BREACHED: return TicketTeamNotice.SLA_BREACHED;
      case MatrixNoticeEvent.STATUS_CHANGED: return props.reopened ? TicketTeamNotice.REOPENED : TicketTeamNotice.STATUS_CHANGED;
      default: return null;
    }
  }

  /** A comment is a customer reply unless the team wrote it; its requester writes as anyone who asks, also when on the team. */
  private async classify(props: Props, ticket: Ticket | null): Promise<Change> {
    if (props.event !== MatrixNoticeEvent.CUSTOMER_REPLY) return props;
    if (!props.internal && (isRequesterOnly(ticket, props.authorId) || !(await this.isTeam(props.workspaceId, props.authorId)))) return props;
    return { ...props, event: MatrixNoticeEvent.TEAM_COMMENT };
  }

  /** The files of what the notice is about: the new ticket's own, or the comment's. */
  private async filesOf(props: Change, ticket: Ticket): Promise<MatrixNoticeFile[]> {
    if (props.event === MatrixNoticeEvent.TICKET_CREATED) return this.files.list(ticket.getId(), null);
    if (props.event === MatrixNoticeEvent.CUSTOMER_REPLY || props.event === MatrixNoticeEvent.TEAM_COMMENT) return this.files.list(ticket.getId(), props.commentId);
    return [];
  }

  /** The images and documents, one message each replying to their notice; each counts against the room's limit. */
  private async sendFiles(room: MatrixRoom, bot: MatrixBot, replyToEventId: string, files: MatrixNoticeFile[], txnId: string, lang: string): Promise<void> {
    const { send, tooLarge } = matrixFilesToSend(files);
    for (const file of tooLarge) {
      if (!this.throttle.take(room.getId())) return;
      const text = matrixText(lang, 'fileFailed', { name: file.name });
      await this.deliver.execute({ room, bot, content: () => matrixReplyNoteContent(text, replyToEventId), txnId: `${txnId}-file-${file.id}-failed`, ticketId: null });
    }
    for (const file of send) {
      if (!this.throttle.take(room.getId())) return;
      const failedText = matrixText(lang, 'fileFailed', { name: file.name });
      const result = await this.deliver.sendFile({ room, bot, replyToEventId, txnId: `${txnId}-file-${file.id}`, file, read: () => this.files.read(file), failedText });
      if (!result.sent && result.lostAccess) return;
    }
  }

  private async notice(props: Change, ticket: Ticket, room: MatrixRoom, lang: string, url: string): Promise<MatrixNotice> {
    const ref = ticketReferenceOf(ticket);
    const reporter = await this.userRepository.findById(ticket.reporterId);
    const department = ticket.departmentId ? await this.departmentRepository.findById(ticket.departmentId) : null;
    const details = [
      matrixText(lang, 'priority', { value: matrixText(lang, `priority.${ticket.priority}` as never) }),
      reporter ? matrixText(lang, 'customer', { value: nameOf(reporter) }) : '',
      department ? matrixText(lang, 'department', { value: department.name }) : '',
    ];
    const base = { subject: ticket.name, details, link: { url, label: matrixText(lang, 'open') } };
    // Mentions read as @Name, as in emails and the audit log
    const excerpt = (text: string) => (room.includeText ? commentPreview(text, MATRIX_EXCERPT_LENGTH) || null : null);

    switch (props.event) {
      case MatrixNoticeEvent.TICKET_CREATED:
        return { ...base, icon: '🎫', headline: matrixText(lang, 'created', { ref }), excerpt: excerpt(ticket.description) };
      case MatrixNoticeEvent.TICKET_ASSIGNED: {
        const names = await this.assigneeNames(props.assignees);
        const headline = names ? matrixText(lang, 'assigned', { ref, name: names }) : matrixText(lang, 'unassigned', { ref });
        const status = props.statusChange ? move(lang, props.statusChange) : null;
        return { ...base, icon: '👤', headline: status ? `${headline} · ${status}` : headline };
      }
      case MatrixNoticeEvent.STATUS_CHANGED: {
        const actor = props.actorId ? await this.userRepository.findById(props.actorId) : null;
        const status = move(lang, props);
        let headline = matrixText(lang, props.reopened ? 'reopened' : 'status', { ref, move: status });
        if (props.assigneeChange) {
          const names = await this.assigneeNames(props.assigneeChange.assignees);
          headline += ` · ${names ? matrixText(lang, 'assignedTo', { name: names }) : matrixText(lang, 'leftUnassigned')}`;
        }
        return { ...base, icon: props.reopened ? '🔁' : '🔄', headline, details: actor ? [...details, matrixText(lang, 'by', { value: nameOf(actor) })] : details };
      }
      case MatrixNoticeEvent.TEAM_COMMENT: {
        const author = await this.userRepository.findById(props.authorId);
        const name = author ? nameOf(author) : '?';
        if (props.internal) {
          return { ...base, icon: '📝', headline: matrixText(lang, 'internalNote', { name, ref }), excerpt: showsNote(room, props, ticket) ? excerpt(props.commentText) : null };
        }
        return { ...base, icon: '🗨️', headline: matrixText(lang, 'teamComment', { name, ref }), excerpt: excerpt(props.commentText) };
      }
      case MatrixNoticeEvent.CUSTOMER_REPLY: {
        const author = await this.userRepository.findById(props.authorId);
        const name = author ? nameOf(author) : '?';
        const headline = hasAssignees(ticket) ? matrixText(lang, 'reply', { name, ref }) : matrixText(lang, 'replyUnattended', { name, ref });
        return { ...base, icon: hasAssignees(ticket) ? '💬' : '📣', headline, excerpt: excerpt(props.commentText) };
      }
      case MatrixNoticeEvent.SLA_BREACHED:
        return { ...base, icon: '⏰', headline: matrixText(lang, props.target === 'first-response' ? 'slaFirstResponse' : 'slaResolution', { ref }) };
    }
  }

  /** "Ana López, Level 1": who it is assigned to; null for nobody. */
  private async assigneeNames(assignees: TicketAssignee[]): Promise<string | null> {
    const names: string[] = [];
    for (const a of assignees) {
      if (a.type === 'agent') {
        const user = await this.userRepository.findById(a.id);
        if (user) names.push(nameOf(user));
      } else {
        const team = this.teamRepository ? await this.teamRepository.findById(a.id) : null;
        names.push(team?.name ?? 'a team');
      }
    }
    return names.length ? names.join(', ') : null;
  }

  private async isTeam(workspaceId: string, userId: string): Promise<boolean> {
    const member = await this.memberRepository.findByWorkspaceAndUser(workspaceId, userId);
    if (member) return TEAM_ROLES.has(member.role);
    const user = await this.userRepository.findById(userId);
    return !!user?.isSystemAdmin;
  }
}

/** Whether a room may read what the change says: anything but an internal note, which only a team's room that has the ticket reads. */
function showsNote(room: MatrixRoom, change: Change, ticket: Ticket): boolean {
  if (change.event !== MatrixNoticeEvent.TEAM_COMMENT || !change.internal) return true;
  return !!room.teamId && ticket.assignees.some((a) => a.type === 'team' && a.id === room.teamId);
}

/** Leaves out what is not news: a ticket from an old email. */
function isNews(change: Change, ticket: Ticket): boolean {
  if (change.event !== MatrixNoticeEvent.TICKET_CREATED) return true;
  const origin = ticket.originDate ?? ticket.createdAt;
  return !origin || Date.now() - origin.getTime() < HISTORICAL_AFTER_MS;
}

/** Who had the ticket before a change that moves its assignees: a team's room hears that it lost it. */
function leavingOf(change: Change): TicketAssignee[] {
  if (change.event === MatrixNoticeEvent.TICKET_ASSIGNED) return change.previousAssignees ?? [];
  if (change.event === MatrixNoticeEvent.STATUS_CHANGED) return change.assigneeChange?.previousAssignees ?? [];
  return [];
}

/**
 * Whether a room hears of this change: a reply to a ticket nobody owns also reaches rooms that only
 * want those, and one action that assigns and moves the status reaches rooms that want either.
 */
function hears(room: MatrixRoom, change: Change, ticket: Ticket): boolean {
  if (room.events.includes(change.event)) return true;
  switch (change.event) {
    case MatrixNoticeEvent.CUSTOMER_REPLY:
      return !hasAssignees(ticket) && room.events.includes(MatrixNoticeEvent.UNATTENDED_REPLY);
    case MatrixNoticeEvent.TICKET_ASSIGNED:
      return !!change.statusChange && room.events.includes(MatrixNoticeEvent.STATUS_CHANGED);
    case MatrixNoticeEvent.STATUS_CHANGED:
      return !!change.assigneeChange && room.events.includes(MatrixNoticeEvent.TICKET_ASSIGNED);
    default:
      return false;
  }
}

function move(lang: string, change: StatusMove): string {
  const status = (behaviour: string, name: LocalizedName | null | undefined) => (name ? nameIn(name, lang) : matrixText(lang, `status.${behaviour}` as never));
  return matrixText(lang, 'move', { from: status(change.oldStatus, change.oldStatusName), to: status(change.newStatus, change.newStatusName) });
}

function nameOf(user: User): string {
  return `${user.firstName} ${user.lastName}`.trim() || user.email;
}
