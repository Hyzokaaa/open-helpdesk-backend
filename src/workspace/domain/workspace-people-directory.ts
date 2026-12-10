import { WorkspaceMember } from './entities/workspace-member';
import { WorkspaceRole } from './enums/workspace-role.enum';

/** Which of the staff the Members page shows. */
export enum StaffDirectoryStatus {
  ALL = 'all',
  ACTIVE = 'active',
  SUSPENDED = 'suspended',
}

export enum StaffDirectorySortField {
  NAME = 'name',
  EMAIL = 'email',
  ROLE = 'role',
  /** When they joined the workspace: the newest first shows who just came in. */
  JOINED_AT = 'joinedAt',
}

export interface StaffDirectoryFilter {
  /** Text to find in the name or email. */
  search?: string;
  /** One staff role, or all of them. */
  role?: WorkspaceRole;
  status: StaffDirectoryStatus;
  sortBy: StaffDirectorySortField;
  sortOrder: 'asc' | 'desc';
  page: number;
  limit: number;
}

/** How a contact came: created from an email they sent, or invited. */
export enum ContactDirectoryOrigin {
  ALL = 'all',
  EMAIL = 'email',
  INVITED = 'invited',
}

export enum ContactDirectorySortField {
  NAME = 'name',
  EMAIL = 'email',
  ORGANIZATION = 'organization',
  ORIGIN = 'origin',
  JOINED_AT = 'joinedAt',
}

export interface ContactDirectoryFilter {
  /** Text to find in the name or email. */
  search?: string;
  organizationId?: string;
  origin: ContactDirectoryOrigin;
  /** Only those no email goes to. */
  emailsStopped: boolean;
  sortBy: ContactDirectorySortField;
  sortOrder: 'asc' | 'desc';
  page: number;
  limit: number;
}

/** A person of the workspace as a directory page lists them: the membership and what the user adds. */
/** Everyone in the workspace, any role, by name: the public API's member list. */
export interface MemberDirectoryFilter {
  /** Text to find in the name or email. */
  search?: string;
  /** One role, or all of them. */
  role?: WorkspaceRole;
  page: number;
  limit: number;
}

export interface WorkspacePersonRow {
  member: WorkspaceMember;
  firstName: string;
  lastName: string;
  email: string;
  avatarKey: string | null;
  autoCreated: boolean;
  organizationName: string | null;
  /** When they joined the workspace. */
  joinedAt: Date | null;
}
