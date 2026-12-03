import { IsOptional, IsString } from 'class-validator';
import { TicketFilterDto } from '../../../../ticket/infrastructure/nest/dto/ticket-filter.dto';

/** The ticket list filters of the public API: the app's, plus the organization by its reference. */
export class ApiTicketFilterDto extends TicketFilterDto {
  /** The reference of an organization of the key's workspace (AVM), in any case. */
  @IsString()
  @IsOptional()
  organizationReference?: string;
}
