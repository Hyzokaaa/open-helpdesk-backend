import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { TicketAssigneeRequest } from '../../../../ticket/infrastructure/nest/dto/ticket-assignee.request';
import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsObject,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { TicketPriority } from '../../../../ticket/domain/enums/ticket-priority.enum';
import { TicketStatus } from '../../../../ticket/domain/enums/ticket-status.enum';

import { SELECTABLE_STATUSES } from '../../../../ticket/domain/ticket-status-behaviour';

export class UpdateApiTicketRequest {
  @ApiPropertyOptional({ example: 'Cannot log in to the customer portal' })
  @IsString()
  @IsOptional()
  name?: string;

  @ApiPropertyOptional({ description: 'Ticket body. HTML is accepted and sanitized on the server.' })
  @IsString()
  @IsOptional()
  description?: string;

  @ApiPropertyOptional({ enum: TicketPriority, enumName: 'TicketPriority' })
  @IsEnum(TicketPriority)
  @IsOptional()
  priority?: TicketPriority;

  @ApiPropertyOptional({ description: 'Id of a ticket category of the key\'s workspace.' })
  @IsString()
  @IsOptional()
  categoryId?: string;

  @ApiPropertyOptional({
    enum: SELECTABLE_STATUSES,
    enumName: 'TicketStatus',
    description: 'New status, by what it does: the ticket lands on the workspace\'s default status of it (or keeps its own, if it already does that). Follows the ticket workflow: only admins and supervisors can move a ticket back to `open`, and `discarded` is rejected because this endpoint takes no discard reason. A `resolved` or `discarded` ticket is not moved back to `open`, `pending`, `in-progress` or `waiting` here (400): reopen it with `POST /api/tickets/{id}/reopen`, giving a reason. Moving to `open` unassigns it; moving an unassigned ticket to work (`pending`, `in-progress` or `waiting`) assigns it to the key\'s creator. `waiting` stops the SLA clock until it leaves it.',
  })
  @IsEnum(TicketStatus)
  @IsOptional()
  status?: TicketStatus;

  @ApiPropertyOptional({
    example: '01JABCDEF0123456789ABCDEFG',
    description: 'New status, as one of the workspace\'s (see `GET /ticket-statuses`): it wins over `status`, which may be left out and, when sent, must be what it does (400 `ticket-status-mismatch` otherwise). A deactivated status cannot be chosen (400 `ticket-status-inactive`); one that is not of the workspace is 400 `ticket-status-unknown`. The same workflow rules apply.',
  })
  @IsString()
  @IsOptional()
  statusId?: string;

  @ApiPropertyOptional({
    type: () => [TicketAssigneeRequest],
    description: 'Who it is assigned to: the whole list, agents (user ids of agents of the workspace) and teams of the workspace, at most 20. An empty list unassigns it. Sent with a status, they must fit: `open` takes nobody, and `pending`, `in-progress` or `waiting` need somebody.',
  })
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => TicketAssigneeRequest)
  @IsOptional()
  assignees?: TicketAssigneeRequest[];

  @ApiPropertyOptional({ type: [String], description: 'Replaces the ticket\'s tags with these tag ids.' })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  tagIds?: string[];

  @ApiPropertyOptional({
    type: 'object',
    additionalProperties: true,
    description: 'Custom field values keyed by field definition id, validated against the definitions.',
  })
  @IsObject()
  @IsOptional()
  customFields?: Record<string, unknown>;
}
