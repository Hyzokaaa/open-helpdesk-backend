import { IsOptional, IsString, MaxLength } from 'class-validator';
import { PaginationDto } from '../../../../shared/nest/dto/pagination.dto';

/** What the Members and Contacts pages share: `?q=&sort=&order=&page=&limit=`. */
class PeopleDirectoryRequestDto extends PaginationDto {
  @IsString()
  @IsOptional()
  @MaxLength(200)
  q?: string;

  @IsString()
  @IsOptional()
  @MaxLength(40)
  sort?: string;

  @IsString()
  @IsOptional()
  @MaxLength(4)
  order?: string;
}

/** The Members page: the staff, by role (`admin`, `supervisor`, `agent`) and status (`all`, `active`, `suspended`). */
export class StaffDirectoryRequestDto extends PeopleDirectoryRequestDto {
  @IsString()
  @IsOptional()
  @MaxLength(20)
  role?: string;

  @IsString()
  @IsOptional()
  @MaxLength(20)
  status?: string;
}

/** The Contacts page: by organization, origin (`all`, `email`, `invited`) and `emails=stopped`. */
export class ContactDirectoryRequestDto extends PeopleDirectoryRequestDto {
  @IsString()
  @IsOptional()
  @MaxLength(40)
  organizationId?: string;

  @IsString()
  @IsOptional()
  @MaxLength(20)
  origin?: string;

  @IsString()
  @IsOptional()
  @MaxLength(20)
  emails?: string;
}
