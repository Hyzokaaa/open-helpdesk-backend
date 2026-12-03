import { DataSource } from 'typeorm';
import { TypeOrmWorkspaceTicketReferenceRepository } from '../../../../workspace/infrastructure/typeorm/repositories/typeorm-workspace-ticket-reference.repository';
import { NO_TICKETS, organizationNeedsReference } from '../../../domain/organization-ticket-counts';
import { SqlOrganizationTicketCounts } from '../../typeorm/organization-ticket-counts.sql';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CurrentUser } from '../../../../shared/nest/decorators/current-user.decorator';
import { AuthUser } from '../../../../shared/nest/strategies/jwt.strategy';
import { UlidGenerator } from '../../../../shared/infrastructure/ulid-generator';
import { EntityNotFoundError } from '../../../../shared/domain/errors';
import { StorageService } from '../../../../shared/domain/storage-service';
import { STORAGE_SERVICE } from '../../../../shared/shared.module';
import { TypeOrmAuditLogRepository } from '../../../../audit-log/infrastructure/typeorm/repositories/typeorm-audit-log.repository';
import { CreateAuditLogEntry } from '../../../../audit-log/domain/services/audit-log-create';
import { AuditAction } from '../../../../audit-log/domain/enums/audit-action.enum';
import { AuditCategory } from '../../../../audit-log/domain/enums/audit-category.enum';
import { AuditLevel } from '../../../../audit-log/domain/enums/audit-level.enum';
import { CreateOrganization } from '../../../domain/services/organization-create';
import { UpdateOrganization } from '../../../domain/services/organization-update';
import { DeleteOrganization } from '../../../domain/services/organization-delete';
import { CreateOrganizationCommand } from '../../../application/commands/create-organization.command';
import { UpdateOrganizationCommand } from '../../../application/commands/update-organization.command';
import { DeleteOrganizationCommand } from '../../../application/commands/delete-organization.command';
import { ListOrganizationsQuery } from '../../../application/queries/list-organizations.query';
import { TypeOrmOrganizationRepository } from '../../typeorm/repositories/typeorm-organization.repository';
import { TypeOrmWorkspaceRepository } from '../../../../workspace/infrastructure/typeorm/repositories/typeorm-workspace.repository';
import { TypeOrmWorkspaceMemberRepository } from '../../../../workspace/infrastructure/typeorm/repositories/typeorm-workspace-member.repository';
import { EnsureWorkspacePermission } from '../../../../workspace/domain/services/workspace-ensure-permission';
import { PERMISSIONS } from '../../../../workspace/domain/permissions';
import { TypeOrmUserRepository } from '../../../../user/infrastructure/typeorm/repositories/typeorm-user.repository';
import { CreateOrganizationRequest } from '../dto/create-organization.request';
import { UpdateOrganizationRequest } from '../dto/update-organization.request';
import { imageUploadOptions, LOGO_IMAGE_MIMES } from '../../../../shared/infrastructure/nest/image-upload-options';

const MIME_TO_EXT: Record<string, string> = {
  'image/png': '.png',
  'image/svg+xml': '.svg',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
};

@Controller('workspaces/:slug/organizations')
export class OrganizationController {
  constructor(
    @Inject() private readonly organizationRepository: TypeOrmOrganizationRepository,
    @Inject() private readonly workspaceRepository: TypeOrmWorkspaceRepository,
    @Inject() private readonly memberRepository: TypeOrmWorkspaceMemberRepository,
    @Inject() private readonly idGenerator: UlidGenerator,
    @Inject() private readonly auditLogRepository: TypeOrmAuditLogRepository,
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
    @Inject() private readonly userRepository: TypeOrmUserRepository,
    @Inject() private readonly ticketReferenceRepository: TypeOrmWorkspaceTicketReferenceRepository,
    private readonly dataSource: DataSource,
  ) {}

