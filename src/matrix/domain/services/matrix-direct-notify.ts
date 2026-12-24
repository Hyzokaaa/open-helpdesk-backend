import { IdGenerator } from '../../../shared/domain/id-generator';
import { LocalizedName, nameIn } from '../../../shared/domain/localized-name';
import { SecretCipher } from '../../../shared/domain/secret-cipher';
import { AuditLogRepository } from '../../../audit-log/domain/repositories/audit-log.repository';
import { signedInTicketLink } from '../../../email/domain/ticket-email-link';
import { MatrixPersonalNoticeEvent, TEAM_ONLY_MATRIX_NOTICES } from '../../../notification/domain/matrix-personal-notice';
import { TicketRepository } from '../../../ticket/domain/repositories/ticket.repository';
import { TicketParticipantRepository } from '../../../ticket/domain/repositories/ticket-participant.repository';
import { Ticket } from '../../../ticket/domain/entities/ticket';
import { ticketReferenceOf } from '../../../ticket/domain/ticket-reference';
import { User } from '../../../user/domain/entities/user';
import { UserRepository } from '../../../user/domain/repositories/user.repository';
import { Workspace } from '../../../workspace/domain/entities/workspace';
import { WorkspaceRepository } from '../../../workspace/domain/repositories/workspace.repository';
import { WorkspaceMemberRepository } from '../../../workspace/domain/repositories/workspace-member.repository';
import { MatrixBot } from '../entities/matrix-bot';
import { MatrixTicketThread } from '../entities/matrix-ticket-thread';
import { MatrixClient } from '../matrix-client';
import { matrixIdentityStatus } from '../matrix-identity-status';
import { MatrixNotice, matrixNoticeContent } from '../matrix-notice-content';
import { matrixText } from '../matrix-notice-texts';
import { MatrixNoticeThrottle } from '../matrix-notice-throttle';
import { Sleep, realSleep, withMatrixRetries } from '../matrix-retries';
import { MatrixBotRepository } from '../repositories/matrix-bot.repository';
import { MatrixDirectRoomRepository } from '../repositories/matrix-direct-room.repository';
import { MatrixIdentityRepository } from '../repositories/matrix-identity.repository';
import { MatrixTicketThreadRepository } from '../repositories/matrix-ticket-thread.repository';
import { ResolveMatrixBot } from './matrix-bot-resolve';
import { MATRIX_TEAM_ROLES } from './matrix-direct-bot-find';
import { OpenMatrixDirectRoom } from './matrix-direct-room-open';
import { ReachMatrixDirectRoom } from './matrix-direct-room-reach';
import { MatrixNoticeOutcome, RecordMatrixNotice } from './matrix-notice-record';

import { WorkspaceLinks } from '../../../shared/domain/workspace-links';

/** The throttle's key for a user's chat with a bot: its summary goes to that chat. */
export function matrixDirectThrottleKey(botId: string, userId: string): string {
  return `direct:${botId}:${userId}`;
}

export interface MatrixDirectNotified {
  sent: number;
  /** Users it could not write to, and why; the others still got theirs. */
  failures: Array<{ userId: string; error: string }>;
}

/**
 * Sends a personal notice to each user's direct chat with the workspace's bot (its own, else the
 * installation's), in their language and replying to the ticket's first notice. To whoever has a
 * verified account, on the team or a customer of the ticket's workspace; a customer never gets what
 * is the team's. A user who left that chat has this bot's notices paused until they reconnect it; the
 * chats with other bots go on. Each notice is recorded, sent or not.
 */
export class NotifyMatrixDirect {
  constructor(
    private readonly idGenerator: IdGenerator,
    private readonly client: MatrixClient,
    private readonly cipher: SecretCipher,
    private readonly botRepository: MatrixBotRepository,
    private readonly identityRepository: MatrixIdentityRepository,
    private readonly directRoomRepository: MatrixDirectRoomRepository,
    private readonly threadRepository: MatrixTicketThreadRepository,
    private readonly ticketRepository: TicketRepository,
    private readonly userRepository: UserRepository,
    private readonly workspaceRepository: WorkspaceRepository,
    private readonly memberRepository: WorkspaceMemberRepository,
    private readonly participantRepository: TicketParticipantRepository,
    private readonly auditLogRepository: AuditLogRepository,
    private readonly openRoom: OpenMatrixDirectRoom,
    /** The workspace's links: short on its own domain, with its slug on the installation's address. */
    private readonly workspaceLinks: (workspaceId: string, slug: string) => Promise<WorkspaceLinks>,
    private readonly throttle: MatrixNoticeThrottle,
    private readonly sleep: Sleep = realSleep,
  ) {}

