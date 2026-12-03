import { Body, Controller, Get, Inject, Param, Put } from '@nestjs/common';
import { CurrentUser } from '../../../../shared/nest/decorators/current-user.decorator';
import { AuthUser } from '../../../../shared/nest/strategies/jwt.strategy';
import { UlidGenerator } from '../../../../shared/infrastructure/ulid-generator';
import { AccessDeniedError, EntityNotFoundError } from '../../../../shared/domain/errors';
import { TypeOrmAuditLogRepository } from '../../../../audit-log/infrastructure/typeorm/repositories/typeorm-audit-log.repository';
import { CreateAuditLogEntry } from '../../../../audit-log/domain/services/audit-log-create';
import { AuditAction } from '../../../../audit-log/domain/enums/audit-action.enum';
import { AuditCategory } from '../../../../audit-log/domain/enums/audit-category.enum';
import { AuditLevel } from '../../../../audit-log/domain/enums/audit-level.enum';
import { TypeOrmUserRepository } from '../../../../user/infrastructure/typeorm/repositories/typeorm-user.repository';
import { TypeOrmWorkspaceRepository } from '../../../../workspace/infrastructure/typeorm/repositories/typeorm-workspace.repository';
import { TypeOrmWorkspaceMemberRepository } from '../../../../workspace/infrastructure/typeorm/repositories/typeorm-workspace-member.repository';
import { EnsureWorkspacePermission } from '../../../../workspace/domain/services/workspace-ensure-permission';
import { EnsureWorkspaceManagesMember } from '../../../../workspace/domain/services/workspace-member-ensure-managed';
import { PERMISSIONS } from '../../../../workspace/domain/permissions';
import { GetPreferencesQuery } from '../../../application/queries/get-preferences.query';
import { GetNoticePreferencesQuery } from '../../../application/queries/get-notice-preferences.query';
import { UpdatePreferencesCommand } from '../../../application/commands/update-preferences.command';
import { UpdateNoticePreferenceCommand } from '../../../application/commands/update-notice-preference.command';
import { FindNoticePreferences } from '../../../domain/services/notice-preferences-find';
import { UpdateNoticePreference } from '../../../domain/services/notice-preference-update';
import { UpdateNotificationPreference } from '../../../domain/services/notification-preference-update';
import { UpdateNotificationPreferenceByAdmin } from '../../../domain/services/notification-preference-update-by-admin';
import { TypeOrmNotificationPreferenceRepository } from '../../typeorm/repositories/typeorm-notification-preference.repository';
import { TypeOrmNoticePreferenceRepository } from '../../typeorm/repositories/typeorm-notice-preference.repository';
import { NoticeCatalogProvider } from '../services/notice-catalog.provider';
import { UpdatePreferencesRequest } from '../dto/update-preferences.request';
import { UpdateNoticePreferenceRequest } from '../dto/update-notice-preference.request';

/**
 * Someone else's notification choices, from their page: a workspace's admin under the same rule
 * as their preferences (the workspace is the one place they belong to, with no authority
 * anywhere), a system admin always. Reading them is open to whoever may manage the members, so
 * the page can show why someone gets a notice or not.
 */
@Controller()
export class PersonNotificationController {
  constructor(
    @Inject() private readonly preferenceRepository: TypeOrmNotificationPreferenceRepository,
    @Inject() private readonly noticePreferenceRepository: TypeOrmNoticePreferenceRepository,
    @Inject() private readonly catalog: NoticeCatalogProvider,
    @Inject() private readonly workspaceRepository: TypeOrmWorkspaceRepository,
    @Inject() private readonly memberRepository: TypeOrmWorkspaceMemberRepository,
    @Inject() private readonly userRepository: TypeOrmUserRepository,
    @Inject() private readonly idGenerator: UlidGenerator,
    @Inject() private readonly auditLogRepository: TypeOrmAuditLogRepository,
  ) {}

  @Get('workspaces/:slug/members/:userId/notifications')
  async memberNotifications(@Param('slug') slug: string, @Param('userId') userId: string, @CurrentUser() user: AuthUser) {
    const workspaceId = await this.ensureManager(slug, user);
    if (!(await this.memberRepository.findByWorkspaceAndUser(workspaceId, userId))) throw new EntityNotFoundError('User not found');
    return this.read(userId);
  }

