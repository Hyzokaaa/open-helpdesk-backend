import { DomainValidationError } from '../../../shared/domain/errors';
import { StorageService } from '../../../shared/domain/storage-service';
import { WorkspacePersonRow } from '../../domain/workspace-people-directory';
import { EmailsDisabledReason } from '../../domain/entities/workspace-member';

/** A member as the Members and Contacts pages list them. */
export interface MemberListItem {
  id: string;
  userId: string;
  email: string;
  firstName: string;
  lastName: string;
  role: string;
  autoCreated: boolean;
  organizationId: string | null;
  avatarUrl: string | null;
  /** No email goes to them from this workspace, and who stopped it. */
  emailsDisabled: boolean;
  emailsDisabledReason: EmailsDisabledReason | null;
  /** Suspended in this workspace. */
  suspended: boolean;
}

/** A directory row of Members or Contacts: the member, with the organization's name and the photo signed. */
export interface WorkspacePersonListItem extends MemberListItem {
  organizationName: string | null;
  /** When they joined the workspace (ISO). */
  joinedAt: string | null;
}

/** A directory page as asked for (`?q=&sort=&order=&page=&limit=` and each page's filters), before checking. */
export interface PeopleDirectoryRequest {
  search?: string;
  sortBy?: string;
  sortOrder?: string;
  page: number;
  limit: number;
}

export const oneOf = <T extends string>(values: Record<string, T>, value: string | undefined, fallback: T, code: string): T => {
  if (value === undefined || value === '') return fallback;
  if (!(Object.values(values) as string[]).includes(value)) throw new DomainValidationError(`Unknown value "${value}"`, code);
  return value as T;
};

/** Search, order and page from a request: text sorts A→Z by default, dates newest first. */
export function peoplePaging<F extends string>(request: PeopleDirectoryRequest, sortBy: F, dateSorts: F[]) {
  return {
    search: request.search?.trim().slice(0, 200) || undefined,
    sortBy,
    sortOrder: (request.sortOrder === 'asc' || request.sortOrder === 'desc'
      ? request.sortOrder
      : dateSorts.includes(sortBy) ? 'desc' : 'asc') as 'asc' | 'desc',
    page: Math.max(1, request.page),
    limit: Math.min(100, Math.max(1, request.limit)),
  };
}

export async function toPersonListItem(row: WorkspacePersonRow, storage?: StorageService): Promise<WorkspacePersonListItem> {
  const { member } = row;
  return {
    id: member.getId(),
    userId: member.userId,
    email: row.email,
    firstName: row.firstName,
    lastName: row.lastName,
    role: member.role,
    autoCreated: row.autoCreated,
    organizationId: member.organizationId,
    organizationName: row.organizationName,
    joinedAt: row.joinedAt?.toISOString() ?? null,
    emailsDisabled: member.emailsDisabled,
    emailsDisabledReason: member.emailsDisabledReason,
    suspended: member.suspended,
    avatarUrl: row.avatarKey && storage ? await storage.getPresignedUrl(row.avatarKey) : null,
  };
}
