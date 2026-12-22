import { DeletedItemKind } from '../../../src/deleted-items/domain/enums/deleted-item-kind.enum';
import { DeletedItemsSettings } from '../../../src/deleted-items/domain/entities/deleted-items-settings';
import { RestoreDeletedItem } from '../../../src/deleted-items/domain/services/deleted-item-restore';
import { PurgeDeletedItems } from '../../../src/deleted-items/domain/services/deleted-items-purge';
import { UpdateDeletedItemsSettings } from '../../../src/deleted-items/domain/services/deleted-items-settings-update';
import { RestoreDeletedItemCommand } from '../../../src/deleted-items/application/commands/restore-deleted-item.command';
import { ListDeletedItemsQuery } from '../../../src/deleted-items/application/queries/list-deleted-items.query';
import { CreateAuditLogEntry } from '../../../src/audit-log/domain/services/audit-log-create';
import { SummarizeUsers } from '../../../src/user/domain/services/user-summarize';
import { User } from '../../../src/user/domain/entities/user';
import { Organization } from '../../../src/organization/domain/entities/organization';
import { ConflictError, DomainValidationError, EntityNotFoundError } from '../../../src/shared/domain/errors';
import { MockDeletedItemsRepository, MockDeletedItemsSettingsRepository } from '../../mocks/mock-deleted-items.repository';
import { MockOrganizationRepository } from '../../mocks/mock-organization.repository';
import { MockAuditLogRepository } from '../../mocks/mock-audit-log.repository';
import { MockUserRepository } from '../../mocks/mock-user.repository';
import { FakeIdGenerator } from '../../mocks/fake-id-generator';
import { FakeS3Storage } from '../../mocks/fake-s3-storage';

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date('2026-12-03T03:00:00Z');
const daysAgo = (n: number) => new Date(NOW.getTime() - n * DAY);

