import { Query } from '../../../shared/domain/query';
import { StorageService } from '../../../shared/domain/storage-service';
import { AccessDeniedError, DomainValidationError } from '../../../shared/domain/errors';
import { PaginatedResult } from '../../../shared/domain/paginated-result';
import { User } from '../../domain/entities/user';
import { UserRepository } from '../../domain/repositories/user.repository';
import { UserSignupMethod } from '../../domain/enums/user-signup-method.enum';
import { UserSignupSource } from '../../domain/user-signup-source';
import { UserDirectoryFilter, UserDirectorySortField, UserDirectoryStatus } from '../../domain/user-directory';

/** The directory as asked for (`?q=&status=&sort=&order=&page=&limit=`), before checking. */
export interface UserDirectoryRequest {
  search?: string;
  status?: string;
  sortBy?: string;
  sortOrder?: string;
  page: number;
  limit: number;
}

interface Props {
  request: UserDirectoryRequest;
  /** The instance-wide user directory is for system admins only; workspace pickers use the members endpoint. */
  requestingUserIsAdmin: boolean;
}

export interface UserListItem {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  isSystemAdmin: boolean;
  isActive: boolean;
  /** Why a system administrator suspended them; null unless suspended. */
  suspendedReason: string | null;
  /** No email goes to them from any workspace (set by the installation's admins). */
  emailsDisabled: boolean;
  /** Signed link to the profile photo; null when the user has none. */
  avatarUrl: string | null;
  createdAt: string | null;
  signupMethod: UserSignupMethod | null;
  signupSource: UserSignupSource | null;
}

const oneOf = <T extends string>(values: Record<string, T>, value: string | undefined, fallback: T, code: string): T => {
  if (value === undefined || value === '') return fallback;
  if (!(Object.values(values) as string[]).includes(value)) throw new DomainValidationError(`Unknown value "${value}"`, code);
  return value as T;
};

/** The directory filter from a request, checked; newest first by default. Shared with the cloud. */
export function userDirectoryFilter(request: UserDirectoryRequest, extraSortFields: readonly string[] = []): UserDirectoryFilter & { sortBy: string } {
  const sortBy = request.sortBy && extraSortFields.includes(request.sortBy)
    ? request.sortBy
    : oneOf(UserDirectorySortField, request.sortBy, UserDirectorySortField.CREATED_AT, 'user-sort-invalid');
  const textSort = sortBy === UserDirectorySortField.NAME || sortBy === UserDirectorySortField.EMAIL;
  return {
    search: request.search?.trim().slice(0, 200) || undefined,
    status: oneOf(UserDirectoryStatus, request.status, UserDirectoryStatus.ALL, 'user-status-invalid'),
    sortBy: sortBy as UserDirectorySortField,
    sortOrder: request.sortOrder === 'asc' || request.sortOrder === 'desc' ? request.sortOrder : textSort ? 'asc' : 'desc',
    page: Math.max(1, request.page),
    limit: Math.min(100, Math.max(1, request.limit)),
  };
}

/** A person as the directory lists them. Shared with the cloud, which adds the plan. */
export async function toUserListItem(u: User, storage?: StorageService): Promise<UserListItem> {
  return {
    id: u.getId(),
    email: u.email,
    firstName: u.firstName,
    lastName: u.lastName,
    isSystemAdmin: u.isSystemAdmin,
    isActive: u.isActive,
    suspendedReason: u.suspendedReason,
    emailsDisabled: u.emailsDisabled,
    avatarUrl: u.avatarKey && storage ? await storage.getPresignedUrl(u.avatarKey) : null,
    createdAt: u.createdAt?.toISOString() ?? null,
    signupMethod: u.signupMethod,
    signupSource: u.signupSource,
  };
}

/** A page of the directory, with how many active administrators there are in all. */
export interface UserDirectoryPage<T extends UserListItem = UserListItem> extends PaginatedResult<T> {
  /** The last one cannot lose the role nor be deactivated: the page says so without loading everyone. */
  activeAdmins: number;
}

/** The installation's people, searched, filtered, sorted and paged, for its administrators. */
export class ListUsersQuery implements Query<Props, UserDirectoryPage> {
  constructor(
    private readonly repository: UserRepository,
    private readonly storage?: StorageService,
  ) {}

  async execute(props: Props): Promise<UserDirectoryPage> {
    if (!props.requestingUserIsAdmin) {
      throw new AccessDeniedError('Only system admins can list all users');
    }
    const page = await this.repository.findPage(userDirectoryFilter(props.request));
    const items = await Promise.all(page.items.map((u) => toUserListItem(u, this.storage)));
    return { ...page, items, activeAdmins: await this.repository.countActiveAdmins() };
  }
}
