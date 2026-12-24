import { Query } from '../../../shared/domain/query';
import { WorkspaceRole } from '../../domain/enums/workspace-role.enum';
import { WorkspaceMemberRepository } from '../../domain/repositories/workspace-member.repository';
import { WorkspaceFeature } from '../../domain/workspace-features';
import { getPermissionsForRole, Permission } from '../../domain/permissions';

interface Props {
  workspaceId: string;
  userId: string;
  isSystemAdmin?: boolean;
}

export interface MyPermissionsResponse {
  permissions: Permission[];
  // The caller's own membership role, or null when not a member (a system admin may not be one)
  role: WorkspaceRole | null;
  /** What the workspace itself does not have (WorkspaceFeature), whatever the role: its pages say so. */
  unavailableFeatures: string[];
}

export class GetMyPermissionsQuery implements Query<Props, MyPermissionsResponse> {
  constructor(
    private readonly memberRepository: WorkspaceMemberRepository,
    private readonly features: { unavailable(workspaceId: string): Promise<WorkspaceFeature[]> },
  ) {}

  async execute(props: Props): Promise<MyPermissionsResponse> {
    const member = await this.memberRepository.findByWorkspaceAndUser(
      props.workspaceId,
      props.userId,
    );
    const role = member?.role ?? null;

    if (!props.isSystemAdmin && (!member || member.suspended)) return { permissions: [], role, unavailableFeatures: [] };
    return {
      permissions: getPermissionsForRole(props.isSystemAdmin ? WorkspaceRole.ADMIN : member!.role),
      role,
      unavailableFeatures: await this.features.unavailable(props.workspaceId),
    };
  }
}
