import { SetMemberEmails } from "../../../domain/services/workspace-member-set-emails";
import { LookupWorkspaceStaffQuery } from "../../../application/queries/lookup-workspace-staff.query";
import { ContactLookupRequestDto, PeopleLookupRequestDto } from "../dto/people-lookup.request";
import { LookupWorkspacePeopleQuery } from "../../../application/queries/lookup-workspace-people.query";
import { ContactDirectoryRequestDto, StaffDirectoryRequestDto } from "../dto/people-directory.request";
import { LookupMemberCandidatesQuery } from "../../../application/queries/lookup-member-candidates.query";
import { LookupUsersQuery } from "../../../../user/application/queries/lookup-users.query";
import { UserLookupRequestDto } from "../../../../user/infrastructure/nest/dto/user-directory.request";
import { ListWorkspaceStaffQuery } from "../../../application/queries/list-workspace-staff.query";
import { ListWorkspaceContactsQuery } from "../../../application/queries/list-workspace-contacts.query";
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Logger,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
} from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import { FileInterceptor } from "@nestjs/platform-express";
import { Request, Response } from "express";
import { diskStorage } from "multer";
import { randomBytes } from "node:crypto";
import { createReadStream } from "node:fs";
import { unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DataSource } from "typeorm";
import { JwtTokenService } from "../../../../shared/infrastructure/jwt-token-service";
import { WorkspaceFrontendResolver } from "../../../../shared/infrastructure/workspace-frontend-resolver";
import { EmailService } from "../../../../email/domain/email.service";
import { EMAIL_SERVICE } from "../../../../email/email.constants";
import { sendImportWelcomeEmails } from "../import-welcome-emails";
import { CurrentUser } from "../../../../shared/nest/decorators/current-user.decorator";
import { AuthUser } from "../../../../shared/nest/strategies/jwt.strategy";
import { UlidGenerator } from "../../../../shared/infrastructure/ulid-generator";
import { EnvSecretCipher } from "../../../../shared/infrastructure/aes-secret-cipher";
import { AccessDeniedError, DomainValidationError, EntityNotFoundError } from "../../../../shared/domain/errors";
import { slugify } from "../../../../shared/domain/slugify";
import { CreateWorkspace } from "../../../domain/services/workspace-create";
import { AddWorkspaceMember } from "../../../domain/services/workspace-add-member";
import { RemoveWorkspaceMember } from "../../../domain/services/workspace-remove-member";
import { EnsureWorkspacePermission } from "../../../domain/services/workspace-ensure-permission";
import { CreateWorkspaceCommand } from "../../../application/commands/create-workspace.command";
import { AddMemberCommand } from "../../../application/commands/add-member.command";
import { RemoveMemberCommand } from "../../../application/commands/remove-member.command";
import { ChangeWorkspaceMemberRole } from "../../../domain/services/workspace-change-member-role";
import { ChangeMemberRoleCommand } from "../../../application/commands/change-member-role.command";
import { UpdateWorkspace } from "../../../domain/services/workspace-update";
import { UpdateWorkspaceCommand } from "../../../application/commands/update-workspace.command";
import { WorkspaceFeature } from "../../../domain/workspace-features";
import { AllowedWithoutFeature, RequiresFeature } from "../decorators/requires-feature.decorator";
import { WorkspaceFeatureAccess } from "../services/workspace-feature-access";
import { UpdateWorkspacePalette } from "../../../domain/services/workspace-update-palette";
import { SetCustomDomain } from "../../../domain/services/workspace-set-custom-domain";
import { VerifyCustomDomain, keepsVerificationRecord, parseCustomDomainTarget, pointsToInstallation } from "../../../domain/services/workspace-verify-custom-domain";
import { ConfirmCustomDomain } from "../../../domain/services/workspace-confirm-custom-domain";
import { ConfirmCustomDomainCommand } from "../../../application/commands/confirm-custom-domain.command";
import { SetBranding } from "../../../domain/services/workspace-set-branding";
import { SetBrandingCommand } from "../../../application/commands/set-branding.command";
import { StorageService } from "../../../../shared/domain/storage-service";
import { STORAGE_SERVICE } from "../../../../shared/shared.module";

const MIME_TO_EXT: Record<string, string> = {
  "image/png": ".png",
  "image/svg+xml": ".svg",
  "image/jpeg": ".jpg",
  "image/webp": ".webp",
};
import { UpdateWorkspacePaletteCommand } from "../../../application/commands/update-workspace-palette.command";
import { UpdateWorkspaceSlaPolicy } from "../../../domain/services/workspace-update-sla-policy";
import { UpdateSlaPolicyCommand } from "../../../application/commands/update-sla-policy.command";
import { PERMISSIONS } from "../../../domain/permissions";
import { DeleteWorkspace } from "../../../domain/services/workspace-delete";
import { DeleteWorkspaceCommand } from "../../../application/commands/delete-workspace.command";
import { RestoreWorkspace } from "../../../domain/services/workspace-restore";
import { RestoreWorkspaceCommand } from "../../../application/commands/restore-workspace.command";
import { PurgeWorkspace } from "../../../domain/services/workspace-purge";
import { PurgeWorkspaceCommand } from "../../../application/commands/purge-workspace.command";
import { EnsureWorkspaceOwner } from "../../../domain/services/workspace-ensure-owner";
import { UpdateTicketReferenceFormat } from "../../../domain/services/workspace-ticket-reference-update";
import { formatTicketReference, ticketReferenceFormatOf } from "../../../../ticket/domain/ticket-reference";
import { SqlWorkspaceFileKeys } from "../../typeorm/workspace-file-keys.sql";
import { SqlTicketReferenceRewriter } from "../../typeorm/ticket-reference-rewriter.sql";
import { ConvertTicketReferences } from "../../../domain/services/workspace-ticket-reference-convert";
import { UpdateAndConvertTicketReferences } from "../../../domain/services/workspace-ticket-reference-update-and-convert";
import { CountTicketsToConvert } from "../../../domain/services/workspace-ticket-reference-count-to-convert";
import { CountOrganizationsWithoutReference } from "../../../domain/services/workspace-ticket-reference-organizations-without-reference";
import { SqlOrganizationReferenceCoverage } from "../../typeorm/organization-reference-coverage.sql";
import { Workspace } from "../../../domain/entities/workspace";
import { NestEventPublisher } from "../../../../shared/infrastructure/nest-event-publisher";
import { GetWorkspaceQuery } from "../../../application/queries/get-workspace.query";
import { ListWorkspacesQuery } from "../../../application/queries/list-workspaces.query";
import { GetMyPermissionsQuery } from "../../../application/queries/get-my-permissions.query";
import { TypeOrmUserRepository } from "../../../../user/infrastructure/typeorm/repositories/typeorm-user.repository";
import { TypeOrmWorkspaceRepository } from "../../typeorm/repositories/typeorm-workspace.repository";
import { TypeOrmWorkspaceMemberRepository } from "../../typeorm/repositories/typeorm-workspace-member.repository";
import { TypeOrmAccountRepository } from "../../../../account/infrastructure/typeorm/repositories/typeorm-account.repository";
import { TypeOrmAuditLogRepository } from "../../../../audit-log/infrastructure/typeorm/repositories/typeorm-audit-log.repository";
import { TypeOrmMailboxRepository } from "../../../../mailbox/infrastructure/typeorm/repositories/typeorm-mailbox.repository";
import { CreateAuditLogEntry } from "../../../../audit-log/domain/services/audit-log-create";
import { AuditAction } from "../../../../audit-log/domain/enums/audit-action.enum";
import { AuditCategory } from "../../../../audit-log/domain/enums/audit-category.enum";
import { AuditLevel } from "../../../../audit-log/domain/enums/audit-level.enum";
import { CreateWorkspaceRequest } from "../dto/create-workspace.request";
import { RestoreWorkspaceRequest } from "../dto/restore-workspace.request";
import { WorkspaceOpeningGateResolver } from "../services/workspace-opening-gate.resolver";
import { AddMemberRequest } from "../dto/add-member.request";
import { ConfigService } from "@nestjs/config";
import { ExportWorkspace } from "../../../domain/services/workspace-export";
import {
  buildImportPreview,
  ImportArchiveFiles,
  ImportPreview,
  ImportWorkspace,
  withCustomDomainConflict,
} from "../../../domain/services/workspace-import";
import { CURRENT_VERSION } from "../../../domain/services/workspace-export-transforms";
import {
  ExportSummary,
  exportSummaryOf,
  importFailureReason,
  importSourceOf,
  WorkspaceTransferAudit,
} from "../../../application/workspace-transfer-audit";
import { WorkspaceExportData } from "../../../domain/workspace-export";
import {
  createExportToken,
  validateExportToken,
} from "../../../domain/services/workspace-export-token";
import { Public } from "../../../../shared/nest/decorators/public.decorator";
import { ExportWorkspaceRequest } from "../dto/export-workspace.request";
import {
  downloadExportLink,
  exportLinkTimeoutFromEnv,
  forgetExportDownload,
  recallExportDownload,
  rememberExportDownload,
} from "../../export-link-download";
import {
  assertExportPassword,
  deriveExportKey,
  ExportKeyContext,
} from "../../export-file-codec";
import {
  createDecodeDirectory,
  decodeExportStream,
  DecodedExport,
  importLimitsFromEnv,
  removeDirectory,
  writeExportArchive,
} from "../../export-archive";
import { TypeOrmWorkspaceEmailSenderRepository } from "../../typeorm/repositories/typeorm-workspace-email-sender.repository";
import { SmtpConfig } from "../../../domain/entities/workspace-email-sender";
import { SaveWorkspaceEmailSender, senderSnapshot } from "../../../domain/services/workspace-email-sender-save";
import { ensureCanBeWorkspaceSender } from "../../../domain/workspace-email-sender-mailbox";
import { createSmtpTransport } from "../../../../email/domain/workspace-email-send";
import { TypeOrmTicketCategoryRepository } from "../../../../project/infrastructure/typeorm/repositories/typeorm-ticket-category.repository";
import { TypeOrmWorkspaceTicketStatusRepository } from "../../../../ticket-status/infrastructure/typeorm/repositories/typeorm-workspace-ticket-status.repository";
import { SeedDefaultTicketStatuses } from "../../../../ticket-status/domain/services/ticket-status-seed";
import { SeedDefaultCategories } from "../../../../project/domain/services/ticket-category-seed";
import { EnsureCanCreateWorkspace } from "../../../domain/services/workspace-ensure-can-create";
import { TypeOrmWorkspaceCreationSettingsRepository } from "../../typeorm/repositories/typeorm-workspace-creation-settings.repository";
import { workspaceCreationPolicy } from "../workspace-creation-policy";
import { imageUploadOptions, LOGO_IMAGE_MIMES } from "../../../../shared/infrastructure/nest/image-upload-options";
import { TypeOrmOrganizationRepository } from "../../../../organization/infrastructure/typeorm/repositories/typeorm-organization.repository";
import { OrganizationModel } from "../../../../organization/infrastructure/typeorm/models/organization.model";
import { TypeOrmWorkspaceTicketReferenceRepository } from "../../typeorm/repositories/typeorm-workspace-ticket-reference.repository";
import { connectionErrorDetail } from "../../../../shared/infrastructure/connection-error-detail";
import { connectionErrorKind } from "../../../../shared/infrastructure/connection-error-kind";
import { PASSWORD_REQUIRED, passwordForConnectionTest } from "../../../../shared/domain/stored-password";
import { ensureMailPort } from "../../../../shared/domain/mail-address";
import { RecordEmailSend } from "../../../../audit-log/domain/services/audit-log-record-email-send";
import { UpdateWorkspaceDefaultLanguage } from "../../../domain/services/workspace-update-default-language";
import { ApplyWorkspaceDefaultLanguage } from "../../../domain/services/workspace-default-language-apply";
import { ResolveMailServer } from "../../../../email/domain/services/mail-server-resolve";
import { NodeMailDnsLookup } from "../../../../email/infrastructure/dns/node-mail-dns-lookup";
import { ResolveMailServerRequest } from "../../../../email/infrastructure/nest/dto/resolve-mail-server.request";
import { UpdateWorkspaceDefaultLanguageRequest } from "../dto/update-workspace-default-language.request";
import { UpdateWorkspaceTicketOpenModeRequest } from "../dto/update-workspace-ticket-open-mode.request";
import { SetWorkspaceTicketOpenMode } from "../../../domain/services/workspace-set-ticket-open-mode";
import { SetWorkspaceReopenWindow } from "../../../domain/services/workspace-set-reopen-window";
import { UpdateMemberPreferences } from "../../../domain/services/workspace-member-update-preferences";
import { GetMemberDetailQuery } from "../../../application/queries/get-member-detail.query";
import { UpdateMemberPreferencesRequest } from "../dto/update-member-preferences.request";
import { SetMemberSuspended } from "../../../domain/services/workspace-member-set-suspended";
import { FindOrCreateOwnerAccount } from "../../../../account/domain/services/account-find-or-create-for-owner";
import {
  WORKSPACE_MEMBER_SUSPENSION_CHANGED_EVENT, WORKSPACE_MEMBERS_ADDED_SILENTLY_EVENT,
  WorkspaceMemberSuspensionChangedEvent, WorkspaceMembersJoinedEvent,
} from "../../../domain/workspace-member-events";
import { ChangeMemberLoginEmail } from "../../../domain/services/workspace-member-change-email";
import { EnsureWorkspaceManagesMember } from "../../../domain/services/workspace-member-ensure-managed";
import { SetMemberCustomerNotices } from "../../../domain/services/workspace-member-set-customer-notices";
import { UpdateMemberNotes } from "../../../domain/services/workspace-member-update-notes";
import { UpdateMemberCustomerEmailsRequest } from "../dto/update-member-customer-emails.request";
import { UpdateMemberNotesRequest } from "../dto/update-member-notes.request";
import { RevokeUserSessions } from "../../../../user/domain/services/user-sessions-revoke";
import { RequestPasswordReset } from "../../../../user/domain/services/user-request-password-reset";
import { RequestPasswordResetCommand } from "../../../../user/application/commands/request-password-reset.command";
import { LoginEmailChangedTemplate } from "../../../../email/templates/login-email-changed.template";
import { autoGeneratedHeaders } from "../../../../email/domain/auto-submitted";
import { TypeOrmUserSessionRepository } from "../../../../user/infrastructure/typeorm/repositories/typeorm-user-session.repository";
import { UpdateWorkspaceReopenWindowRequest } from "../dto/update-workspace-reopen-window.request";
import { UpdateWorkspacePortalAccessRequest } from "../dto/update-workspace-portal-access.request";
import { UpdateWorkspacePortalAccess } from "../../../domain/services/workspace-update-portal-access";

