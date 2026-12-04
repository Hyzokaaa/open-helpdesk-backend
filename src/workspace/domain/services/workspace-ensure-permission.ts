import { AccessDeniedError, WorkspaceSuspendedError } from '../../../shared/domain/errors';
import { WorkspaceRole } from '../enums/workspace-role.enum';
import { WorkspaceMemberRepository } from '../repositories/workspace-member.repository';
import { Permission, hasPermission } from '../permissions';

interface EnsurePermissionProps {
  workspaceId: string;
  userId: string;
  permission?: Permission;
  anyOf?: Permission[];
  isSystemAdmin?: boolean;
}

export interface MemberContext {
  userId: string;
  role: WorkspaceRole;
}

export class EnsureWorkspacePermission {
  constructor(
    private readonly memberRepository: WorkspaceMemberRepository,
  ) {}

  async execute(props: EnsurePermissionProps): Promise<MemberContext> {
    if (props.isSystemAdmin) {
      return { userId: props.userId, role: WorkspaceRole.ADMIN };
    }

    const member = await this.memberRepository.findByWorkspaceAndUser(
      props.workspaceId,
      props.userId,
    );

    if (!member) {
      throw new AccessDeniedError('You are not a member of this workspace');
    }
    // Suspended by the installation's administrators: closed to all its members, by whatever route
    // they come (with or without its slug in the path), until it is reactivated
    if (member.workspaceSuspended) {
      throw new WorkspaceSuspendedError('This workspace is suspended');
    }
    // Kept in the list, but out until the workspace's admin lets them back in
    if (member.suspended) {
      throw new AccessDeniedError('Your access to this workspace is suspended');
    }

    if (props.anyOf) {
      const hasAny = props.anyOf.some((p) => hasPermission(member.role, p));
      if (!hasAny) {
        throw new AccessDeniedError(
          `Insufficient permissions: ${props.anyOf.join(' | ')}`,
        );
      }
    } else if (props.permission && !hasPermission(member.role, props.permission)) {
      throw new AccessDeniedError(
        `Insufficient permissions: ${props.permission}`,
      );
    }

    return { userId: member.userId, role: member.role };
  }
}
