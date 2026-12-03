import { WorkspaceMember } from './entities/workspace-member';
import { WorkspaceRole } from './enums/workspace-role.enum';

/**
 * Why a workspace's admins may not change a person's own settings (preferences, sign-in email):
 * they are someone else's to decide too. Null when the workspace may.
 */
export type PersonLockReason = 'other-workspaces' | 'workspace-admin' | 'system-admin';

/**
 * Those settings are the person's everywhere, so a workspace's admins change them only when this
 * workspace is the only one they are in, they are not an admin in it, and they are not a system
 * admin: nobody with authority elsewhere is changed from here. The person and the system admins
 * always can.
 */
export function personLockReason(memberships: WorkspaceMember[], workspaceId: string, isSystemAdmin: boolean): PersonLockReason | null {
  if (isSystemAdmin) return 'system-admin';
  if (memberships.length !== 1 || memberships[0].workspaceId !== workspaceId) return 'other-workspaces';
  if (memberships[0].role === WorkspaceRole.ADMIN) return 'workspace-admin';
  return null;
}

/** Whether a workspace's admins may change a person's own settings; see personLockReason. */
export function workspaceManagesPerson(memberships: WorkspaceMember[], workspaceId: string, isSystemAdmin: boolean): boolean {
  return personLockReason(memberships, workspaceId, isSystemAdmin) === null;
}
