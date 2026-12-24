import { WorkspaceRole } from './enums/workspace-role.enum';

/** Published as 'workspace.member.removed' once someone is no longer in the workspace. */
export interface WorkspaceMemberRemovedEvent {
  workspaceId: string;
  userId: string;
  /** The role they had until they left. */
  role: WorkspaceRole;
}

/** Published as 'workspace.member.role-changed' when a member's role really changes (not when set to the same one). */
export interface WorkspaceMemberRoleChangedEvent {
  workspaceId: string;
  userId: string;
  previousRole: WorkspaceRole;
  role: WorkspaceRole;
  /** Who changed it. */
  actorId: string;
}

export const WORKSPACE_MEMBER_REMOVED_EVENT = 'workspace.member.removed';
export const WORKSPACE_MEMBER_ROLE_CHANGED_EVENT = 'workspace.member.role-changed';

/** Published as 'workspace.members.joined' when people come into a workspace: by invitation, added or imported. */
export interface WorkspaceMembersJoinedEvent {
  workspaceId: string;
  members: Array<{ userId: string; role: WorkspaceRole }>;
  /** Who brought them in, when someone added or imported them; none when they accepted an invitation. */
  actorId: string | null;
}

export const WORKSPACE_MEMBERS_JOINED_EVENT = 'workspace.members.joined';

/**
 * Published as 'workspace.members.added-silently' when people come into a workspace without its admins
 * being told: with the data of an imported workspace, or created by an integration that signs them in.
 * Same data as 'workspace.members.joined'; what has to follow every membership listens to both.
 */
export const WORKSPACE_MEMBERS_ADDED_SILENTLY_EVENT = 'workspace.members.added-silently';

/** Published as 'workspace.member.suspension-changed' when a member is suspended in a workspace or let back in. */
export interface WorkspaceMemberSuspensionChangedEvent {
  workspaceId: string;
  userId: string;
  suspended: boolean;
  /** Who changed it. */
  actorId: string;
}

export const WORKSPACE_MEMBER_SUSPENSION_CHANGED_EVENT = 'workspace.member.suspension-changed';
