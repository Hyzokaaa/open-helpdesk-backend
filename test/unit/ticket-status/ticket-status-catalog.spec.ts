import { TicketStatus } from '../../../src/ticket/domain/enums/ticket-status.enum';
import { TicketStatusCatalog } from '../../../src/ticket-status/domain/ticket-status-catalog';
import { SeedDefaultTicketStatuses } from '../../../src/ticket-status/domain/services/ticket-status-seed';
import { MockWorkspaceTicketStatusRepository } from '../../mocks/mock-workspace-ticket-status.repository';
import { FakeIdGenerator } from '../../mocks/fake-id-generator';

describe('TicketStatusCatalog', () => {
  let repository: MockWorkspaceTicketStatusRepository;
  let catalog: TicketStatusCatalog;

  beforeEach(() => {
    repository = new MockWorkspaceTicketStatusRepository();
    catalog = new TicketStatusCatalog(repository, new FakeIdGenerator('st'));
  });

  it('gives the default status of each behaviour in the workspace', async () => {
    await new SeedDefaultTicketStatuses(new FakeIdGenerator('seeded'), repository).execute('ws-1');

    for (const behaviour of Object.values(TicketStatus)) {
      const status = await catalog.defaultFor('ws-1', behaviour);
      expect(status.behaviour).toBe(behaviour);
      expect(status.workspaceId).toBe('ws-1');
      expect(status.isDefault).toBe(true);
      expect(status.getId()).toMatch(/^seeded-/);
    }
    expect(repository.statuses).toHaveLength(6);
  });

  it('seeds a workspace that has no statuses on first use, once', async () => {
    const open = await catalog.defaultFor('ws-new', TicketStatus.OPEN);
    const again = await catalog.defaultFor('ws-new', TicketStatus.OPEN);
    await catalog.defaultFor('ws-new', TicketStatus.RESOLVED);

    expect(open.getId()).toBe(again.getId());
    expect(await repository.findByWorkspaceId('ws-new')).toHaveLength(6);
  });

  it('reads what another request seeded when its own seeding clashes', async () => {
    await new SeedDefaultTicketStatuses(new FakeIdGenerator('winner'), repository).execute('ws-1');
    // The race: this request found nothing, then its own seeding clashes with the winner's
    let firstRead = true;
    const findDefault = repository.findDefault.bind(repository);
    repository.findDefault = async (workspaceId, behaviour) => {
      if (firstRead) { firstRead = false; return null; }
      return findDefault(workspaceId, behaviour);
    };
    repository.findByWorkspaceId = async () => [];

    const status = await catalog.defaultFor('ws-1', TicketStatus.PENDING);

    expect(status.getId()).toMatch(/^winner-/);
    expect(repository.statuses).toHaveLength(6);
  });

  it('does not hide a seeding failure that is not the clash with another request', async () => {
    repository.createMany = async () => { throw new Error('connection lost'); };
    await expect(catalog.defaultFor('ws-1', TicketStatus.OPEN)).rejects.toThrow('connection lost');
  });

  it('finds a status only within its workspace', async () => {
    const open = await catalog.defaultFor('ws-1', TicketStatus.OPEN);
    expect((await catalog.findById('ws-1', open.getId()))!.getId()).toBe(open.getId());
    expect(await catalog.findById('ws-2', open.getId())).toBeNull();
    expect(await catalog.findById('ws-1', 'nope')).toBeNull();
  });
});
