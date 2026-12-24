import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { UlidGenerator } from '../../../../shared/infrastructure/ulid-generator';
import { FeatureCheck, ProvidedFeatureCheck, WORKSPACE_FEATURES, WorkspaceFeature, WorkspaceFeatures } from '../../../domain/workspace-features';
import { WorkspaceFeaturePause } from '../../../domain/entities/workspace-feature-pause';
import { Workspace } from '../../../domain/entities/workspace';
import { TrackWorkspaceFeaturePause } from '../../../domain/services/workspace-feature-pause-track';
import { CustomDomainState, CustomDomainStates, FindCustomDomainState } from '../../../domain/services/workspace-custom-domain-state';
import { TypeOrmWorkspaceFeaturePauseRepository } from '../../typeorm/repositories/typeorm-workspace-feature-pause.repository';

/**
 * The one place the app asks which features a workspace has: whatever an extension registered under
 * WORKSPACE_FEATURES says, or all of them, without a query, when none did (the core alone). Available
 * everywhere without importing a module (WorkspaceFeaturesModule is global).
 */
@Injectable()
export class WorkspaceFeatureAccess implements FeatureCheck, CustomDomainStates, OnModuleInit {
  private readonly logger = new Logger(WorkspaceFeatureAccess.name);
  private check = new ProvidedFeatureCheck(null);
  /** Whether some workspace may lack something: without a provider there is nothing to look at. */
  limited = false;

  constructor(
    private readonly moduleRef: ModuleRef,
    private readonly idGenerator: UlidGenerator,
    private readonly pauses: TypeOrmWorkspaceFeaturePauseRepository,
  ) {}

  onModuleInit(): void {
    try {
      this.check = new ProvidedFeatureCheck(this.moduleRef.get<WorkspaceFeatures>(WORKSPACE_FEATURES, { strict: false }));
      this.limited = true;
    } catch {
      this.logger.debug('No workspace features provider registered: every workspace has every feature');
    }
  }

  isAvailable(workspaceId: string, feature: WorkspaceFeature): Promise<boolean> {
    return this.check.isAvailable(workspaceId, feature);
  }

  ensureAvailable(workspaceId: string, feature: WorkspaceFeature): Promise<void> {
    return this.check.ensureAvailable(workspaceId, feature);
  }

  unavailable(workspaceId: string): Promise<WorkspaceFeature[]> {
    return this.check.unavailable(workspaceId);
  }

  /** The open pause of a feature the workspace has set up, noted or ended now if that changed. */
  async pauseOf(workspaceId: string, feature: WorkspaceFeature, now: Date = new Date()): Promise<WorkspaceFeaturePause | null> {
    return this.limited ? this.track().execute(workspaceId, feature, now) : null;
  }

  async stateOf(workspace: Workspace, now: Date = new Date()): Promise<CustomDomainState> {
    if (!this.limited) return workspace.customDomain && workspace.customDomainVerified ? { kind: 'serves' } : { kind: 'off' };
    return new FindCustomDomainState(this.track()).execute(workspace, now);
  }

  private track(): TrackWorkspaceFeaturePause {
    return new TrackWorkspaceFeaturePause(this.idGenerator, this.pauses, this.check);
  }
}
