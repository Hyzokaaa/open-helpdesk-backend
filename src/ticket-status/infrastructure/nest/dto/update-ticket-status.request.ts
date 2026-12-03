import { IsBoolean, IsOptional, IsString } from 'class-validator';

export class UpdateTicketStatusRequest {
  /** Null or empty gives a seeded status back its translated name. */
  @IsOptional()
  @IsString()
  name?: string | null;

  @IsOptional()
  @IsString()
  color?: string;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}
