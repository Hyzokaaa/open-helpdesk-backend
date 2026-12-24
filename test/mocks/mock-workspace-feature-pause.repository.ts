import { WorkspaceFeaturePause } from '../../src/workspace/domain/entities/workspace-feature-pause';
import { WorkspaceFeaturePauseRepository } from '../../src/workspace/domain/repositories/workspace-feature-pause.repository';
import { WorkspaceFeature } from '../../src/workspace/domain/workspace-features';

export class MockWorkspaceFeaturePauseRepository implements WorkspaceFeaturePauseRepository {
  pauses: WorkspaceFeaturePause[] = [];
  /** The SLA pauses whose time was taken off the tickets' clocks. */
  takenOffClocks: WorkspaceFeaturePause[] = [];

  async findOpen(workspaceId: string, feature: WorkspaceFeature): Promise<WorkspaceFeaturePause | null> {
    return this.pauses.find((p) => p.workspaceId === workspaceId && p.feature === feature && !p.endedAt) ?? null;
  }

  async open(pause: WorkspaceFeaturePause): Promise<void> {
    if (!(await this.findOpen(pause.workspaceId, pause.feature))) this.pauses.push(pause);
  }

  async close(pause: WorkspaceFeaturePause, endedAt: Date): Promise<void> {
    pause.endedAt ??= endedAt;
  }

  async closeForSla(pause: WorkspaceFeaturePause, endedAt: Date): Promise<void> {
    if (pause.endedAt) return;
    pause.endedAt = endedAt;
    this.takenOffClocks.push(pause);
  }
}
