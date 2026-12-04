import { Body, Controller, Inject, Param, Post } from '@nestjs/common';
import { IsString, MaxLength } from 'class-validator';
import { CurrentUser } from '../../../../shared/nest/decorators/current-user.decorator';
import { AuthUser } from '../../../../shared/nest/strategies/jwt.strategy';
import { UlidGenerator } from '../../../../shared/infrastructure/ulid-generator';
import { NestEventPublisher } from '../../../../shared/infrastructure/nest-event-publisher';
import { TypeOrmUserRepository } from '../../../../user/infrastructure/typeorm/repositories/typeorm-user.repository';
import { TypeOrmUserSessionRepository } from '../../../../user/infrastructure/typeorm/repositories/typeorm-user-session.repository';
import { RevokeUserSessions } from '../../../../user/domain/services/user-sessions-revoke';
import { ReactivateUser, SuspendUser } from '../../../../user/domain/services/user-suspension';
import { TypeOrmAccountRepository } from '../../../../account/infrastructure/typeorm/repositories/typeorm-account.repository';
import { TypeOrmAuditLogRepository } from '../../../../audit-log/infrastructure/typeorm/repositories/typeorm-audit-log.repository';
import { CreateAuditLogEntry } from '../../../../audit-log/domain/services/audit-log-create';
import { TypeOrmWorkspaceRepository } from '../../typeorm/repositories/typeorm-workspace.repository';
import { ReactivateWorkspace, SUSPENSION_REASON_MAX, SuspendWorkspace } from '../../../domain/services/workspace-suspension';
import { SuspendWorkspaceCommand } from '../../../application/commands/suspend-workspace.command';
import { ReactivateWorkspaceCommand } from '../../../application/commands/reactivate-workspace.command';
import { SuspendUserCommand } from '../../../application/commands/suspend-user.command';
import { ReactivateUserCommand } from '../../../application/commands/reactivate-user.command';

class SuspendRequest {
  @IsString()
  @MaxLength(SUSPENSION_REASON_MAX)
  reason!: string;
}

/**
 * Suspending and reactivating workspaces and people, for system administrators: by id, not by
 * slug, so a suspended workspace is still reachable here.
 */
@Controller('admin')
export class AdminSuspensionController {
  constructor(
    @Inject() private readonly workspaceRepository: TypeOrmWorkspaceRepository,
    @Inject() private readonly userRepository: TypeOrmUserRepository,
    @Inject() private readonly accountRepository: TypeOrmAccountRepository,
    @Inject() private readonly sessionRepository: TypeOrmUserSessionRepository,
    @Inject() private readonly auditLogRepository: TypeOrmAuditLogRepository,
    @Inject() private readonly idGenerator: UlidGenerator,
    @Inject() private readonly eventPublisher: NestEventPublisher,
  ) {}

  private audit() {
    return new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository);
  }

  @Post('workspaces/:id/suspend')
  suspendWorkspace(@Param('id') id: string, @Body() body: SuspendRequest, @CurrentUser() user: AuthUser) {
    return new SuspendWorkspaceCommand(new SuspendWorkspace(this.workspaceRepository), this.audit(), this.eventPublisher)
      .execute({ workspaceId: id, reason: body.reason, requestingUserId: user.userId, requestingUserIsAdmin: user.isSystemAdmin });
  }

  @Post('workspaces/:id/reactivate')
  reactivateWorkspace(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return new ReactivateWorkspaceCommand(new ReactivateWorkspace(this.workspaceRepository), this.audit(), this.eventPublisher)
      .execute({ workspaceId: id, requestingUserId: user.userId, requestingUserIsAdmin: user.isSystemAdmin });
  }

  @Post('users/:id/suspend')
  suspendUser(@Param('id') id: string, @Body() body: SuspendRequest, @CurrentUser() user: AuthUser) {
    return new SuspendUserCommand(
      new SuspendUser(this.userRepository, this.accountRepository, this.workspaceRepository, new RevokeUserSessions(this.sessionRepository, this.eventPublisher)),
      this.audit(),
      this.eventPublisher,
    ).execute({ userId: id, reason: body.reason, requestingUserId: user.userId, requestingUserIsAdmin: user.isSystemAdmin });
  }

  @Post('users/:id/reactivate')
  reactivateUser(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return new ReactivateUserCommand(new ReactivateUser(this.userRepository, this.accountRepository, this.workspaceRepository), this.audit(), this.eventPublisher)
      .execute({ userId: id, requestingUserId: user.userId, requestingUserIsAdmin: user.isSystemAdmin });
  }
}
