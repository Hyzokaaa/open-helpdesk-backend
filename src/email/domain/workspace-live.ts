import { WorkspaceRepository } from '../../workspace/domain/repositories/workspace.repository';

/**
 * Whether a workspace's events may still reach anyone (emails, in-app notices): a suspended or
 * deleted one sends nothing. The repository finds only live workspaces by id.
 */
export async function workspaceIsLive(workspaces: Pick<WorkspaceRepository, 'findById'>, workspaceId: string): Promise<boolean> {
  return !!(await workspaces.findById(workspaceId));
}
