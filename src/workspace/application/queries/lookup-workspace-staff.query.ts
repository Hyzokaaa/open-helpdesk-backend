import { Query } from '../../../shared/domain/query';
import { StorageService } from '../../../shared/domain/storage-service';
import { PERMISSIONS } from '../../domain/permissions';
import { EnsureWorkspacePermission } from '../../domain/services/workspace-ensure-permission';
import { WorkspaceMemberRepository } from '../../domain/repositories/workspace-member.repository';
import { PEOPLE_LOOKUP_MAX } from '../../domain/workspace-people';

interface Props {
  workspaceId: string;
  userId: string;
  isSystemAdmin: boolean;
  search: string;
  limit?: number;
  /** Also the contacts of this organization (a ticket's), after the staff: the "@" popup asks for them. */
  organizationId?: string;
}

export interface StaffLookupItem {
  userId: string;
  firstName: string;
  lastName: string;
  email: string;
  role: string;
  avatarUrl: string | null;
  organizationName?: string | null;
}

/**
 * The workspace's staff matching what was typed, for pickers (assign, transfer, followers, department
 * agents); with nothing typed, the first ones by name, so a small team shows as a plain list.
 */
export class LookupWorkspaceStaffQuery implements Query<Props, StaffLookupItem[]> {
  constructor(
    private readonly memberRepository: WorkspaceMemberRepository,
    private readonly ensurePermission: EnsureWorkspacePermission,
    private readonly storage?: StorageService,
  ) {}

  async execute(props: Props): Promise<StaffLookupItem[]> {
    await this.ensurePermission.execute({
      workspaceId: props.workspaceId,
      userId: props.userId,
      permission: PERMISSIONS.WORKSPACE_MEMBERS_VIEW,
      isSystemAdmin: props.isSystemAdmin,
    });
    const limit = Math.min(PEOPLE_LOOKUP_MAX, Math.max(1, props.limit ?? PEOPLE_LOOKUP_MAX));
    const search = props.search.slice(0, 200);
    const found = await this.memberRepository.lookupStaff(props.workspaceId, search, limit);
    if (props.organizationId) {
      found.push(...await this.memberRepository.lookupOrganizationContacts(props.workspaceId, props.organizationId, search, limit));
    }
    return Promise.all(found.map(async (p) => ({
      userId: p.userId,
      firstName: p.firstName,
      lastName: p.lastName,
      email: p.email,
      role: p.role,
      avatarUrl: p.avatarKey && this.storage ? await this.storage.getPresignedUrl(p.avatarKey) : null,
      organizationName: p.organizationName ?? null,
    })));
  }
}
