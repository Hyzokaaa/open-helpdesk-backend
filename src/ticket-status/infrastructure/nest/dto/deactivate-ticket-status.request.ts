import { IsOptional, IsString } from 'class-validator';

export class DeactivateTicketStatusRequest {
  /** Another active status of the same behaviour that takes its tickets; without it they keep this one. */
  @IsOptional()
  @IsString()
  moveTo?: string | null;
}
