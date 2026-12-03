import { TicketCategory } from '../../../src/project/domain/entities/ticket-category';
import { TicketCategoryRepository } from '../../../src/project/domain/repositories/ticket-category.repository';
import { SeedDefaultCategories } from '../../../src/project/domain/services/ticket-category-seed';
import { CreateTicketCategory } from '../../../src/project/domain/services/ticket-category-create';
import { UpdateTicketCategory } from '../../../src/project/domain/services/ticket-category-update';
import { nameIn } from '../../../src/shared/domain/localized-name';
import { FakeIdGenerator } from '../../mocks/fake-id-generator';

/** The categories in memory, as far as their names go. */
class InMemoryCategories implements TicketCategoryRepository {
  categories: TicketCategory[] = [];
  async create(category: TicketCategory) { this.categories.push(category); }
  async createMany(categories: TicketCategory[]) { this.categories.push(...categories); }
  async findById(id: string) { return this.categories.find((c) => c.getId() === id) ?? null; }
  async findByWorkspaceId(workspaceId: string) { return this.categories.filter((c) => c.workspaceId === workspaceId); }
  async findBySlugAndWorkspace(slug: string, workspaceId: string) { return this.categories.find((c) => c.slug === slug && c.workspaceId === workspaceId) ?? null; }
  async findByProjectId() { return []; }
  async update() { /* the objects are shared */ }
  async delete(id: string) { this.categories = this.categories.filter((c) => c.getId() !== id); }
  async addToProject() { /* not needed */ }
  async removeFromProject() { /* not needed */ }
  async findProjectCategoryIds() { return []; }
}

describe('Ticket category names', () => {
  let repository: InMemoryCategories;

  beforeEach(() => { repository = new InMemoryCategories(); });

  it('seeds the built-in categories in the workspace\'s language, each with every language\'s name, keeping their slugs', async () => {
    await new SeedDefaultCategories(new FakeIdGenerator('cat'), repository).execute('ws-1', 'es');

    expect(repository.categories.map((c) => [c.name, c.slug, c.nameLanguage])).toEqual([
      ['Error', 'bug', 'es'],
      ['Solicitud de función', 'feature-request', 'es'],
      ['Incidencia', 'issue', 'es'],
      ['Tarea', 'task', 'es'],
    ]);
    // Each person reads them in their own language; British English reads the English one
    expect(repository.categories.map((c) => nameIn(c, 'en-GB'))).toEqual(['Bug', 'Feature Request', 'Issue', 'Task']);
  });

  it('seeds them in English for a workspace without a language, or one the app is not written in', async () => {
    await new SeedDefaultCategories(new FakeIdGenerator('a'), repository).execute('ws-1', null);
    await new SeedDefaultCategories(new FakeIdGenerator('b'), repository).execute('ws-2', 'fr');
    expect(repository.categories.map((c) => c.name)).toEqual(['Bug', 'Feature Request', 'Issue', 'Task', 'Bug', 'Feature Request', 'Issue', 'Task']);
  });

  it('writes a new category in the workspace\'s language with no translations: it reads the same everywhere', async () => {
    const category = await new CreateTicketCategory(new FakeIdGenerator('new'), repository)
      .execute({ name: 'Facturación', slug: 'facturacion', workspaceId: 'ws-1', nameLanguage: 'es' });
    expect(category).toMatchObject({ nameLanguage: 'es', translations: {} });
    expect(nameIn(category, 'en')).toBe('Facturación');
  });

  it('drops the translations of a renamed category, and keeps them when only the colour changes', async () => {
    await new SeedDefaultCategories(new FakeIdGenerator('cat'), repository).execute('ws-1', 'es');
    const update = new UpdateTicketCategory(repository);
    const [bug, , , task] = repository.categories;

    await update.execute({ id: task.getId(), workspaceId: 'ws-1', name: 'Tarea', color: 'pink', nameLanguage: 'es' });
    expect(task.translations).toEqual({ en: 'Task', es: 'Tarea' });

    await update.execute({ id: bug.getId(), workspaceId: 'ws-1', name: 'Fallo', nameLanguage: 'es' });
    expect(bug).toMatchObject({ name: 'Fallo', nameLanguage: 'es', translations: {} });
    expect(nameIn(bug, 'en')).toBe('Fallo');
  });
});
