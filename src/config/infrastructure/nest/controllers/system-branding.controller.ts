import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Patch,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { imageUploadOptions, LOGO_IMAGE_MIMES } from '../../../../shared/infrastructure/nest/image-upload-options';
import { CurrentUser } from '../../../../shared/nest/decorators/current-user.decorator';
import { AuthUser } from '../../../../shared/nest/strategies/jwt.strategy';
import { UlidGenerator } from '../../../../shared/infrastructure/ulid-generator';
import { StorageService } from '../../../../shared/domain/storage-service';
import { STORAGE_SERVICE } from '../../../../shared/shared.module';
import { AccessDeniedError, DomainValidationError } from '../../../../shared/domain/errors';
import { SystemBranding } from '../../../domain/entities/system-branding';
import { DEFAULT_AVATAR_STYLE } from '../../../domain/enums/avatar-style.enum';
import { parseAvatarStyle } from '../../../domain/services/avatar-style-parse';
import { TypeOrmSystemBrandingRepository } from '../../typeorm/repositories/typeorm-system-branding.repository';
import { TypeOrmAuditLogRepository } from '../../../../audit-log/infrastructure/typeorm/repositories/typeorm-audit-log.repository';
import { CreateAuditLogEntry } from '../../../../audit-log/domain/services/audit-log-create';
import { AuditAction } from '../../../../audit-log/domain/enums/audit-action.enum';
import { AuditCategory } from '../../../../audit-log/domain/enums/audit-category.enum';
import { AuditLevel } from '../../../../audit-log/domain/enums/audit-level.enum';

const APP_NAME_MAX_LENGTH = 50;
const APP_SUBTITLE_MAX_LENGTH = 30;
const HTML_REGEX = /<[^>]*>/;

const MIME_TO_EXT: Record<string, string> = {
  'image/png': '.png',
  'image/svg+xml': '.svg',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
};

@Controller('admin')
export class SystemBrandingController {
  constructor(
    @Inject() private readonly repository: TypeOrmSystemBrandingRepository,
    @Inject() private readonly idGenerator: UlidGenerator,
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
    @Inject() private readonly auditLogRepository: TypeOrmAuditLogRepository,
  ) {}

  private ensureAdmin(user: AuthUser) {
    if (!user.isSystemAdmin) throw new AccessDeniedError('System admin required');
  }

  private validateField(value: string | null | undefined, label: string, maxLength: number): string | null {
    if (value === null || value === undefined) return null;
    const trimmed = value.trim();
    if (trimmed === '') return null;
    if (trimmed.length > maxLength) throw new DomainValidationError(`${label} must be ${maxLength} characters or less`);
    if (HTML_REGEX.test(trimmed)) throw new DomainValidationError(`${label} must not contain HTML`);
    return trimmed;
  }

  @Get('branding')
  async get(@CurrentUser() user: AuthUser) {
    this.ensureAdmin(user);
    const branding = await this.repository.find();
    return {
      appName: branding?.appName ?? null,
      appSubtitle: branding?.appSubtitle ?? null,
      logo: branding?.logo ? await this.storage.getPresignedUrl(branding.logo) : null,
      icon: branding?.icon ? await this.storage.getPresignedUrl(branding.icon) : null,
      avatarStyle: branding?.avatarStyle ?? DEFAULT_AVATAR_STYLE,
    };
  }

  @Patch('branding')
  async update(
    @Body() body: { appName?: string | null; appSubtitle?: string | null; avatarStyle?: string | null },
    @CurrentUser() user: AuthUser,
  ) {
    this.ensureAdmin(user);
    const avatarStyle = body.avatarStyle === undefined ? undefined : parseAvatarStyle(body.avatarStyle);

    let branding = await this.repository.find();
    if (!branding) {
      branding = new SystemBranding({ id: this.idGenerator.create(), appName: null, appSubtitle: null, logo: null, icon: null });
    }

    if (body.appName !== undefined) {
      branding.appName = this.validateField(body.appName, 'App name', APP_NAME_MAX_LENGTH);
    }
    if (body.appSubtitle !== undefined) {
      branding.appSubtitle = this.validateField(body.appSubtitle, 'Subtitle', APP_SUBTITLE_MAX_LENGTH);
    }
    if (avatarStyle !== undefined) branding.avatarStyle = avatarStyle;

    await this.repository.save(branding);

    const auditLog = new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository);
    await auditLog.execute({
      action: AuditAction.SYSTEM_BRANDING_UPDATED,
      entityType: 'system',
      entityId: branding.id,
      userId: user.userId,
      workspaceId: null,
      metadata: { appName: branding.appName, appSubtitle: branding.appSubtitle, avatarStyle: branding.avatarStyle ?? DEFAULT_AVATAR_STYLE },
      category: AuditCategory.SYSTEM,
      level: AuditLevel.INFO,
      source: 'ui',
    });

