import { IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { ParticipantRole } from '../../../domain/enums/participant-role.enum';

export class AddTicketTeamParticipantRequest {
  @IsString()
  @IsNotEmpty()
  teamId!: string;

  /** Following, unless it collaborates (reads and writes the internal notes). */
  @IsEnum(ParticipantRole)
  @IsOptional()
  role?: ParticipantRole;
}
