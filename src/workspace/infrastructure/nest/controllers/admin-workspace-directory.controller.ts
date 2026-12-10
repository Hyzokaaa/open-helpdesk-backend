import { Controller, Get, Inject, Query } from '@nestjs/common';
import { CurrentUser } from '../../../../shared/nest/decorators/current-user.decorator';
import { AuthUser } from '../../../../shared/nest/strategies/jwt.strategy';
import { TypeOrmWorkspaceRepository } from '../../typeorm/repositories/typeorm-workspace.repository';
import { TypeOrmWorkspaceMemberRepository } from '../../typeorm/repositories/typeorm-workspace-member.repository';
import { ListWorkspaceDirectoryQuery } from '../../../application/queries/list-workspace-directory.query';
import { WorkspaceDirectoryRequestDto } from '../dto/workspace-directory.request';

/** Every workspace of the installation, for its administrators. Their own ones are GET /workspaces. */
@Controller('admin')
export class AdminWorkspaceDirectoryController {
  constructor(
    @Inject() private readonly workspaceRepository: TypeOrmWorkspaceRepository,
    @Inject() private readonly memberRepository: TypeOrmWorkspaceMemberRepository,
  ) {}

  @Get('workspaces')
  list(@Query() query: WorkspaceDirectoryRequestDto, @CurrentUser() user: AuthUser) {
    return new ListWorkspaceDirectoryQuery(this.workspaceRepository, this.memberRepository).execute({
      request: { search: query.q, status: query.status, sortBy: query.sort, sortOrder: query.order, membership: query.membership, page: query.page, limit: query.limit },
      userId: user.userId,
      isSystemAdmin: user.isSystemAdmin,
    });
  }
}