  async execute(event: MatrixPersonalNoticeEvent): Promise<MatrixDirectNotified> {
    const result: MatrixDirectNotified = { sent: 0, failures: [] };
    const identities = (await this.identityRepository.findByUserIds(event.userIds)).filter((i) => matrixIdentityStatus(i) === 'verified');
    if (identities.length === 0) return result;

    // An old slug too: the workspace may have moved between the event and now
    const workspace = await this.workspaceRepository.findBySlugOrAlias(event.workspaceSlug);
    if (!workspace || workspace.isSuspended()) return result;
    const ticket = await this.ticketRepository.findById(event.ticketId);
    if (!ticket || ticket.workspaceId !== workspace.getId() || ticket.deletedAt) return result;
    const users = new Map((await this.userRepository.findByIds(identities.map((i) => i.userId))).map((u) => [u.getId(), u]));
    const recipients: Array<{ user: User; matrixUserId: string }> = [];
    for (const { userId, matrixUserId } of identities) {
      const user = users.get(userId);
      if (user && matrixUserId && (await this.isFor(event, ticket, user))) recipients.push({ user, matrixUserId });
    }
    if (recipients.length === 0) return result;

    const recorder = new RecordMatrixNotice(this.idGenerator, this.auditLogRepository);
    const bot = await new ResolveMatrixBot(this.botRepository).execute(workspace.getId());
    const record = (to: User[], outcome: MatrixNoticeOutcome) => recorder.execute({
      outcome, kind: event.kind, users: to, bot: bot?.userId ?? null, workspaceId: workspace.getId(),
      ticket: { id: ticket.getId(), name: ticket.name, reference: ticketReferenceOf(ticket) },
    });
    const token = bot ? this.cipher.decrypt(bot.encryptedAccessToken) : null;
    if (!bot || !token) {
      // Nothing can write to them: said once in the logs, so the silence can be found and the bot connected
      await record(recipients.map((r) => r.user), { sent: false, reason: 'no-bot' });
      return result;
    }

    // Whoever has a Matrix account here signs in: a customer's private portal link stays out of the chat
    const url = signedInTicketLink(await this.workspaceLinks(workspace.getId(), workspace.slug), ticket.getId());
    const occurrence = this.idGenerator.create();
    for (const { user, matrixUserId } of recipients) {
      let outcome: MatrixNoticeOutcome;
      try {
        // A paused chat is not counted against the minute's notices
        if ((await this.directRoomRepository.find(bot.getId(), user.getId()))?.lostAt) outcome = { sent: false, reason: 'chat-paused' };
        else if (!this.throttle.take(matrixDirectThrottleKey(bot.getId(), user.getId()))) outcome = { sent: false, reason: 'rate-limited' };
        else {
          const notice = noticeOf(event, ticket, workspace, user.language, url);
          outcome = (await this.send(notice, matrixUserId, user, bot, token, ticket, occurrence)) ? { sent: true } : { sent: false, reason: 'chat-paused' };
        }
      } catch (error) {
        // One user's chat failing never keeps the notice from the others
        result.failures.push({ userId: user.getId(), error: (error as Error).message });
        outcome = { sent: false, reason: 'matrix-send-failed', error, token };
      }
      if (outcome.sent) result.sent++;
      await record([user], outcome);
    }
    return result;
  }

  /** False when the user is no longer in the chat, which pauses it. */
  private async send(notice: MatrixNotice, matrixUserId: string, user: User, bot: MatrixBot, token: string, ticket: Ticket, occurrence: string): Promise<boolean> {
    const room = await new ReachMatrixDirectRoom(this.idGenerator, this.client, this.cipher, this.directRoomRepository, this.auditLogRepository, this.openRoom, this.sleep)
      .execute({ bot, token, userId: user.getId(), matrixUserId, lang: user.language });
    if (!room) return false;

    const thread = await this.threadRepository.find(ticket.getId(), room.roomId);
    const content = matrixNoticeContent(notice, thread?.rootEventId ?? null);
    const txnId = `ohd-direct-${occurrence}-${user.getId()}`;
    const eventId = await withMatrixRetries(() => this.client.sendMessage(bot.homeserverUrl, token, room.roomId, txnId, content), this.sleep);
    if (!thread) {
      // It is in the chat already: without this the next notice only does not reply to it
      await this.threadRepository.save(new MatrixTicketThread({ id: this.idGenerator.create(), ticketId: ticket.getId(), roomId: room.roomId, rootEventId: eventId }))
        .catch(() => undefined);
    }
    return true;
  }

