import { ArrayMaxSize, IsArray, IsOptional, IsString } from 'class-validator';

export class SetDepartmentMembersRequest {
  /** The whole list of agents the department ends up with; an empty list takes everyone out. */
  @IsArray()
  @ArrayMaxSize(500)
  @IsString({ each: true })
  userIds!: string[];

  /** The whole list of teams it ends up with; left out, its teams stay as they are. */
  @IsArray()
  @ArrayMaxSize(200)
  @IsString({ each: true })
  @IsOptional()
  teamIds?: string[];
}
