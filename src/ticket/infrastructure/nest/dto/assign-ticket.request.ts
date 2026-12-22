import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, ValidateNested } from 'class-validator';
import { TicketAssigneeRequest } from './ticket-assignee.request';

export class AssignTicketRequest {
  /** The whole list the ticket ends up with; empty sends it back to the queue. */
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => TicketAssigneeRequest)
  assignees!: TicketAssigneeRequest[];
}
