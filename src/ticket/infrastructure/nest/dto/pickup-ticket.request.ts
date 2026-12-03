import { IsEnum, IsOptional, IsString } from 'class-validator';
import { TicketStatus } from '../../../domain/enums/ticket-status.enum';

export class PickupTicketRequest {
  @IsEnum(TicketStatus)
  @IsOptional()
  status?: TicketStatus;

  /** One of the workspace's statuses; it wins over status, which must agree with it. */
  @IsString()
  @IsOptional()
  statusId?: string;
}