  @Post()
  async create(
    @Param('slug') slug: string,
    @Body() body: CreateOrganizationRequest,
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    const ensurePermission = new EnsureWorkspacePermission(this.memberRepository);
    const service = new CreateOrganization(this.idGenerator, this.organizationRepository);
    const command = new CreateOrganizationCommand(service, ensurePermission);
    const result = await command.execute({
      name: body.name,
      description: body.description ?? null,
      domains: body.domains ?? [],
      reference: body.reference ?? null,
      workspaceId,
      userId: user.userId,
      isSystemAdmin: user.isSystemAdmin,
    });

    const auditLog = new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository);
    await auditLog.execute({
      action: AuditAction.ORGANIZATION_CREATED,
      entityType: 'organization',
      entityId: result.id,
      userId: user.userId,
      workspaceId,
      metadata: { name: body.name, domains: body.domains, ...(result.reference ? { reference: result.reference } : {}) },
      category: AuditCategory.CONFIG,
      level: AuditLevel.INFO,
      source: 'ui',
    });

    return result;
  }

  /** All the workspace's organizations, or with ?reference= only the one with that reference (in any case). */
  @Get()
  async list(
    @Param('slug') slug: string,
    @CurrentUser() user: AuthUser,
    @Query('reference') reference?: string,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    const ensurePermission = new EnsureWorkspacePermission(this.memberRepository);
    const query = new ListOrganizationsQuery(this.organizationRepository, ensurePermission);
    const orgs = await query.execute({
      workspaceId,
      userId: user.userId,
      isSystemAdmin: user.isSystemAdmin,
      reference: typeof reference === 'string' ? reference : undefined,
    });

    // Its tickets (open and all), and whether it lacks the code the workspace's references carry
    const ticketCounts = await new SqlOrganizationTicketCounts(this.dataSource).countsByOrganization(workspaceId);
    const referencesIncludeOrganization = (await this.ticketReferenceRepository.findByWorkspaceId(workspaceId))?.includeOrganization === true;
    return Promise.all(orgs.map(async (org) => ({
      ...org,
      logo: org.logo ? await this.storage.getPresignedUrl(org.logo) : null,
      memberCount: await this.memberRepository.countByOrganizationId(org.id),
      tickets: ticketCounts.get(org.id) ?? NO_TICKETS,
      needsReference: organizationNeedsReference(org.reference, referencesIncludeOrganization),
    })));
  }

  @Get(':id')
  async get(
    @Param('slug') slug: string,
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    const ensurePermission = new EnsureWorkspacePermission(this.memberRepository);
    await ensurePermission.execute({
      workspaceId,
      userId: user.userId,
      permission: PERMISSIONS.ORGANIZATION_VIEW,
      isSystemAdmin: user.isSystemAdmin,
    });

    const org = await this.organizationRepository.findById(id);
    if (!org || org.workspaceId !== workspaceId) throw new EntityNotFoundError('Organization not found');

    return {
      id: org.getId(),
      name: org.name,
      description: org.description,
      domains: org.domains,
      reference: org.reference,
      logo: org.logo ? await this.storage.getPresignedUrl(org.logo) : null,
    };
  }

  @Patch(':id')
  async update(
    @Param('slug') slug: string,
    @Param('id') id: string,
    @Body() body: UpdateOrganizationRequest,
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    const existing = await this.organizationRepository.findById(id);
    const ensurePermission = new EnsureWorkspacePermission(this.memberRepository);
    const service = new UpdateOrganization(this.organizationRepository);
    const command = new UpdateOrganizationCommand(service, ensurePermission);
    const result = await command.execute({
      id,
      name: body.name,
      description: body.description,
      notes: body.notes,
      domains: body.domains,
      reference: body.reference,
      workspaceId,
      userId: user.userId,
      isSystemAdmin: user.isSystemAdmin,
    });

    const auditLog = new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository);
    await auditLog.execute({
      action: AuditAction.ORGANIZATION_UPDATED,
      entityType: 'organization',
      entityId: id,
      userId: user.userId,
      workspaceId,
      metadata: {
        name: result.name,
        previousName: existing?.name,
        ...(existing && existing.reference !== result.reference ? { reference: result.reference, previousReference: existing.reference } : {}),
      },
      category: AuditCategory.CONFIG,
      level: AuditLevel.INFO,
      source: 'ui',
    });

    return result;
  }

  @Delete(':id')
  async remove(
    @Param('slug') slug: string,
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    const existing = await this.organizationRepository.findById(id);
    const ensurePermission = new EnsureWorkspacePermission(this.memberRepository);
    const service = new DeleteOrganization(this.organizationRepository);
    const command = new DeleteOrganizationCommand(service, ensurePermission);
    await command.execute({ id, workspaceId, userId: user.userId, isSystemAdmin: user.isSystemAdmin });

    const auditLog = new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository);
    await auditLog.execute({
      action: AuditAction.ORGANIZATION_DELETED,
      entityType: 'organization',
      entityId: id,
      userId: user.userId,
      workspaceId,
      metadata: { name: existing?.name },
      category: AuditCategory.CONFIG,
      level: AuditLevel.INFO,
      source: 'ui',
    });
  }

  @Post(':id/logo')
  @UseInterceptors(FileInterceptor('file', imageUploadOptions(1024 * 1024, LOGO_IMAGE_MIMES)))
  async uploadLogo(
    @Param('slug') slug: string,
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    const ensurePermission = new EnsureWorkspacePermission(this.memberRepository);
    await ensurePermission.execute({
      workspaceId,
      userId: user.userId,
      permission: PERMISSIONS.ORGANIZATION_MANAGE,
      isSystemAdmin: user.isSystemAdmin,
    });

    if (!file) throw new BadRequestException('No file uploaded');
    if (file.size > 1024 * 1024) throw new BadRequestException('Logo must be 1MB or less');

    const allowedMimes = ['image/png', 'image/svg+xml', 'image/jpeg', 'image/webp'];
    if (!allowedMimes.includes(file.mimetype)) {
      throw new BadRequestException('Logo must be PNG, SVG, JPEG, or WebP');
    }

    const org = await this.organizationRepository.findById(id);
    if (!org || org.workspaceId !== workspaceId) throw new EntityNotFoundError('Organization not found');

    const ext = MIME_TO_EXT[file.mimetype] ?? '.png';
    const key = `organizations/${id}/logo${ext}`;

    if (org.logo && org.logo !== key) {
      await this.storage.delete(org.logo);
    }

    await this.storage.upload(file.buffer, key, file.mimetype);
    org.logo = key;
    await this.organizationRepository.update(org);
    await this.audit(AuditAction.ORGANIZATION_LOGO_UPDATED, id, workspaceId, user, { name: org.name, mimeType: file.mimetype, size: file.size });

    return { logo: await this.storage.getPresignedUrl(key) };
  }

  @Delete(':id/logo')
  async deleteLogo(
    @Param('slug') slug: string,
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    const ensurePermission = new EnsureWorkspacePermission(this.memberRepository);
    await ensurePermission.execute({
      workspaceId,
      userId: user.userId,
      permission: PERMISSIONS.ORGANIZATION_MANAGE,
      isSystemAdmin: user.isSystemAdmin,
    });

    const org = await this.organizationRepository.findById(id);
    if (!org || org.workspaceId !== workspaceId) throw new EntityNotFoundError('Organization not found');

    if (org.logo) {
      await this.storage.delete(org.logo);
      org.logo = null;
      await this.organizationRepository.update(org);
      await this.audit(AuditAction.ORGANIZATION_LOGO_REMOVED, id, workspaceId, user, { name: org.name });
    }

    return { logo: null };
  }

  @Get(':id/members')
  async listMembers(
    @Param('slug') slug: string,
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    const ensurePermission = new EnsureWorkspacePermission(this.memberRepository);
    await ensurePermission.execute({
      workspaceId,
      userId: user.userId,
      permission: PERMISSIONS.ORGANIZATION_VIEW,
      isSystemAdmin: user.isSystemAdmin,
    });

    const org = await this.organizationRepository.findById(id);
    if (!org || org.workspaceId !== workspaceId) throw new EntityNotFoundError('Organization not found');

    const members = await this.memberRepository.findByOrganizationId(id);
    const userIds = members.map((m) => m.userId);
    const users = await Promise.all(userIds.map((uid) => this.userRepository.findById(uid)));

    return members.map((m, i) => ({
      userId: m.userId,
      firstName: users[i]?.firstName ?? '',
      lastName: users[i]?.lastName ?? '',
      email: users[i]?.email ?? '',
    }));
  }

  @Post(':id/members')
  async addMember(
    @Param('slug') slug: string,
    @Param('id') id: string,
    @Body() body: { userId: string },
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    const ensurePermission = new EnsureWorkspacePermission(this.memberRepository);
    await ensurePermission.execute({
      workspaceId,
      userId: user.userId,
      permission: PERMISSIONS.ORGANIZATION_MANAGE,
      isSystemAdmin: user.isSystemAdmin,
    });

    const org = await this.organizationRepository.findById(id);
    if (!org || org.workspaceId !== workspaceId) throw new EntityNotFoundError('Organization not found');

    const member = await this.memberRepository.findByWorkspaceAndUser(workspaceId, body.userId);
    if (!member) throw new EntityNotFoundError('Member not found in workspace');

    const previousOrganizationId = member.organizationId;
    member.organizationId = id;
    await this.memberRepository.update(member);

    if (previousOrganizationId !== id) {
      const target = await this.userRepository.findById(body.userId);
      await this.audit(AuditAction.ORGANIZATION_MEMBER_ADDED, id, workspaceId, user, {
        name: org.name,
        target: target?.email ?? body.userId,
        targetUserId: body.userId,
        ...(previousOrganizationId ? { previousOrganizationId } : {}),
      });
    }

    return { success: true };
  }

  @Delete(':id/members/:userId')
  async removeMember(
    @Param('slug') slug: string,
    @Param('id') id: string,
    @Param('userId') userId: string,
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    const ensurePermission = new EnsureWorkspacePermission(this.memberRepository);
    await ensurePermission.execute({
      workspaceId,
      userId: user.userId,
      permission: PERMISSIONS.ORGANIZATION_MANAGE,
      isSystemAdmin: user.isSystemAdmin,
    });

    const member = await this.memberRepository.findByWorkspaceAndUser(workspaceId, userId);
    if (!member) throw new EntityNotFoundError('Member not found');

    if (member.organizationId === id) {
      member.organizationId = null;
      await this.memberRepository.update(member);
      const [org, target] = await Promise.all([this.organizationRepository.findById(id), this.userRepository.findById(userId)]);
      await this.audit(AuditAction.ORGANIZATION_MEMBER_REMOVED, id, workspaceId, user, {
        name: org?.name ?? null,
        target: target?.email ?? userId,
        targetUserId: userId,
      });
    }

    return { success: true };
  }

  private async audit(action: AuditAction, organizationId: string, workspaceId: string, user: AuthUser, metadata: Record<string, unknown>): Promise<void> {
    await new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository).execute({
      action,
      entityType: 'organization',
      entityId: organizationId,
      userId: user.userId,
      workspaceId,
      metadata,
      category: AuditCategory.CONFIG,
      level: AuditLevel.INFO,
      source: 'ui',
    });
  }

  private async resolveWorkspaceId(slug: string): Promise<string> {
    const workspace = await this.workspaceRepository.findBySlug(slug);
    if (!workspace) throw new EntityNotFoundError('Workspace not found');
    return workspace.getId();
  }
}
