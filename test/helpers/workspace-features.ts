import { WorkspaceFeature, WorkspaceFeatures } from '../../src/workspace/domain/workspace-features';
import { WorkspaceFeatureAccess } from '../../src/workspace/infrastructure/nest/services/workspace-feature-access';
import { FakeIdGenerator } from '../mocks/fake-id-generator';
import { MockWorkspaceFeaturePauseRepository } from '../mocks/mock-workspace-feature-pause.repository';

export const REFUSAL_CODE = 'NOT_IN_THIS_WORKSPACE';

/** A provider that says no to some features, to change while a test runs; every workspace alike. */
export class FakeWorkspaceFeatures implements WorkspaceFeatures {
  constructor(public missing: WorkspaceFeature[] = []) {}

  async refusal(_workspaceId: string, feature: WorkspaceFeature) {
    return this.missing.includes(feature) ? { code: REFUSAL_CODE, message: `This workspace has no ${feature}` } : null;
  }
}

/** The app's own service over a provider, as when an extension registers one; without one, as the core alone. */
export function featureAccess(provider: WorkspaceFeatures | null = null, pauses = new MockWorkspaceFeaturePauseRepository()): WorkspaceFeatureAccess {
  const moduleRef = { get: () => { if (!provider) throw new Error('not registered'); return provider; } };
  const access = new WorkspaceFeatureAccess(moduleRef as never, new FakeIdGenerator('pause'), pauses as never);
  access.onModuleInit();
  return access;
}

/** The core alone: every workspace has every feature. */
export const EVERY_FEATURE = featureAccess();

export function without(...missing: WorkspaceFeature[]): WorkspaceFeatureAccess {
  return featureAccess(new FakeWorkspaceFeatures(missing));
}

