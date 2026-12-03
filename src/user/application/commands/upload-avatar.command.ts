import { Command } from '../../../shared/domain/command';
import { StorageService } from '../../../shared/domain/storage-service';
import { SetUserAvatar } from '../../domain/services/user-avatar-set';

interface Props {
  userId: string;
  bytes: Buffer;
  mimeType: string;
}

export interface AvatarResponse {
  avatarUrl: string | null;
}

export class UploadAvatarCommand implements Command<Props, AvatarResponse> {
  constructor(
    private readonly setAvatar: SetUserAvatar,
    private readonly storage: StorageService,
  ) {}

  async execute(props: Props): Promise<AvatarResponse> {
    const user = await this.setAvatar.execute(props);
    return { avatarUrl: user.avatarKey ? await this.storage.getPresignedUrl(user.avatarKey) : null };
  }
}
