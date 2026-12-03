import { IsInt, Max, Min } from 'class-validator';
import { MAX_REOPEN_WINDOW_DAYS } from '../../../../ticket/domain/ticket-reopen-window';

export class UpdateWorkspaceReopenWindowRequest {
  /** Days after it is resolved that the customer writing reopens a ticket; 0: never */
  @IsInt()
  @Min(0)
  @Max(MAX_REOPEN_WINDOW_DAYS)
  days!: number;
}
