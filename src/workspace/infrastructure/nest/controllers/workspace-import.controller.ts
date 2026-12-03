import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Post,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { Response } from 'express';
import { CurrentUser } from '../../../../shared/nest/decorators/current-user.decorator';
import { AuthUser } from '../../../../shared/nest/strategies/jwt.strategy';
import { UlidGenerator } from '../../../../shared/infrastructure/ulid-generator';
import { BcryptPasswordHasher } from '../../../../shared/infrastructure/bcrypt-password-hasher';
import { JwtTokenService } from '../../../../shared/infrastructure/jwt-token-service';
import { EmailService } from '../../../../email/domain/email.service';
import { EMAIL_SERVICE } from '../../../../email/email.constants';
import { EntityNotFoundError } from '../../../../shared/domain/errors';
import { EnsureWorkspacePermission } from '../../../domain/services/workspace-ensure-permission';
import { PERMISSIONS } from '../../../domain/permissions';
import { ParseImportCsv } from '../../../domain/services/workspace-import-members-parse';
import { ConfirmImportMembers } from '../../../domain/services/workspace-import-members-confirm';
import { ImportMembersPreviewCommand } from '../../../application/commands/import-members-preview.command';
import { ImportMembersConfirmCommand } from '../../../application/commands/import-members-confirm.command';
import { TypeOrmWorkspaceRepository } from '../../typeorm/repositories/typeorm-workspace.repository';
import { TypeOrmWorkspaceMemberRepository } from '../../typeorm/repositories/typeorm-workspace-member.repository';
import { TypeOrmUserRepository } from '../../../../user/infrastructure/typeorm/repositories/typeorm-user.repository';
import { TypeOrmAuditLogRepository } from '../../../../audit-log/infrastructure/typeorm/repositories/typeorm-audit-log.repository';
import { CreateAuditLogEntry } from '../../../../audit-log/domain/services/audit-log-create';
import { AuditAction } from '../../../../audit-log/domain/enums/audit-action.enum';
import { AuditCategory } from '../../../../audit-log/domain/enums/audit-category.enum';
import { AuditLevel } from '../../../../audit-log/domain/enums/audit-level.enum';
import { sendImportWelcomeEmails } from '../import-welcome-emails';
import { WorkspaceFrontendResolver } from '../../../../shared/infrastructure/workspace-frontend-resolver';
import { RecordEmailSend } from '../../../../audit-log/domain/services/audit-log-record-email-send';
import { NestEventPublisher } from '../../../../shared/infrastructure/nest-event-publisher';
import { workspaceLanguage } from '../../../domain/workspace-language';
import { TypeOrmSystemLanguageSettingsRepository } from '../../../../user/infrastructure/typeorm/repositories/typeorm-system-language-settings.repository';

@Controller('workspaces')
export class WorkspaceImportController {
  constructor(
    @Inject() private readonly workspaceRepository: TypeOrmWorkspaceRepository,
    @Inject() private readonly memberRepository: TypeOrmWorkspaceMemberRepository,
    @Inject() private readonly userRepository: TypeOrmUserRepository,
    @Inject() private readonly languageSettingsRepository: TypeOrmSystemLanguageSettingsRepository,
    @Inject() private readonly idGenerator: UlidGenerator,
    @Inject() private readonly passwordHasher: BcryptPasswordHasher,
    @Inject() private readonly tokenService: JwtTokenService,
    @Inject(EMAIL_SERVICE) private readonly emailService: EmailService,
    @Inject() private readonly auditLogRepository: TypeOrmAuditLogRepository,
    @Inject() private readonly frontendResolver: WorkspaceFrontendResolver,
    @Inject() private readonly eventPublisher: NestEventPublisher,
  ) {}

