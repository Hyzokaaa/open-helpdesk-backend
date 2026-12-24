import { Injectable, Inject } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmWorkspaceRepository } from '../../workspace/infrastructure/typeorm/repositories/typeorm-workspace.repository';
import { WorkspaceFeatureAccess } from '../../workspace/infrastructure/nest/services/workspace-feature-access';
import { WorkspaceLinks } from '../domain/workspace-links';

import { isCustomDomainTrusted } from '../../workspace/domain/services/workspace-custom-domain-trust';
@Injectable()
export class WorkspaceFrontendResolver {
  private readonly frontendUrl: string;

  constructor(
    @Inject() private readonly workspaceRepository: TypeOrmWorkspaceRepository,
    private readonly config: ConfigService,
    private readonly features: WorkspaceFeatureAccess,
  ) {
    this.frontendUrl = config.get('FRONTEND_URL', 'http://localhost:5173');
  }

  /**
   * Where a workspace's links start: its own domain while it is served on it, verified and pointing here;
   * the installation's address otherwise, so links keep opening while the domain is down (after
   * the checks distrust it), and go back to the domain by themselves once it works again.
   */
  async resolve(workspaceId: string): Promise<string> {
    const workspace = await this.workspaceRepository.findById(workspaceId);
    if (workspace?.customDomain && isCustomDomainTrusted(workspace) && (await this.features.stateOf(workspace)).kind === 'serves') {
      return `https://${workspace.customDomain}`;
    }
    return this.frontendUrl;
  }

  /** The links of a workspace's emails and notices: short on its own verified domain, with its slug elsewhere. */
  async links(workspaceId: string, slug: string): Promise<WorkspaceLinks> {
    const base = await this.resolve(workspaceId);
    return new WorkspaceLinks(base, slug, base !== this.frontendUrl);
  }

  /** The full address of one of the app's paths about a workspace (short on its own domain), or about none. */
  async pageUrl(workspaceId: string | null, path: string): Promise<string> {
    if (!workspaceId) return `${this.frontendUrl}${path}`;
    const workspace = await this.workspaceRepository.findById(workspaceId);
    if (!workspace) return `${this.frontendUrl}${path}`;
    return (await this.links(workspaceId, workspace.slug)).page(path);
  }

  /** The installation's own address, for what is about no workspace. */
  installation(): string {
    return this.frontendUrl;
  }
}
