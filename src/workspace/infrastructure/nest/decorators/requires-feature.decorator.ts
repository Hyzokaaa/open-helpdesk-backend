import { SetMetadata } from '@nestjs/common';
import { WorkspaceFeature } from '../../../domain/workspace-features';

export const REQUIRED_FEATURE = 'requiredWorkspaceFeature';
export const WITHOUT_FEATURE = 'allowedWithoutWorkspaceFeature';

/**
 * This route, or every route of this controller, only works in a workspace that has the feature
 * (WorkspaceFeatureInterceptor). The workspace is the one in the path (`:slug`), the API key's, or the
 * body's `workspaceSlug`.
 */
export const RequiresFeature = (feature: WorkspaceFeature) => SetMetadata(REQUIRED_FEATURE, feature);

/** A route of a feature that works without it, and why: reading what is kept, or taking it away. */
export const AllowedWithoutFeature = (reason: string) => SetMetadata(WITHOUT_FEATURE, reason);
