import { IsIn, ValidateIf } from 'class-validator';
import { TicketOpenMode } from '../../../../config/domain/enums/ticket-open-mode.enum';

export class UpdateWorkspaceTicketOpenModeRequest {
  /** null keeps the installation's choice */
  @ValidateIf((_, value) => value !== null)
  @IsIn(Object.values(TicketOpenMode))
  ticketOpenMode!: TicketOpenMode | null;
}