import { isReservedWorkspaceSlug } from "../../../domain/workspace-slug";
const IMPORT_LIMITS = importLimitsFromEnv();

/** The organization reference the ticket reference sample shows when the format includes one. */
const SAMPLE_ORGANIZATION_REFERENCE = "ABC";

/**
 * Import uploads stream to a temp file (never whole into memory), capped at WORKSPACE_IMPORT_MAX_MB
 * while they arrive (413 past it). The handler always deletes the file.
 */
const IMPORT_UPLOAD_OPTIONS = {
  storage: diskStorage({
    destination: tmpdir(),
    filename: (_req, _file, callback) => callback(null, `ohd-upload-${randomBytes(12).toString("hex")}`),
  }),
  limits: { fileSize: IMPORT_LIMITS.maxTotalBytes, files: 1 },
};

/** A decoded import: the export JSON, plus the archive files written to a temp directory. */
interface ImportSource {
  data: WorkspaceExportData;
  source: "file" | "url" | "direct";
  decoded: DecodedExport | null;
}

@Controller("workspaces")
export class WorkspaceController {
  private readonly logger = new Logger(WorkspaceController.name);

  constructor(
    @Inject() private readonly workspaceRepository: TypeOrmWorkspaceRepository,
    @Inject()
    private readonly memberRepository: TypeOrmWorkspaceMemberRepository,
    @Inject() private readonly userRepository: TypeOrmUserRepository,
    @Inject() private readonly idGenerator: UlidGenerator,
    @Inject() private readonly accountRepository: TypeOrmAccountRepository,
    @Inject() private readonly auditLogRepository: TypeOrmAuditLogRepository,
    @Inject() private readonly mailboxRepository: TypeOrmMailboxRepository,
    @Inject() private readonly config: ConfigService,
    @Inject()
    private readonly emailSenderRepository: TypeOrmWorkspaceEmailSenderRepository,
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
    @Inject() private readonly sessionRepository: TypeOrmUserSessionRepository,
    private readonly dataSource: DataSource,
    @Inject() private readonly secrets: EnvSecretCipher,
    @Inject() private readonly ticketCategoryRepository: TypeOrmTicketCategoryRepository,
    @Inject() private readonly ticketStatusRepository: TypeOrmWorkspaceTicketStatusRepository,
    @Inject() private readonly creationSettingsRepository: TypeOrmWorkspaceCreationSettingsRepository,
    @Inject() private readonly tokenService: JwtTokenService,
    @Inject(EMAIL_SERVICE) private readonly emailService: EmailService,
    @Inject() private readonly frontendResolver: WorkspaceFrontendResolver,
    @Inject() private readonly eventPublisher: NestEventPublisher,
    @Inject() private readonly ticketReferenceRepository: TypeOrmWorkspaceTicketReferenceRepository,
    @Inject() private readonly mailDns: NodeMailDnsLookup,
    @Inject() private readonly openingGate: WorkspaceOpeningGateResolver,
    private readonly features: WorkspaceFeatureAccess,
  ) {}

  @Post()
  async create(
    @Body() body: CreateWorkspaceRequest,
    @CurrentUser() user: AuthUser,
  ) {
    const account = await this.accountRepository.findByOwnerId(user.userId);
    const createService = new CreateWorkspace(
      this.idGenerator,
      this.workspaceRepository,
    );
    const addMemberService = new AddWorkspaceMember(
      this.idGenerator,
      this.memberRepository,
    );
    const auditLog = new CreateAuditLogEntry(
      this.idGenerator,
      this.auditLogRepository,
    );
    const seedCategories = new SeedDefaultCategories(
      this.idGenerator,
      this.ticketCategoryRepository,
    );
    const ensureCanCreate = new EnsureCanCreateWorkspace(
      workspaceCreationPolicy(this.creationSettingsRepository, this.config),
    );
    const command = new CreateWorkspaceCommand(
      createService,
      ensureCanCreate,
      addMemberService,
      auditLog,
      seedCategories,
      new SeedDefaultTicketStatuses(this.idGenerator, this.ticketStatusRepository),
      new FindOrCreateOwnerAccount(this.idGenerator, this.accountRepository),
      this.eventPublisher,
      this.openingGate.gate,
    );
    const creator = await this.userRepository.findById(user.userId);
    return command.execute({
      name: body.name,
      description: body.description,
      defaultLanguage: body.defaultLanguage ?? creator?.language ?? null,
      defaultLanguageChosen: body.defaultLanguage !== undefined,
      creatorUserId: user.userId,
      creatorIsSystemAdmin: user.isSystemAdmin,
      accountId: account?.getId(),
      creatorFirstName: creator?.firstName ?? '',
      confirmation: body.confirmation,
    });
  }

  @Get('check-slug')
  async checkSlug(@Query('name') name: string) {
    if (!name?.trim()) return { slug: '', available: false, suggestions: [] };

    const base = slugify(name.trim());
    if (!base) return { slug: '', available: false, suggestions: [] };

    // A reserved word is never available: the app's own routes use it
    const available = !isReservedWorkspaceSlug(base) && !(await this.workspaceRepository.existsBySlug(base));
    let suggestions: string[] = [];

    if (!available) {
      const candidates = [
        `${base}-team`, `${base}-hq`, `${base}-hub`,
        `${base}-1`, `${base}-2`, `${base}-3`,
      ];
      for (const candidate of candidates) {
        if (!(await this.workspaceRepository.existsBySlug(candidate))) {
          suggestions.push(candidate);
          if (suggestions.length >= 3) break;
        }
      }
    }

    return { slug: base, available, suggestions };
  }

  /**
   * The current address of a workspace reached by one it had before, for the app to move to it.
   * Only for its members and the system administrators: to anybody else it does not exist.
   */
  @Get('resolve-slug')
  async resolveSlug(@Query('slug') slug: string, @CurrentUser() user: AuthUser) {
    const workspace = slug ? await this.workspaceRepository.findBySlugOrAlias(String(slug)) : null;
    if (!workspace) throw new EntityNotFoundError('Workspace not found');
    if (!user.isSystemAdmin && !(await this.memberRepository.findByWorkspaceAndUser(workspace.getId(), user.userId))) {
      throw new EntityNotFoundError('Workspace not found');
    }
    return { slug: workspace.slug };
  }

  /** The workspaces the caller is a member of. Every workspace, for system administrators, is GET /admin/workspaces. */
  @Get()
  list(@CurrentUser() user: AuthUser) {
    return new ListWorkspacesQuery(this.memberRepository, this.workspaceRepository, this.features).execute({ userId: user.userId });
  }

  // ── Deleted workspaces (recoverable until purged) ──
  // Declared before ":slug" so that "deleted" is never taken for a workspace slug.

  /** The caller's own deleted workspaces; with scope=all, every one (system admins only). */
  @Get("deleted")
  async listDeleted(@Query("scope") scope: string | undefined, @CurrentUser() user: AuthUser) {
    let workspaces: Workspace[];
    if (scope === "all") {
      if (!user.isSystemAdmin) throw new AccessDeniedError("System admin required");
      workspaces = await this.workspaceRepository.findDeleted();
    } else {
      const account = await this.accountRepository.findByOwnerId(user.userId);
      workspaces = account ? await this.workspaceRepository.findDeleted(account.getId()) : [];
    }

    const userIds = [...new Set(workspaces.map((w) => w.deletedById).filter(Boolean))] as string[];
    const users = userIds.length > 0 ? await this.userRepository.findByIds(userIds) : [];
    const names = new Map(users.map((u) => [u.getId(), `${u.firstName} ${u.lastName}`.trim() || u.email]));
    return workspaces.map((w) => ({
      id: w.getId(),
      name: w.name,
      slug: w.slug,
      deletedAt: w.deletedAt,
      purgeAt: w.purgeAt,
      deletedBy: w.deletedById ? names.get(w.deletedById) ?? null : null,
    }));
  }

