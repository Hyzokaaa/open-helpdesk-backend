import { IsArray, IsEnum, IsOptional, IsString, ValidateIf } from 'class-validator';
import { TicketDiscardReason } from '../../../domain/enums/ticket-discard-reason.enum';
import { TicketStatus } from '../../../domain/enums/ticket-status.enum';

export class BulkChangeStatusRequest {
  @IsArray()
  @IsString({ each: true })
  ticketIds!: string[];

  /** The behaviour; with no statusId, it lands on the workspace's default status for it. */
  @ValidateIf((body) => !body.statusId || body.status !== undefined)
  @IsEnum(TicketStatus)
  status?: TicketStatus;

  /** One of the workspace's statuses; it wins over status, which must agree with it. */
  @IsString()
  @IsOptional()
  statusId?: string;

  @IsEnum(TicketDiscardReason)
  @IsOptional()
  discardReason?: TicketDiscardReason;
}
