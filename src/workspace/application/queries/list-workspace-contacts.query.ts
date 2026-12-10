import { Query } from '../../../shared/domain/query';
import { PaginatedResult } from '../../../shared/domain/paginated-result';
import { StorageService } from '../../../shared/domain/storage-service';
import { WorkspaceMemberRepository } from '../../domain/repositories/workspace-member.repository';
import { EnsureWorkspacePermission } from '../../domain/services/workspace-ensure-permission';
import { PERMISSIONS } from '../../domain/permissions';
import { ContactDirectoryFilter, ContactDirectoryOrigin, ContactDirectorySortField } from '../../domain/workspace-people-directory';
import { PeopleDirectoryRequest, WorkspacePersonListItem, oneOf, peoplePaging, toPersonListItem } from './workspace-person-list-item';

/** The Contacts page as asked for: `?q=&organizationId=&origin=&emails=stopped&sort=&order=&page=&limit=`. */
export interface ContactDirectoryRequest extends PeopleDirectoryRequest {
  organizationId?: string;
  origin?: string;
  emails?: string;
}

interface Props {
  workspaceId: string;
  request: ContactDirectoryRequest;
  userId: string;
  isSystemAdmin: boolean;
}

/** The contacts filter from a request, checked; the newest first by default. */
export function contactDirectoryFilter(request: ContactDirectoryRequest): ContactDirectoryFilter {
  const sortBy = oneOf(ContactDirectorySortField, request.sortBy, ContactDirectorySortField.JOINED_AT, 'contact-sort-invalid');
  return {
    ...peoplePaging(request, sortBy, [ContactDirectorySortField.JOINED_AT]),
    organizationId: request.organizationId || undefined,
    origin: oneOf(ContactDirectoryOrigin, request.origin, ContactDirectoryOrigin.ALL, 'contact-origin-invalid'),
    emailsStopped: request.emails === 'stopped',
  };
}

/** The workspace's contacts (User role), a page at a time: for those who can see its members. */
export class ListWorkspaceContactsQuery implements Query<Props, PaginatedResult<WorkspacePersonListItem>> {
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
    const page = await this.memberRepository.findContactsPage(props.workspaceId, contactDirectoryFilter(props.request));
    return { ...page, items: await Promise.all(page.items.map((row) => toPersonListItem(row, this.storage))) };
  }
}
