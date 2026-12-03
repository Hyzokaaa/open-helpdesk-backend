import { Command } from '../../../shared/domain/command';
import { StorageService } from '../../../shared/domain/storage-service';
import { UserAvatarSource } from '../../domain/enums/user-avatar-source.enum';
import { ImportUserAvatar } from '../../domain/services/user-avatar-import';
import { AvatarResponse } from './upload-avatar.command';

interface Props {
  userId: string;
  source: UserAvatarSource;
}

/** The person asked for it: the picture replaces whatever avatar they had. */
export class ImportAvatarCommand implements Command<Props, AvatarResponse> {
  constructor(
    private readonly importAvatar: ImportUserAvatar,
    private readonly storage: StorageService,
  ) {}

  async execute(props: Props): Promise<AvatarResponse> {
    const user = await this.importAvatar.execute({ userId: props.userId, source: props.source });
    return { avatarUrl: user.avatarKey ? await this.storage.getPresignedUrl(user.avatarKey) : null };
  }
}
