import { DomainValidationError, EntityNotFoundError } from '../../../shared/domain/errors';
import { UserRepository } from '../../../user/domain/repositories/user.repository';
import { WorkspaceMemberRepository } from '../repositories/workspace-member.repository';
import { WorkspaceRepository } from '../repositories/workspace.repository';
import { workspaceLanguage } from '../workspace-language';

interface Props {
  workspaceId: string;
}

/**
 * Gives every member of the workspace (agents and customers) its default language, so a team that
 * picked British English need not ask each person to change it. A person has one language for the
 * whole installation: it changes in their other workspaces too. Whoever changed their own in
 * Preferences keeps it.
 */
export class ApplyWorkspaceDefaultLanguage {
  constructor(
    private readonly workspaceRepository: WorkspaceRepository,
    private readonly memberRepository: WorkspaceMemberRepository,
    private readonly userRepository: UserRepository,
  ) {}

  async execute(props: Props): Promise<{ language: string; members: number; changed: number; kept: number }> {
    const workspace = await this.workspaceRepository.findById(props.workspaceId);
    if (!workspace) throw new EntityNotFoundError('Workspace not found');

    // One set by itself from the creator's language was never meant for everyone
    const language = workspaceLanguage(workspace);
    if (!language) throw new DomainValidationError('Pick the default language before applying it to the members');

    const members = await this.memberRepository.findByWorkspaceId(props.workspaceId);
    const { changed, kept } = await this.userRepository.updateLanguage(members.map((m) => m.userId), language);
    return { language, members: members.length, changed, kept };
  }
}
