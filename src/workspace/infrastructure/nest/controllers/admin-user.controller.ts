import { Body, Controller, Get, Inject, Param, Patch, Post } from '@nestjs/common';
import { StorageService } from '../../../../shared/domain/storage-service';
import { STORAGE_SERVICE } from '../../../../shared/shared.module';
import { CurrentUser } from '../../../../shared/nest/decorators/current-user.decorator';
import { AuthUser } from '../../../../shared/nest/strategies/jwt.strategy';
import { UlidGenerator } from '../../../../shared/infrastructure/ulid-generator';
import { AccessDeniedError, EntityNotFoundError } from '../../../../shared/domain/errors';
import { TypeOrmUserRepository } from '../../../../user/infrastructure/typeorm/repositories/typeorm-user.repository';
import { UpdateUserProfile } from '../../../../user/domain/services/user-update-profile';
import { VerifyEmail } from '../../../../user/domain/services/user-verify-email';
import { TypeOrmAuditLogRepository } from '../../../../audit-log/infrastructure/typeorm/repositories/typeorm-audit-log.repository';
import { CreateAuditLogEntry } from '../../../../audit-log/domain/services/audit-log-create';
import { AuditAction } from '../../../../audit-log/domain/enums/audit-action.enum';
import { AuditCategory } from '../../../../audit-log/domain/enums/audit-category.enum';
import { AuditLevel } from '../../../../audit-log/domain/enums/audit-level.enum';
import { TypeOrmWorkspaceMemberRepository } from '../../typeorm/repositories/typeorm-workspace-member.repository';
import { TypeOrmWorkspaceRepository } from '../../typeorm/repositories/typeorm-workspace.repository';
import { GetAdminUserDetailQuery } from '../../../application/queries/get-admin-user-detail.query';
import { preferencesOf } from '../../../domain/services/workspace-member-update-preferences';
import { UpdateMemberPreferencesRequest } from '../dto/update-member-preferences.request';
import { TypeOrmUserSessionRepository } from '../../../../user/infrastructure/typeorm/repositories/typeorm-user-session.repository';
import { RevokeUserSessions } from '../../../../user/domain/services/user-sessions-revoke';
import { RequestPasswordReset } from '../../../../user/domain/services/user-request-password-reset';
import { RequestPasswordResetCommand } from '../../../../user/application/commands/request-password-reset.command';
import { RecordEmailSend } from '../../../../audit-log/domain/services/audit-log-record-email-send';
import { JwtTokenService } from '../../../../shared/infrastructure/jwt-token-service';
import { NestEventPublisher } from '../../../../shared/infrastructure/nest-event-publisher';
import { WorkspaceFrontendResolver } from '../../../../shared/infrastructure/workspace-frontend-resolver';
import { EMAIL_SERVICE } from '../../../../email/email.constants';
import { EmailService } from '../../../../email/domain/email.service';

/**
 * Editing a person as a system admin, beyond the list's profile, admin and active switches: their
 * preferences, their email's verification and the workspaces they are in. Here and not in the user
 * module because it reads the workspaces.
 */
@Controller('users')
export class AdminUserController {
  constructor(
    @Inject() private readonly userRepository: TypeOrmUserRepository,
    @Inject() private readonly memberRepository: TypeOrmWorkspaceMemberRepository,
    @Inject() private readonly workspaceRepository: TypeOrmWorkspaceRepository,
    @Inject() private readonly idGenerator: UlidGenerator,
    @Inject() private readonly auditLogRepository: TypeOrmAuditLogRepository,
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
    @Inject() private readonly sessionRepository: TypeOrmUserSessionRepository,
    @Inject() private readonly tokenService: JwtTokenService,
    @Inject() private readonly eventPublisher: NestEventPublisher,
    @Inject() private readonly frontendResolver: WorkspaceFrontendResolver,
    @Inject(EMAIL_SERVICE) private readonly emailService: EmailService,
  ) {}

  private ensureAdmin(user: AuthUser) {
    if (!user.isSystemAdmin) throw new AccessDeniedError('System admin required');
  }

  @Get(':id/detail')
  async detail(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    this.ensureAdmin(user);
    return new GetAdminUserDetailQuery(this.userRepository, this.memberRepository, this.workspaceRepository, this.storage).execute({ userId: id });
  }

  @Patch(':id/preferences')
  async updatePreferences(@Param('id') id: string, @Body() body: UpdateMemberPreferencesRequest, @CurrentUser() user: AuthUser) {
    this.ensureAdmin(user);
    const existing = await this.userRepository.findById(id);
    if (!existing) throw new EntityNotFoundError('User not found');
    const before = preferencesOf(existing);
    const after = preferencesOf(await new UpdateUserProfile(this.userRepository).execute({ userId: id, ...body }));

    await new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository).execute({
      action: AuditAction.USER_PREFERENCES_CHANGED_BY_ADMIN,
      entityType: 'user',
      entityId: id,
      userId: user.userId,
      workspaceId: null,
      metadata: { before, after },
      category: AuditCategory.USER,
      level: AuditLevel.INFO,
      source: 'ui',
    });
    return after;
  }

  /** Sends them the link to set a new password; the admin never sees or sets one */
  @Post(':id/password-reset')
  async sendPasswordReset(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    this.ensureAdmin(user);
    const target = await this.userRepository.findById(id);
    if (!target) throw new EntityNotFoundError('User not found');
    const command = new RequestPasswordResetCommand(new RequestPasswordReset(this.userRepository), this.tokenService, this.emailService, new RecordEmailSend(this.idGenerator, this.auditLogRepository));
    const result = await command.execute({ email: target.email, frontendUrl: this.frontendResolver.installation() });
    const sent = !!result?.sent;
    await this.auditSecurity(AuditAction.USER_PASSWORD_RESET_SENT_BY_ADMIN, id, user, { email: target.email, sent });
    return { sent };
  }

  /** Signs them out everywhere */
  @Post(':id/sessions/revoke')
  async revokeSessions(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    this.ensureAdmin(user);
    const target = await this.userRepository.findById(id);
    if (!target) throw new EntityNotFoundError('User not found');
    await new RevokeUserSessions(this.sessionRepository, this.eventPublisher).execute({ userId: id });
    await this.auditSecurity(AuditAction.USER_SESSIONS_REVOKED_BY_ADMIN, id, user, { email: target.email });
    return { success: true };
  }

  private auditSecurity(action: AuditAction, userId: string, actor: AuthUser, metadata: Record<string, unknown>) {
    return new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository).execute({
      action,
      entityType: 'user',
      entityId: userId,
      userId: actor.userId,
      workspaceId: null,
      metadata,
      category: AuditCategory.SECURITY,
      level: AuditLevel.WARNING,
      source: 'ui',
    });
  }

  /** Marks their address verified, for someone who cannot reach the link (an admin vouches for it) */
  @Post(':id/verify-email')
  async verifyEmail(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    this.ensureAdmin(user);
    const { newlyVerified } = await new VerifyEmail(this.userRepository).execute({ userId: id });
    if (newlyVerified) {
      await new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository).execute({
        action: AuditAction.USER_EMAIL_VERIFIED_BY_ADMIN,
        entityType: 'user',
        entityId: id,
        userId: user.userId,
        workspaceId: null,
        metadata: null,
        category: AuditCategory.SECURITY,
        level: AuditLevel.WARNING,
        source: 'ui',
      });
    }
    return { isEmailVerified: true };
  }
}
