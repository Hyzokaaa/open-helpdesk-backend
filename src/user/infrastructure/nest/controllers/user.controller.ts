import { WRONG_CURRENT_PASSWORD } from '../../../domain/services/user-change-password';
import { SetUserEmails } from '../../../domain/services/user-set-emails';
import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  NotFoundException,
  Get,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { DomainValidationError } from '../../../../shared/domain/errors';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../../../../shared/nest/decorators/current-user.decorator';
import { SkipEmailVerification } from '../../../../shared/nest/decorators/skip-email-verification.decorator';
import { AuthUser } from '../../../../shared/nest/strategies/jwt.strategy';
import { UlidGenerator } from '../../../../shared/infrastructure/ulid-generator';
import { NestEventPublisher } from '../../../../shared/infrastructure/nest-event-publisher';
import { BcryptPasswordHasher } from '../../../../shared/infrastructure/bcrypt-password-hasher';
import { GetUserProfileQuery } from '../../../application/queries/get-user-profile.query';
import { ListUsersQuery } from '../../../application/queries/list-users.query';
import { LookupUsersQuery } from '../../../application/queries/lookup-users.query';
import { UserDirectoryRequestDto, UserLookupRequestDto } from '../dto/user-directory.request';
import { CreateUser } from '../../../domain/services/user-create';
import { RegisterUserCommand } from '../../../application/commands/register-user.command';
import { UpdateUserProfileCommand } from '../../../application/commands/update-user-profile.command';
import { ToggleSystemAdminCommand } from '../../../application/commands/toggle-system-admin.command';
import { ToggleUserActiveCommand } from '../../../application/commands/toggle-user-active.command';
import { UpdateUserProfile } from '../../../domain/services/user-update-profile';
import { ToggleSystemAdmin } from '../../../domain/services/user-toggle-system-admin';
import { ToggleUserActive } from '../../../domain/services/user-toggle-active';
import { ChangePassword } from '../../../domain/services/user-change-password';
import { ChangePasswordCommand } from '../../../application/commands/change-password.command';
import { RevokeUserSessions } from '../../../domain/services/user-sessions-revoke';
import { TypeOrmUserSessionRepository } from '../../typeorm/repositories/typeorm-user-session.repository';
import { ConfigService } from '@nestjs/config';
import { TypeOrmWorkspaceCreationSettingsRepository } from '../../../../workspace/infrastructure/typeorm/repositories/typeorm-workspace-creation-settings.repository';
import { workspaceCreationPolicy } from '../../../../workspace/infrastructure/nest/workspace-creation-policy';
import { TypeOrmUserRepository } from '../../typeorm/repositories/typeorm-user.repository';
import { TypeOrmAccountRepository } from '../../../../account/infrastructure/typeorm/repositories/typeorm-account.repository';
import { TypeOrmAuditLogRepository } from '../../../../audit-log/infrastructure/typeorm/repositories/typeorm-audit-log.repository';
import { CreateAuditLogEntry } from '../../../../audit-log/domain/services/audit-log-create';
import { AuditAction } from '../../../../audit-log/domain/enums/audit-action.enum';
import { AuditCategory } from '../../../../audit-log/domain/enums/audit-category.enum';
import { AuditLevel } from '../../../../audit-log/domain/enums/audit-level.enum';
import { CreateAccountForUser } from '../../../../account/domain/services/account-create-for-user';
import { StorageService } from '../../../../shared/domain/storage-service';
import { STORAGE_SERVICE } from '../../../../shared/shared.module';
import { RegisterUserRequest } from '../dto/register-user.request';
import { UpdateUserNameRequest } from '../dto/update-user-name.request';
import { UpdateUserLanguageRequest } from '../dto/update-user-language.request';
import { UpdateUserThemeRequest } from '../dto/update-user-theme.request';
import { UpdateUserDateFormatRequest } from '../dto/update-user-date-format.request';
import { UpdateUserTimezoneRequest } from '../dto/update-user-timezone.request';
import { UpdateUserTicketOpenModeRequest } from '../dto/update-user-ticket-open-mode.request';
import { ChangePasswordRequest } from '../dto/change-password.request';
import { imageUploadOptions } from '../../../../shared/infrastructure/nest/image-upload-options';
import { normalizeUserName } from '../../../domain/user-name';
import { TypeOrmSystemLanguageSettingsRepository } from '../../typeorm/repositories/typeorm-system-language-settings.repository';
import { AVATAR_MAX_BYTES, AVATAR_MIME_TYPES } from '../../../domain/user-avatar';
import { SetUserAvatar } from '../../../domain/services/user-avatar-set';
import { UploadAvatarCommand } from '../../../application/commands/upload-avatar.command';
import { ImportAvatarCommand } from '../../../application/commands/import-avatar.command';
import { ImportAvatarRequest } from '../dto/import-avatar.request';
import { AvatarImportService } from '../services/avatar-import.service';

