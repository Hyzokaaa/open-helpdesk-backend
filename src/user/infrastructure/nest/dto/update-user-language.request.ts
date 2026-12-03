import { IsIn } from 'class-validator';
import { APP_LANGUAGES } from '../../../../shared/domain/app-languages';

export class UpdateUserLanguageRequest {
  @IsIn(APP_LANGUAGES as unknown as string[])
  language!: string;
}
