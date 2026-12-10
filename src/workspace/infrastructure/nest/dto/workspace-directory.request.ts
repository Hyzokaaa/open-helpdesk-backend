import { IsOptional, IsString, MaxLength } from 'class-validator';
import { PaginationDto } from '../../../../shared/nest/dto/pagination.dto';

/** The installation's directory of workspaces: `?q=&status=&sort=&order=&page=&limit=`. */
export class WorkspaceDirectoryRequestDto extends PaginationDto {
  @IsString()
  @IsOptional()
  @MaxLength(200)
  q?: string;

  /** `all`, `active` or `suspended`. */
  @IsString()
  @IsOptional()
  @MaxLength(20)
  status?: string;

  /** `all` or `others` (only those the admin asking is not a member of). */
  @IsString()
  @IsOptional()
  @MaxLength(10)
  membership?: string;

  @IsString()
  @IsOptional()
  @MaxLength(40)
  sort?: string;

  @IsString()
  @IsOptional()
  @MaxLength(4)
  order?: string;
}
