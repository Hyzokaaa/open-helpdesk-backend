import { DomainValidationError, EntityNotFoundError } from '../../../shared/domain/errors';
import { SecretCipher } from '../../../shared/domain/secret-cipher';
import { MatrixBot } from '../entities/matrix-bot';
import { MatrixApiError, MatrixClient } from '../matrix-client';
import { matrixIdentityStatus } from '../matrix-identity-status';
import { matrixText } from '../matrix-notice-texts';
import { withMatrixRetries } from '../matrix-retries';
import { MatrixIdentityRepository } from '../repositories/matrix-identity.repository';
import { ListMatrixDirectChats } from './matrix-direct-chats-list';
import { ReachMatrixDirectRoom } from './matrix-direct-room-reach';

const APP_NAME = process.env.APP_NAME || 'Open Helpdesk';

/** Why a test notice did not go out. */
export type MatrixDirectTestFailure = 'paused' | 'bot-gone' | 'matrix-error';

export type MatrixDirectTestResult =
  | { sent: true; bot: MatrixBot; roomId: string }
  | { sent: false; bot: MatrixBot; reason: MatrixDirectTestFailure; error: string | null };

/**
 * Sends a test notice to the user's chat with one bot, the same way a real notice goes (the chat is
 * opened, or opened again if the bot is no longer in it), so they can tell whether notices reach
 * them or their Matrix client keeps them quiet. A paused chat stays paused: reconnecting it is the
 * user's choice.
 */
export class SendMatrixDirectTest {
  constructor(
    private readonly cipher: SecretCipher,
    private readonly client: MatrixClient,
    private readonly identityRepository: MatrixIdentityRepository,
    private readonly listChats: ListMatrixDirectChats,
    private readonly reachRoom: ReachMatrixDirectRoom,
  ) {}

  async execute(props: { userId: string; botId: string; lang: string | null }): Promise<MatrixDirectTestResult> {
    const identity = await this.identityRepository.findByUserId(props.userId);
    if (matrixIdentityStatus(identity) !== 'verified' || !identity?.matrixUserId) {
      throw new DomainValidationError('Connect your Matrix account first', 'matrix-not-connected');
    }
    const chat = (await this.listChats.execute(props.userId)).find((c) => c.bot.getId() === props.botId);
    if (!chat) throw new EntityNotFoundError('That bot does not write to you');
    const bot = chat.bot;
    if (chat.paused) return { sent: false, bot, reason: 'paused', error: null };

    const token = this.cipher.decrypt(bot.encryptedAccessToken);
    if (!token) return { sent: false, bot, reason: 'bot-gone', error: null };
    try {
      const room = await this.reachRoom.execute({ bot, token, userId: props.userId, matrixUserId: identity.matrixUserId, lang: props.lang });
      // The user had just left the chat: reaching it paused this bot's notices
      if (!room) return { sent: false, bot, reason: 'paused', error: null };
      const body = matrixText(props.lang, 'dmTest', { app: APP_NAME });
      await withMatrixRetries(() => this.client.sendMessage(bot.homeserverUrl, token, room.roomId, `ohd-dm-test-${room.getId()}-${Date.now()}`, { msgtype: 'm.text', body }));
      return { sent: true, bot, roomId: room.roomId };
    } catch (error) {
      if (!(error instanceof MatrixApiError)) throw error;
      return { sent: false, bot, reason: 'matrix-error', error: error.message };
    }
  }
}
