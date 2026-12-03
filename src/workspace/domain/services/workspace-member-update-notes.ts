import { DomainValidationError, EntityNotFoundError } from '../../../shared/domain/errors';
import { WorkspaceMemberRepository } from '../repositories/workspace-member.repository';

export const MEMBER_NOTES_MAX = 5000;

interface Props {
  workspaceId: string;
  userId: string;
  notes: string | null;
}

/** What the team keeps about a member of the workspace; empty clears it. Seen by the team only. */
export class UpdateMemberNotes {
  constructor(private readonly members: WorkspaceMemberRepository) {}

  async execute(props: Props): Promise<string | null> {
    const member = await this.members.findByWorkspaceAndUser(props.workspaceId, props.userId);
    if (!member) throw new EntityNotFoundError('Member not found');
    const notes = props.notes?.trim() || null;
    if (notes && notes.length > MEMBER_NOTES_MAX) throw new DomainValidationError(`Notes can be at most ${MEMBER_NOTES_MAX} characters`);
    member.notes = notes;
    await this.members.update(member);
    return notes;
  }
}