  @Get(':slug/members/import/template')
  async downloadTemplate(
    @Param('slug') slug: string,
    @Res() res: Response,
    @CurrentUser() user: AuthUser,
  ) {
    const workspace = await this.resolveWorkspace(slug);
    const ensurePermission = new EnsureWorkspacePermission(this.memberRepository);
    await ensurePermission.execute({
      workspaceId: workspace.getId(),
      userId: user.userId,
      permission: PERMISSIONS.WORKSPACE_MEMBERS_MANAGE,
      isSystemAdmin: user.isSystemAdmin,
    });

    const csv = 'email,firstName,lastName,role\njohn@example.com,John,Doe,agent\njane@example.com,Jane,Smith,user\n';

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="import-members-template.csv"');
    res.send(csv);
  }

  @Throttle({ default: { ttl: 60000, limit: 10 } })
  @Post(':slug/members/import/preview')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 1024 * 1024 } }))
  async preview(
    @Param('slug') slug: string,
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() user: AuthUser,
  ) {
    const workspace = await this.resolveWorkspace(slug);
    const workspaceId = workspace.getId();

    if (!file) {
      return { valid: [], errors: [{ row: 0, email: '', firstName: '', lastName: '', role: '', error: 'No file uploaded' }], summary: { toCreate: 0, errors: 1, alreadyMembers: 0 } };
    }

    const csv = file.buffer.toString('utf-8');
    const parseService = new ParseImportCsv(this.userRepository, this.memberRepository);
    const ensurePermission = new EnsureWorkspacePermission(this.memberRepository);
    const command = new ImportMembersPreviewCommand(parseService, ensurePermission);

    return command.execute({
      workspaceId,
      csv,
      requestingUserId: user.userId,
      isSystemAdmin: user.isSystemAdmin,
    });
  }

  @Throttle({ default: { ttl: 60000, limit: 5 } })
  @Post(':slug/members/import/confirm')
  async confirm(
    @Param('slug') slug: string,
    @Body() body: { rows: Array<{ email: string; firstName: string; lastName: string; role: string }>; skipVerification?: boolean },
    @CurrentUser() user: AuthUser,
  ) {
    const workspace = await this.resolveWorkspace(slug);
    const frontendUrl = await this.frontendResolver.resolve(workspace.getId());

    const confirmService = new ConfirmImportMembers(
      this.idGenerator,
      this.userRepository,
      this.memberRepository,
      this.passwordHasher,
      this.languageSettingsRepository,
    );
    const ensurePermission = new EnsureWorkspacePermission(this.memberRepository);
    const command = new ImportMembersConfirmCommand(confirmService, ensurePermission, this.eventPublisher);

    const result = await command.execute({
      workspaceId: workspace.getId(),
      language: workspaceLanguage(workspace),
      rows: body.rows as any,
      skipVerification: body.skipVerification ?? false,
      requestingUserId: user.userId,
      isSystemAdmin: user.isSystemAdmin,
    });

    await sendImportWelcomeEmails(
      { tokenService: this.tokenService, emailService: this.emailService, recordEmailSend: new RecordEmailSend(this.idGenerator, this.auditLogRepository) },
      result.createdUsers,
      { name: workspace.name, frontendUrl, id: workspace.getId() },
    );

    const auditLog = new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository);
    await auditLog.execute({
      action: AuditAction.WORKSPACE_MEMBERS_IMPORTED,
      entityType: 'workspace',
      entityId: workspace.getId(),
      userId: user.userId,
      workspaceId: workspace.getId(),
      // Who was brought in and with which role, not just how many; skipping verification is a choice worth keeping
      metadata: {
        count: result.created + result.added,
        created: result.created,
        added: result.added,
        skipped: result.skipped,
        skipVerification: body.skipVerification ?? false,
        rows: body.rows.slice(0, 500).map((r) => ({ email: r.email, role: r.role })),
      },
      category: AuditCategory.WORKSPACE,
      level: body.rows.some((r) => r.role === 'admin') ? AuditLevel.WARNING : AuditLevel.INFO,
      source: 'ui',
    });

    return { created: result.created, added: result.added, skipped: result.skipped };
  }

  private async resolveWorkspace(slug: string) {
    const workspace = await this.workspaceRepository.findBySlug(slug);
    if (!workspace) throw new EntityNotFoundError('Workspace not found');
    return workspace;
  }
}
