import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { PaginationDto } from '../../../../shared/nest/dto/pagination.dto';

/** A month of AI usage, as a list: `?month=2026-12&q=&sort=&order=&page=&limit=`. */
export class WorkspaceAiUsageRequest extends PaginationDto {
  @IsString()
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/)
  month!: string;

  /** Text to find in the names shown. */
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

/** The installation's view adds the grouping and filters. */
export class SystemAiUsageRequest extends WorkspaceAiUsageRequest {
  /** `workspace`, `user` or `workspace-user`. */
  @IsString()
  @IsOptional()
  @MaxLength(20)
  groupBy?: string;

  @IsString()
  @IsOptional()
  @MaxLength(40)
  workspaceId?: string;

  @IsString()
  @IsOptional()
  @MaxLength(40)
  feature?: string;

  @IsString()
  @IsOptional()
  @MaxLength(200)
  model?: string;
}
