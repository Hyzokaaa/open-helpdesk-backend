import { EntityNotFoundError } from '../../../shared/domain/errors';
import { TicketCategory } from '../entities/ticket-category';
import { TicketCategoryRepository } from '../repositories/ticket-category.repository';

interface UpdateTicketCategoryProps {
  id: string;
  /** The workspace of the caller; an item of any other workspace is not found. */
  workspaceId: string;
  name?: string;
  slug?: string;
  color?: string;
  /** The workspace's language: a new name is written in it and drops the translations. */
  nameLanguage?: string | null;
}

export class UpdateTicketCategory {
  constructor(private readonly repository: TicketCategoryRepository) {}

  async execute(props: UpdateTicketCategoryProps): Promise<TicketCategory> {
    const category = await this.repository.findById(props.id);
    if (!category || category.workspaceId !== props.workspaceId) throw new EntityNotFoundError('Category not found');

    // A rename reads the same in every language: the old translations no longer match
    if (props.name !== undefined && props.name !== category.name) {
      category.name = props.name;
      category.nameLanguage = props.nameLanguage ?? null;
      category.translations = {};
    }
    if (props.slug !== undefined) category.slug = props.slug;
    if (props.color !== undefined) category.color = props.color;

    await this.repository.update(category);
    return category;
  }
}
