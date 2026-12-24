import { IdGenerator } from '../../../shared/domain/id-generator';
import { SecretCipher } from '../../../shared/domain/secret-cipher';
import { AuditLogRepository } from '../../../audit-log/domain/repositories/audit-log.repository';
import { MatrixStandaloneNoticeEvent } from '../../../notification/domain/matrix-personal-notice';
import { noticeLang } from '../../../notification/domain/notice-kind';
import { User } from '../../../user/domain/entities/user';
import { UserRepository } from '../../../user/domain/repositories/user.repository';
import { MatrixClient } from '../matrix-client';
import { matrixIdentityStatus } from '../matrix-identity-status';
import { matrixNoticeContent } from '../matrix-notice-content';
import { MatrixNoticeThrottle } from '../matrix-notice-throttle';
import { Sleep, realSleep, withMatrixRetries } from '../matrix-retries';
import { MatrixBotRepository } from '../repositories/matrix-bot.repository';
import { MatrixDirectRoomRepository } from '../repositories/matrix-direct-room.repository';
import { MatrixIdentityRepository } from '../repositories/matrix-identity.repository';
import { ResolveMatrixBot } from './matrix-bot-resolve';
import { MatrixDirectNotified, matrixDirectThrottleKey } from './matrix-direct-notify';
import { OpenMatrixDirectRoom } from './matrix-direct-room-open';
import { MatrixNoticeOutcome, RecordMatrixNotice } from './matrix-notice-record';
import { ReachMatrixDirectRoom } from './matrix-direct-room-reach';

/**
 * Sends a notice that is not about a ticket to each user's direct chat with the workspace's bot (its
 * own, else the installation's), or with the installation's when it is about no workspace: on its
 * own, outside any ticket's thread, in the user's language. Only to verified accounts; whom it is
 * for was settled by the notice's kind. Each one is recorded, sent or not.
 */
export class NotifyMatrixStandalone {
  constructor(
    private readonly idGenerator: IdGenerator,
    private readonly client: MatrixClient,
    private readonly cipher: SecretCipher,
    private readonly botRepository: MatrixBotRepository,
    private readonly identityRepository: MatrixIdentityRepository,
    private readonly directRoomRepository: MatrixDirectRoomRepository,
    private readonly userRepository: UserRepository,
    private readonly auditLogRepository: AuditLogRepository,
    private readonly openRoom: OpenMatrixDirectRoom,
    /** The full address of a path: short on the workspace's own domain, the installation's otherwise. */
    private readonly pageUrl: (workspaceId: string | null, path: string) => Promise<string>,
    private readonly throttle: MatrixNoticeThrottle,
    private readonly sleep: Sleep = realSleep,
  ) {}

  async execute(event: MatrixStandaloneNoticeEvent): Promise<MatrixDirectNotified> {
    const result: MatrixDirectNotified = { sent: 0, failures: [] };
    const identities = (await this.identityRepository.findByUserIds(event.userIds)).filter((i) => matrixIdentityStatus(i) === 'verified');
    if (identities.length === 0) return result;

    const users = new Map((await this.userRepository.findByIds(identities.map((i) => i.userId))).map((u) => [u.getId(), u]));
    const recipients = identities.flatMap(({ userId, matrixUserId }) => {
      const user = users.get(userId);
      return user?.isActive && matrixUserId ? [{ user, matrixUserId }] : [];
    });
    if (recipients.length === 0) return result;

    const recorder = new RecordMatrixNotice(this.idGenerator, this.auditLogRepository);
    const bot = event.workspaceId
      ? await new ResolveMatrixBot(this.botRepository).execute(event.workspaceId)
      : await this.botRepository.findInstallation();
    const record = (to: User[], outcome: MatrixNoticeOutcome) => recorder.execute({
      outcome, kind: event.kind, users: to, bot: bot?.userId ?? null, workspaceId: event.workspaceId, ticket: event.ticket,
    });
    const token = bot ? this.cipher.decrypt(bot.encryptedAccessToken) : null;
    if (!bot || !token) {
      await record(recipients.map((r) => r.user), { sent: false, reason: 'no-bot' });
      return result;
    }

    const url = await this.pageUrl(event.workspaceId, event.path);
    const reach = new ReachMatrixDirectRoom(this.idGenerator, this.client, this.cipher, this.directRoomRepository, this.auditLogRepository, this.openRoom, this.sleep);
    const occurrence = this.idGenerator.create();
    const send = async (user: User, matrixUserId: string): Promise<MatrixNoticeOutcome> => {
      // A paused chat is not counted against the minute's notices
      if ((await this.directRoomRepository.find(bot.getId(), user.getId()))?.lostAt) return { sent: false, reason: 'chat-paused' };
      if (!this.throttle.take(matrixDirectThrottleKey(bot.getId(), user.getId()))) return { sent: false, reason: 'rate-limited' };
      const room = await reach.execute({ bot, token, userId: user.getId(), matrixUserId, lang: user.language });
      if (!room) return { sent: false, reason: 'chat-paused' };

      const lang = noticeLang(user.language);
      const content = matrixNoticeContent({ icon: event.icon, headline: event.headline[lang], subject: '', details: [], link: { url, label: event.action[lang] } }, null);
      const txnId = `ohd-notice-${occurrence}-${user.getId()}`;
      await withMatrixRetries(() => this.client.sendMessage(bot.homeserverUrl, token, room.roomId, txnId, content), this.sleep);
      return { sent: true };
    };
    for (const { user, matrixUserId } of recipients) {
      const outcome = await send(user, matrixUserId).catch((error: unknown): MatrixNoticeOutcome => {
        // One user's chat failing never keeps the notice from the others
        result.failures.push({ userId: user.getId(), error: (error as Error).message });
        return { sent: false, reason: 'matrix-send-failed', error, token };
      });
      if (outcome.sent) result.sent++;
      await record([user], outcome);
    }
    return result;
  }
}
