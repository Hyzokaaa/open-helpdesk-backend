import { ArrayMaxSize, IsArray, IsString } from 'class-validator';

export class SetTeamDepartmentsRequest {
  /** The whole list of departments the team ends up in; an empty list takes it out of all. */
  @IsArray()
  @ArrayMaxSize(200)
  @IsString({ each: true })
  departmentIds!: string[];
}
