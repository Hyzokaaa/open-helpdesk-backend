import { ArrayMaxSize, IsArray, IsString } from 'class-validator';

export class SetTeamMembersRequest {
  /** The whole list of agents the team ends up with; an empty list takes everyone out. */
  @IsArray()
  @ArrayMaxSize(500)
  @IsString({ each: true })
  userIds!: string[];
}
