import { SecretCipher } from '../../../shared/domain/secret-cipher';
import { MatrixClient } from '../matrix-client';
import { matrixIdentityStatus } from '../matrix-identity-status';
import { MatrixIdentityRepository } from '../repositories/matrix-identity.repository';
import { FindMatrixDirectBot } from './matrix-direct-bot-find';

/**
 * The profile picture of a user's verified Matrix account, downloaded with the bot that sends them
 * their personal notices: it shares a chat with them, so their server lets it see their profile.
 * Null when they have no verified account, no bot reaches them, or they have no picture; throws when
 * their server could not be reached or the picture is larger than maxBytes.
 */
export class FetchMatrixUserAvatar {
  constructor(
    private readonly identityRepository: MatrixIdentityRepository,
    private readonly findBot: FindMatrixDirectBot,
    private readonly client: MatrixClient,
    private readonly cipher: SecretCipher,
  ) {}

  /** Whether they have a verified Matrix account to take a picture from. */
  async linked(userId: string): Promise<boolean> {
    return matrixIdentityStatus(await this.identityRepository.findByUserId(userId)) === 'verified';
  }

  async execute(props: { userId: string; maxBytes: number }): Promise<Buffer | null> {
    const identity = await this.identityRepository.findByUserId(props.userId);
    if (matrixIdentityStatus(identity) !== 'verified' || !identity?.matrixUserId) return null;
    const bot = await this.findBot.execute(props.userId);
    const token = bot ? this.cipher.decrypt(bot.encryptedAccessToken) : null;
    if (!bot || !token) return null;

    const mxc = await this.client.profileAvatarUrl(bot.homeserverUrl, token, identity.matrixUserId);
    if (!mxc) return null;
    return this.client.downloadMedia(bot.homeserverUrl, token, mxc, props.maxBytes);
  }
}
