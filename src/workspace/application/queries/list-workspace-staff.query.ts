import { Query } from '../../../shared/domain/query';
import { DomainValidationError } from '../../../shared/domain/errors';
import { PaginatedResult } from '../../../shared/domain/paginated-result';
import { StorageService } from '../../../shared/domain/storage-service';
import { WorkspaceMemberRepository } from '../../domain/repositories/workspace-member.repository';
import { EnsureWorkspacePermission } from '../../domain/services/workspace-ensure-permission';
import { PERMISSIONS } from '../../domain/permissions';
import { WorkspaceRole } from '../../domain/enums/workspace-role.enum';
import { STAFF_ROLES } from '../../domain/workspace-people';
import { StaffDirectoryFilter, StaffDirectorySortField, StaffDirectoryStatus } from '../../domain/workspace-people-directory';
import { PeopleDirectoryRequest, WorkspacePersonListItem, oneOf, peoplePaging, toPersonListItem } from './workspace-person-list-item';

/** The Members page as asked for: `?q=&role=&status=&sort=&order=&page=&limit=`. */
export interface StaffDirectoryRequest extends PeopleDirectoryRequest {
  role?: string;
  status?: string;
}

interface Props {
  workspaceId: string;
  request: StaffDirectoryRequest;
  userId: string;
  isSystemAdmin: boolean;
}

/** The staff filter from a request, checked; by name by default. */
export function staffDirectoryFilter(request: StaffDirectoryRequest): StaffDirectoryFilter {
  const role = request.role ? request.role as WorkspaceRole : undefined;
  if (role && !STAFF_ROLES.includes(role)) throw new DomainValidationError(`Unknown staff role "${request.role}"`, 'member-role-invalid');
  const sortBy = oneOf(StaffDirectorySortField, request.sortBy, StaffDirectorySortField.NAME, 'member-sort-invalid');
  return {
    ...peoplePaging(request, sortBy, [StaffDirectorySortField.JOINED_AT]),
    role,
    status: oneOf(StaffDirectoryStatus, request.status, StaffDirectoryStatus.ALL, 'member-status-invalid'),
  };
}

/** The workspace's staff, a page at a time: for those who can see its members. */
export class ListWorkspaceStaffQuery implements Query<Props, PaginatedResult<WorkspacePersonListItem>> {
  constructor(
    private readonly memberRepository: WorkspaceMemberRepository,
    private readonly ensurePermission: EnsureWorkspacePermission,
    private readonly storage?: StorageService,
  ) {}

  async execute(props: Props): Promise<PaginatedResult<WorkspacePersonListItem>> {
    await this.ensurePermission.execute({
      workspaceId: props.workspaceId,
      userId: props.userId,
      permission: PERMISSIONS.WORKSPACE_MEMBERS_VIEW,
      isSystemAdmin: props.isSystemAdmin,
    });
    const page = await this.memberRepository.findStaffPage(props.workspaceId, staffDirectoryFilter(props.request));
    return { ...page, items: await Promise.all(page.items.map((row) => toPersonListItem(row, this.storage))) };
  }
}
