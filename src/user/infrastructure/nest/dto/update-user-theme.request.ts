import { IsIn } from 'class-validator';
import { USER_THEMES } from '../../../domain/user-preferences';

export class UpdateUserThemeRequest {
  @IsIn(USER_THEMES as unknown as string[])
  theme!: string;
}
