import { TicketStatus } from '../../../src/ticket/domain/enums/ticket-status.enum';
import { SeedDefaultTicketStatuses } from '../../../src/ticket-status/domain/services/ticket-status-seed';
import { WorkspaceTicketStatus } from '../../../src/ticket-status/domain/entities/workspace-ticket-status';
import { MockWorkspaceTicketStatusRepository } from '../../mocks/mock-workspace-ticket-status.repository';
import { FakeIdGenerator } from '../../mocks/fake-id-generator';

describe('SeedDefaultTicketStatuses', () => {
  let repository: MockWorkspaceTicketStatusRepository;
  let seed: SeedDefaultTicketStatuses;

  beforeEach(() => {
    repository = new MockWorkspaceTicketStatusRepository();
    seed = new SeedDefaultTicketStatuses(new FakeIdGenerator('st'), repository);
  });

  it('gives a workspace six system statuses, one default per behaviour and in order, named in English when it has no language', async () => {
    await seed.execute('ws-1');

    const statuses = await repository.findByWorkspaceId('ws-1');
    expect(statuses.map((s) => s.behaviour)).toEqual([
      TicketStatus.OPEN, TicketStatus.PENDING, TicketStatus.IN_PROGRESS, TicketStatus.WAITING, TicketStatus.RESOLVED, TicketStatus.DISCARDED,
    ]);
    expect(statuses.map((s) => s.position)).toEqual([0, 1, 2, 3, 4, 5]);
    for (const s of statuses) {
      expect(s).toMatchObject({ workspaceId: 'ws-1', nameLanguage: 'en', isDefault: true, isSystem: true, isActive: true });
      expect(s.translations.en).toBe(s.name);
      expect(Object.keys(s.translations).sort()).toEqual(['en', 'es']);
      expect(s.color).toMatch(/^[a-z]+$/);
    }
    expect(new Set(statuses.map((s) => s.getId())).size).toBe(6);
  });

  it('names them in the workspace\'s language, and in its base language for a variant', async () => {
    repository.languages.set('ws-1', 'es');
    repository.languages.set('ws-2', 'en-GB');
    await seed.execute('ws-1');
    await seed.execute('ws-2');

    expect((await repository.findByWorkspaceId('ws-1')).map((s) => s.name)).toEqual(['Abierto', 'Asignado', 'En Progreso', 'Esperando al cliente', 'Resuelto', 'Descartado']);
    expect((await repository.findByWorkspaceId('ws-2'))[0]).toMatchObject({ name: 'Open', nameLanguage: 'en' });
  });

  it('runs again without adding anything', async () => {
    await seed.execute('ws-1');
    await expect(seed.execute('ws-1')).resolves.toEqual([]);
    expect(await repository.findByWorkspaceId('ws-1')).toHaveLength(6);
  });

  it('adds only the defaults a workspace lacks', async () => {
    await repository.createMany([new WorkspaceTicketStatus({
      id: 'mine', workspaceId: 'ws-1', behaviour: TicketStatus.OPEN, name: 'Inbox', color: 'blue', position: 0,
      isDefault: true, isActive: true, isSystem: false,
    })]);

    const added = await seed.execute('ws-1');

    expect(added.map((s) => s.behaviour)).not.toContain(TicketStatus.OPEN);
    expect(added).toHaveLength(5);
    expect((await repository.findDefault('ws-1', TicketStatus.OPEN))!.getId()).toBe('mine');
  });

  it('keeps each workspace apart', async () => {
    await seed.execute('ws-1');
    await seed.execute('ws-2');
    expect(await repository.findByWorkspaceId('ws-2')).toHaveLength(6);
    expect((await repository.findDefault('ws-1', TicketStatus.OPEN))!.getId())
      .not.toBe((await repository.findDefault('ws-2', TicketStatus.OPEN))!.getId());
  });
});
