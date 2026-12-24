import { Controller, Get, Inject, NotFoundException, Query } from '@nestjs/common';
import { Public } from '../../../../shared/nest/decorators/public.decorator';
import { TypeOrmWorkspaceRepository } from '../../typeorm/repositories/typeorm-workspace.repository';
import { StorageService } from '../../../../shared/domain/storage-service';
import { STORAGE_SERVICE } from '../../../../shared/shared.module';
import { isCustomDomainTrusted } from '../../../domain/services/workspace-custom-domain-trust';
import { workspaceLanguage } from '../../../domain/workspace-language';
import { effectivePalette } from '../../../domain/workspace-effective-palette';
import { WorkspaceFeatureAccess } from '../services/workspace-feature-access';
import { WorkspaceFrontendResolver } from '../../../../shared/infrastructure/workspace-frontend-resolver';
import { Workspace } from '../../../domain/entities/workspace';

@Controller('internal')
export class DomainCheckController {
  constructor(
    @Inject() private readonly workspaceRepository: TypeOrmWorkspaceRepository,
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
    private readonly features: WorkspaceFeatureAccess,
    private readonly frontendResolver: WorkspaceFrontendResolver,
  ) {}

  /** What answers on this address now, for each workspace that verified it (one at most). */
  private async statesOf(host: string) {
    const workspaces = (await this.workspaceRepository.findByCustomDomain(host.toLowerCase())).filter((w) => w.customDomainVerified);
    return Promise.all(workspaces.map(async (workspace) => ({ workspace, state: await this.features.stateOf(workspace) })));
  }

  @Public()
  @Get('check-domain')
  async checkDomain(@Query('domain') domain: string) {
    if (!domain) throw new NotFoundException();

    // A domain that only redirects needs its certificate as well
    if (!(await this.statesOf(domain)).some(({ state }) => state.kind !== 'off')) throw new NotFoundException();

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

    const states = await this.statesOf(host);
    const verified = states.filter(({ state }) => state.kind === 'serves').map(({ workspace }) => workspace);
    if (verified.length === 0) {
      // Its workspace is no longer served here: the page takes whoever comes to the same page there
      const moved = states.find(({ state }) => state.kind === 'redirects');
      if (!moved) throw new NotFoundException();
      return { workspaces: [], movedTo: { origin: this.frontendResolver.installation(), slug: moved.workspace.slug } };
    }

    const workspaceData = await Promise.all(
      verified.map(async (w) => w.isSuspended() ? this.suspendedDomainWorkspace(w) : ({
        slug: w.slug,
        name: w.name,
        palette: await effectivePalette(this.features, w),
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
