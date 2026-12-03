import { DomainValidationError, EntityNotFoundError } from '../../../shared/domain/errors';
import { AvatarFetcher } from '../avatar-fetcher';
import { User } from '../entities/user';
import { UserAvatarSource } from '../enums/user-avatar-source.enum';
import { UserRepository } from '../repositories/user.repository';
import { AVATAR_MAX_BYTES, detectAvatarType } from '../user-avatar';
import { SetUserAvatar } from './user-avatar-set';

interface ImportUserAvatarProps {
  userId: string;
  source: UserAvatarSource;
  /**
   * Only when they have no avatar yet, as on linking Matrix: their own
   * photo is never replaced unless they ask for it.
   */
  onlyIfMissing?: boolean;
}

const SOURCE_NAMES: Record<UserAvatarSource, string> = {
  [UserAvatarSource.MATRIX]: 'Matrix',
  [UserAvatarSource.GRAVATAR]: 'Gravatar',
};

const NOT_LINKED: Record<UserAvatarSource, string> = {
  [UserAvatarSource.MATRIX]: 'Connect your Matrix account first',
  [UserAvatarSource.GRAVATAR]: 'Gravatar is not available',
};

/**
 * Downloads the person's picture from another service and makes it their avatar: a copy kept here,
 * like an uploaded photo, so other people's browsers never call that service.
 */
export class ImportUserAvatar {
  constructor(
    private readonly repository: UserRepository,
    private readonly setAvatar: SetUserAvatar,
    private readonly fetchers: AvatarFetcher[],
  ) {}

  async execute(props: ImportUserAvatarProps): Promise<User> {
    const user = await this.repository.findById(props.userId);
    if (!user) throw new EntityNotFoundError('User not found');
    if (props.onlyIfMissing && user.avatarKey) return user;

    const name = SOURCE_NAMES[props.source];
    const fetcher = this.fetchers.find((f) => f.source === props.source);
    if (!fetcher || !(await fetcher.linked(user))) {
      throw new DomainValidationError(NOT_LINKED[props.source], 'avatar-source-not-linked');
    }

    let bytes: Buffer | null;
    try {
      bytes = await fetcher.fetch(user, AVATAR_MAX_BYTES);
    } catch {
      throw new DomainValidationError(`${name} could not be reached, or sent a picture larger than 1 MB`, 'avatar-source-unreachable');
    }
    if (!bytes || bytes.length === 0) throw new EntityNotFoundError(`${name} has no picture for you`, 'avatar-source-empty');

    const mimeType = detectAvatarType(bytes);
    if (!mimeType || bytes.length > AVATAR_MAX_BYTES) {
      throw new DomainValidationError(`The picture from ${name} is not a PNG, JPEG or WebP image of up to 1 MB`, 'avatar-source-unusable');
    }

    if (props.onlyIfMissing) {
      // They may have uploaded a photo while this one downloaded: theirs wins
      const current = await this.repository.findById(props.userId);
      if (!current || current.avatarKey) return current ?? user;
    }
    return this.setAvatar.execute({ userId: user.getId(), bytes, mimeType });
  }
}
