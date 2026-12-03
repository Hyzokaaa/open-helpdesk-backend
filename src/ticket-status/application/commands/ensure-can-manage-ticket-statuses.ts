import { EnsureWorkspacePermission } from '../../../workspace/domain/services/workspace-ensure-permission';
import { PERMISSIONS } from '../../../workspace/domain/permissions';

export interface ManagerProps {
  workspaceId: string;
  userId: string;
  isSystemAdmin: boolean;
}

/** Statuses are managed with the workspace's settings, as ticket references are. */
export async function ensureCanManageTicketStatuses(ensurePermission: EnsureWorkspacePermission, props: ManagerProps): Promise<void> {
  await ensurePermission.execute({
    workspaceId: props.workspaceId,
    userId: props.userId,
    permission: PERMISSIONS.WORKSPACE_SETTINGS_MANAGE,
    isSystemAdmin: props.isSystemAdmin,
  });
}
