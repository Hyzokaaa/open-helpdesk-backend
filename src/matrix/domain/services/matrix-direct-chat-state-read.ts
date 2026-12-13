import { SecretCipher } from '../../../shared/domain/secret-cipher';
import { MatrixBot } from '../entities/matrix-bot';
import { MatrixApiError, MatrixClient } from '../matrix-client';
import { MatrixDirectRoomRepository } from '../repositories/matrix-direct-room.repository';

/**
 * Where a user stands in a bot's direct chat, as Matrix says now:
 * - joined: in the chat, its notices ring.
 * - invited: invited but not in it yet. The bot writes there, yet Matrix apps do not ring for a room the
 *   user has not joined: only the invitation rang, once.
 * - left: left or rejected it (paused once a notice finds out); a new invitation brings it back.
 * - not-opened: no chat yet, or the bot is no longer in it: its next notice invites the user to a new one.
 * - unknown: Matrix could not be asked right now.
 */
export type MatrixDirectChatState = 'joined' | 'invited' | 'left' | 'not-opened' | 'unknown';

const LEFT = new Set(['leave', 'ban']);

export class ReadMatrixDirectChatState {
  constructor(
    private readonly client: MatrixClient,
    private readonly cipher: SecretCipher,
    private readonly directRoomRepository: MatrixDirectRoomRepository,
  ) {}

  async execute(props: { bot: MatrixBot; userId: string; matrixUserId: string }): Promise<MatrixDirectChatState> {
    const room = await this.directRoomRepository.find(props.bot.getId(), props.userId);
    // A chat with an older ID of the user is not reused
    if (!room || room.matrixUserId !== props.matrixUserId) return 'not-opened';
    if (room.lostAt) return 'left';
    const token = this.cipher.decrypt(props.bot.encryptedAccessToken);
    if (!token) return 'unknown';
    try {
      // Asked once, without retries: someone is waiting on their settings
      const membership = await this.client.membership(props.bot.homeserverUrl, token, room.roomId, props.matrixUserId);
      if (membership === 'join') return 'joined';
      if (membership === 'invite') return 'invited';
      if (membership && LEFT.has(membership)) return 'left';
      return 'not-opened';
    } catch (error) {
      // The bot cannot read the room because it is not in it any more
      if (error instanceof MatrixApiError && (error.status === 404 || (error.status === 403 && error.errcode === 'M_FORBIDDEN'))) return 'not-opened';
      return 'unknown';
    }
  }
}
