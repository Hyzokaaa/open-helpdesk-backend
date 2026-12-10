import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { PaginationDto } from '../../../../shared/nest/dto/pagination.dto';
import { WorkspaceRole } from '../../../../workspace/domain/enums/workspace-role.enum';

export class ApiMemberFilterDto extends PaginationDto {
  /** Text the name or email contains, in any case. */
  @IsString()
  @IsOptional()
  @MaxLength(200)
  search?: string;

  /** Only this role. */
  @IsEnum(WorkspaceRole)
  @IsOptional()
  role?: WorkspaceRole;
}
