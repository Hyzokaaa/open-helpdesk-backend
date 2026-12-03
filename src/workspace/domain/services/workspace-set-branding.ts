import { DomainValidationError, EntityNotFoundError } from '../../../shared/domain/errors';
import { Workspace } from '../entities/workspace';
import { WorkspaceRepository } from '../repositories/workspace.repository';
import { parseAvatarStyle } from '../../../config/domain/services/avatar-style-parse';

interface SetBrandingProps {
  workspaceId: string;
  appName?: string | null;
  appSubtitle?: string | null;
  /** A known style, or null to keep the installation's; left out, it stays as it is. */
  avatarStyle?: string | null;
}

const APP_NAME_MAX_LENGTH = 50;
const APP_SUBTITLE_MAX_LENGTH = 30;
const HTML_REGEX = /<[^>]*>/;

export class SetBranding {
  constructor(private readonly repository: WorkspaceRepository) {}

  async execute(props: SetBrandingProps): Promise<Workspace> {
    const workspace = await this.repository.findById(props.workspaceId);
    if (!workspace) throw new EntityNotFoundError('Workspace not found');
    // Checked before anything changes, so a wrong style leaves the workspace as it was
    const avatarStyle = props.avatarStyle === undefined ? undefined : parseAvatarStyle(props.avatarStyle);

    if (props.appName !== undefined) {
      workspace.appName = this.validateField(props.appName, 'App name', APP_NAME_MAX_LENGTH);
    }

    if (props.appSubtitle !== undefined) {
      workspace.appSubtitle = this.validateField(props.appSubtitle, 'Subtitle', APP_SUBTITLE_MAX_LENGTH);
    }

    if (avatarStyle !== undefined) workspace.avatarStyle = avatarStyle;

    await this.repository.update(workspace);
    return workspace;
  }

  private validateField(value: string | null, label: string, maxLength: number): string | null {
    if (value === null || value === undefined) return null;

    const trimmed = value.trim();
    if (trimmed === '') return null;

    if (trimmed.length > maxLength) {
      throw new DomainValidationError(`${label} must be ${maxLength} characters or less`);
    }

    if (HTML_REGEX.test(trimmed)) {
      throw new DomainValidationError(`${label} must not contain HTML`);
    }

    return trimmed;
  }
}
