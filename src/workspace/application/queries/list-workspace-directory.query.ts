import { Query } from '../../../shared/domain/query';
import { AccessDeniedError, DomainValidationError } from '../../../shared/domain/errors';
import { PaginatedResult } from '../../../shared/domain/paginated-result';
import { WorkspaceMemberRepository } from '../../domain/repositories/workspace-member.repository';
import { WorkspaceRepository } from '../../domain/repositories/workspace.repository';
import { WorkspaceDirectoryFilter, WorkspaceDirectoryMembership, WorkspaceDirectorySortField, WorkspaceDirectoryStatus } from '../../domain/workspace-directory';
import { WorkspaceListItem } from './list-workspaces.query';

/** The directory as asked for (`?q=&status=&sort=&order=&page=&limit=`), before checking. */
export interface WorkspaceDirectoryRequest {
  search?: string;
  status?: string;
  sortBy?: string;
  sortOrder?: string;
  /** `others`: only the workspaces the admin is not a member of (their own come from GET /workspaces). */
  membership?: string;
  page: number;
  limit: number;
}

interface Props {
  request: WorkspaceDirectoryRequest;
  userId: string;
  isSystemAdmin: boolean;
}

const oneOf = <T extends string>(values: Record<string, T>, value: string | undefined, fallback: T, code: string): T => {
  if (value === undefined || value === '') return fallback;
  if (!(Object.values(values) as string[]).includes(value)) throw new DomainValidationError(`Unknown value "${value}"`, code);
  return value as T;
};

/** The directory filter from a request, checked; newest first by default, names A→Z. */
export function workspaceDirectoryFilter(request: WorkspaceDirectoryRequest): WorkspaceDirectoryFilter {
  const sortBy = oneOf(WorkspaceDirectorySortField, request.sortBy, WorkspaceDirectorySortField.CREATED_AT, 'workspace-sort-invalid');
  const textSort = [WorkspaceDirectorySortField.NAME, WorkspaceDirectorySortField.SLUG, WorkspaceDirectorySortField.OWNER_NAME].includes(sortBy);
  return {
    search: request.search?.trim().slice(0, 200) || undefined,
    status: oneOf(WorkspaceDirectoryStatus, request.status, WorkspaceDirectoryStatus.ALL, 'workspace-status-invalid'),
    sortBy,
    sortOrder: request.sortOrder === 'asc' || request.sortOrder === 'desc' ? request.sortOrder : textSort ? 'asc' : 'desc',
    page: Math.max(1, request.page),
    limit: Math.min(100, Math.max(1, request.limit)),
  };
}

/**
 * Every workspace of the installation, searched, filtered, sorted and paged, with owner, members and
 * tickets. For system administrators only; each one says whether the admin is a member.
 */
export class ListWorkspaceDirectoryQuery implements Query<Props, PaginatedResult<WorkspaceListItem>> {
  constructor(
    private readonly workspaceRepository: WorkspaceRepository,
    private readonly memberRepository: WorkspaceMemberRepository,
  ) {}

  async execute(props: Props): Promise<PaginatedResult<WorkspaceListItem>> {
    if (!props.isSystemAdmin) throw new AccessDeniedError('Only system admins can list every workspace');
    const memberships = await this.memberRepository.findByUserId(props.userId);
    const filter = workspaceDirectoryFilter(props.request);
    const membership = oneOf(WorkspaceDirectoryMembership, props.request.membership, WorkspaceDirectoryMembership.ALL, 'workspace-membership-invalid');
    // Their own list leaves out a workspace that suspended them, so "the others" keeps it
    if (membership === WorkspaceDirectoryMembership.OTHERS) filter.excludeIds = memberships.filter((m) => !m.suspended).map((m) => m.workspaceId);
    const page = await this.workspaceRepository.findDirectoryPage(filter);
    const roles = new Map(memberships.map((m) => [m.workspaceId, m.role]));

    return {
      ...page,
      items: page.items.map(({ workspace, ownerName, memberCount, ticketCount, createdAt }) => ({
        id: workspace.getId(),
        name: workspace.name,
        slug: workspace.slug,
        description: workspace.description,
        role: roles.get(workspace.getId()) ?? null,
        ownerName: ownerName ?? undefined,
        palette: workspace.palette,
        customDomain: workspace.customDomain,
        customDomainVerified: workspace.customDomainVerified,
        logo: workspace.logo,
        icon: workspace.icon,
        memberCount,
        ticketCount,
        createdAt: createdAt?.toISOString() ?? null,
        suspended: workspace.isSuspended(),
        suspendedReason: workspace.suspendedReason,
        suspendedWithOwner: workspace.suspendedWithOwner,
      })),
    };
  }
}