    return {
      appName: branding.appName,
      appSubtitle: branding.appSubtitle,
      logo: branding.logo ? await this.storage.getPresignedUrl(branding.logo) : null,
      icon: branding.icon ? await this.storage.getPresignedUrl(branding.icon) : null,
      avatarStyle: branding.avatarStyle ?? DEFAULT_AVATAR_STYLE,
    };
  }

  @Post('branding/logo')
  @UseInterceptors(FileInterceptor('file', imageUploadOptions(1024 * 1024, LOGO_IMAGE_MIMES)))
  async uploadLogo(
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() user: AuthUser,
  ) {
    this.ensureAdmin(user);
    if (!file) throw new BadRequestException('No file uploaded');
    if (file.size > 1024 * 1024) throw new BadRequestException('Logo must be 1MB or less');

    const allowedMimes = ['image/png', 'image/svg+xml', 'image/jpeg', 'image/webp'];
    if (!allowedMimes.includes(file.mimetype)) {
      throw new BadRequestException('Logo must be PNG, SVG, JPEG, or WebP');
    }

    let branding = await this.repository.find();
    if (!branding) {
      branding = new SystemBranding({ id: this.idGenerator.create(), appName: null, appSubtitle: null, logo: null, icon: null });
    }

    const ext = MIME_TO_EXT[file.mimetype] ?? '.png';
    const key = `system/branding/logo${ext}`;

    if (branding.logo && branding.logo !== key) {
      await this.storage.delete(branding.logo);
    }

    await this.storage.upload(file.buffer, key, file.mimetype);
    branding.logo = key;
    await this.repository.save(branding);
    await this.auditBrandingImage(AuditAction.SYSTEM_LOGO_UPDATED, user, { kind: 'logo', mimeType: file.mimetype, size: file.size });

    return { logo: await this.storage.getPresignedUrl(key) };
  }

  @Delete('branding/logo')
  async deleteLogo(@CurrentUser() user: AuthUser) {
    this.ensureAdmin(user);

    const branding = await this.repository.find();
    if (branding?.logo) {
      await this.storage.delete(branding.logo);
      branding.logo = null;
      await this.repository.save(branding);
      await this.auditBrandingImage(AuditAction.SYSTEM_LOGO_REMOVED, user, { kind: 'logo' });
    }

    return { logo: null };
  }

  @Post('branding/icon')
  @UseInterceptors(FileInterceptor('file', imageUploadOptions(512 * 1024, LOGO_IMAGE_MIMES)))
  async uploadIcon(
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() user: AuthUser,
  ) {
    this.ensureAdmin(user);
    if (!file) throw new BadRequestException('No file uploaded');
    if (file.size > 512 * 1024) throw new BadRequestException('Icon must be 512KB or less');

    const allowedMimes = ['image/png', 'image/svg+xml', 'image/jpeg', 'image/webp'];
    if (!allowedMimes.includes(file.mimetype)) {
      throw new BadRequestException('Icon must be PNG, SVG, JPEG, or WebP');
    }

    let branding = await this.repository.find();
    if (!branding) {
      branding = new SystemBranding({ id: this.idGenerator.create(), appName: null, appSubtitle: null, logo: null, icon: null });
    }

    const ext = MIME_TO_EXT[file.mimetype] ?? '.png';
    const key = `system/branding/icon${ext}`;

    if (branding.icon && branding.icon !== key) {
      await this.storage.delete(branding.icon);
    }

    await this.storage.upload(file.buffer, key, file.mimetype);
    branding.icon = key;
    await this.repository.save(branding);
    await this.auditBrandingImage(AuditAction.SYSTEM_LOGO_UPDATED, user, { kind: 'icon', mimeType: file.mimetype, size: file.size });

    return { icon: await this.storage.getPresignedUrl(key) };
  }

  @Delete('branding/icon')
  async deleteIcon(@CurrentUser() user: AuthUser) {
    this.ensureAdmin(user);

    const branding = await this.repository.find();
    if (branding?.icon) {
      await this.storage.delete(branding.icon);
      branding.icon = null;
      await this.repository.save(branding);
      await this.auditBrandingImage(AuditAction.SYSTEM_LOGO_REMOVED, user, { kind: 'icon' });
    }

    return { icon: null };
  }

  /** The installation's logo and icon reach every page and email; an SVG is accepted, so a change is kept. */
  private async auditBrandingImage(action: AuditAction, user: AuthUser, metadata: Record<string, unknown>): Promise<void> {
    await new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository).execute({
      action,
      entityType: 'system',
      entityId: 'branding',
      userId: user.userId,
      workspaceId: null,
      metadata,
      category: AuditCategory.SYSTEM,
      level: metadata.mimeType === 'image/svg+xml' ? AuditLevel.WARNING : AuditLevel.INFO,
      source: 'ui',
    });
  }
}