  @Put('workspaces/:slug/members/:userId/notifications/preferences')
  async updateMemberPreferences(@Param('slug') slug: string, @Param('userId') userId: string, @Body() body: UpdatePreferencesRequest, @CurrentUser() user: AuthUser) {
    const workspaceId = await this.ensureManager(slug, user);
    await new EnsureWorkspaceManagesMember(this.memberRepository, this.userRepository).execute({ workspaceId, userId, actorIsSystemAdmin: user.isSystemAdmin });
    return this.updatePreferences(userId, body, user, workspaceId);
  }

  @Put('workspaces/:slug/members/:userId/notifications/notices')
  async updateMemberNotice(@Param('slug') slug: string, @Param('userId') userId: string, @Body() body: UpdateNoticePreferenceRequest, @CurrentUser() user: AuthUser) {
    const workspaceId = await this.ensureManager(slug, user);
    await new EnsureWorkspaceManagesMember(this.memberRepository, this.userRepository).execute({ workspaceId, userId, actorIsSystemAdmin: user.isSystemAdmin });
    return this.updateNotice(userId, body, user, workspaceId);
  }

  @Get('users/:id/notifications')
  async userNotifications(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    await this.ensureSystemAdmin(id, user);
    return this.read(id);
  }

  @Put('users/:id/notifications/preferences')
  async updateUserPreferences(@Param('id') id: string, @Body() body: UpdatePreferencesRequest, @CurrentUser() user: AuthUser) {
    await this.ensureSystemAdmin(id, user);
    return this.updatePreferences(id, body, user, null);
  }

  @Put('users/:id/notifications/notices')
  async updateUserNotice(@Param('id') id: string, @Body() body: UpdateNoticePreferenceRequest, @CurrentUser() user: AuthUser) {
    await this.ensureSystemAdmin(id, user);
    return this.updateNotice(id, body, user, null);
  }

  private async ensureManager(slug: string, user: AuthUser): Promise<string> {
    const workspace = await this.workspaceRepository.findBySlug(slug);
    if (!workspace) throw new EntityNotFoundError('Workspace not found');
    const workspaceId = workspace.getId();
    await new EnsureWorkspacePermission(this.memberRepository).execute({
      workspaceId,
      userId: user.userId,
      permission: PERMISSIONS.WORKSPACE_MEMBERS_MANAGE,
      isSystemAdmin: user.isSystemAdmin,
    });
    return workspaceId;
  }

  private async ensureSystemAdmin(userId: string, user: AuthUser): Promise<void> {
    if (!user.isSystemAdmin) throw new AccessDeniedError('System admin required');
    if (!(await this.userRepository.findById(userId))) throw new EntityNotFoundError('User not found');
  }

  private async read(userId: string) {
    const notices = new FindNoticePreferences(this.catalog.catalog, this.noticePreferenceRepository, this.memberRepository, this.userRepository);
    const [preferences, noticeSettings] = await Promise.all([
      new GetPreferencesQuery(this.preferenceRepository).execute({ userId }),
      new GetNoticePreferencesQuery(notices).execute({ userId }),
    ]);
    return { preferences, notices: noticeSettings };
  }

  private async updatePreferences(userId: string, body: UpdatePreferencesRequest, actor: AuthUser, workspaceId: string | null) {
    const service = new UpdateNotificationPreferenceByAdmin(new UpdateNotificationPreference(this.idGenerator, this.preferenceRepository));
    const result = await new UpdatePreferencesCommand(service).execute({ ...body, userId });
    await this.audit(userId, actor, workspaceId, { ...body });
    return result;
  }

  private async updateNotice(userId: string, body: UpdateNoticePreferenceRequest, actor: AuthUser, workspaceId: string | null) {
    const service = new UpdateNoticePreference(this.catalog.catalog, this.idGenerator, this.noticePreferenceRepository);
    await new UpdateNoticePreferenceCommand(service).execute({ ...body, userId });
    await this.audit(userId, actor, workspaceId, { notice: body.kind, channel: body.channel, enabled: body.enabled });
    return { success: true };
  }

  private async audit(userId: string, actor: AuthUser, workspaceId: string | null, metadata: Record<string, unknown>) {
    const target = await this.userRepository.findById(userId);
    if (target) metadata = { email: target.email, ...metadata };
    return new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository).execute({
      action: AuditAction.NOTIFICATION_PREFERENCES_CHANGED_BY_ADMIN,
      entityType: 'notification-preferences',
      entityId: userId,
      userId: actor.userId,
      workspaceId,
      metadata,
      category: AuditCategory.CONFIG,
      level: AuditLevel.INFO,
      source: 'ui',
    });
  }
}
