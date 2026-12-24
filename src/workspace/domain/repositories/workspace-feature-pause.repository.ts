import { WorkspaceFeature } from '../workspace-features';
import { WorkspaceFeaturePause } from '../entities/workspace-feature-pause';

export interface WorkspaceFeaturePauseRepository {
  /** The one that has not ended; null when there is none. */
  findOpen(workspaceId: string, feature: WorkspaceFeature): Promise<WorkspaceFeaturePause | null>;
  /** Adds it unless one of the same feature is open already (another request was first). */
  open(pause: WorkspaceFeaturePause): Promise<void>;
  /** Ends it; does nothing when it had ended. */
  close(pause: WorkspaceFeaturePause, endedAt: Date): Promise<void>;
  /**
   * Ends an SLA pause and, in the same step, takes its time off the clocks of the tickets that were
   * open during it, so their deadlines move that much later. Once per pause.
   */
  closeForSla(pause: WorkspaceFeaturePause, endedAt: Date): Promise<void>;
}
