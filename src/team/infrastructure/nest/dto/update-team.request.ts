import { IsOptional, IsString } from 'class-validator';

export class UpdateTeamRequest {
  @IsString()
  @IsOptional()
  name?: string;

  @IsString()
  @IsOptional()
  description?: string | null;
}
