import { IsNotEmpty, IsString } from 'class-validator';

export class AddTeamMemberRequest {
  @IsString()
  @IsNotEmpty()
  userId!: string;
}
