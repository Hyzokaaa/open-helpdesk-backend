import { Workspace } from './entities/workspace';
import { FeatureCheck, WorkspaceFeature } from './workspace-features';

/** The palette a workspace is shown in: its own while it has brand colours, the default (null) otherwise. */
export async function effectivePalette(features: FeatureCheck, workspace: Workspace): Promise<string | null> {
  if (!workspace.palette) return null;
  return (await features.isAvailable(workspace.getId(), WorkspaceFeature.BRAND_COLORS)) ? workspace.palette : null;
}
