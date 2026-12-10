import { IdGenerator } from '../../../shared/domain/id-generator';
import { slugify } from '../../../shared/domain/slugify';
import { DomainValidationError } from '../../../shared/domain/errors';
import { Workspace } from '../entities/workspace';
import { WorkspaceRepository } from '../repositories/workspace.repository';

import { isReservedWorkspaceSlug } from '../workspace-slug';
interface CreateWorkspaceProps {
  name: string;
  description: string;
  accountId?: string;
  defaultLanguage?: string | null;
  /** The admin picked defaultLanguage while creating it, rather than taking the creator's */
  defaultLanguageChosen?: boolean;
}

export class CreateWorkspace {
  constructor(
    private readonly idGenerator: IdGenerator,
    private readonly repository: WorkspaceRepository,
  ) {}

  async execute(props: CreateWorkspaceProps): Promise<Workspace> {
    const slug = slugify(props.name);
    if (!slug) throw new DomainValidationError('Invalid workspace name');
    // A slug the app's own routes use would leave the workspace unreachable
    if (isReservedWorkspaceSlug(slug)) {
      throw new DomainValidationError('This workspace URL is reserved. Choose a different name.');
    }

    if (await this.repository.existsBySlug(slug)) {
      throw new DomainValidationError('This workspace URL is already taken. Choose a different name.');
    }

    const workspace = new Workspace({
      id: this.idGenerator.create(),
      name: props.name,
      slug,
      description: props.description,
      accountId: props.accountId,
      defaultLanguage: props.defaultLanguage ?? null,
      defaultLanguageChosen: props.defaultLanguageChosen ?? false,
    });

    await this.repository.create(workspace);
    return workspace;
  }
}
