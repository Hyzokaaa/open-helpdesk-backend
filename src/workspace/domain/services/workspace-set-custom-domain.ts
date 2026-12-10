import { randomBytes } from 'crypto';
import { AccessDeniedError, DomainValidationError, EntityNotFoundError } from '../../../shared/domain/errors';
import { Workspace } from '../entities/workspace';
import { WorkspaceRepository } from '../repositories/workspace.repository';

import { claimOfCustomDomain } from './workspace-custom-domain-trust';
interface SetCustomDomainProps {
  workspaceId: string;
  domain: string | null;
  /** Marks the domain verified without the DNS proof. Only system admins may ask for it. */
  autoVerify?: boolean;
  isSystemAdmin?: boolean;
}

export const DOMAIN_REGEX = /^(?!-)[a-zA-Z0-9-]{1,63}(?<!-)(\.[a-zA-Z0-9-]{1,63})*\.[a-zA-Z]{2,}$/;

export class SetCustomDomain {
  constructor(
    private readonly repository: WorkspaceRepository,
    private readonly primaryHost: string = '',
  ) {}

  async execute(props: SetCustomDomainProps): Promise<Workspace> {
    if (props.autoVerify && !props.isSystemAdmin) {
      throw new AccessDeniedError('Only system administrators can skip the DNS verification of a custom domain');
    }

    const workspace = await this.repository.findById(props.workspaceId);
    if (!workspace) throw new EntityNotFoundError('Workspace not found');

    if (props.domain === null) {
      workspace.customDomain = null;
      workspace.customDomainVerified = false;
      workspace.domainVerificationToken = null;
      workspace.customDomainCheckFailures = 0;
      workspace.customDomainFailingSince = null;
      await this.repository.update(workspace);
      return workspace;
    }

    const domain = props.domain.toLowerCase().trim();
    if (!DOMAIN_REGEX.test(domain)) {
      throw new DomainValidationError('Invalid domain format');
    }

    if (this.primaryHost && this.primaryHost === domain) {
      throw new DomainValidationError(`"${domain}" is the platform's own URL and cannot be used as a custom domain. Use a different hostname (e.g. helpdesk.yourcompany.com).`);
    }

    // One domain, one workspace: whoever proved it theirs keeps it (an unproven claim blocks nobody),
    // unless it lost it (in the bin, or its domain no longer points here): then whoever proves it next
    const holder = await this.repository.findVerifiedCustomDomainHolder(domain);
    const claim = claimOfCustomDomain(holder, workspace.getId());
    if (claim === 'taken') throw new DomainValidationError('This domain is already used by another workspace');
    if (claim === 'release' && props.autoVerify) await this.repository.releaseCustomDomain(holder!.id);

    workspace.customDomain = domain;
    workspace.customDomainVerified = !!props.autoVerify;
    workspace.domainVerificationToken = props.autoVerify ? null : `oh-verify=${randomBytes(16).toString('hex')}`;
    workspace.customDomainCheckFailures = 0;
    workspace.customDomainFailingSince = null;
    await this.repository.update(workspace);
    return workspace;
  }
}
