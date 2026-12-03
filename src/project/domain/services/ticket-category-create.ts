import { IdGenerator } from '../../../shared/domain/id-generator';
import { TicketCategory } from '../entities/ticket-category';
import { TicketCategoryRepository } from '../repositories/ticket-category.repository';

interface CreateTicketCategoryProps {
  name: string;
  slug: string;
  color?: string;
  workspaceId: string;
  /** The workspace's language, the one an admin writes in: the name reads the same in every language. */
  nameLanguage?: string | null;
}

export class CreateTicketCategory {
  constructor(
    private readonly idGenerator: IdGenerator,
    private readonly repository: TicketCategoryRepository,
  ) {}

  async execute(props: CreateTicketCategoryProps): Promise<TicketCategory> {
    const category = new TicketCategory({
      id: this.idGenerator.create(),
      name: props.name,
      nameLanguage: props.nameLanguage ?? null,
      translations: {},
      slug: props.slug,
      color: props.color ?? 'blue',
      workspaceId: props.workspaceId,
    });
    await this.repository.create(category);
    return category;
  }
}
