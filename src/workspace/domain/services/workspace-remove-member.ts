import { DomainValidationError, EntityNotFoundError } from '../../../shared/domain/errors';
import { WorkspaceMember } from '../entities/workspace-member';
import { WorkspaceRole } from '../enums/workspace-role.enum';
import { WorkspaceMemberRepository } from '../repositories/workspace-member.repository';

interface RemoveMemberProps {
  workspaceId: string;
  userId: string;
}

export class RemoveWorkspaceMember {
  constructor(
    private readonly repository: WorkspaceMemberRepository,
  ) {}

  /** Returns the membership that was removed, as it was. */
  async execute(props: RemoveMemberProps): Promise<WorkspaceMember> {
    const member = await this.repository.findByWorkspaceAndUser(
      props.workspaceId,
      props.userId,
    );
    if (!member) {
      throw new EntityNotFoundError('Member not found in this workspace');
    }

    const members = await this.repository.findByWorkspaceId(props.workspaceId);
    if (members.length <= 1) {
      throw new DomainValidationError(
        'Cannot remove the last member of a workspace',
      );
    }

    if (member.role === WorkspaceRole.ADMIN) {
      const adminCount = members.filter((m) => m.role === WorkspaceRole.ADMIN).length;
      if (adminCount <= 1) {
        throw new DomainValidationError(
          'Cannot remove the last admin of a workspace',
        );
      }
    }

    await this.repository.delete(member.getId());
    return member;
  }
}
