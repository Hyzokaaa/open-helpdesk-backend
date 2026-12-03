import { AccessDeniedError, DomainValidationError, EntityNotFoundError } from '../../../shared/domain/errors';
import { WorkspaceMemberRepository } from '../repositories/workspace-member.repository';
import { WorkspaceRole } from '../enums/workspace-role.enum';

interface Props {
  workspaceId: string;
  userId: string;
  suspended: boolean;
  actorId: string;
  /** A system admin may suspend a workspace admin too; nobody suspends themselves. */
  actorIsSystemAdmin: boolean;
}

/**
 * Suspends a member in this workspace, or lets them back in. Suspended, they keep their role,
 * organization and tickets, but cannot open the workspace and get none of its emails. Their other
 * workspaces and their account are untouched.
 */
export class SetMemberSuspended {
  constructor(private readonly members: WorkspaceMemberRepository) {}

  async execute(props: Props): Promise<{ changed: boolean }> {
    if (props.userId === props.actorId) throw new DomainValidationError('You cannot suspend yourself');
    const member = await this.members.findByWorkspaceAndUser(props.workspaceId, props.userId);
    if (!member) throw new EntityNotFoundError('User not found');
    if (member.role === WorkspaceRole.ADMIN && !props.actorIsSystemAdmin) {
      throw new AccessDeniedError('Only a system admin can suspend an admin of the workspace');
    }
    if (member.suspended === props.suspended) return { changed: false };
    member.suspended = props.suspended;
    await this.members.update(member);
    return { changed: true };
  }
}
