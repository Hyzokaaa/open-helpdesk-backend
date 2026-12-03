import { IsString, MaxLength } from 'class-validator';

/** Whether the runtime knows the zone is checked in UpdateUserProfile */
export class UpdateUserTimezoneRequest {
  @IsString()
  @MaxLength(64)
  timezone!: string;
}
