import { DomainValidationError, EntityNotFoundError } from '../../../shared/domain/errors';
import { Workspace } from '../entities/workspace';
import { WorkspaceRepository } from '../repositories/workspace.repository';
import { EnsureWorkspacePermission } from './workspace-ensure-permission';
import { PERMISSIONS } from '../permissions';
import { checkWorkspaceSlug, nextSlugChangeAt } from '../workspace-slug';

interface UpdateWorkspaceProps {
  workspaceId: string;
  userId: string;
  name?: string;
  description?: string;
  /** Its new address; the old one stays as an alias, so old links keep working. */
  slug?: string;
  isSystemAdmin: boolean;
  now?: Date;
}

/** Its name, description and address: for its admins and the system administrators. */
export class UpdateWorkspace {
  constructor(
    private readonly repository: WorkspaceRepository,
    private readonly ensurePermission: EnsureWorkspacePermission,
  ) {}

  async execute(props: UpdateWorkspaceProps): Promise<Workspace> {
    const workspace = await this.repository.findById(props.workspaceId);
    if (!workspace) throw new EntityNotFoundError('Workspace not found');
    await this.ensurePermission.execute({
      workspaceId: props.workspaceId,
      userId: props.userId,
      permission: PERMISSIONS.WORKSPACE_SETTINGS_MANAGE,
      isSystemAdmin: props.isSystemAdmin,
    });

    if (props.name !== undefined) {
      const name = props.name.trim();
      if (!name) throw new DomainValidationError('A workspace needs a name');
      workspace.name = name;
    }
    if (props.description !== undefined) workspace.description = props.description;
    if (props.slug !== undefined) await this.changeSlug(workspace, props);

    await this.repository.update(workspace);
    return workspace;
  }

  private async changeSlug(workspace: Workspace, props: UpdateWorkspaceProps): Promise<void> {
    const slug = checkWorkspaceSlug(props.slug ?? '');
    if (slug === workspace.slug) return;
    // Its own old addresses can be taken back; anybody else's, current or old, cannot
    const owner = await this.repository.findSlugOwnerId(slug);
    if (owner && owner !== workspace.getId()) throw new DomainValidationError('This address is already taken');
    if (!props.isSystemAdmin) {
      const next = nextSlugChangeAt(await this.repository.findLastSlugChangeAt(workspace.getId()), props.now ?? new Date());
      if (next) throw new DomainValidationError(`The address changed recently: it can change again from ${next.toISOString().slice(0, 10)}`);
    }
    await this.repository.changeSlug(workspace.getId(), workspace.slug, slug);
    workspace.slug = slug;
  }
}