@Controller('users')
export class UserController {
  constructor(
    @Inject() private readonly userRepository: TypeOrmUserRepository,
    @Inject() private readonly languageSettingsRepository: TypeOrmSystemLanguageSettingsRepository,
    @Inject() private readonly accountRepository: TypeOrmAccountRepository,
    @Inject() private readonly idGenerator: UlidGenerator,
    @Inject() private readonly passwordHasher: BcryptPasswordHasher,
    @Inject() private readonly auditLogRepository: TypeOrmAuditLogRepository,
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
    @Inject() private readonly sessionRepository: TypeOrmUserSessionRepository,
    @Inject() private readonly eventPublisher: NestEventPublisher,
    @Inject() private readonly creationSettingsRepository: TypeOrmWorkspaceCreationSettingsRepository,
    @Inject() private readonly avatarImports: AvatarImportService,
    private readonly config: ConfigService,
  ) {}

  @SkipEmailVerification()
  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    const query = new GetUserProfileQuery(
      this.userRepository,
      this.storage,
      workspaceCreationPolicy(this.creationSettingsRepository, this.config),
      this.avatarImports.fetchers(),
    );
    return query.execute({ userId: user.userId });
  }

  @Patch('me/name')
  async updateName(
    @Body() body: UpdateUserNameRequest,
    @CurrentUser() authUser: AuthUser,
  ) {
    const existing = await this.userRepository.findById(authUser.userId);
    const service = new UpdateUserProfile(this.userRepository);
    const command = new UpdateUserProfileCommand(service);
    const result = await command.execute({
      userId: authUser.userId,
      firstName: body.firstName,
      lastName: body.lastName,
    });

    const auditLog = new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository);
    await auditLog.execute({
      action: AuditAction.USER_NAME_UPDATED,
      entityType: 'user',
      entityId: authUser.userId,
      userId: authUser.userId,
      workspaceId: null,
      metadata: {
        before: { firstName: existing?.firstName, lastName: existing?.lastName },
        after: { firstName: result.firstName, lastName: result.lastName },
      },
      category: AuditCategory.USER,
      level: AuditLevel.INFO,
      source: 'ui',
    });

    return result;
  }

  @SkipEmailVerification()
  @Patch('me/language')
  async updateLanguage(
    @Body() body: UpdateUserLanguageRequest,
    @CurrentUser() authUser: AuthUser,
  ) {
    const existing = await this.userRepository.findById(authUser.userId);
    const service = new UpdateUserProfile(this.userRepository);
    const command = new UpdateUserProfileCommand(service);
    const result = await command.execute({
      userId: authUser.userId,
      language: body.language,
    });

    const auditLog = new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository);
    await auditLog.execute({
      action: AuditAction.USER_LANGUAGE_CHANGED,
      entityType: 'user',
      entityId: authUser.userId,
      userId: authUser.userId,
      workspaceId: null,
      metadata: { before: existing?.language, after: body.language },
      category: AuditCategory.USER,
      level: AuditLevel.INFO,
      source: 'ui',
    });

    return result;
  }

  @SkipEmailVerification()
  @Patch('me/theme')
  async updateTheme(
    @Body() body: UpdateUserThemeRequest,
    @CurrentUser() authUser: AuthUser,
  ) {
    const existing = await this.userRepository.findById(authUser.userId);
    const service = new UpdateUserProfile(this.userRepository);
    const command = new UpdateUserProfileCommand(service);
    const result = await command.execute({
      userId: authUser.userId,
      theme: body.theme,
    });

    const auditLog = new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository);
    await auditLog.execute({
      action: AuditAction.USER_THEME_CHANGED,
      entityType: 'user',
      entityId: authUser.userId,
      userId: authUser.userId,
      workspaceId: null,
      metadata: { before: existing?.theme, after: body.theme },
      category: AuditCategory.USER,
      level: AuditLevel.INFO,
      source: 'ui',
    });

    return result;
  }

  @SkipEmailVerification()
  @Patch('me/date-format')
  async updateDateFormat(
    @Body() body: UpdateUserDateFormatRequest,
    @CurrentUser() authUser: AuthUser,
  ) {
    const existing = await this.userRepository.findById(authUser.userId);
    const service = new UpdateUserProfile(this.userRepository);
    const command = new UpdateUserProfileCommand(service);
    const result = await command.execute({
      userId: authUser.userId,
      dateFormat: body.dateFormat,
    });

    const auditLog = new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository);
    await auditLog.execute({
      action: AuditAction.USER_DATE_FORMAT_CHANGED,
      entityType: 'user',
      entityId: authUser.userId,
      userId: authUser.userId,
      workspaceId: null,
      metadata: { before: existing?.dateFormat, after: body.dateFormat },
      category: AuditCategory.USER,
      level: AuditLevel.INFO,
      source: 'ui',
    });

    return result;
  }

  /** Where tickets open for them, over their workspace's choice; null keeps the workspace's */
  @SkipEmailVerification()
  @Patch('me/ticket-open-mode')
  async updateTicketOpenMode(
    @Body() body: UpdateUserTicketOpenModeRequest,
    @CurrentUser() authUser: AuthUser,
  ) {
    const existing = await this.userRepository.findById(authUser.userId);
    const result = await new UpdateUserProfileCommand(new UpdateUserProfile(this.userRepository)).execute({
      userId: authUser.userId,
      ticketOpenMode: body.ticketOpenMode,
    });

    await new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository).execute({
      action: AuditAction.USER_TICKET_OPEN_MODE_CHANGED,
      entityType: 'user',
      entityId: authUser.userId,
      userId: authUser.userId,
      workspaceId: null,
      metadata: { before: existing?.ticketOpenMode ?? null, after: result.ticketOpenMode },
      category: AuditCategory.USER,
      level: AuditLevel.INFO,
      source: 'ui',
    });

    return result;
  }

  @SkipEmailVerification()
  @Patch('me/timezone')
  async updateTimezone(
    @Body() body: UpdateUserTimezoneRequest,
    @CurrentUser() authUser: AuthUser,
  ) {
    const existing = await this.userRepository.findById(authUser.userId);
    const service = new UpdateUserProfile(this.userRepository);
    const command = new UpdateUserProfileCommand(service);
    const result = await command.execute({
      userId: authUser.userId,
      timezone: body.timezone,
    });

    const auditLog = new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository);
    await auditLog.execute({
      action: AuditAction.USER_TIMEZONE_CHANGED,
      entityType: 'user',
      entityId: authUser.userId,
      userId: authUser.userId,
      workspaceId: null,
      metadata: { before: existing?.timezone, after: body.timezone },
      category: AuditCategory.USER,
      level: AuditLevel.INFO,
      source: 'ui',
    });

    return result;
  }

  @Patch('me/password')
  async changePassword(
    @Body() body: ChangePasswordRequest,
    @CurrentUser() authUser: AuthUser,
  ) {
    const service = new ChangePassword(this.userRepository, this.passwordHasher);
    const command = new ChangePasswordCommand(service, new RevokeUserSessions(this.sessionRepository, this.eventPublisher));
    let result: Awaited<ReturnType<ChangePasswordCommand['execute']>>;
    try {
      result = await command.execute({
        userId: authUser.userId,
        currentPassword: body.currentPassword,
        newPassword: body.newPassword,
        sessionId: authUser.sessionId,
      });
    } catch (error) {
      // A wrong current password from inside a session can be someone at an unlocked computer
      if (error instanceof DomainValidationError && error.code === WRONG_CURRENT_PASSWORD) {
        await new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository).execute({
          action: AuditAction.USER_PASSWORD_CHANGE_FAILED,
          entityType: 'user',
          entityId: authUser.userId,
          userId: authUser.userId,
          workspaceId: null,
          metadata: { reason: 'wrong-current-password' },
          category: AuditCategory.SECURITY,
          level: AuditLevel.WARNING,
          source: 'ui',
        }).catch(() => undefined);
      }
      throw error;
    }

    const auditLog = new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository);
    await auditLog.execute({
      action: AuditAction.USER_PASSWORD_CHANGED,
      entityType: 'user',
      entityId: authUser.userId,
      userId: authUser.userId,
      workspaceId: null,
      metadata: null,
      category: AuditCategory.USER,
      level: AuditLevel.INFO,
      source: 'ui',
    });

    return result;
  }

  /** The installation's directory, searched and paged. System administrators only. */
  @Get()
  list(@Query() query: UserDirectoryRequestDto, @CurrentUser() user: AuthUser) {
    return new ListUsersQuery(this.userRepository, this.storage).execute({
      request: { search: query.q, status: query.status, sortBy: query.sort, sortOrder: query.order, page: query.page, limit: query.limit },
      requestingUserIsAdmin: user.isSystemAdmin,
    });
  }

  /** People matching what was typed, for pickers. System administrators only. */
  @Get('lookup')
  lookup(@Query() query: UserLookupRequestDto, @CurrentUser() user: AuthUser) {
    return new LookupUsersQuery(this.userRepository, this.storage).execute({ search: query.q, limit: query.limit, requestingUserIsAdmin: user.isSystemAdmin });
  }

  @Throttle({ default: { ttl: 60000, limit: 3 } })
  @Post()
  async create(
    @Body() body: RegisterUserRequest,
    @CurrentUser() user: AuthUser,
  ) {
    const service = new CreateUser(this.idGenerator, this.userRepository, this.passwordHasher, this.languageSettingsRepository);
    const command = new RegisterUserCommand(service);
    const result = await command.execute({
      email: body.email,
      password: body.password,
      firstName: body.firstName,
      lastName: body.lastName,
      isSystemAdmin: body.isSystemAdmin,
      isEmailVerified: body.isEmailVerified,
      requestingUserIsAdmin: user.isSystemAdmin,
    });

    const createAccount = new CreateAccountForUser(this.idGenerator, this.accountRepository);
    await createAccount.execute({ userId: result.id, firstName: body.firstName });

    const auditLog = new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository);
    await auditLog.execute({
      action: AuditAction.USER_CREATED,
      entityType: 'user',
      entityId: result.id,
      userId: user.userId,
      workspaceId: null,
      metadata: { email: body.email, isSystemAdmin: !!body.isSystemAdmin, isEmailVerified: !!body.isEmailVerified },
      category: AuditCategory.USER,
      // Creating another system administrator is the most powerful thing an admin can do
      level: body.isSystemAdmin ? AuditLevel.WARNING : AuditLevel.INFO,
      source: 'ui',
    });

    return result;
  }

  @Patch(':id/profile')
  async updateUserProfile(
    @Param('id') id: string,
    @Body() body: { firstName?: string; lastName?: string; email?: string },
    @CurrentUser() authUser: AuthUser,
  ) {
    if (!authUser.isSystemAdmin) {
      throw new ForbiddenException('Only system admins can edit user profiles');
    }

    const existing = await this.userRepository.findById(id);
    if (!existing) throw new NotFoundException('User not found');

    const before: Record<string, string> = {};
    const after: Record<string, string> = {};

    if (body.firstName !== undefined) {
      before.firstName = existing.firstName;
      existing.firstName = normalizeUserName(body.firstName);
      after.firstName = existing.firstName;
    }
    if (body.lastName !== undefined) {
      before.lastName = existing.lastName;
      existing.lastName = normalizeUserName(body.lastName);
      after.lastName = existing.lastName;
    }
    if (body.email !== undefined && body.email.toLowerCase() !== existing.email.toLowerCase()) {
      const emailTaken = await this.userRepository.findByEmail(body.email);
      if (emailTaken) throw new ConflictException('Email already in use');
      before.email = existing.email;
      existing.email = body.email.toLowerCase();
      after.email = existing.email;
    }

    await this.userRepository.update(existing);

    const auditLog = new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository);
    // The email is the sign-in identity, so changing it is recorded on its own, as a warning
    if (after.email !== undefined) {
      await auditLog.execute({
        action: AuditAction.USER_EMAIL_CHANGED,
        entityType: 'user',
        entityId: id,
        userId: authUser.userId,
        workspaceId: null,
        metadata: { before: { email: before.email }, after: { email: after.email } },
        category: AuditCategory.USER,
        level: AuditLevel.WARNING,
        source: 'ui',
      });
      delete before.email;
      delete after.email;
    }
    if (Object.keys(after).length > 0) {
      await auditLog.execute({
        action: AuditAction.USER_NAME_UPDATED,
        entityType: 'user',
        entityId: id,
        userId: authUser.userId,
        workspaceId: null,
        metadata: { before, after },
        category: AuditCategory.USER,
        level: AuditLevel.INFO,
        source: 'ui',
      });
    }

    return { firstName: existing.firstName, lastName: existing.lastName, email: existing.email };
  }

  @Patch(':id/system-admin')
  toggleSystemAdmin(
    @Param('id') id: string,
    @Body() body: { isSystemAdmin: boolean },
    @CurrentUser() user: AuthUser,
  ) {
    const service = new ToggleSystemAdmin(this.userRepository);
    const auditLog = new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository);
    const command = new ToggleSystemAdminCommand(service, auditLog);
    return command.execute({
      targetUserId: id,
      isSystemAdmin: body.isSystemAdmin,
      requestingUserIsAdmin: user.isSystemAdmin,
      requestingUserId: user.userId,
    });
  }

  @Patch(':id/active')
  toggleActive(
    @Param('id') id: string,
    @Body() body: { isActive: boolean },
    @CurrentUser() user: AuthUser,
  ) {
    const service = new ToggleUserActive(this.userRepository);
    const auditLog = new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository);
    const command = new ToggleUserActiveCommand(service, auditLog, new RevokeUserSessions(this.sessionRepository, this.eventPublisher), this.eventPublisher);
    return command.execute({
      targetUserId: id,
      isActive: body.isActive,
      requestingUserIsAdmin: user.isSystemAdmin,
      requestingUserId: user.userId,
    });
  }

  @Patch(':id/emails')
  async setEmails(
    @Param('id') id: string,
    @Body() body: { disabled: boolean },
    @CurrentUser() user: AuthUser,
  ) {
    if (typeof body?.disabled !== 'boolean') throw new BadRequestException('disabled must be true or false');
    const { user: target, changed } = await new SetUserEmails(this.userRepository).execute({
      targetUserId: id,
      disabled: body.disabled,
      requestingUserIsAdmin: user.isSystemAdmin,
    });
    if (changed) {
      await new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository).execute({
        action: AuditAction.USER_EMAILS_CHANGED,
        entityType: 'user',
        entityId: id,
        userId: user.userId,
        workspaceId: null,
        metadata: { target: target.email, before: { emailsDisabled: !target.emailsDisabled }, after: { emailsDisabled: target.emailsDisabled } },
        category: AuditCategory.USER,
        level: AuditLevel.INFO,
        source: 'ui',
      });
    }
    return { emailsDisabled: target.emailsDisabled };
  }

  @Post('me/avatar')
  // SetUserAvatar checks the type and size; these limits stop a wrong file before it is read whole
  @UseInterceptors(FileInterceptor('file', imageUploadOptions(AVATAR_MAX_BYTES, AVATAR_MIME_TYPES)))
  uploadAvatar(
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() authUser: AuthUser,
  ) {
    if (!file) throw new BadRequestException('No file uploaded');
    const command = new UploadAvatarCommand(new SetUserAvatar(this.userRepository, this.storage), this.storage);
    return command.execute({ userId: authUser.userId, bytes: file.buffer, mimeType: file.mimetype });
  }

  /** Downloads the person's picture from another service and makes it their avatar, replacing the one they had. */
  @Post('me/avatar/import')
  @HttpCode(200)
  // Each one makes the server call that service: not as often as someone can click
  @Throttle({ default: { ttl: 60000, limit: 10 } })
  importAvatar(
    @Body() body: ImportAvatarRequest,
    @CurrentUser() authUser: AuthUser,
  ) {
    const command = new ImportAvatarCommand(this.avatarImports.importer(), this.storage);
    return command.execute({ userId: authUser.userId, source: body.source });
  }

  @Delete('me/avatar')
  async deleteAvatar(@CurrentUser() authUser: AuthUser) {
    const user = await this.userRepository.findById(authUser.userId);
    if (!user) throw new NotFoundException('User not found');

    if (user.avatarKey) {
      await this.storage.delete(user.avatarKey);
      user.avatarKey = null;
      await this.userRepository.update(user);
    }

    return { avatarUrl: null };
  }
}
