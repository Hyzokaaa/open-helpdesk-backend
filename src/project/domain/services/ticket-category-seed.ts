import { IdGenerator } from '../../../shared/domain/id-generator';
import { NameTranslations, builtInName } from '../../../shared/domain/localized-name';
import { TicketCategory } from '../entities/ticket-category';
import { TicketCategoryRepository } from '../repositories/ticket-category.repository';

/**
 * The categories every workspace starts with, in each language the app is written in. A new
 * language adds its names here; British English reads the English ones. `slug` stays the same in
 * every language: it is how the app and integrations tell them apart (a new ticket starts in "issue").
 */
export const DEFAULT_CATEGORIES: { slug: string; color: string; translations: NameTranslations }[] = [
  { slug: 'bug', color: 'red', translations: { en: 'Bug', es: 'Error' } },
  { slug: 'feature-request', color: 'green', translations: { en: 'Feature Request', es: 'Solicitud de función' } },
  { slug: 'issue', color: 'yellow', translations: { en: 'Issue', es: 'Incidencia' } },
  { slug: 'task', color: 'blue', translations: { en: 'Task', es: 'Tarea' } },
];

/** A slug from a name: lower case, no accents, words joined by hyphens. */
export function categorySlug(name: string): string {
  return name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

export class SeedDefaultCategories {
  constructor(
    private readonly idGenerator: IdGenerator,
    private readonly repository: TicketCategoryRepository,
  ) {}

  /** Named in the workspace's language (English when the app is not written in it), with the others as translations. */
  async execute(workspaceId: string, language?: string | null): Promise<void> {
    const categories = DEFAULT_CATEGORIES.map((def) => {
      const named = builtInName(def.translations, language);
      return new TicketCategory({
        id: this.idGenerator.create(),
        ...named,
        slug: def.slug,
        color: def.color,
        workspaceId,
      });
    });
    await this.repository.createMany(categories);
  }
}
