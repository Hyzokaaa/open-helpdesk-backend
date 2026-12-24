import { WorkspaceRepository } from '../../../workspace/domain/repositories/workspace.repository';
import { CustomDomainStates } from '../../../workspace/domain/services/workspace-custom-domain-state';
import { SystemBrandingRepository } from '../repositories/system-branding.repository';

/**
 * The stored key of the icon an address shows, the same one the web app puts in the tab: on a
 * workspace's verified custom domain, that workspace's own icon (the first one there with any
 * branding of its own); anywhere else, or when that workspace has no icon, the installation's.
 * Null when neither has one, and the address shows Open Helpdesk's.
 */
export class FindBrandIcon {
  constructor(
    private readonly workspaces: WorkspaceRepository,
    private readonly systemBranding: SystemBrandingRepository,
    private readonly domains: CustomDomainStates,
  ) {}

  async execute(host: string | null): Promise<string | null> {
    const workspace = host ? await this.domainWorkspace(host.trim().toLowerCase()) : null;
    if (workspace?.icon) return workspace.icon;
    return (await this.systemBranding.find())?.icon ?? null;
  }

  private async domainWorkspace(host: string) {
    const workspaces = await this.workspaces.findByCustomDomain(host);
    // A suspended workspace's icon is not shown: the installation's stands in
    const branded = workspaces.find((w) => w.customDomainVerified && !w.isSuspended() && (w.appName || w.appSubtitle || w.logo || w.icon));
    return branded && (await this.domains.stateOf(branded)).kind === 'serves' ? branded : null;
  }
}
