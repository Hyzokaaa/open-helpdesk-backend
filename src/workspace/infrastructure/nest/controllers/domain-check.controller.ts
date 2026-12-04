import { Controller, Get, Inject, NotFoundException, Query } from '@nestjs/common';
import { Public } from '../../../../shared/nest/decorators/public.decorator';
import { TypeOrmWorkspaceRepository } from '../../typeorm/repositories/typeorm-workspace.repository';
import { StorageService } from '../../../../shared/domain/storage-service';
import { STORAGE_SERVICE } from '../../../../shared/shared.module';
import { isCustomDomainTrusted } from '../../../domain/services/workspace-custom-domain-trust';
import { workspaceLanguage } from '../../../domain/workspace-language';
import { Workspace } from '../../../domain/entities/workspace';

@Controller('internal')
export class DomainCheckController {
  constructor(
    @Inject() private readonly workspaceRepository: TypeOrmWorkspaceRepository,
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
  ) {}

  @Public()
  @Get('check-domain')
  async checkDomain(@Query('domain') domain: string) {
    if (!domain) throw new NotFoundException();

    const workspaces = await this.workspaceRepository.findByCustomDomain(domain.toLowerCase());
    const verified = workspaces.filter((w) => w.customDomainVerified);
    if (verified.length === 0) throw new NotFoundException();

    return { ok: true };
  }

  @Public()
  @Get('default-workspace')
  async defaultWorkspace() {
    const all = await this.workspaceRepository.findAll();
    if (all.length !== 1) throw new NotFoundException();
    return { slug: all[0].slug, name: all[0].name };
  }

  @Public()
  @Get('resolve-domain')
  async resolveDomain(@Query('host') host: string) {
    if (!host) throw new NotFoundException();

    const workspaces = await this.workspaceRepository.findByCustomDomain(host.toLowerCase());
    const verified = workspaces.filter((w) => w.customDomainVerified);
    if (verified.length === 0) throw new NotFoundException();

    const workspaceData = await Promise.all(
      verified.map(async (w) => w.isSuspended() ? this.suspendedDomainWorkspace(w) : ({
        slug: w.slug,
        name: w.name,
        palette: w.palette,
        appName: w.appName,
        appSubtitle: w.appSubtitle,
        logo: w.logo ? await this.storage.getPresignedUrl(w.logo) : null,
        icon: w.icon ? await this.storage.getPresignedUrl(w.icon) : null,
        // What the domain shows someone signed out: the portal, or sign-in and maybe the articles
        portalEnabled: w.portalEnabled,
        publicKbEnabled: w.publicKbEnabled,
        // Whether the installation hands sessions over to this domain (#37): its DNS still points here
        sessionHandoff: isCustomDomainTrusted(w),
        // The language its sign-in page and portal start in, before the browser's; null when not picked
        defaultLanguage: workspaceLanguage(w),
      })),
    );

    return { workspaces: workspaceData };
  }

  /**
   * A suspended workspace on its domain: enough for the pages to say it is not available, none of
   * its branding (its name, logo or colours on the sign-in page could be what got it suspended).
   */
  private suspendedDomainWorkspace(w: Workspace) {
    return {
      slug: w.slug, name: '', palette: null, appName: null, appSubtitle: null, logo: null, icon: null,
      portalEnabled: w.portalEnabled, publicKbEnabled: w.publicKbEnabled, sessionHandoff: isCustomDomainTrusted(w),
      defaultLanguage: workspaceLanguage(w), suspended: true,
    };
  }
}
