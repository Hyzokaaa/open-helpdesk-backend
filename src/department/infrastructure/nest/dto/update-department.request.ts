import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsOptional, IsString, ValidateNested } from 'class-validator';
import { TicketAssigneeRequest } from '../../../../ticket/infrastructure/nest/dto/ticket-assignee.request';

export class UpdateDepartmentRequest {
  @IsString()
  @IsOptional()
  name?: string;

  @IsString()
  @IsOptional()
  description?: string | null;

  /** Who its new tickets go to (agents and teams); an empty list leaves them in the queue. */
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => TicketAssigneeRequest)
  @IsOptional()
  newTicketAssignees?: TicketAssigneeRequest[];
}
