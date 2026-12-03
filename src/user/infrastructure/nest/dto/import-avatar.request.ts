import { IsEnum } from 'class-validator';
import { UserAvatarSource } from '../../../domain/enums/user-avatar-source.enum';

export class ImportAvatarRequest {
  @IsEnum(UserAvatarSource)
  source!: UserAvatarSource;
}
