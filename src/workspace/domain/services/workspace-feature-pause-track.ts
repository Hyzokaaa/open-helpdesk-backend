import { IdGenerator } from '../../../shared/domain/id-generator';
import { WorkspaceFeaturePause } from '../entities/workspace-feature-pause';
import { WorkspaceFeaturePauseRepository } from '../repositories/workspace-feature-pause.repository';
import { FeatureCheck, WorkspaceFeature } from '../workspace-features';

/**
 * Brings what is kept about a feature's pause up to date with what the workspace has now, and returns
 * the open pause (null when the workspace has the feature). A pause counts from the first time it is
 * noticed. Ask only for a feature the workspace has set up: there is nothing to pause otherwise.
 */
export class TrackWorkspaceFeaturePause {
  constructor(
    private readonly idGenerator: IdGenerator,
    private readonly repository: WorkspaceFeaturePauseRepository,
    private readonly features: FeatureCheck,
  ) {}

  async execute(workspaceId: string, feature: WorkspaceFeature, now: Date = new Date()): Promise<WorkspaceFeaturePause | null> {
    const available = await this.features.isAvailable(workspaceId, feature);
    const open = await this.repository.findOpen(workspaceId, feature);
    if (available) {
      if (!open) return null;
      if (feature === WorkspaceFeature.SLA) await this.repository.closeForSla(open, now);
      else await this.repository.close(open, now);
      return null;
    }
    if (open) return open;
    await this.repository.open(new WorkspaceFeaturePause({ id: this.idGenerator.create(), workspaceId, feature, startedAt: now }));
    return this.repository.findOpen(workspaceId, feature);
  }
}
