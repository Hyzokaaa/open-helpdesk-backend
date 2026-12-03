import { IsOptional, IsString } from 'class-validator';
import { PaginationDto } from '../../../../shared/nest/dto/pagination.dto';

export class ApiOrganizationFilterDto extends PaginationDto {
  /** Exact, in any case. */
  @IsString()
  @IsOptional()
  reference?: string;

  /** Text the name contains, in any case. */
  @IsString()
  @IsOptional()
  search?: string;

  /** An email domain of the organization, exact (example.com). */
  @IsString()
  @IsOptional()
  domain?: string;
}
