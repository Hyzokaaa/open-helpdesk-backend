import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { PaginationDto } from '../../../../shared/nest/dto/pagination.dto';

/** The installation's directory: `?q=&status=&sort=&order=&page=&limit=`. */
export class UserDirectoryRequestDto extends PaginationDto {
  @IsString()
  @IsOptional()
  @MaxLength(200)
  q?: string;

  /** `all`, `active`, `inactive` or `admins`. */
  @IsString()
  @IsOptional()
  @MaxLength(20)
  status?: string;

  @IsString()
  @IsOptional()
  @MaxLength(40)
  sort?: string;

  @IsString()
  @IsOptional()
  @MaxLength(4)
  order?: string;
}

/** What was typed in a people picker. */
export class UserLookupRequestDto {
  @IsString()
  @MaxLength(200)
  q!: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20)
  limit?: number;
}
