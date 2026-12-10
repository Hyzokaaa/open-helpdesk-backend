import { Query } from '../../../shared/domain/query';
import { PaginatedResult } from '../../../shared/domain/paginated-result';
import { PERMISSIONS } from '../../domain/permissions';
import { WorkspaceRole } from '../../domain/enums/workspace-role.enum';
import { WorkspaceMemberRepository } from '../../domain/repositories/workspace-member.repository';
import { EnsureWorkspacePermission } from '../../domain/services/workspace-ensure-permission';

interface Props {
  workspaceId: string;
  userId: string;
  isSystemAdmin: boolean;
  /** Text the name or email contains, in any case. */
  search?: string;
  /** Only this role. */
  role?: WorkspaceRole;
  page: number;
  limit: number;
}

/** A member as integrations see them. */
export interface WorkspaceMemberSummary {
  /** The membership's id. */
  id: string;
  userId: string;
  email: string;
  firstName: string;
  lastName: string;
  role: WorkspaceRole;
}

/** A page of everyone in the workspace, staff and contacts, by name: for integrations (the public API). */
export class ListWorkspaceMembersPageQuery implements Query<Props, PaginatedResult<WorkspaceMemberSummary>> {
  constructor(
    private readonly memberRepository: WorkspaceMemberRepository,
    private readonly ensurePermission: EnsureWorkspacePermission,
  ) {}

  async execute(props: Props): Promise<PaginatedResult<WorkspaceMemberSummary>> {
    await this.ensurePermission.execute({
      workspaceId: props.workspaceId,
      userId: props.userId,
      permission: PERMISSIONS.WORKSPACE_MEMBERS_VIEW,
      isSystemAdmin: props.isSystemAdmin,
    });
    const result = await this.memberRepository.findMembersPage(props.workspaceId, {
      search: props.search?.trim().slice(0, 200) || undefined,
      role: props.role,
      page: props.page,
      limit: props.limit,
    });
    return {
      items: result.items.map((row) => ({
        id: row.member.getId(),
        userId: row.member.userId,
        email: row.email,
        firstName: row.firstName,
        lastName: row.lastName,
        role: row.member.role,
      })),
      total: result.total,
      page: result.page,
      limit: result.limit,
    };
  }
}
