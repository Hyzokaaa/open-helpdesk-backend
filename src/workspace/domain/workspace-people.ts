import { WorkspaceRole } from './enums/workspace-role.enum';

/** The workspace's staff: who can be assigned, transferred to, follow as the team, or be a department agent. */
export const STAFF_ROLES: readonly WorkspaceRole[] = [WorkspaceRole.ADMIN, WorkspaceRole.SUPERVISOR, WorkspaceRole.AGENT];

/** One staff membership in a workspace of an account: a person counts once per workspace they are staff in. */
export interface AccountStaffMembership {
  userId: string;
  workspaceId: string;
  role: WorkspaceRole;
  /** Suspended in that workspace: keeps the role but cannot open it. */
  memberSuspended: boolean;
  /** The workspace itself is suspended (by an installation administrator). */
  workspaceSuspended: boolean;
}

/** A live workspace of an account (neither deleted nor suspended) and how many staff work in it. */
export interface AccountWorkspaceStaff {
  workspaceId: string;
  workspaceName: string;
  /** Admins, supervisors and agents not suspended there and whose account is active; 0 when there are none. */
  activeStaff: number;
}

/** Most people a picker shows at once; with nothing typed, the first ones by name. */
export const PEOPLE_LOOKUP_MAX = 20;

/** How many members the workspace has in each role, suspended ones included. */
export type WorkspaceMemberCounts = Record<WorkspaceRole, number>;

/** A person of the workspace as a response shows them: who, their role, and their photo signed to be shown. */
export interface WorkspacePersonView {
  userId: string;
  firstName: string;
  lastName: string;
  /** Null for a viewer who may not see the team's and other customers' addresses (a customer). */
  email: string | null;
  role: string;
  avatarUrl: string | null;
  /** The organization a contact belongs to, which tells namesakes apart where emails are not shown. */
  organizationName?: string | null;
}

/** A person of the workspace as pickers show them. */
export interface WorkspacePersonEntry {
  userId: string;
  firstName: string;
  lastName: string;
  email: string;
  role: WorkspaceRole;
  avatarKey: string | null;
  organizationName?: string | null;
}
