import { Controller, Get, Inject, NotFoundException, Query, Res } from '@nestjs/common';
import { Response } from 'express';
import { Public } from '../../../../shared/nest/decorators/public.decorator';
import { StorageService } from '../../../../shared/domain/storage-service';
import { STORAGE_SERVICE } from '../../../../shared/shared.module';
import { fileDelivery } from '../../../../shared/infrastructure/file-delivery';
import { TypeOrmWorkspaceRepository } from '../../../../workspace/infrastructure/typeorm/repositories/typeorm-workspace.repository';
import { TypeOrmSystemBrandingRepository } from '../../typeorm/repositories/typeorm-system-branding.repository';
import { WorkspaceFeatureAccess } from '../../../../workspace/infrastructure/nest/services/workspace-feature-access';
import { FindBrandIcon } from '../../../domain/services/brand-icon-find';
import { GetBrandIconQuery } from '../../../application/queries/get-brand-icon.query';

/**
 * The brand icon at an address that does not expire, unlike the signed links of the rest of the
 * branding: an installed app (web manifest) and a home screen keep the address and ask it again.
 */
@Public()
@Controller('branding')
export class BrandIconController {
  constructor(
    @Inject() private readonly workspaceRepository: TypeOrmWorkspaceRepository,
    @Inject() private readonly systemBrandingRepository: TypeOrmSystemBrandingRepository,
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
    private readonly features: WorkspaceFeatureAccess,
  ) {}

  /** `host`: the address the web app is on, which may be a workspace's custom domain. */
  @Get('icon')
  async icon(@Query('host') host: string | undefined, @Res() res: Response) {
    const query = new GetBrandIconQuery(new FindBrandIcon(this.workspaceRepository, this.systemBrandingRepository, this.features));
    const key = await query.execute({ host: typeof host === 'string' ? host : null });
    const delivery = key ? fileDelivery(key) : null;
    if (!key || !delivery?.contentType.startsWith('image/') || !(await this.storage.stat(key))) throw new NotFoundException();

    // An icon may be an SVG: shown as an image it runs nothing, and opened on its own the
    // sandbox keeps any script in it from running on the API's origin
    res.setHeader('Content-Type', delivery.contentType);
    res.setHeader('Content-Disposition', 'inline');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
    // A new icon keeps the same address, so it is cached for a short while only
    res.setHeader('Cache-Control', 'public, max-age=3600');
    (await this.storage.getStream(key)).pipe(res);
  }
}
