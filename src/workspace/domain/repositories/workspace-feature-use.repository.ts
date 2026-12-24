import { WorkspaceFeatureUse } from '../workspace-feature-use';

export interface WorkspaceFeatureUseRepository {
  /** By workspace id, in the order of WorkspaceFeature; a feature a workspace has nothing of is not in its list. */
  findByWorkspaceIds(workspaceIds: string[], now: Date): Promise<Map<string, WorkspaceFeatureUse[]>>;
}
