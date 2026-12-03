import { DomainValidationError, EntityNotFoundError } from '../../../shared/domain/errors';
import { WorkspaceMember } from '../entities/workspace-member';
import { WorkspaceRole } from '../enums/workspace-role.enum';
import { WorkspaceMemberRepository } from '../repositories/workspace-member.repository';

interface SetMemberEmailsProps {
  workspaceId: string;
  userId: string;
  disabled: boolean;
  /** The admin doing it, kept as the reason shown in Contacts. */
  by: { userId: string; userName: string };
}

/**
 * A workspace stops (or resumes) emailing one of its contacts: they keep their tickets and the
 * portal, but nothing is emailed to them from here. Only contacts: the team's own notices are
 * each person's to choose in their settings.
 */
export class SetMemberEmails {
  constructor(private readonly repository: WorkspaceMemberRepository) {}

  async execute(props: SetMemberEmailsProps): Promise<{ member: WorkspaceMember; changed: boolean }> {
    const member = await this.repository.findByWorkspaceAndUser(props.workspaceId, props.userId);
    if (!member) throw new EntityNotFoundError('Member not found');
    if (member.role !== WorkspaceRole.USER) throw new DomainValidationError('Only contacts can be stopped from receiving emails here');
    if (member.emailsDisabled === props.disabled) return { member, changed: false };

    member.emailsDisabled = props.disabled;
    member.emailsDisabledReason = props.disabled ? { by: 'admin', userId: props.by.userId, userName: props.by.userName } : null;
    await this.repository.update(member);
    return { member, changed: true };
  }
}