describe('Deleted items', () => {
  let repository: MockDeletedItemsRepository;
  let organizations: MockOrganizationRepository;

  beforeEach(() => {
    repository = new MockDeletedItemsRepository();
    organizations = new MockOrganizationRepository();
  });

  describe('restore', () => {
    it('brings a deleted ticket back and records it in its workspace', async () => {
      repository.add({ kind: DeletedItemKind.TICKET, id: 't-1', name: 'Printer', reference: 'TK-000001', deletedAt: daysAgo(2) });
      const audit = new MockAuditLogRepository();
      const command = new RestoreDeletedItemCommand(new RestoreDeletedItem(repository, organizations), new CreateAuditLogEntry(new FakeIdGenerator(), audit));

      const result = await command.execute({ kind: DeletedItemKind.TICKET, id: 't-1', userId: 'admin-1' });

      expect(result).toEqual({ id: 't-1', kind: DeletedItemKind.TICKET, workspaceSlug: 'acme' });
      expect(repository.restored.map((i) => i.id)).toEqual(['t-1']);
      const [entry] = audit.entries;
      expect(entry.action).toBe('ticket-restored');
      expect(entry.workspaceId).toBe('ws-1');
      expect(entry.userId).toBe('admin-1');
      expect(entry.metadata).toMatchObject({ name: 'Printer', reference: 'TK-000001' });
    });

    it('does not find what is not deleted, or another kind with the same id', async () => {
      repository.add({ kind: DeletedItemKind.PROJECT, id: 'x-1', deletedAt: daysAgo(1) });
      const restore = new RestoreDeletedItem(repository, organizations);
      await expect(restore.execute({ kind: DeletedItemKind.TICKET, id: 'x-1' })).rejects.toThrow(EntityNotFoundError);
      await expect(restore.execute({ kind: DeletedItemKind.PROJECT, id: 'missing' })).rejects.toThrow(EntityNotFoundError);
      expect(repository.restored).toHaveLength(0);
    });

    it('refuses an organization whose reference another one took meanwhile', async () => {
      repository.add({ kind: DeletedItemKind.ORGANIZATION, id: 'o-old', reference: 'AVM', deletedAt: daysAgo(5) });
      await organizations.create(new Organization({ id: 'o-new', name: 'AVM 2', description: null, notes: null, logo: null, domains: [], reference: 'AVM', workspaceId: 'ws-1' }));

      await expect(new RestoreDeletedItem(repository, organizations).execute({ kind: DeletedItemKind.ORGANIZATION, id: 'o-old' }))
        .rejects.toThrow(ConflictError);
      expect(repository.restored).toHaveLength(0);
    });

    it('brings a team back as "Name (2)" when another took its name meanwhile, and says so in the log', async () => {
      repository.add({ kind: DeletedItemKind.TEAM, id: 'team-old', name: 'Level 1', deletedAt: daysAgo(2) });
      repository.live.push({ kind: DeletedItemKind.TEAM, workspaceId: 'ws-1', name: 'level 1 ' }, { kind: DeletedItemKind.TEAM, workspaceId: 'ws-1', name: 'Level 1 (2)' });
      const audit = new MockAuditLogRepository();
      const command = new RestoreDeletedItemCommand(new RestoreDeletedItem(repository, organizations), new CreateAuditLogEntry(new FakeIdGenerator(), audit));

      await command.execute({ kind: DeletedItemKind.TEAM, id: 'team-old', userId: 'admin-1' });

      expect(repository.restored.map((i) => i.name)).toEqual(['Level 1 (3)']);
      expect(audit.entries[0].metadata).toMatchObject({ name: 'Level 1 (3)', renamedFrom: 'Level 1' });
    });

    it('keeps the name of a department nobody else uses, and ignores other workspaces', async () => {
      repository.add({ kind: DeletedItemKind.DEPARTMENT, id: 'dep-old', name: 'Support', deletedAt: daysAgo(2) });
      repository.live.push({ kind: DeletedItemKind.DEPARTMENT, workspaceId: 'ws-2', name: 'Support' }, { kind: DeletedItemKind.TEAM, workspaceId: 'ws-1', name: 'Support' });
      const { renamedFrom } = await new RestoreDeletedItem(repository, organizations).execute({ kind: DeletedItemKind.DEPARTMENT, id: 'dep-old' });
      expect(renamedFrom).toBeNull();
      expect(repository.restored.map((i) => i.name)).toEqual(['Support']);
    });

    it('restores an organization whose reference is free', async () => {
      repository.add({ kind: DeletedItemKind.ORGANIZATION, id: 'o-old', reference: 'AVM', deletedAt: daysAgo(5) });
      await new RestoreDeletedItem(repository, organizations).execute({ kind: DeletedItemKind.ORGANIZATION, id: 'o-old' });
      expect(repository.restored.map((i) => i.id)).toEqual(['o-old']);
    });
  });

  describe('purge', () => {
    it('keeps everything while no retention is set (the default)', async () => {
      repository.add({ kind: DeletedItemKind.TICKET, id: 't-1', deletedAt: daysAgo(4000) }, ['a.png']);
      const storage = new FakeS3Storage();
      const result = await new PurgeDeletedItems(repository, new MockDeletedItemsSettingsRepository(), storage).execute(NOW);
      expect(result.retentionDays).toBeNull();
      expect(repository.purged).toHaveLength(0);
      expect(storage.deletedKeys).toHaveLength(0);
    });

    it('erases only what is older than the retention, with its files', async () => {
      repository.add({ kind: DeletedItemKind.TICKET, id: 't-old', deletedAt: daysAgo(31) }, ['t-old/a.png', 't-old/b.pdf']);
      repository.add({ kind: DeletedItemKind.TICKET, id: 't-new', deletedAt: daysAgo(29) }, ['t-new/a.png']);
      repository.add({ kind: DeletedItemKind.ORGANIZATION, id: 'o-old', deletedAt: daysAgo(40) }, ['logo.png']);
      repository.add({ kind: DeletedItemKind.PROJECT, id: 'p-old', deletedAt: daysAgo(31) });
      const settings = new MockDeletedItemsSettingsRepository(new DeletedItemsSettings({ id: 's', retentionDays: 30 }));
      const storage = new FakeS3Storage();
      storage.failingDeletes.add('t-old/b.pdf');

      const result = await new PurgeDeletedItems(repository, settings, storage).execute(NOW);

      expect(repository.purged.map((i) => i.id).sort()).toEqual(['o-old', 'p-old', 't-old']);
      expect(repository.items.map((i) => i.id)).toEqual(['t-new']);
      expect(result.counts).toEqual({ ticket: 1, project: 1, department: 0, team: 0, organization: 1 });
      // A file that fails to go does not stop the purge
      expect(result.filesDeleted).toBe(2);
    });
  });

  describe('purge, when something goes wrong', () => {
    const thirtyDays = () => new MockDeletedItemsSettingsRepository(new DeletedItemsSettings({ id: 's', retentionDays: 30 }));

    it('one item that cannot be erased does not stop the others, and is reported', async () => {
      repository.add({ kind: DeletedItemKind.DEPARTMENT, id: 'd-stuck', deletedAt: daysAgo(60) });
      repository.add({ kind: DeletedItemKind.DEPARTMENT, id: 'd-ok', deletedAt: daysAgo(50) });
      repository.add({ kind: DeletedItemKind.ORGANIZATION, id: 'o-ok', deletedAt: daysAgo(50) }, ['logo.png']);
      repository.failingPurges.add('d-stuck');

      const result = await new PurgeDeletedItems(repository, thirtyDays(), new FakeS3Storage()).execute(NOW);

      expect(repository.purged.map((i) => i.id).sort()).toEqual(['d-ok', 'o-ok']);
      expect(result.failed).toEqual([{ kind: DeletedItemKind.DEPARTMENT, id: 'd-stuck', error: 'violates foreign key constraint' }]);
      expect(result.counts.department).toBe(1);
    });

    it('leaves the files of an item restored while the purge ran', async () => {
      repository.add({ kind: DeletedItemKind.TICKET, id: 't-back', deletedAt: daysAgo(40) }, ['t-back/a.png']);
      repository.restoredMeanwhile.add('t-back');
      const storage = new FakeS3Storage();

      const result = await new PurgeDeletedItems(repository, thirtyDays(), storage).execute(NOW);

      expect(storage.deletedKeys).toEqual([]);
      expect(result.counts.ticket).toBe(0);
      expect(repository.restored.map((i) => i.id)).toEqual(['t-back']);
    });
  });

  describe('retention setting', () => {
    const update = (repo: MockDeletedItemsSettingsRepository) => new UpdateDeletedItemsSettings(repo, new FakeIdGenerator());

    it('sets days and back to keeping everything', async () => {
      const repo = new MockDeletedItemsSettingsRepository();
      expect(await update(repo).execute({ retentionDays: 90 })).toMatchObject({ before: null, after: 90 });
      expect(await update(repo).execute({ retentionDays: null })).toMatchObject({ before: 90, after: null });
      expect(repo.settings?.retentionDays).toBeNull();
    });

    it.each([0, -1, 3651, 1.5, '30'])('refuses %p', async (days) => {
      await expect(update(new MockDeletedItemsSettingsRepository()).execute({ retentionDays: days })).rejects.toThrow(DomainValidationError);
    });
  });

  describe('list', () => {
    it('names who deleted each item, newest first', async () => {
      repository.add({ kind: DeletedItemKind.TICKET, id: 't-1', deletedAt: daysAgo(3) });
      repository.add({ kind: DeletedItemKind.TICKET, id: 't-2', deletedAt: daysAgo(1) });
      repository.deleters.set('t-2', 'u-1');
      const users = new MockUserRepository();
      await users.create(new User({ id: 'u-1', email: 'a@b.c', password: 'x', firstName: 'Ana', lastName: 'Agente', isActive: true, isSystemAdmin: false, isEmailVerified: true, language: 'en', theme: 'system' } as ConstructorParameters<typeof User>[0]));

      const page = await new ListDeletedItemsQuery(repository, new SummarizeUsers(users)).execute({ kind: DeletedItemKind.TICKET, page: 1, limit: 25 });

      expect(page.items.map((i) => i.id)).toEqual(['t-2', 't-1']);
      expect(page.items[0].deletedBy).toEqual({ id: 'u-1', firstName: 'Ana', lastName: 'Agente' });
      expect(page.items[1].deletedBy).toBeNull();
      expect(page.items[0].workspace).toEqual({ id: 'ws-1', name: 'Acme', slug: 'acme' });
    });
  });
});
