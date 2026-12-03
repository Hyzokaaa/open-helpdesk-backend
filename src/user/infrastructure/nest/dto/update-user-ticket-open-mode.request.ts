import { IsIn, ValidateIf } from 'class-validator';
import { TicketOpenMode } from '../../../../config/domain/enums/ticket-open-mode.enum';

export class UpdateUserTicketOpenModeRequest {
  /** null keeps the workspace's choice, or the installation's */
  @ValidateIf((_, value) => value !== null)
  @IsIn(Object.values(TicketOpenMode))
  ticketOpenMode!: TicketOpenMode | null;
}
