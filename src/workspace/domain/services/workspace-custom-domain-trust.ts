import { Workspace } from '../entities/workspace';

/** Daily checks in a row a verified domain may fail before sessions stop being handed over to it. */
export const CUSTOM_DOMAIN_FAILURES_BEFORE_DISTRUST = 3;

/**
 * Whether the installation may hand a signed-in session over to the workspace's domain. A domain
 * that stopped pointing here may belong to someone else by now, so after several failed checks
 * it no longer receives sessions; everything else on it keeps working.
 */
/** The workspace that verified a domain, as far as taking it over is concerned. */
export interface CustomDomainHolder {
  id: string;
  name: string;
  slug: string;
  /** In the bin (soft-deleted), not purged yet. */
  deleted: boolean;
  checkFailures: number;
}

/**
 * What a workspace may do with a domain another one verified: nobody holds it ('free'), it is its
 * own ('own'), the holder lost it ('release': the holder is in the bin, or its domain stopped
 * pointing here long enough to be distrusted, so whoever proves the DNS now keeps it), or it is
 * somebody else's ('taken').
 */
export function claimOfCustomDomain(holder: CustomDomainHolder | null, workspaceId: string): 'free' | 'own' | 'release' | 'taken' {
  if (!holder) return 'free';
  if (holder.id === workspaceId) return 'own';
  if (holder.deleted || holder.checkFailures >= CUSTOM_DOMAIN_FAILURES_BEFORE_DISTRUST) return 'release';
  return 'taken';
}

export function isCustomDomainTrusted(workspace: Workspace): boolean {
  return workspace.customDomainVerified && workspace.customDomainCheckFailures < CUSTOM_DOMAIN_FAILURES_BEFORE_DISTRUST;
}
