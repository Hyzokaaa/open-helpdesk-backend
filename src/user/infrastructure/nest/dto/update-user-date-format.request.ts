import { IsIn } from 'class-validator';
import { USER_DATE_FORMATS } from '../../../domain/user-preferences';

export class UpdateUserDateFormatRequest {
  @IsIn(USER_DATE_FORMATS as unknown as string[])
  dateFormat!: string;
}
