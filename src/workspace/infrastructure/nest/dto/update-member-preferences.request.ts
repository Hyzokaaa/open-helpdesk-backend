import { IsIn, IsOptional, IsString, MaxLength, ValidateIf } from 'class-validator';
import { TicketOpenMode } from '../../../../config/domain/enums/ticket-open-mode.enum';

/** A person's own preferences as an admin sets them; each is checked again as when the person does. */
export class UpdateMemberPreferencesRequest {
  @IsOptional()
  @IsString()
  @MaxLength(10)
  language?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  timezone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  dateFormat?: string;

  /** null: each workspace's choice */
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsIn(Object.values(TicketOpenMode))
  ticketOpenMode?: TicketOpenMode | null;
}