  @Post("deleted/:id/restore")
  async restoreDeleted(@Param("id") id: string, @Body() body: RestoreWorkspaceRequest, @CurrentUser() user: AuthUser) {
    const command = new RestoreWorkspaceCommand(
      new RestoreWorkspace(this.workspaceRepository, new EnsureWorkspaceOwner(this.accountRepository), this.accountRepository, this.userRepository, this.openingGate.gate),
      new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository),
      this.eventPublisher,
    );
    return command.execute({ workspaceId: id, userId: user.userId, isSystemAdmin: user.isSystemAdmin, confirmation: body?.confirmation });
  }

  /** Erases a deleted workspace now instead of on its purge date (system admins only). */
  @Delete("deleted/:id")
  async purgeDeleted(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    if (!user.isSystemAdmin) throw new AccessDeniedError("Only system administrators can erase a workspace before its purge date");
    const stats = await this.workspaceStats(id);
    const command = new PurgeWorkspaceCommand(
      new PurgeWorkspace(this.workspaceRepository, new SqlWorkspaceFileKeys(this.dataSource), this.storage),
      new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository),
    );
    return command.execute({ workspaceId: id, userId: user.userId, isSystemAdmin: true, stats });
  }

  /** A copy of a deleted workspace before it is purged (system admins only). */
  @Post("deleted/:id/export")
  @HttpCode(200)
  async exportDeleted(
    @Param("id") id: string,
    @Body() body: ExportWorkspaceRequest,
    @CurrentUser() user: AuthUser,
    @Res() res: Response,
  ) {
    if (!user.isSystemAdmin) throw new AccessDeniedError("System admin required");
    const workspace = await this.workspaceRepository.findDeletedById(id);
    if (!workspace) throw new EntityNotFoundError("Deleted workspace not found");
    assertExportPassword(body.password);
    const { summary, completed } = await this.streamExportFile(res, workspace.slug, id, await deriveExportKey(body.password), body.includeCredentials === true);
    await this.transferAudit().exported({ workspaceId: id, userId: user.userId, summary, completed });
  }

  @Get(":slug")
  async get(@Param("slug") slug: string, @CurrentUser() user: AuthUser) {
    const query = new GetWorkspaceQuery(
      this.workspaceRepository,
      new EnsureWorkspacePermission(this.memberRepository),
      this.mailboxRepository,
      this.accountRepository,
      this.ticketReferenceRepository,
      this.memberRepository,
      this.emailSenderRepository,
      this.features,
    );
    const result = await query.execute({
      slug,
      userId: user.userId,
      isSystemAdmin: user.isSystemAdmin,
    });
    return {
      ...result,
      logo: result.logo
        ? await this.storage.getPresignedUrl(result.logo)
        : null,
      icon: result.icon
        ? await this.storage.getPresignedUrl(result.icon)
        : null,
      cnameTarget: this.customDomainTarget(),
    };
  }

  /** Its name, description and address (slug): for its admins and the system administrators. */
  @Patch(":slug")
  async update(
    @Param("slug") slug: string,
    @Body() body: { name?: string; description?: string; slug?: string },
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    const current = await this.workspaceRepository.findByIdIncludingSuspended(workspaceId);
    const service = new UpdateWorkspace(this.workspaceRepository, new EnsureWorkspacePermission(this.memberRepository));
    const auditLog = new CreateAuditLogEntry(
      this.idGenerator,
      this.auditLogRepository,
    );
    const command = new UpdateWorkspaceCommand(service, auditLog);
    return command.execute({
      workspaceId,
      name: typeof body.name === "string" ? body.name : undefined,
      description: typeof body.description === "string" ? body.description : undefined,
      slug: typeof body.slug === "string" ? body.slug : undefined,
      isSystemAdmin: user.isSystemAdmin,
      userId: user.userId,
      previous: current ? { name: current.name, description: current.description, slug: current.slug } : undefined,
    });
  }

  /**
   * Deletes the workspace, recoverably: it is off until it is restored or, after the recovery
   * period, purged. Its owner or a system admin, typing its name to confirm.
   */
  @Delete(":slug")
  async remove(
    @Param("slug") slug: string,
    @Body() body: { confirmName?: string },
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    const service = new DeleteWorkspace(this.workspaceRepository, new EnsureWorkspaceOwner(this.accountRepository));
    const auditLog = new CreateAuditLogEntry(
      this.idGenerator,
      this.auditLogRepository,
    );
    const command = new DeleteWorkspaceCommand(service, auditLog, this.eventPublisher);
    return command.execute({
      workspaceId,
      isSystemAdmin: user.isSystemAdmin,
      userId: user.userId,
      confirmName: body?.confirmName ?? "",
      stats: await this.workspaceStats(workspaceId),
    });
  }

  /** The logo and icon are shown to customers on the portal and in emails. */
  private async auditBrandingImage(action: AuditAction, workspaceId: string, user: AuthUser, metadata: Record<string, unknown>): Promise<void> {
    await new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository).execute({
      action,
      entityType: "workspace",
      entityId: workspaceId,
      userId: user.userId,
      workspaceId,
      metadata,
      category: AuditCategory.WORKSPACE,
      level: AuditLevel.INFO,
      source: "ui",
    });
  }

  private async workspaceStats(workspaceId: string): Promise<{ memberCount: number; ticketCount: number }> {
    const [row] = await this.dataSource.query(
      `SELECT (SELECT COUNT(*) FROM workspace_members WHERE "workspaceId" = $1)::int AS "memberCount",
              (SELECT COUNT(*) FROM tickets WHERE "workspaceId" = $1 AND "deletedAt" IS NULL)::int AS "ticketCount"`,
      [workspaceId],
    );
    return { memberCount: row?.memberCount ?? 0, ticketCount: row?.ticketCount ?? 0 };
  }

  @Post(":slug/members")
  async addMember(
    @Param("slug") slug: string,
    @Body() body: AddMemberRequest,
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    const ensurePermission = new EnsureWorkspacePermission(
      this.memberRepository,
    );
    const service = new AddWorkspaceMember(
      this.idGenerator,
      this.memberRepository,
    );
    const auditLog = new CreateAuditLogEntry(
      this.idGenerator,
      this.auditLogRepository,
    );
    const targetUser = await this.userRepository.findById(body.userId);
    const command = new AddMemberCommand(service, ensurePermission, auditLog, this.eventPublisher);
    return command.execute({
      workspaceId,
      userId: body.userId,
      role: body.role,
      requestingUserId: user.userId,
      isSystemAdmin: user.isSystemAdmin,
      targetLabel: targetUser
        ? `${targetUser.firstName} ${targetUser.lastName} (${targetUser.email})`
        : body.userId,
    });
  }

  @Get(":slug/permissions")
  async myPermissions(
    @Param("slug") slug: string,
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    const query = new GetMyPermissionsQuery(this.memberRepository, this.features);
    return query.execute({
      workspaceId,
      userId: user.userId,
      isSystemAdmin: user.isSystemAdmin,
    });
  }

  /** The Members page: the staff, searched, filtered, sorted and paged. */
  @Get(":slug/members")
  async listStaff(
    @Param("slug") slug: string,
    @Query() query: StaffDirectoryRequestDto,
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    return new ListWorkspaceStaffQuery(this.memberRepository, new EnsureWorkspacePermission(this.memberRepository), this.storage).execute({
      workspaceId,
      userId: user.userId,
      isSystemAdmin: user.isSystemAdmin,
      request: { search: query.q, role: query.role, status: query.status, sortBy: query.sort, sortOrder: query.order, page: query.page, limit: query.limit },
    });
  }

  /**
   * Anyone in the workspace for contact pickers, contacts first and the staff with their role; or,
   * with `email`, who has exactly that email ("on behalf of"). Declared before any ":slug/contacts/:id".
   */
  @Get(":slug/contacts/lookup")
  async lookupPeople(
    @Param("slug") slug: string,
    @Query() query: ContactLookupRequestDto,
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    return new LookupWorkspacePeopleQuery(this.memberRepository, new EnsureWorkspacePermission(this.memberRepository), this.storage).execute({
      workspaceId,
      userId: user.userId,
      isSystemAdmin: user.isSystemAdmin,
      search: query.q,
      email: query.email,
      limit: query.limit,
    });
  }

  /** The Contacts page: the User role, searched, filtered, sorted and paged. */
  @Get(":slug/contacts")
  async listContacts(
    @Param("slug") slug: string,
    @Query() query: ContactDirectoryRequestDto,
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    return new ListWorkspaceContactsQuery(this.memberRepository, new EnsureWorkspacePermission(this.memberRepository), this.storage).execute({
      workspaceId,
      userId: user.userId,
      isSystemAdmin: user.isSystemAdmin,
      request: {
        search: query.q, organizationId: query.organizationId, origin: query.origin, emails: query.emails,
        sortBy: query.sort, sortOrder: query.order, page: query.page, limit: query.limit,
      },
    });
  }

  /**
   * Staff matching what was typed, for pickers; with nothing typed, the first ones by name. Declared
   * before ":slug/members/:userId" so that "lookup" is never taken for a user id.
   */
  @Get(":slug/members/lookup")
  async lookupStaff(
    @Param("slug") slug: string,
    @Query() query: PeopleLookupRequestDto,
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    return new LookupWorkspaceStaffQuery(this.memberRepository, new EnsureWorkspacePermission(this.memberRepository), this.storage).execute({
      workspaceId,
      userId: user.userId,
      isSystemAdmin: user.isSystemAdmin,
      search: query.q ?? "",
      limit: query.limit,
      organizationId: query.organizationId,
    });
  }

  /** People who could be added to the workspace (not in it yet), for Add member. Before ":slug/members/:userId". */
  @Get(":slug/members/candidates")
  async lookupMemberCandidates(
    @Param("slug") slug: string,
    @Query() query: UserLookupRequestDto,
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    return new LookupMemberCandidatesQuery(new LookupUsersQuery(this.userRepository, this.storage), this.memberRepository).execute({
      workspaceId,
      search: query.q,
      limit: query.limit,
      requestingUserIsAdmin: user.isSystemAdmin,
    });
  }

  @Patch(":slug/members/:userId/role")
  async changeMemberRole(
    @Param("slug") slug: string,
    @Param("userId") userId: string,
    @Body() body: { role: string },
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    const targetUser = await this.userRepository.findById(userId);
    const service = new ChangeWorkspaceMemberRole(this.memberRepository);
    const auditLog = new CreateAuditLogEntry(
      this.idGenerator,
      this.auditLogRepository,
    );
    const command = new ChangeMemberRoleCommand(service, auditLog, this.eventPublisher);
    const result = await command.execute({
      workspaceId,
      targetUserId: userId,
      newRole: body.role as any,
      requestingUserId: user.userId,
      isSystemAdmin: user.isSystemAdmin,
      targetLabel: targetUser
        ? `${targetUser.firstName} ${targetUser.lastName} (${targetUser.email})`
        : userId,
    });

    if (targetUser?.autoCreated && body.role !== "user") {
      targetUser.autoCreated = false;
      await this.userRepository.update(targetUser);
    }

    return result;
  }

  /** A member as the workspace's admin edits them: what is theirs here, and what may be changed */
  @Get(":slug/members/:userId")
  async getMemberDetail(
    @Param("slug") slug: string,
    @Param("userId") userId: string,
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    await new EnsureWorkspacePermission(this.memberRepository).execute({
      workspaceId,
      userId: user.userId,
      permission: PERMISSIONS.WORKSPACE_MEMBERS_MANAGE,
      isSystemAdmin: user.isSystemAdmin,
    });
    return new GetMemberDetailQuery(this.memberRepository, this.userRepository, this.storage).execute({ workspaceId, userId, viewerIsSystemAdmin: user.isSystemAdmin });
  }

  /** A member's own preferences, when this workspace is the only one they belong to and they hold no authority anywhere */
  @Patch(":slug/members/:userId/preferences")
  async updateMemberPreferences(
    @Param("slug") slug: string,
    @Param("userId") userId: string,
    @Body() body: UpdateMemberPreferencesRequest,
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    await new EnsureWorkspacePermission(this.memberRepository).execute({
      workspaceId,
      userId: user.userId,
      permission: PERMISSIONS.WORKSPACE_MEMBERS_MANAGE,
      isSystemAdmin: user.isSystemAdmin,
    });
    const { before, after } = await new UpdateMemberPreferences(this.memberRepository, this.userRepository).execute({ workspaceId, userId, ...body, actorIsSystemAdmin: user.isSystemAdmin });

    await new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository).execute({
      action: AuditAction.USER_PREFERENCES_CHANGED_BY_ADMIN,
      entityType: "user",
      entityId: userId,
      userId: user.userId,
      workspaceId,
      metadata: { before, after },
      category: AuditCategory.USER,
      level: AuditLevel.INFO,
      source: "ui",
    });

    return after;
  }

  /** Suspends a member in this workspace, or lets them back in: no access and no emails from it meanwhile */
  @Patch(":slug/members/:userId/suspended")
  async setMemberSuspended(
    @Param("slug") slug: string,
    @Param("userId") userId: string,
    @Body() body: { suspended: boolean },
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    await new EnsureWorkspacePermission(this.memberRepository).execute({
      workspaceId,
      userId: user.userId,
      permission: PERMISSIONS.WORKSPACE_MEMBERS_MANAGE,
      isSystemAdmin: user.isSystemAdmin,
    });
    const suspended = body.suspended === true;
    const { changed } = await new SetMemberSuspended(this.memberRepository).execute({
      workspaceId,
      userId,
      suspended,
      actorId: user.userId,
      actorIsSystemAdmin: user.isSystemAdmin,
    });
    if (changed) {
      const event: WorkspaceMemberSuspensionChangedEvent = { workspaceId, userId, suspended, actorId: user.userId };
      this.eventPublisher.emit(WORKSPACE_MEMBER_SUSPENSION_CHANGED_EVENT, event);
      const target = await this.userRepository.findById(userId);
      await new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository).execute({
        action: suspended ? AuditAction.WORKSPACE_MEMBER_SUSPENDED : AuditAction.WORKSPACE_MEMBER_UNSUSPENDED,
        entityType: "user",
        entityId: userId,
        userId: user.userId,
        workspaceId,
        metadata: { target: target?.email ?? userId },
        category: AuditCategory.WORKSPACE,
        level: suspended ? AuditLevel.WARNING : AuditLevel.INFO,
        source: "ui",
      });
    }
    return { suspended };
  }

  /**
   * A member's sign-in email, under the same rule as their preferences. Their old address is told,
   * their sessions end, and the log keeps it as a warning: it is the key to their account.
   */
  @Patch(":slug/members/:userId/email")
  async changeMemberEmail(
    @Param("slug") slug: string,
    @Param("userId") userId: string,
    @Body() body: { email: string },
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    await new EnsureWorkspacePermission(this.memberRepository).execute({
      workspaceId,
      userId: user.userId,
      permission: PERMISSIONS.WORKSPACE_MEMBERS_MANAGE,
      isSystemAdmin: user.isSystemAdmin,
    });
    const result = await new ChangeMemberLoginEmail(this.memberRepository, this.userRepository).execute({
      workspaceId,
      userId,
      email: String(body.email ?? ""),
      actorIsSystemAdmin: user.isSystemAdmin,
    });
    if (!result) {
      const unchanged = await this.userRepository.findById(userId);
      return { email: unchanged?.email ?? "" };
    }
    const { user: target, before } = result;

    await new RevokeUserSessions(this.sessionRepository, this.eventPublisher).execute({ userId });

    const workspace = await this.workspaceRepository.findById(workspaceId);
    const template = new LoginEmailChangedTemplate();
    const data = { firstName: target.firstName, newEmail: target.email, workspaceName: workspace?.name ?? "", lang: target.language };
    try {
      await this.emailService.send({
        to: before,
        subject: template.subject(data),
        html: template.html(data),
        // Sent by the helpdesk on its own: an out-of-office or a robot must not answer it
        ...autoGeneratedHeaders(),
      });
    } catch {
      // The change stands: the log and the new address still carry it
    }

    await new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository).execute({
      action: AuditAction.USER_EMAIL_CHANGED,
      entityType: "user",
      entityId: userId,
      userId: user.userId,
      workspaceId,
      metadata: { before: { email: before }, after: { email: target.email } },
      category: AuditCategory.USER,
      level: AuditLevel.WARNING,
      source: "ui",
    });

    return { email: target.email };
  }

  /** Which kinds of customer email the workspace stops for one of its contacts. */
  @Patch(":slug/members/:userId/customer-emails")
  async updateMemberCustomerEmails(
    @Param("slug") slug: string,
    @Param("userId") userId: string,
    @Body() body: UpdateMemberCustomerEmailsRequest,
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.ensureMembersManager(slug, user);
    const { before, after } = await new SetMemberCustomerNotices(this.memberRepository).execute({ workspaceId, userId, muted: body.muted });
    await this.auditMember(AuditAction.WORKSPACE_MEMBER_CUSTOMER_EMAILS_CHANGED, workspaceId, userId, user, { before, after });
    return { mutedCustomerNotices: after };
  }

  /** The team's notes about a member; only the team reads them. */
  @Patch(":slug/members/:userId/notes")
  async updateMemberNotes(
    @Param("slug") slug: string,
    @Param("userId") userId: string,
    @Body() body: UpdateMemberNotesRequest,
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.ensureMembersManager(slug, user);
    const notes = await new UpdateMemberNotes(this.memberRepository).execute({ workspaceId, userId, notes: body.notes ?? null });
    await this.auditMember(AuditAction.WORKSPACE_MEMBER_NOTES_CHANGED, workspaceId, userId, user, { length: notes?.length ?? 0 });
    return { notes };
  }

  /** Sends the member the link to set a new password, under the rule for what is theirs. */
  @Post(":slug/members/:userId/password-reset")
  async sendMemberPasswordReset(@Param("slug") slug: string, @Param("userId") userId: string, @CurrentUser() user: AuthUser) {
    const workspaceId = await this.ensureMembersManager(slug, user);
    const target = await new EnsureWorkspaceManagesMember(this.memberRepository, this.userRepository).execute({ workspaceId, userId, actorIsSystemAdmin: user.isSystemAdmin });
    const command = new RequestPasswordResetCommand(new RequestPasswordReset(this.userRepository), this.tokenService, this.emailService, new RecordEmailSend(this.idGenerator, this.auditLogRepository));
    const result = await command.execute({ email: target.email, frontendUrl: await this.frontendResolver.resolve(workspaceId) });
    const sent = !!result?.sent;
    await this.auditMember(AuditAction.USER_PASSWORD_RESET_SENT_BY_ADMIN, workspaceId, userId, user, { email: target.email, sent }, AuditCategory.SECURITY, AuditLevel.WARNING);
    return { sent };
  }

  /** Signs the member out everywhere, under the rule for what is theirs. */
  @Post(":slug/members/:userId/sessions/revoke")
  async revokeMemberSessions(@Param("slug") slug: string, @Param("userId") userId: string, @CurrentUser() user: AuthUser) {
    const workspaceId = await this.ensureMembersManager(slug, user);
    await new EnsureWorkspaceManagesMember(this.memberRepository, this.userRepository).execute({ workspaceId, userId, actorIsSystemAdmin: user.isSystemAdmin });
    await new RevokeUserSessions(this.sessionRepository, this.eventPublisher).execute({ userId });
    await this.auditMember(AuditAction.USER_SESSIONS_REVOKED_BY_ADMIN, workspaceId, userId, user, {}, AuditCategory.SECURITY, AuditLevel.WARNING);
    return { success: true };
  }

  private async ensureMembersManager(slug: string, user: AuthUser): Promise<string> {
    const workspaceId = await this.resolveWorkspaceId(slug);
    await new EnsureWorkspacePermission(this.memberRepository).execute({
      workspaceId,
      userId: user.userId,
      permission: PERMISSIONS.WORKSPACE_MEMBERS_MANAGE,
      isSystemAdmin: user.isSystemAdmin,
    });
    return workspaceId;
  }

  private async auditMember(action: AuditAction, workspaceId: string, userId: string, actor: AuthUser, metadata: Record<string, unknown>, category = AuditCategory.USER, level = AuditLevel.INFO) {
    const target = await this.userRepository.findById(userId);
    if (target && metadata.email === undefined) metadata = { email: target.email, ...metadata };
    return new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository).execute({
      action,
      entityType: "user",
      entityId: userId,
      userId: actor.userId,
      workspaceId,
      metadata,
      category,
      level,
      source: "ui",
    });
  }

  @Patch(":slug/members/:userId/name")
  async updateContactName(
    @Param("slug") slug: string,
    @Param("userId") userId: string,
    @Body() body: { firstName: string; lastName: string },
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);

    const ensurePermission = new EnsureWorkspacePermission(
      this.memberRepository,
    );
    await ensurePermission.execute({
      workspaceId,
      userId: user.userId,
      permission: PERMISSIONS.WORKSPACE_MEMBERS_MANAGE,
      isSystemAdmin: user.isSystemAdmin,
    });

    // The name is the person's own, as their email and preferences: a workspace admin renames them
    // only when this workspace is the one place they belong to and they are no admin; an
    // installation admin always. It is a global user: the new name shows in every workspace.
    const targetUser = await new EnsureWorkspaceManagesMember(this.memberRepository, this.userRepository).execute({ workspaceId, userId, actorIsSystemAdmin: user.isSystemAdmin });

    const before = {
      firstName: targetUser.firstName,
      lastName: targetUser.lastName,
    };
    targetUser.firstName = body.firstName.substring(0, 40);
    targetUser.lastName = body.lastName.substring(0, 40);
    await this.userRepository.update(targetUser);

    const auditLog = new CreateAuditLogEntry(
      this.idGenerator,
      this.auditLogRepository,
    );
    await auditLog.execute({
      action: AuditAction.USER_NAME_UPDATED,
      entityType: "user",
      entityId: userId,
      userId: user.userId,
      workspaceId,
      metadata: {
        before,
        after: {
          firstName: targetUser.firstName,
          lastName: targetUser.lastName,
        },
      },
      category: AuditCategory.USER,
      level: AuditLevel.INFO,
      source: "ui",
    });

    return { firstName: targetUser.firstName, lastName: targetUser.lastName };
  }

  @Patch(":slug/members/:userId/organization")
  async updateMemberOrganization(
    @Param("slug") slug: string,
    @Param("userId") userId: string,
    @Body() body: { organizationId: string | null },
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    const ensurePermission = new EnsureWorkspacePermission(
      this.memberRepository,
    );
    await ensurePermission.execute({
      workspaceId,
      userId: user.userId,
      permission: PERMISSIONS.WORKSPACE_MEMBERS_MANAGE,
      isSystemAdmin: user.isSystemAdmin,
    });

    const member = await this.memberRepository.findByWorkspaceAndUser(
      workspaceId,
      userId,
    );
    if (!member) throw new EntityNotFoundError("Member not found");

    // OrganizationModule imports WorkspaceModule, so the repository is built here instead of injected.
    const organizationRepository = new TypeOrmOrganizationRepository(
      this.dataSource.getRepository(OrganizationModel),
    );
    let organizationName: string | null = null;
    if (body.organizationId) {
      const organization = await organizationRepository.findById(
        body.organizationId,
      );
      if (!organization || organization.workspaceId !== workspaceId)
        throw new EntityNotFoundError("Organization not found");
      organizationName = organization.name;
    }

    const previousOrganizationId = member.organizationId;
    member.organizationId = body.organizationId ?? null;
    await this.memberRepository.update(member);

    if (previousOrganizationId !== member.organizationId) {
      const previous = previousOrganizationId
        ? await organizationRepository.findById(previousOrganizationId)
        : null;
      const target = await this.userRepository.findById(userId);
      await new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository).execute({
        action: AuditAction.MEMBER_ORGANIZATION_CHANGED,
        entityType: "workspace-member",
        entityId: member.getId(),
        userId: user.userId,
        workspaceId,
        metadata: {
          target: target?.email ?? userId,
          before: { organizationId: previousOrganizationId },
          after: { organizationId: member.organizationId },
          beforeLabels: { organizationId: previous?.name ?? null },
          afterLabels: { organizationId: organizationName },
        },
        category: AuditCategory.WORKSPACE,
        level: AuditLevel.INFO,
        source: "ui",
      });
    }

    return { organizationId: member.organizationId };
  }

  @Patch(":slug/members/:userId/emails")
  async setMemberEmails(
    @Param("slug") slug: string,
    @Param("userId") userId: string,
    @Body() body: { disabled: boolean },
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    await new EnsureWorkspacePermission(this.memberRepository).execute({
      workspaceId,
      userId: user.userId,
      permission: PERMISSIONS.WORKSPACE_MEMBERS_MANAGE,
      isSystemAdmin: user.isSystemAdmin,
    });
    if (typeof body?.disabled !== "boolean") throw new BadRequestException("disabled must be true or false");

    const admin = await this.userRepository.findById(user.userId);
    const { member, changed } = await new SetMemberEmails(this.memberRepository).execute({
      workspaceId,
      userId,
      disabled: body.disabled,
      by: { userId: user.userId, userName: admin ? `${admin.firstName} ${admin.lastName}`.trim() || admin.email : user.userId },
    });
    if (changed) {
      const target = await this.userRepository.findById(userId);
      await new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository).execute({
        action: AuditAction.MEMBER_EMAILS_CHANGED,
        entityType: "workspace-member",
        entityId: member.getId(),
        userId: user.userId,
        workspaceId,
        metadata: {
          target: target?.email ?? userId,
          before: { emailsDisabled: !member.emailsDisabled },
          after: { emailsDisabled: member.emailsDisabled },
        },
        category: AuditCategory.WORKSPACE,
        level: AuditLevel.INFO,
        source: "ui",
      });
    }
    return { emailsDisabled: member.emailsDisabled, emailsDisabledReason: member.emailsDisabledReason };
  }

  @Delete(":slug/members/:userId")
  async removeMember(
    @Param("slug") slug: string,
    @Param("userId") userId: string,
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    const ensurePermission = new EnsureWorkspacePermission(
      this.memberRepository,
    );
    const service = new RemoveWorkspaceMember(this.memberRepository);
    const auditLog = new CreateAuditLogEntry(
      this.idGenerator,
      this.auditLogRepository,
    );
    const targetUser = await this.userRepository.findById(userId);
    const command = new RemoveMemberCommand(
      service,
      ensurePermission,
      auditLog,
      this.eventPublisher,
    );
    return command.execute({
      workspaceId,
      userId,
      requestingUserId: user.userId,
      isSystemAdmin: user.isSystemAdmin,
      targetLabel: targetUser
        ? `${targetUser.firstName} ${targetUser.lastName} (${targetUser.email})`
        : userId,
    });
  }

  /** The workspace's default language, picked by an admin: see Workspace.defaultLanguageChosen */
  @Patch(":slug/default-language")
  async updateDefaultLanguage(
    @Param("slug") slug: string,
    @Body() body: UpdateWorkspaceDefaultLanguageRequest,
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    const ensurePermission = new EnsureWorkspacePermission(
      this.memberRepository,
    );
    await ensurePermission.execute({
      workspaceId,
      userId: user.userId,
      permission: PERMISSIONS.WORKSPACE_SETTINGS_MANAGE,
      isSystemAdmin: user.isSystemAdmin,
    });
    const { before, after } = await new UpdateWorkspaceDefaultLanguage(this.workspaceRepository).execute({
      workspaceId,
      language: body.language,
    });

    await new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository).execute({
      action: AuditAction.WORKSPACE_DEFAULT_LANGUAGE_UPDATED,
      entityType: "workspace",
      entityId: workspaceId,
      userId: user.userId,
      workspaceId,
      metadata: { before: { defaultLanguage: before }, after: { defaultLanguage: after } },
      category: AuditCategory.WORKSPACE,
      level: AuditLevel.INFO,
      source: "ui",
    });

    return { defaultLanguage: after };
  }

  /** Where the workspace's tickets open, for the members who keep its choice; null keeps the installation's */
  @Patch(":slug/ticket-open-mode")
  async updateTicketOpenMode(
    @Param("slug") slug: string,
    @Body() body: UpdateWorkspaceTicketOpenModeRequest,
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    await new EnsureWorkspacePermission(this.memberRepository).execute({
      workspaceId,
      userId: user.userId,
      permission: PERMISSIONS.WORKSPACE_SETTINGS_MANAGE,
      isSystemAdmin: user.isSystemAdmin,
    });
    const { before, after } = await new SetWorkspaceTicketOpenMode(this.workspaceRepository).execute({
      workspaceId,
      ticketOpenMode: body.ticketOpenMode,
    });

    await new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository).execute({
      action: AuditAction.WORKSPACE_TICKET_OPEN_MODE_UPDATED,
      entityType: "workspace",
      entityId: workspaceId,
      userId: user.userId,
      workspaceId,
      metadata: { before: { ticketOpenMode: before }, after: { ticketOpenMode: after } },
      category: AuditCategory.WORKSPACE,
      level: AuditLevel.INFO,
      source: "ui",
    });

    return { ticketOpenMode: after };
  }

  /** How many days after it is resolved the customer writing reopens a ticket, instead of opening a follow-up */
  @Patch(":slug/reopen-window")
  async updateReopenWindow(
    @Param("slug") slug: string,
    @Body() body: UpdateWorkspaceReopenWindowRequest,
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    await new EnsureWorkspacePermission(this.memberRepository).execute({
      workspaceId,
      userId: user.userId,
      permission: PERMISSIONS.WORKSPACE_SETTINGS_MANAGE,
      isSystemAdmin: user.isSystemAdmin,
    });
    const { before, after } = await new SetWorkspaceReopenWindow(this.workspaceRepository).execute({ workspaceId, days: body.days });

    await new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository).execute({
      action: AuditAction.WORKSPACE_REOPEN_WINDOW_UPDATED,
      entityType: "workspace",
      entityId: workspaceId,
      userId: user.userId,
      workspaceId,
      metadata: { before: { reopenWindowDays: before }, after: { reopenWindowDays: after } },
      category: AuditCategory.WORKSPACE,
      level: AuditLevel.INFO,
      source: "ui",
    });

    return { reopenWindowDays: after };
  }

  /** Gives every member the workspace's default language, once picked; their other workspaces see it too */
  @Post(":slug/default-language/apply")
  async applyDefaultLanguage(
    @Param("slug") slug: string,
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    await new EnsureWorkspacePermission(this.memberRepository).execute({
      workspaceId,
      userId: user.userId,
      permission: PERMISSIONS.WORKSPACE_SETTINGS_MANAGE,
      isSystemAdmin: user.isSystemAdmin,
    });
    const result = await new ApplyWorkspaceDefaultLanguage(this.workspaceRepository, this.memberRepository, this.userRepository).execute({ workspaceId });

    // Many people's language changes at once and is not kept to undo: recorded with how many
    await new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository).execute({
      action: AuditAction.WORKSPACE_DEFAULT_LANGUAGE_APPLIED,
      entityType: "workspace",
      entityId: workspaceId,
      userId: user.userId,
      workspaceId,
      metadata: result,
      category: AuditCategory.WORKSPACE,
      level: AuditLevel.WARNING,
      source: "ui",
    });

    return result;
  }

  /** Opens or closes the portal and, separately, the public knowledge base */
  @Patch(":slug/portal-access")
  async updatePortalAccess(
    @Param("slug") slug: string,
    @Body() body: UpdateWorkspacePortalAccessRequest,
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    await new EnsureWorkspacePermission(this.memberRepository).execute({
      workspaceId,
      userId: user.userId,
      permission: PERMISSIONS.WORKSPACE_SETTINGS_MANAGE,
      isSystemAdmin: user.isSystemAdmin,
    });
    const { before, after } = await new UpdateWorkspacePortalAccess(this.workspaceRepository).execute({
      workspaceId,
      portalEnabled: body.portalEnabled,
      publicKbEnabled: body.publicKbEnabled,
    });

    await new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository).execute({
      action: AuditAction.WORKSPACE_PORTAL_ACCESS_UPDATED,
      entityType: "workspace",
      entityId: workspaceId,
      userId: user.userId,
      workspaceId,
      metadata: { before, after },
      category: AuditCategory.WORKSPACE,
      // Closing the portal locks customers out of what they used without signing in
      level: before.portalEnabled && !after.portalEnabled ? AuditLevel.WARNING : AuditLevel.INFO,
      source: "ui",
    });

    return after;
  }

  @RequiresFeature(WorkspaceFeature.BRAND_COLORS)
  @Patch(":slug/palette")
  async updatePalette(
    @Param("slug") slug: string,
    @Body() body: { palette: string | null },
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    const ensurePermission = new EnsureWorkspacePermission(
      this.memberRepository,
    );
    await ensurePermission.execute({
      workspaceId,
      userId: user.userId,
      permission: PERMISSIONS.WORKSPACE_SETTINGS_MANAGE,
      isSystemAdmin: user.isSystemAdmin,
    });
    const service = new UpdateWorkspacePalette(this.workspaceRepository);
    const command = new UpdateWorkspacePaletteCommand(service);
    const result = await command.execute({
      workspaceId,
      palette: body.palette,
    });

    const auditLog = new CreateAuditLogEntry(
      this.idGenerator,
      this.auditLogRepository,
    );
    await auditLog.execute({
      action: AuditAction.WORKSPACE_PALETTE_UPDATED,
      entityType: "workspace",
      entityId: workspaceId,
      userId: user.userId,
      workspaceId,
      metadata: { palette: body.palette },
      category: AuditCategory.WORKSPACE,
      level: AuditLevel.INFO,
      source: "ui",
    });

    return result;
  }

  @RequiresFeature(WorkspaceFeature.SLA)
  @AllowedWithoutFeature("The targets it has stay visible")
  @Get(":slug/sla")
  async getSla(@Param("slug") slug: string, @CurrentUser() user: AuthUser) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    const ensurePermission = new EnsureWorkspacePermission(
      this.memberRepository,
    );
    // Read by whoever works tickets, so the ticket's SLA card has its targets; saving needs the settings
    await ensurePermission.execute({
      workspaceId,
      userId: user.userId,
      permission: PERMISSIONS.SLA_VIEW,
      isSystemAdmin: user.isSystemAdmin,
    });
    const workspace = await this.workspaceRepository.findByIdIncludingSuspended(workspaceId);
    return { slaPolicy: workspace?.slaPolicy ?? null };
  }

  /**
   * How the workspace shows its ticket references: sequential (TK-000042) or random
   * (TK-7QX4M2K), with which prefix, and whether the organization's reference goes after it
   * (TK-ABC-000042). The response carries a sample, also with a sample organization when it is
   * included, so the change can be seen before anyone looks for a ticket.
   */
  @Get(":slug/ticket-reference")
  async getTicketReference(@Param("slug") slug: string, @CurrentUser() user: AuthUser) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    await new EnsureWorkspacePermission(this.memberRepository).execute({
      workspaceId,
      userId: user.userId,
      permission: PERMISSIONS.WORKSPACE_SETTINGS_MANAGE,
      isSystemAdmin: user.isSystemAdmin,
    });
    const settings = await this.ticketReferenceRepository.findByWorkspaceId(workspaceId);
    return {
      style: settings?.style ?? "sequential",
      prefix: settings?.prefix ?? "TK",
      includeOrganization: settings?.includeOrganization ?? false,
      example: formatTicketReference(42, ticketReferenceFormatOf(settings)),
      organizationExample: settings?.includeOrganization ? formatTicketReference(42, ticketReferenceFormatOf(settings), SAMPLE_ORGANIZATION_REFERENCE) : null,
      toConvert: await this.countTicketsToConvert(workspaceId),
      organizationsWithoutReference: await this.countOrganizationsWithoutReference(workspaceId),
    };
  }

  @Patch(":slug/ticket-reference")
  async updateTicketReference(
    @Param("slug") slug: string,
    @Body() body: { style?: string; prefix?: string; includeOrganization?: boolean; convert?: boolean; confirmName?: string },
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    await new EnsureWorkspacePermission(this.memberRepository).execute({
      workspaceId,
      userId: user.userId,
      permission: PERMISSIONS.WORKSPACE_SETTINGS_MANAGE,
      isSystemAdmin: user.isSystemAdmin,
    });
    const changes = { style: body?.style, prefix: body?.prefix, includeOrganization: body?.includeOrganization };
    // With "convert", the existing tickets take the new format too, in the same transaction
    const result = body?.convert === true
      ? await new UpdateAndConvertTicketReferences(this.workspaceRepository, this.ticketReferenceRepository, new SqlTicketReferenceRewriter(this.dataSource))
        .execute({ workspaceId, confirmName: body?.confirmName ?? "", ...changes })
      : { ...(await new UpdateTicketReferenceFormat(this.ticketReferenceRepository).execute({ workspaceId, ...changes })), converted: null };
    const { settings, before, after, converted } = result;

    await new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository).execute({
      action: AuditAction.WORKSPACE_TICKET_REFERENCE_UPDATED,
      entityType: "workspace",
      entityId: workspaceId,
      userId: user.userId,
      workspaceId,
      metadata: { before, after },
      category: AuditCategory.CONFIG,
      level: AuditLevel.INFO,
      source: "ui",
    });
    if (converted !== null) {
      await new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository).execute({
        action: AuditAction.WORKSPACE_TICKET_REFERENCES_CONVERTED,
        entityType: "workspace",
        entityId: workspaceId,
        userId: user.userId,
        workspaceId,
        metadata: { converted, style: settings.style, prefix: settings.prefix },
        category: AuditCategory.CONFIG,
        level: AuditLevel.WARNING,
        source: "ui",
      });
    }

    return {
      ...(converted !== null ? { converted } : {}),
      style: settings.style,
      prefix: settings.prefix,
      includeOrganization: settings.includeOrganization,
      example: formatTicketReference(42, ticketReferenceFormatOf(settings)),
      organizationExample: settings.includeOrganization ? formatTicketReference(42, ticketReferenceFormatOf(settings), SAMPLE_ORGANIZATION_REFERENCE) : null,
      toConvert: await this.countTicketsToConvert(workspaceId),
      organizationsWithoutReference: await this.countOrganizationsWithoutReference(workspaceId),
    };
  }

  /** Organizations a reference with the organization in it cannot name yet, so the settings can say so. */
  private countOrganizationsWithoutReference(workspaceId: string) {
    return new CountOrganizationsWithoutReference(new SqlOrganizationReferenceCoverage(this.dataSource)).execute({ workspaceId });
  }

  /** Tickets whose reference a conversion would change; none means there is nothing to convert. */
  private countTicketsToConvert(workspaceId: string, changes?: { style?: string; prefix?: string; includeOrganization?: boolean }): Promise<number> {
    return new CountTicketsToConvert(this.ticketReferenceRepository, new SqlTicketReferenceRewriter(this.dataSource))
      .execute({ workspaceId, changes });
  }

  /**
   * How many tickets would change with a format not saved yet, so the settings can offer to save
   * and convert them at once. Nothing is saved.
   */
  @Get(":slug/ticket-reference/to-convert")
  async countTicketReferencesToConvert(
    @Param("slug") slug: string,
    @Query("style") style: string | undefined,
    @Query("prefix") prefix: string | undefined,
    @Query("includeOrganization") includeOrganization: string | undefined,
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    await new EnsureWorkspacePermission(this.memberRepository).execute({
      workspaceId,
      userId: user.userId,
      permission: PERMISSIONS.WORKSPACE_SETTINGS_MANAGE,
      isSystemAdmin: user.isSystemAdmin,
    });
    const flag = includeOrganization === undefined ? undefined : includeOrganization === "true";
    return { toConvert: await this.countTicketsToConvert(workspaceId, { style, prefix, includeOrganization: flag }) };
  }

  /**
   * Gives every existing ticket a reference in the current format. A format change otherwise
   * only applies to new tickets; this one is on purpose, confirmed with the workspace's name,
   * since the old references stop finding their tickets.
   */
  @Post(":slug/ticket-reference/convert")
  async convertTicketReferences(
    @Param("slug") slug: string,
    @Body() body: { confirmName?: string },
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    await new EnsureWorkspacePermission(this.memberRepository).execute({
      workspaceId,
      userId: user.userId,
      permission: PERMISSIONS.WORKSPACE_SETTINGS_MANAGE,
      isSystemAdmin: user.isSystemAdmin,
    });
    const { converted, format } = await new ConvertTicketReferences(
      this.workspaceRepository,
      this.ticketReferenceRepository,
      new SqlTicketReferenceRewriter(this.dataSource),
    ).execute({ workspaceId, confirmName: body?.confirmName ?? "" });

    await new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository).execute({
      action: AuditAction.WORKSPACE_TICKET_REFERENCES_CONVERTED,
      entityType: "workspace",
      entityId: workspaceId,
      userId: user.userId,
      workspaceId,
      metadata: { converted, style: format.style, prefix: format.prefix },
      category: AuditCategory.CONFIG,
      level: AuditLevel.WARNING,
      source: "ui",
    });

    return { converted };
  }

  @RequiresFeature(WorkspaceFeature.SLA)
  @Patch(":slug/sla")
  async updateSla(
    @Param("slug") slug: string,
    @Body() body: { slaPolicy: any },
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    const ensurePermission = new EnsureWorkspacePermission(
      this.memberRepository,
    );
    await ensurePermission.execute({
      workspaceId,
      userId: user.userId,
      permission: PERMISSIONS.WORKSPACE_SETTINGS_MANAGE,
      isSystemAdmin: user.isSystemAdmin,
    });
    const previousPolicy = (await this.workspaceRepository.findByIdIncludingSuspended(workspaceId))?.slaPolicy ?? null;
    const service = new UpdateWorkspaceSlaPolicy(this.workspaceRepository);
    const command = new UpdateSlaPolicyCommand(service);
    const result = await command.execute({
      workspaceId,
      slaPolicy: body.slaPolicy,
    });

    const auditLog = new CreateAuditLogEntry(
      this.idGenerator,
      this.auditLogRepository,
    );
    await auditLog.execute({
      action: AuditAction.WORKSPACE_SLA_UPDATED,
      entityType: "workspace",
      entityId: workspaceId,
      userId: user.userId,
      workspaceId,
      // What was stored, not the raw request body
      metadata: {
        before: { slaPolicy: previousPolicy },
        after: { slaPolicy: (await this.workspaceRepository.findByIdIncludingSuspended(workspaceId))?.slaPolicy ?? null },
      },
      category: AuditCategory.WORKSPACE,
      level: AuditLevel.INFO,
      source: "ui",
    });

    return result;
  }

  @Post(":slug/export")
  @HttpCode(200)
  async exportWorkspace(
    @Param("slug") slug: string,
    @Body() body: ExportWorkspaceRequest,
    @CurrentUser() user: AuthUser,
    @Res() res: Response,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    const ensurePermission = new EnsureWorkspacePermission(
      this.memberRepository,
    );
    await ensurePermission.execute({
      workspaceId,
      userId: user.userId,
      permission: PERMISSIONS.WORKSPACE_SETTINGS_MANAGE,
      isSystemAdmin: user.isSystemAdmin,
    });
    assertExportPassword(body.password);
    const { summary, completed } = await this.streamExportFile(res, slug, workspaceId, await deriveExportKey(body.password), body.includeCredentials === true);
    await this.transferAudit().exported({ workspaceId, userId: user.userId, summary, completed });
  }

  private transferAudit(): WorkspaceTransferAudit {
    return new WorkspaceTransferAudit(new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository));
  }

  /**
   * Streams the .ohd file (format 2, with attachments and logos) as a download named after the
   * workspace and the day. Errors before the first byte go through the usual exception filter;
   * after it, the response can only be cut short, which the client sees as a failed download.
   * Returns what the file carried, and whether it was written to the end.
   */
  private async streamExportFile(
    res: Response,
    slug: string,
    workspaceId: string,
    context: ExportKeyContext,
    includeCredentials: boolean,
  ): Promise<{ summary: ExportSummary; completed: boolean }> {
    const bundle = await new ExportWorkspace(this.dataSource, this.secrets, this.storage).prepare(workspaceId, { includeCredentials });
    const summary = exportSummaryOf(bundle, includeCredentials);
    const files = bundle.files.map((file) => ({
      path: file.path,
      size: file.size,
      open: () => this.storage.getStream(file.storageKey),
    }));
    const day = new Date().toISOString().slice(0, 10);
    res.setHeader("Content-Type", "application/octet-stream");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${slug}-${day}.ohd"`,
    );
    try {
      await writeExportArchive(res, bundle.data, files, context);
      return { summary, completed: true };
    } catch (error) {
      this.logger.error(`Export of workspace ${workspaceId} failed midway: ${(error as Error)?.message}`);
      res.destroy();
      return { summary, completed: false };
    }
  }

  @Post(":slug/import/preview")
  @HttpCode(200)
  @UseInterceptors(FileInterceptor("file", IMPORT_UPLOAD_OPTIONS))
  async previewImport(
    @Param("slug") slug: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() body: any,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ): Promise<ImportPreview> {
    try {
      const workspaceId = await this.resolveWorkspaceId(slug);
      const ensurePermission = new EnsureWorkspacePermission(
        this.memberRepository,
      );
      await ensurePermission.execute({
        workspaceId,
        userId: user.userId,
        permission: PERMISSIONS.WORKSPACE_SETTINGS_MANAGE,
        isSystemAdmin: user.isSystemAdmin,
      });
      // The whole file is decoded (and so verified) to count its files; the temp copy is dropped
      const preview = await this.withImportSource(req, file, body, `${workspaceId}:${user.userId}`, async ({ data, decoded }) =>
        buildImportPreview(data, { files: decoded?.files.size ?? 0, bytes: decoded?.filesBytes ?? 0 }),
      );
      return await withCustomDomainConflict(this.dataSource, preview, workspaceId);
    } finally {
      await this.discardUpload(file);
    }
  }

  @Post(":slug/import")
  @UseInterceptors(FileInterceptor("file", IMPORT_UPLOAD_OPTIONS))
  async importWorkspace(
    @Param("slug") slug: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() body: any,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
    // Comma list of target settings to overwrite: palette, sla, description, branding, name, emailSender, customDomain, analytics
    @Query("overwrite") overwrite?: string | string[],
    // "true" completes tickets the workspace already has, adding only what they lack
    @Query("completeExisting") completeExisting?: string,
  ) {
    try {
      return await this.runImport(slug, file, body, user, req, overwrite, completeExisting === "true");
    } finally {
      await this.discardUpload(file);
    }
  }

  private async runImport(
    slug: string,
    file: Express.Multer.File | undefined,
    body: any,
    user: AuthUser,
    req: Request,
    overwrite?: string | string[],
    completeExisting = false,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    const ensurePermission = new EnsureWorkspacePermission(
      this.memberRepository,
    );
    await ensurePermission.execute({
      workspaceId,
      userId: user.userId,
      permission: PERMISSIONS.WORKSPACE_SETTINGS_MANAGE,
      isSystemAdmin: user.isSystemAdmin,
    });

    // From here on every outcome is audited: completed, or failed with the reason the user is shown
    const startedAt = Date.now();
    const sourceInfo = importSourceOf(
      file?.originalname,
      body && typeof body === "object" && typeof body.url === "string" ? body.url.trim() : null,
    );
    let outcome: Awaited<ReturnType<WorkspaceController["executeImport"]>>;
    try {
      outcome = await this.executeImport(workspaceId, file, body, user, req, overwrite, completeExisting);
    } catch (error) {
      try {
        await this.transferAudit().importFailed({
          workspaceId,
          userId: user.userId,
          source: sourceInfo,
          reason: importFailureReason(error),
          durationMs: Date.now() - startedAt,
        });
      } catch (auditError) {
        this.logger.error(`Could not audit a failed import of workspace ${workspaceId}: ${(auditError as Error)?.message}`);
      }
      throw error;
    }
    const durationMs = Date.now() - startedAt;
    const { formatVersion, result, newMembers, addedMembers, overwriteKeys } = outcome;
    if (addedMembers.length > 0) {
      const added: WorkspaceMembersJoinedEvent = { workspaceId, members: addedMembers, actorId: user.userId };
      this.eventPublisher.emit(WORKSPACE_MEMBERS_ADDED_SILENTLY_EVENT, added);
    }

    // The import is committed: what follows cannot make it a failed one
    const workspace = await this.workspaceRepository.findById(workspaceId);
    // A member imported as "do not email" gets no welcome either
    const stopped = new Set((await this.memberRepository.findByWorkspaceId(workspaceId)).filter((m) => m.emailsDisabled).map((m) => m.userId));
    await sendImportWelcomeEmails(
      { tokenService: this.tokenService, emailService: this.emailService, recordEmailSend: new RecordEmailSend(this.idGenerator, this.auditLogRepository) },
      newMembers.map((m) => ({ ...m, emailsDisabled: stopped.has(m.userId) })),
      { name: workspace?.name ?? slug, frontendUrl: await this.frontendResolver.resolve(workspaceId), id: workspaceId },
    );

    await this.transferAudit().importCompleted({
      workspaceId,
      userId: user.userId,
      source: sourceInfo,
      formatVersion,
      completeExisting,
      overwrite: overwriteKeys,
      result,
      durationMs,
    });

    return result;
  }

  /** Decodes the export and imports it in one transaction; nothing after the commit happens here. */
  private async executeImport(
    workspaceId: string,
    file: Express.Multer.File | undefined,
    body: any,
    user: AuthUser,
    req: Request,
    overwrite: string | string[] | undefined,
    completeExisting: boolean,
  ) {
    const downloadKey = `${workspaceId}:${user.userId}`;
    const overwriteKeys = [overwrite ?? []].flat()
      .flatMap((value) => String(value).split(","))
      .map((key) => key.trim())
      .filter(Boolean);
    // A custom domain carried by the file may not be the platform's own hostname, as when set by hand
    let primaryHost = "";
    try {
      primaryHost = new URL(this.config.get<string>("FRONTEND_URL", "")).hostname;
    } catch {}
    const service = new ImportWorkspace(this.dataSource, this.secrets, this.storage, (key, error) =>
      this.logger.warn(`Could not delete storage object ${key} after a workspace import: ${(error as Error)?.message}`),
    );
    // Nothing is written until the whole file has been decoded and verified into the temp directory
    const { formatVersion, result, newMembers, addedMembers } = await this.withImportSource(req, file, body, downloadKey, async ({ data, decoded }) => {
      // Read before the import upgrades the data to the current version
      const rawVersion = data && typeof data === "object" ? (data as { version?: unknown }).version : undefined;
      const formatVersion = typeof rawVersion === "string" ? rawVersion : null;
      const files: ImportArchiveFiles | undefined = decoded
        ? {
          size: (path) => decoded.files.get(path)?.size ?? null,
          open: (path) => {
            const entry = decoded.files.get(path);
            if (!entry) throw new Error(`Not in the archive: ${path}`);
            return createReadStream(entry.diskPath);
          },
        }
        : undefined;
      return {
        formatVersion,
        ...(await service.execute(workspaceId, data, {
          overwrite: overwriteKeys,
          files,
          completeExisting,
          primaryHost,
          importer: { userId: user.userId, isSystemAdmin: user.isSystemAdmin === true },
        })),
      };
    });
    forgetExportDownload(downloadKey);
    return { formatVersion, result, newMembers, addedMembers, overwriteKeys };
  }

  @Post(":slug/export/token")
  async createExportTokenEndpoint(
    @Param("slug") slug: string,
    @Body() body: ExportWorkspaceRequest,
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    const ensurePermission = new EnsureWorkspacePermission(
      this.memberRepository,
    );
    await ensurePermission.execute({
      workspaceId,
      userId: user.userId,
      permission: PERMISSIONS.WORKSPACE_SETTINGS_MANAGE,
      isSystemAdmin: user.isSystemAdmin,
    });
    assertExportPassword(body.password);
    // Keep the derived key, not the password: the file is built and encrypted when it is downloaded
    const includeCredentials = body.includeCredentials === true;
    const { token, expiresAt } = createExportToken(
      workspaceId,
      await deriveExportKey(body.password),
      includeCredentials,
    );
    const baseUrl = process.env.API_URL || process.env.BACKEND_URL || "";

    await this.transferAudit().exportLinkCreated({
      workspaceId,
      userId: user.userId,
      formatVersion: CURRENT_VERSION,
      includeCredentials,
      expiresAt,
    });

    return {
      url: `${baseUrl}/workspaces/${slug}/export/${token}`,
      expiresAt,
    };
  }

  @Public()
  @Get(":slug/export/:token")
  async exportByToken(
    @Param("slug") slug: string,
    @Param("token") token: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const entry = validateExportToken(token);
    if (!entry) {
      res.status(401).json({ message: "Invalid or expired export token" });
      return;
    }
    // An old slug too: the link names the workspace it was made for, which may have moved since
    const workspace = await this.workspaceRepository.findBySlugOrAlias(slug);
    if (!workspace || workspace.getId() !== entry.workspaceId) {
      res.status(404).json({ message: "Workspace not found" });
      return;
    }
    const { summary, completed } = await this.streamExportFile(res, slug, entry.workspaceId, entry.encryption, entry.includeCredentials);
    await this.transferAudit().exportLinkDownloaded({
      workspaceId: entry.workspaceId,
      summary,
      completed,
      expiresAt: entry.expiresAt,
      ip: req.ip ?? null,
    });
  }

  @Get(":slug/email-sender")
  async getEmailSender(
    @Param("slug") slug: string,
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    const ensurePermission = new EnsureWorkspacePermission(
      this.memberRepository,
    );
    await ensurePermission.execute({
      workspaceId,
      userId: user.userId,
      permission: PERMISSIONS.WORKSPACE_SETTINGS_MANAGE,
      isSystemAdmin: user.isSystemAdmin,
    });
    const sender =
      await this.emailSenderRepository.findByWorkspaceId(workspaceId);
    if (!sender) return null;
    const linked = sender.mailbox;
    return {
      id: sender.getId(),
      // Its own server: while linked to a mailbox, the one kept for going back to it
      smtpHost: sender.smtpHost,
      smtpPort: sender.smtpPort,
      smtpUser: sender.smtpUser,
      hasPassword: !!sender.smtpPass,
      // Saved encrypted, but the key changed: it has to be typed again
      passwordUnreadable: sender.smtpPassUnreadable,
      smtpFrom: sender.smtpFrom,
      encryption: sender.encryption,
      fromName: sender.fromName,
      fromEmail: sender.fromEmail,
      // The mailbox it sends as, with that mailbox's server; never its passwords
      mailboxId: sender.mailboxId,
      mailbox: linked
        ? { id: linked.getId(), address: linked.address, fromName: linked.fromName, fromAddress: linked.fromAddress, smtpHost: linked.smtpHost }
        : null,
    };
  }

  @Post(":slug/email-sender")
  async createEmailSender(
    @Param("slug") slug: string,
    @Body()
    body: {
      /** One of the workspace's mailboxes that sends with its own server; absent or null: the server below */
      mailboxId?: string | null;
      smtpHost?: string;
      smtpPort?: number;
      smtpUser?: string;
      smtpPass?: string;
      smtpFrom?: string;
      encryption?: string;
      fromName?: string | null;
      fromEmail?: string | null;
    },
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    const ensurePermission = new EnsureWorkspacePermission(
      this.memberRepository,
    );
    await ensurePermission.execute({
      workspaceId,
      userId: user.userId,
      permission: PERMISSIONS.WORKSPACE_SETTINGS_MANAGE,
      isSystemAdmin: user.isSystemAdmin,
    });

    const service = new SaveWorkspaceEmailSender(this.idGenerator, this.emailSenderRepository, this.mailboxRepository);
    const { sender, before, passwordChanged } = await service.execute({
      workspaceId,
      mailboxId: body.mailboxId,
      smtpHost: body.smtpHost,
      smtpPort: body.smtpPort,
      smtpUser: body.smtpUser,
      smtpPass: body.smtpPass,
      smtpFrom: body.smtpFrom,
      encryption: body.encryption,
      fromName: body.fromName,
      fromEmail: body.fromEmail,
    });
    // Where the workspace's mail goes out from, before and after: the mailbox's address when it is
    // one, and never a password
    const linked = sender.mailbox;
    const after = linked ? { mailbox: linked.address } : senderSnapshot(sender);

    const auditLog = new CreateAuditLogEntry(
      this.idGenerator,
      this.auditLogRepository,
    );
    await auditLog.execute({
      action: AuditAction.EMAIL_SENDER_CONFIGURED,
      entityType: "email-sender",
      entityId: workspaceId,
      userId: user.userId,
      workspaceId,
      metadata: {
        smtpHost: linked ? linked.smtpHost : sender.smtpHost,
        smtpFrom: linked ? linked.address : sender.smtpFrom,
        ...(linked && { mailbox: linked.address }),
        before,
        after,
        passwordChanged,
      },
      category: AuditCategory.CONFIG,
      level: AuditLevel.INFO,
      source: "ui",
    });

    return { id: sender.getId() };
  }

  @Delete(":slug/email-sender")
  async deleteEmailSender(
    @Param("slug") slug: string,
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    const ensurePermission = new EnsureWorkspacePermission(
      this.memberRepository,
    );
    await ensurePermission.execute({
      workspaceId,
      userId: user.userId,
      permission: PERMISSIONS.WORKSPACE_SETTINGS_MANAGE,
      isSystemAdmin: user.isSystemAdmin,
    });
    const existing =
      await this.emailSenderRepository.findByWorkspaceId(workspaceId);
    await this.emailSenderRepository.delete(workspaceId);

    const auditLog = new CreateAuditLogEntry(
      this.idGenerator,
      this.auditLogRepository,
    );
    const linked = existing?.mailbox;
    await auditLog.execute({
      action: AuditAction.EMAIL_SENDER_DELETED,
      entityType: "email-sender",
      entityId: workspaceId,
      userId: user.userId,
      workspaceId,
      metadata: linked
        ? { smtpHost: linked.smtpHost, smtpFrom: linked.address, mailbox: linked.address }
        : { smtpHost: existing?.smtpHost, smtpFrom: existing?.smtpFrom },
      category: AuditCategory.CONFIG,
      level: AuditLevel.INFO,
      source: "ui",
    });
  }

  @Post(":slug/email-sender/test")
  async testEmailSender(
    @Param("slug") slug: string,
    @Body()
    body: {
      /** Tests how that mailbox sends, with its saved settings: the server fields are then not used */
      mailboxId?: string | null;
      smtpHost?: string;
      smtpPort?: number;
      smtpUser?: string;
      smtpPass?: string;
      encryption?: string;
    },
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    const ensurePermission = new EnsureWorkspacePermission(
      this.memberRepository,
    );
    await ensurePermission.execute({
      workspaceId,
      userId: user.userId,
      permission: PERMISSIONS.WORKSPACE_SETTINGS_MANAGE,
      isSystemAdmin: user.isSystemAdmin,
    });

    let config: Omit<SmtpConfig, "from">;
    let mailboxAddress: string | null = null;
    if (body.mailboxId) {
      // The mailbox's own server as saved, as the sender would use it: only a mailbox of this
      // workspace that can be the sender
      const mailbox = await this.mailboxRepository.findById(body.mailboxId);
      ensureCanBeWorkspaceSender(mailbox, workspaceId);
      const mailboxConfig = mailbox.smtpConfig();
      if (!mailboxConfig?.pass) return PASSWORD_REQUIRED;
      config = mailboxConfig;
      mailboxAddress = mailbox.address;
    } else {
      // Not a number, nodemailer would test its default port instead; out of range, a raw socket error
      ensureMailPort(body.smtpPort, "The SMTP port");
      if (!body.smtpHost?.trim()) return { success: false, error: "Fill in the outgoing server and its port", errorCode: "missing-settings" };
      const existing =
        await this.emailSenderRepository.findByWorkspaceId(workspaceId);
      const password = passwordForConnectionTest(
        { host: body.smtpHost, user: body.smtpUser, password: body.smtpPass },
        existing && { host: existing.smtpHost, user: existing.smtpUser, password: existing.smtpPass },
      );
      if (!password) return PASSWORD_REQUIRED;
      const port = body.smtpPort as number;
      config = { host: body.smtpHost, port, user: body.smtpUser ?? "", pass: password, secure: port === 465, encryption: body.encryption ?? "tls" };
    }

    const auditLog = new CreateAuditLogEntry(
      this.idGenerator,
      this.auditLogRepository,
    );

    try {
      await createSmtpTransport(config).verify();

      await auditLog.execute({
        action: AuditAction.EMAIL_SENDER_TEST_CONNECTION,
        entityType: "email-sender",
        entityId: workspaceId,
        userId: user.userId,
        workspaceId,
        metadata: { success: true, smtpHost: config.host, ...(mailboxAddress && { mailbox: mailboxAddress }) },
        category: AuditCategory.CONFIG,
        level: AuditLevel.INFO,
        source: "ui",
      });

      return { success: true };
    } catch (err) {
      const msg = connectionErrorDetail(err);
      const errorCode = connectionErrorKind(err);

      await auditLog.execute({
        action: AuditAction.EMAIL_SENDER_TEST_CONNECTION,
        entityType: "email-sender",
        entityId: workspaceId,
        userId: user.userId,
        workspaceId,
        metadata: { success: false, error: msg, errorCode, smtpHost: config.host, ...(mailboxAddress && { mailbox: mailboxAddress }) },
        category: AuditCategory.CONFIG,
        level: AuditLevel.WARNING,
        source: "ui",
      });

      return { success: false, error: msg, errorCode };
    }
  }

  @Post(":slug/resolve-mail-server")
  async resolveMailServer(
    @Param("slug") slug: string,
    @Body() body: ResolveMailServerRequest,
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    const ensurePermission = new EnsureWorkspacePermission(
      this.memberRepository,
    );
    await ensurePermission.execute({
      workspaceId,
      userId: user.userId,
      permission: PERMISSIONS.WORKSPACE_SETTINGS_MANAGE,
      isSystemAdmin: user.isSystemAdmin,
    });

    return new ResolveMailServer(this.mailDns).execute(body.domain);
  }

  /**
   * The host custom domains point their CNAME to. Null when the installation did not set one:
   * the settings then say so instead of giving DNS instructions that cannot work.
   */
  private customDomainTarget(): string | null {
    return parseCustomDomainTarget(this.config.get<string>("CUSTOM_DOMAIN_CNAME_TARGET"));
  }

  /** Taking it away (domain: null) works without the feature too: whoever has the domain may need it elsewhere. */
  @RequiresFeature(WorkspaceFeature.CUSTOM_DOMAIN)
  @AllowedWithoutFeature("Removing it: setting one is checked in the handler")
  @Patch(":slug/custom-domain")
  async setCustomDomain(
    @Param("slug") slug: string,
    @Body() body: { domain: string | null; autoVerify?: boolean },
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    const ensurePermission = new EnsureWorkspacePermission(
      this.memberRepository,
    );
    await ensurePermission.execute({
      workspaceId,
      userId: user.userId,
      permission: PERMISSIONS.WORKSPACE_SETTINGS_MANAGE,
      isSystemAdmin: user.isSystemAdmin,
    });

    if (body.domain !== null) await this.features.ensureAvailable(workspaceId, WorkspaceFeature.CUSTOM_DOMAIN);

    const frontendUrl = this.config.get<string>("FRONTEND_URL", "");
    let primaryHost = "";
    try {
      primaryHost = new URL(frontendUrl).hostname;
    } catch {}
    const previousDomain = (await this.workspaceRepository.findByIdIncludingSuspended(workspaceId))?.customDomain ?? null;
    const service = new SetCustomDomain(this.workspaceRepository, primaryHost);
    const workspace = await service.execute({
      workspaceId,
      domain: body.domain,
      autoVerify: body.autoVerify,
      isSystemAdmin: user.isSystemAdmin,
    });

    const auditLog = new CreateAuditLogEntry(
      this.idGenerator,
      this.auditLogRepository,
    );
    const isRemoval = body.domain === null;
    await auditLog.execute({
      action: isRemoval
        ? AuditAction.WORKSPACE_CUSTOM_DOMAIN_REMOVED
        : AuditAction.WORKSPACE_CUSTOM_DOMAIN_SET,
      entityType: "workspace",
      entityId: workspaceId,
      userId: user.userId,
      workspaceId,
      // The domain it replaced or removed, and whether a system admin skipped the DNS check
      metadata: {
        domain: body.domain,
        previousDomain,
        ...(!isRemoval && workspace.customDomainVerified ? { verifiedWithoutDns: true } : {}),
      },
      category: AuditCategory.WORKSPACE,
      level: !isRemoval && workspace.customDomainVerified ? AuditLevel.WARNING : AuditLevel.INFO,
      source: "ui",
    });

    return {
      customDomain: workspace.customDomain,
      customDomainVerified: workspace.customDomainVerified,
      domainVerificationToken: workspace.domainVerificationToken,
      cnameTarget: this.customDomainTarget(),
    };
  }

  @RequiresFeature(WorkspaceFeature.CUSTOM_DOMAIN)
  @Post(":slug/custom-domain/verify")
  async verifyCustomDomain(
    @Param("slug") slug: string,
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    const ensurePermission = new EnsureWorkspacePermission(
      this.memberRepository,
    );
    await ensurePermission.execute({
      workspaceId,
      userId: user.userId,
      permission: PERMISSIONS.WORKSPACE_SETTINGS_MANAGE,
      isSystemAdmin: user.isSystemAdmin,
    });

    const cnameTarget = this.customDomainTarget();
    if (!cnameTarget) {
      throw new DomainValidationError(
        "This installation has no target for custom domains yet: its administrator must set CUSTOM_DOMAIN_CNAME_TARGET",
      );
    }
    const service = new VerifyCustomDomain(
      this.workspaceRepository,
      cnameTarget,
    );
    const result = await service.execute({ workspaceId });

    if (!result.verified) {
      await new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository).execute({
        action: AuditAction.WORKSPACE_CUSTOM_DOMAIN_VERIFICATION_FAILED,
        entityType: "workspace",
        entityId: workspaceId,
        userId: user.userId,
        workspaceId,
        metadata: {
          domain: (await this.workspaceRepository.findByIdIncludingSuspended(workspaceId))?.customDomain ?? null,
          dnsValid: result.dnsValid,
          txtValid: result.txtValid,
        },
        category: AuditCategory.WORKSPACE,
        level: AuditLevel.INFO,
        source: "ui",
      });
    }

    if (result.verified) {
      const auditLog = new CreateAuditLogEntry(
        this.idGenerator,
        this.auditLogRepository,
      );
      await auditLog.execute({
        action: AuditAction.WORKSPACE_CUSTOM_DOMAIN_VERIFIED,
        entityType: "workspace",
        entityId: workspaceId,
        userId: user.userId,
        workspaceId,
        metadata: {
          domain: (await this.workspaceRepository.findByIdIncludingSuspended(workspaceId))
            ?.customDomain,
        },
        category: AuditCategory.WORKSPACE,
        level: AuditLevel.INFO,
        source: "ui",
      });
    }

    // Taken from a workspace that had lost it: that one's log says so and its admins are told
    if (result.verified && result.releasedFrom) {
      const domain = (await this.workspaceRepository.findByIdIncludingSuspended(workspaceId))?.customDomain ?? "";
      await new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository).execute({
        action: AuditAction.WORKSPACE_CUSTOM_DOMAIN_RELEASED,
        entityType: "workspace",
        entityId: result.releasedFrom.id,
        userId: null,
        workspaceId: result.releasedFrom.id,
        metadata: { domain, deleted: result.releasedFrom.deleted, failedChecks: result.releasedFrom.checkFailures },
        category: AuditCategory.WORKSPACE,
        level: AuditLevel.WARNING,
        source: "system",
      });
      if (!result.releasedFrom.deleted) {
        this.eventPublisher.emit("workspace.custom-domain-released", {
          workspaceId: result.releasedFrom.id,
          workspaceName: result.releasedFrom.name,
          workspaceSlug: result.releasedFrom.slug,
          domain,
          failingSince: new Date().toISOString(),
        });
      }
    }

    // What the caller learns: only that the domain is theirs now, nothing of the other workspace
    const { releasedFrom: _released, ...answer } = result;
    return answer;
  }

  /**
   * "Check now" on a verified domain the daily check finds failing: the same rule as that check, so
   * a domain behind a proxy that keeps its TXT record gets its trust back without waiting a day.
   * A failure counts nothing.
   */
  @Throttle({ default: { ttl: 60000, limit: 10 } })
  @RequiresFeature(WorkspaceFeature.CUSTOM_DOMAIN)
  @Post(":slug/custom-domain/recheck")
  async recheckCustomDomain(
    @Param("slug") slug: string,
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    await new EnsureWorkspacePermission(this.memberRepository).execute({
      workspaceId,
      userId: user.userId,
      permission: PERMISSIONS.WORKSPACE_SETTINGS_MANAGE,
      isSystemAdmin: user.isSystemAdmin,
    });

    const cnameTarget = this.customDomainTarget();
    if (!cnameTarget) {
      throw new DomainValidationError(
        "This installation has no target for custom domains yet: its administrator must set CUSTOM_DOMAIN_CNAME_TARGET",
      );
    }
    const service = new ConfirmCustomDomain(
      this.workspaceRepository,
      (domain) => pointsToInstallation(domain, cnameTarget),
      keepsVerificationRecord,
    );
    const command = new ConfirmCustomDomainCommand(service, new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository));
    return command.execute({ workspaceId, userId: user.userId });
  }

  @Patch(":slug/branding")
  async setBranding(
    @Param("slug") slug: string,
    @Body() body: { appName?: string | null; appSubtitle?: string | null; avatarStyle?: string | null },
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    const ensurePermission = new EnsureWorkspacePermission(
      this.memberRepository,
    );
    await ensurePermission.execute({
      workspaceId,
      userId: user.userId,
      permission: PERMISSIONS.WORKSPACE_SETTINGS_MANAGE,
      isSystemAdmin: user.isSystemAdmin,
    });

    const service = new SetBranding(this.workspaceRepository);
    const auditLog = new CreateAuditLogEntry(
      this.idGenerator,
      this.auditLogRepository,
    );
    const command = new SetBrandingCommand(service, auditLog);
    return command.execute({
      workspaceId,
      userId: user.userId,
      appName: body.appName,
      appSubtitle: body.appSubtitle,
      avatarStyle: body.avatarStyle,
    });
  }

  @Post(":slug/branding/logo")
  @UseInterceptors(FileInterceptor("file", imageUploadOptions(1024 * 1024, LOGO_IMAGE_MIMES)))
  async uploadLogo(
    @Param("slug") slug: string,
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() user: AuthUser,
  ) {
    if (!file) throw new BadRequestException("No file uploaded");
    if (file.size > 1024 * 1024)
      throw new BadRequestException("Logo must be 1MB or less");

    const allowedMimes = [
      "image/png",
      "image/svg+xml",
      "image/jpeg",
      "image/webp",
    ];
    if (!allowedMimes.includes(file.mimetype)) {
      throw new BadRequestException("Logo must be PNG, SVG, JPEG, or WebP");
    }

    const workspaceId = await this.resolveWorkspaceId(slug);
    const ensurePermission = new EnsureWorkspacePermission(
      this.memberRepository,
    );
    await ensurePermission.execute({
      workspaceId,
      userId: user.userId,
      permission: PERMISSIONS.WORKSPACE_SETTINGS_MANAGE,
      isSystemAdmin: user.isSystemAdmin,
    });

    const ext = MIME_TO_EXT[file.mimetype] ?? ".png";
    const key = `workspaces/${workspaceId}/logo${ext}`;

    const workspace = await this.workspaceRepository.findByIdIncludingSuspended(workspaceId);
    if (!workspace) throw new EntityNotFoundError("Workspace not found");

    if (workspace.logo && workspace.logo !== key) {
      await this.storage.delete(workspace.logo);
    }

    await this.storage.upload(file.buffer, key, file.mimetype);
    workspace.logo = key;
    await this.workspaceRepository.update(workspace);
    await this.auditBrandingImage(AuditAction.WORKSPACE_LOGO_UPDATED, workspace.getId(), user, { kind: "logo", mimeType: file.mimetype, size: file.size });

    const logoUrl = await this.storage.getPresignedUrl(key);
    return { logo: logoUrl };
  }

  @Delete(":slug/branding/logo")
  async deleteLogo(@Param("slug") slug: string, @CurrentUser() user: AuthUser) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    const ensurePermission = new EnsureWorkspacePermission(
      this.memberRepository,
    );
    await ensurePermission.execute({
      workspaceId,
      userId: user.userId,
      permission: PERMISSIONS.WORKSPACE_SETTINGS_MANAGE,
      isSystemAdmin: user.isSystemAdmin,
    });

    const workspace = await this.workspaceRepository.findByIdIncludingSuspended(workspaceId);
    if (!workspace) throw new EntityNotFoundError("Workspace not found");

    if (workspace.logo) {
      await this.storage.delete(workspace.logo);
      workspace.logo = null;
      await this.workspaceRepository.update(workspace);
      await this.auditBrandingImage(AuditAction.WORKSPACE_LOGO_REMOVED, workspace.getId(), user, { kind: "logo" });
    }

    return { logo: null };
  }

  @Post(":slug/branding/icon")
  @UseInterceptors(FileInterceptor("file", imageUploadOptions(512 * 1024, LOGO_IMAGE_MIMES)))
  async uploadIcon(
    @Param("slug") slug: string,
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() user: AuthUser,
  ) {
    if (!file) throw new BadRequestException("No file uploaded");
    if (file.size > 512 * 1024)
      throw new BadRequestException("Icon must be 512KB or less");

    const allowedMimes = [
      "image/png",
      "image/svg+xml",
      "image/jpeg",
      "image/webp",
    ];
    if (!allowedMimes.includes(file.mimetype)) {
      throw new BadRequestException("Icon must be PNG, SVG, JPEG, or WebP");
    }

    const workspaceId = await this.resolveWorkspaceId(slug);
    const ensurePermission = new EnsureWorkspacePermission(
      this.memberRepository,
    );
    await ensurePermission.execute({
      workspaceId,
      userId: user.userId,
      permission: PERMISSIONS.WORKSPACE_SETTINGS_MANAGE,
      isSystemAdmin: user.isSystemAdmin,
    });

    const ext = MIME_TO_EXT[file.mimetype] ?? ".png";
    const key = `workspaces/${workspaceId}/icon${ext}`;

    const workspace = await this.workspaceRepository.findByIdIncludingSuspended(workspaceId);
    if (!workspace) throw new EntityNotFoundError("Workspace not found");

    if (workspace.icon && workspace.icon !== key) {
      await this.storage.delete(workspace.icon);
    }

    await this.storage.upload(file.buffer, key, file.mimetype);
    workspace.icon = key;
    await this.workspaceRepository.update(workspace);
    await this.auditBrandingImage(AuditAction.WORKSPACE_LOGO_UPDATED, workspace.getId(), user, { kind: "icon", mimeType: file.mimetype, size: file.size });

    const iconUrl = await this.storage.getPresignedUrl(key);
    return { icon: iconUrl };
  }

  @Delete(":slug/branding/icon")
  async deleteIcon(@Param("slug") slug: string, @CurrentUser() user: AuthUser) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    const ensurePermission = new EnsureWorkspacePermission(
      this.memberRepository,
    );
    await ensurePermission.execute({
      workspaceId,
      userId: user.userId,
      permission: PERMISSIONS.WORKSPACE_SETTINGS_MANAGE,
      isSystemAdmin: user.isSystemAdmin,
    });

    const workspace = await this.workspaceRepository.findByIdIncludingSuspended(workspaceId);
    if (!workspace) throw new EntityNotFoundError("Workspace not found");

    if (workspace.icon) {
      await this.storage.delete(workspace.icon);
      workspace.icon = null;
      await this.workspaceRepository.update(workspace);
      await this.auditBrandingImage(AuditAction.WORKSPACE_LOGO_REMOVED, workspace.getId(), user, { kind: "icon" });
    }

    return { icon: null };
  }

  /**
   * The export an import or preview reads: a multipart `file` or `url` (exactly one, with an
   * optional `password`), or, for JSON requests, the export object itself or `{ url, password? }`.
   * The file is decoded into a fresh temp directory, which is removed once `use` settles.
   */
  private async withImportSource<T>(
    req: Request,
    file: Express.Multer.File | undefined,
    body: any,
    cacheKey: string,
    use: (source: ImportSource) => Promise<T>,
  ): Promise<T> {
    const fields = body && typeof body === "object" ? body : {};
    const password = typeof fields.password === "string" ? fields.password : undefined;
    const url = typeof fields.url === "string" && fields.url.trim() ? fields.url.trim() : undefined;
    const multipart = req.is("multipart/form-data") === "multipart/form-data";

    if (multipart) {
      if (file && url) throw new DomainValidationError("Send either a file or a URL, not both");
      if (!file && !url) throw new DomainValidationError("Send an export file or a URL");
    }
    if (!file && !url) return use({ data: fields as WorkspaceExportData, source: "direct", decoded: null });

    const path = file ? file.path : await this.fetchExportFile(url!, cacheKey);
    const dir = await createDecodeDirectory();
    try {
      const decoded = await decodeExportStream(createReadStream(path), password, dir, IMPORT_LIMITS);
      return await use({ data: decoded.data as WorkspaceExportData, source: file ? "file" : "url", decoded });
    } finally {
      await removeDirectory(dir);
    }
  }

  /** Multer wrote the upload to a temp file; it is never kept past the request. */
  private async discardUpload(file: Express.Multer.File | undefined) {
    if (file?.path) await unlink(file.path).catch(() => undefined);
  }

  /** An export link downloaded to a temp file, reusing the one a preview already fetched (links are single use). */
  private async fetchExportFile(url: string, cacheKey: string): Promise<string> {
    const remembered = recallExportDownload(cacheKey, url);
    if (remembered) return remembered;
    const filePath = join(tmpdir(), `ohd-download-${randomBytes(12).toString("hex")}`);
    await downloadExportLink(url, filePath, {
      maxBytes: IMPORT_LIMITS.maxTotalBytes,
      timeoutMs: exportLinkTimeoutFromEnv(),
    });
    rememberExportDownload(cacheKey, url, filePath);
    return filePath;
  }

  private async resolveWorkspaceId(slug: string): Promise<string> {
    const workspace = await this.workspaceRepository.findBySlug(slug);
    if (!workspace) throw new EntityNotFoundError("Workspace not found");
    return workspace.getId();
  }
}
