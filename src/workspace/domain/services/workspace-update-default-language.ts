import { DomainValidationError, EntityNotFoundError } from '../../../shared/domain/errors';
import { WorkspaceRepository } from '../repositories/workspace.repository';
import { APP_LANGUAGES } from '../../../shared/domain/app-languages';

/** The languages emails are written in: those of the app */
export const EMAIL_LANGUAGES = APP_LANGUAGES;

interface Props {
  workspaceId: string;
  language: string;
}

/**
 * Sets the workspace's default language, as picked by an admin: from now on it leads the portal,
 * the sign-in page on its domain and new users too, besides invitations and Matrix rooms.
 */
export class UpdateWorkspaceDefaultLanguage {
  constructor(private readonly repository: WorkspaceRepository) {}

  async execute(props: Props): Promise<{ before: string | null; after: string }> {
    if (!(EMAIL_LANGUAGES as readonly string[]).includes(props.language)) {
      throw new DomainValidationError(`Unsupported language: ${props.language}`);
    }
    const workspace = await this.repository.findById(props.workspaceId);
    if (!workspace) throw new EntityNotFoundError('Workspace not found');

    const before = workspace.defaultLanguage;
    workspace.defaultLanguage = props.language;
    workspace.defaultLanguageChosen = true;
    await this.repository.update(workspace);
    return { before, after: props.language };
  }
}
