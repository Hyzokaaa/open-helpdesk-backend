import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsNotEmpty, IsOptional, IsString, ValidateNested } from 'class-validator';
import { TicketAssigneeRequest } from '../../../../ticket/infrastructure/nest/dto/ticket-assignee.request';

export class CreateDepartmentRequest {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsString()
  @IsOptional()
  description?: string;

  /** The agents it starts with (admins, supervisors or agents of the workspace). */
  @IsArray()
  @ArrayMaxSize(500)
  @IsString({ each: true })
  @IsOptional()
  memberUserIds?: string[];

  /** The teams it starts with: their agents count as the department's. */
  @IsArray()
  @ArrayMaxSize(200)
  @IsString({ each: true })
  @IsOptional()
  memberTeamIds?: string[];

  /** Who its new tickets go to (agents and teams); none leaves them in the queue. */
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => TicketAssigneeRequest)
  @IsOptional()
  newTicketAssignees?: TicketAssigneeRequest[];
}