  /**
   * Whether this person may get it. The team, all of it; a customer of the workspace, what is not the
   * team's; and someone with no membership (they wrote in, or left), as by email, only while the
   * ticket is theirs or they follow it. Nobody deactivated, nor suspended in the workspace.
   */
  private async isFor(event: MatrixPersonalNoticeEvent, ticket: Ticket, user: User): Promise<boolean> {
    if (!user.isActive) return false;
    const member = await this.memberRepository.findByWorkspaceAndUser(ticket.workspaceId, user.getId());
    if (member?.suspended) return false;
    if (member ? MATRIX_TEAM_ROLES.has(member.role) : user.isSystemAdmin) return true;
    if (event.teamOnly || TEAM_ONLY_MATRIX_NOTICES.has(event.kind)) return false;
    return !!member || ticket.reporterId === user.getId() || this.participantRepository.exists(ticket.getId(), user.getId());
  }
}

const ICONS: Record<MatrixPersonalNoticeEvent['kind'], string> = {
  'ticket-created': '🎫',
  'moved-to-department': '📥',
  assigned: '👤',
  unassigned: '👤',
  'needs-assignee': '⚠️',
  'status-changed': '🔄',
  reopened: '🔁',
  comment: '💬',
  mention: '🔔',
  'unattended-reply': '📣',
  'transfer-request': '🔀',
  'transfer-accepted': '🔀',
  'transfer-rejected': '🔀',
  'transfer-cancelled': '🔀',
};

/** The notice in the user's language; never the ticket's or the comment's text, as in rooms by default. */
function noticeOf(event: MatrixPersonalNoticeEvent, ticket: Ticket, workspace: Workspace, lang: string | null, url: string): MatrixNotice {
  const ref = ticketReferenceOf(ticket);
  const name = event.actorName || '?';
  const status = (value: string | undefined, name: LocalizedName | null | undefined) => (name ? nameIn(name, lang) : matrixText(lang, `status.${value ?? ticket.status}` as never));
  const move = () => matrixText(lang, 'move', { from: status(event.oldStatus, event.oldStatusName), to: status(event.newStatus, event.newStatusName) });
  const headline = (() => {
    switch (event.kind) {
      case 'ticket-created': return matrixText(lang, 'created', { ref });
      case 'moved-to-department': return matrixText(lang, 'dmMovedToDepartment', { ref, department: event.departmentName || '?' });
      case 'assigned': return matrixText(lang, 'dmAssigned', { ref });
      case 'unassigned': return matrixText(lang, 'dmUnassigned', { ref });
      case 'needs-assignee': return matrixText(lang, 'dmNeedsAssignee', { ref, status: status(event.newStatus, event.newStatusName) });
      case 'status-changed': return matrixText(lang, 'status', { ref, move: move() });
      case 'reopened': return event.newStatus ? matrixText(lang, 'reopened', { ref, move: move() }) : matrixText(lang, 'dmReopened', { ref });
      case 'comment': return matrixText(lang, 'dmComment', { ref, name });
      case 'mention': return matrixText(lang, 'dmMentioned', { ref, name });
      case 'unattended-reply': return matrixText(lang, 'replyUnattended', { ref, name });
      case 'transfer-request': return matrixText(lang, 'dmTransferRequest', { ref, name });
      case 'transfer-accepted': return matrixText(lang, 'dmTransferAccepted', { ref });
      case 'transfer-rejected': return matrixText(lang, 'dmTransferRejected', { ref });
      case 'transfer-cancelled': return matrixText(lang, 'dmTransferCancelled', { ref });
    }
  })();
  return {
    icon: ICONS[event.kind],
    headline,
    subject: ticket.name,
    // Several workspaces can share the installation's bot, and so one chat
    details: [matrixText(lang, 'workspace', { value: workspace.name })],
    link: { url, label: matrixText(lang, 'openRef', { ref }) },
  };
}
