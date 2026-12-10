import { Workspace } from './entities/workspace';

/** Which workspaces the installation's directory shows. Deleted ones are in Administration → Deleted items. */
export enum WorkspaceDirectoryStatus {
  ALL = 'all',
  ACTIVE = 'active',
  SUSPENDED = 'suspended',
}

/** Whose workspaces: all of them, or only those the admin asking is not a member of. */
export enum WorkspaceDirectoryMembership {
  ALL = 'all',
  OTHERS = 'others',
}

export enum WorkspaceDirectorySortField {
  NAME = 'name',
  SLUG = 'slug',
  CREATED_AT = 'createdAt',
  OWNER_NAME = 'ownerName',
  MEMBER_COUNT = 'memberCount',
  TICKET_COUNT = 'ticketCount',
}

export interface WorkspaceDirectoryFilter {
  /** Text to find in the name, address (slug), custom domain or owner's name. */
  search?: string;
  /** Workspaces left out: those the admin asking is already a member of, when only the others are wanted. */
  excludeIds?: string[];
  status: WorkspaceDirectoryStatus;
  sortBy: WorkspaceDirectorySortField;
  sortOrder: 'asc' | 'desc';
  page: number;
  limit: number;
}

/** A workspace as the directory lists it, with what is counted for it in the same query. */
export interface WorkspaceDirectoryEntry {
  workspace: Workspace;
  ownerName: string | null;
  memberCount: number;
  ticketCount: number;
  createdAt: Date | null;
}
