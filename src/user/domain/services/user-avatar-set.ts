import { DomainValidationError, EntityNotFoundError } from '../../../shared/domain/errors';
import { StorageService } from '../../../shared/domain/storage-service';
import { User } from '../entities/user';
import { UserRepository } from '../repositories/user.repository';
import { AVATAR_MAX_BYTES, AVATAR_MIME_TYPES, avatarStorageKey } from '../user-avatar';

interface SetUserAvatarProps {
  userId: string;
  bytes: Buffer;
  mimeType: string;
}

/**
 * Makes an image the user's avatar, whether they uploaded it or it was imported from elsewhere: the
 * same rules (PNG, JPEG or WebP of up to 1 MB) and the same place in storage for both.
 */
export class SetUserAvatar {
  constructor(
    private readonly repository: UserRepository,
    private readonly storage: StorageService,
  ) {}

  async execute(props: SetUserAvatarProps): Promise<User> {
    if (!AVATAR_MIME_TYPES.includes(props.mimeType)) {
      throw new DomainValidationError('Avatar must be PNG, JPEG, or WebP', 'avatar-invalid-type');
    }
    if (props.bytes.length === 0) throw new DomainValidationError('The image is empty', 'avatar-invalid-type');
    if (props.bytes.length > AVATAR_MAX_BYTES) throw new DomainValidationError('Avatar must be 1MB or less', 'avatar-too-large');

    // Read now, not before: an import may have spent seconds downloading meanwhile
    const user = await this.repository.findById(props.userId);
    if (!user) throw new EntityNotFoundError('User not found');

    const previousKey = user.avatarKey;
    const key = avatarStorageKey(user.getId(), props.mimeType);
    await this.storage.upload(props.bytes, key, props.mimeType);
    user.avatarKey = key;
    await this.repository.update(user);

    // Another type is stored under another name: the old file goes once the new one is in place
    if (previousKey && previousKey !== key) {
      await this.storage.delete(previousKey).catch(() => undefined);
    }
    return user;
  }
}
