import { DomainError } from '../../shared/domain/errors';

/**
 * Parts of the app that an installation may leave out of some workspaces. A new one is a key here, the
 * guard where it is used (@RequiresFeature on its routes; FeatureCheck elsewhere) and its places in
 * test/unit/workspace/workspace-features-coverage.spec.ts, which fails until they are declared.
 */
export enum WorkspaceFeature {
  CUSTOM_DOMAIN = 'custom-domain',
  /** The workspace's colours; its logo and its name are not part of it. */
  BRAND_COLORS = 'brand-colors',
  /** Its own wording for the emails customers get, of the workspace and of each mailbox; the footer is not part of it. */
  EMAIL_TEMPLATES = 'email-templates',
  SLA = 'sla',
  SURVEYS = 'surveys',
  CUSTOM_FIELDS = 'custom-fields',
  /** API keys and all they open, signing in through the API included. */
  API = 'api',
  WEBHOOKS = 'webhooks',
  AI = 'ai',
}

/** Why a workspace does not have a feature: a stable code for the client, and an English message. */
export interface WorkspaceFeatureRefusal {
  code: string;
  message: string;
}

/**
 * Optional extension point: which features each workspace has. The core registers no provider: without
 * one, every workspace has them all. Nothing of a feature is ever deleted because it is not available:
 * it stops working, stays readable and exportable, and works again as it was.
 */
export const WORKSPACE_FEATURES = 'WORKSPACE_FEATURES';

export interface WorkspaceFeatures {
  /** Null when the workspace has the feature now; otherwise why not. */
  refusal(workspaceId: string, feature: WorkspaceFeature): Promise<WorkspaceFeatureRefusal | null>;
}

/** Emitted by the provider when what some workspace has may have changed. */
export const WORKSPACE_FEATURES_CHANGED_EVENT = 'workspace.features-changed';

/** What the parts of the app that use a feature ask. */
export interface FeatureCheck {
  isAvailable(workspaceId: string, feature: WorkspaceFeature): Promise<boolean>;
  /** Refuses with WorkspaceFeatureUnavailableError when the workspace does not have it. */
  ensureAvailable(workspaceId: string, feature: WorkspaceFeature): Promise<void>;
}

/**
 * The workspace does not have this feature. Answered as a 403 with errorCode and feature. Not an
 * AccessDeniedError: an integration that keeps trying would fill the audit log with refusals.
 */
export class WorkspaceFeatureUnavailableError extends DomainError {
  constructor(refusal: WorkspaceFeatureRefusal, readonly feature: WorkspaceFeature) {
    super(refusal.message, refusal.code);
  }
}

/** The check over a provider; without one (null) every workspace has every feature. */
export class ProvidedFeatureCheck implements FeatureCheck {
  constructor(private readonly provider: WorkspaceFeatures | null) {}

  async isAvailable(workspaceId: string, feature: WorkspaceFeature): Promise<boolean> {
    return !this.provider || !(await this.provider.refusal(workspaceId, feature));
  }

  async ensureAvailable(workspaceId: string, feature: WorkspaceFeature): Promise<void> {
    const refusal = this.provider ? await this.provider.refusal(workspaceId, feature) : null;
    if (refusal) throw new WorkspaceFeatureUnavailableError(refusal, feature);
  }

  /** The features this workspace does not have, for its pages to say so. */
  async unavailable(workspaceId: string): Promise<WorkspaceFeature[]> {
    if (!this.provider) return [];
    const missing: WorkspaceFeature[] = [];
    for (const feature of Object.values(WorkspaceFeature)) {
      if (!(await this.isAvailable(workspaceId, feature))) missing.push(feature);
    }
    return missing;
  }
}
