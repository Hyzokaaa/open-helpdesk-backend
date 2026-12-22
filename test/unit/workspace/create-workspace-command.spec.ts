import { CreateWorkspaceCommand } from '../../../src/workspace/application/commands/create-workspace.command';
import { CreateWorkspace } from '../../../src/workspace/domain/services/workspace-create';
import { AddWorkspaceMember } from '../../../src/workspace/domain/services/workspace-add-member';
import { EnsureCanCreateWorkspace } from '../../../src/workspace/domain/services/workspace-ensure-can-create';
import { ResolveWorkspaceCreationPolicy } from '../../../src/workspace/domain/services/workspace-creation-policy-resolve';
import { UpdateWorkspaceCreationSettings } from '../../../src/workspace/domain/services/workspace-creation-settings-update';
import { WorkspaceCreationSettings } from '../../../src/workspace/domain/entities/workspace-creation-settings';
import { WorkspaceCreationSettingsRepository } from '../../../src/workspace/domain/repositories/workspace-creation-settings.repository';
import { CreateAuditLogEntry } from '../../../src/audit-log/domain/services/audit-log-create';
import { AccessDeniedError, ConflictError } from '../../../src/shared/domain/errors';
import { MockWorkspaceRepository } from '../../mocks/mock-workspace.repository';
import { MockWorkspaceMemberRepository } from '../../mocks/mock-workspace-member.repository';
import { FakeIdGenerator } from '../../mocks/fake-id-generator';
import { MockWorkspaceTicketStatusRepository } from '../../mocks/mock-workspace-ticket-status.repository';
import { SeedDefaultTicketStatuses } from '../../../src/ticket-status/domain/services/ticket-status-seed';
import { FindOrCreateOwnerAccount } from '../../../src/account/domain/services/account-find-or-create-for-owner';
import { MockAccountRepository } from '../../mocks/mock-account.repository';
import { Account } from '../../../src/account/domain/entities/account';
import { WORKSPACE_CREATED_EVENT } from '../../../src/workspace/domain/workspace-created-event';

class InMemorySettings implements WorkspaceCreationSettingsRepository {
  settings: WorkspaceCreationSettings | null = null;
  async find() { return this.settings; }
  async save(s: WorkspaceCreationSettings) { this.settings = s; }
}

describe('workspace creation', () => {
  let workspaces: MockWorkspaceRepository;
  let settings: InMemorySettings;

  const command = (environmentSelfService: boolean | null) => {
    const ids = new FakeIdGenerator();
    const policy = new ResolveWorkspaceCreationPolicy(settings, environmentSelfService);
    return new CreateWorkspaceCommand(
      new CreateWorkspace(ids, workspaces),
      new EnsureCanCreateWorkspace(policy),
      new AddWorkspaceMember(ids, new MockWorkspaceMemberRepository()),
      new CreateAuditLogEntry(ids, { create: async () => {} } as any),
    );
  };
  const create = (cmd: CreateWorkspaceCommand, creatorIsSystemAdmin: boolean) =>
    cmd.execute({ name: 'Mine', description: '', creatorUserId: 'user-1', creatorIsSystemAdmin });

  beforeEach(() => {
    workspaces = new MockWorkspaceRepository();
    settings = new InMemorySettings();
  });

  describe('CreateWorkspaceCommand', () => {
    it('does not let a regular user create a workspace by default', async () => {
      await expect(create(command(null), false)).rejects.toThrow(AccessDeniedError);
      expect(await workspaces.findAll()).toHaveLength(0);
    });

    it('gives the new workspace its six default ticket statuses', async () => {
      const statuses = new MockWorkspaceTicketStatusRepository();
      const ids = new FakeIdGenerator();
      const cmd = new CreateWorkspaceCommand(
        new CreateWorkspace(ids, workspaces),
        new EnsureCanCreateWorkspace(new ResolveWorkspaceCreationPolicy(settings, null)),
        new AddWorkspaceMember(ids, new MockWorkspaceMemberRepository()),
        new CreateAuditLogEntry(ids, { create: async () => {} } as any),
        undefined,
        new SeedDefaultTicketStatuses(ids, statuses),
      );

      const { id } = await create(cmd, true);

      const seeded = await statuses.findByWorkspaceId(id);
      expect(seeded).toHaveLength(6);
      expect(seeded.every((s) => s.isDefault && s.isSystem)).toBe(true);
    });

    it('gives a creator without an account one, puts the workspace in it, and says it was created', async () => {
      const accounts = new MockAccountRepository();
      const emitted: Array<{ name: string; data: any }> = [];
      const ids = new FakeIdGenerator();
      const cmd = new CreateWorkspaceCommand(
        new CreateWorkspace(ids, workspaces),
        new EnsureCanCreateWorkspace(new ResolveWorkspaceCreationPolicy(settings, null)),
        new AddWorkspaceMember(ids, new MockWorkspaceMemberRepository()),
        new CreateAuditLogEntry(ids, { create: async () => {} } as any),
        undefined,
        undefined,
        new FindOrCreateOwnerAccount(ids, accounts),
        { emit: (name: string, data: unknown) => { emitted.push({ name, data }); } },
      );

      const { id } = await cmd.execute({ name: 'Mine', description: '', creatorUserId: 'user-1', creatorIsSystemAdmin: true, creatorFirstName: 'Ana' });

      const account = await accounts.findByOwnerId('user-1');
      expect(account).not.toBeNull();
      expect((await workspaces.findById(id))?.accountId).toBe(account!.getId());
      expect(emitted).toEqual([{ name: WORKSPACE_CREATED_EVENT, data: { workspaceId: id, accountId: account!.getId(), creatorUserId: 'user-1' } }]);
    });

    it('reuses the account the creator already owns', async () => {
      const accounts = new MockAccountRepository();
      await accounts.create(new Account({ id: 'acc-1', ownerId: 'user-1', name: 'Ana' }));
      const ids = new FakeIdGenerator();
      const cmd = new CreateWorkspaceCommand(
        new CreateWorkspace(ids, workspaces),
        new EnsureCanCreateWorkspace(new ResolveWorkspaceCreationPolicy(settings, null)),
        new AddWorkspaceMember(ids, new MockWorkspaceMemberRepository()),
        new CreateAuditLogEntry(ids, { create: async () => {} } as any),
        undefined, undefined, new FindOrCreateOwnerAccount(ids, accounts),
      );
      const { id } = await cmd.execute({ name: 'Mine', description: '', creatorUserId: 'user-1', creatorIsSystemAdmin: true });
      expect((await workspaces.findById(id))?.accountId).toBe('acc-1');
    });

    it('creates no account for someone who may not create the workspace', async () => {
      const accounts = new MockAccountRepository();
      const ids = new FakeIdGenerator();
      const cmd = new CreateWorkspaceCommand(
        new CreateWorkspace(ids, workspaces),
        new EnsureCanCreateWorkspace(new ResolveWorkspaceCreationPolicy(settings, null)),
        new AddWorkspaceMember(ids, new MockWorkspaceMemberRepository()),
        new CreateAuditLogEntry(ids, { create: async () => {} } as any),
        undefined, undefined, new FindOrCreateOwnerAccount(ids, accounts),
      );
      await expect(cmd.execute({ name: 'Mine', description: '', creatorUserId: 'user-1', creatorIsSystemAdmin: false })).rejects.toThrow(AccessDeniedError);
      expect(await accounts.findByOwnerId('user-1')).toBeNull();
    });

    it('always lets a system admin create a workspace', async () => {
      await expect(create(command(false), true)).resolves.toMatchObject({ slug: 'mine' });
    });

    it('lets a regular user create one when the admin panel allows it', async () => {
      settings.settings = new WorkspaceCreationSettings({ id: 's-1', selfService: true });

      await expect(create(command(null), false)).resolves.toMatchObject({ slug: 'mine' });
    });

    it('lets a regular user create one when the environment allows it', async () => {
      await expect(create(command(true), false)).resolves.toMatchObject({ slug: 'mine' });
    });

    it('follows the environment over the admin panel', async () => {
      settings.settings = new WorkspaceCreationSettings({ id: 's-1', selfService: true });

      await expect(create(command(false), false)).rejects.toThrow(AccessDeniedError);
    });
  });

  describe('UpdateWorkspaceCreationSettings', () => {
    const update = (environmentSelfService: boolean | null, selfService: boolean) => {
      const policy = new ResolveWorkspaceCreationPolicy(settings, environmentSelfService);
      return new UpdateWorkspaceCreationSettings(settings, new FakeIdGenerator(), policy).execute({ selfService });
    };

    it('saves the choice when the environment leaves it to the panel', async () => {
      await expect(update(null, true)).resolves.toEqual({ selfService: true, lockedByEnvironment: false });
      expect(settings.settings!.selfService).toBe(true);
    });

    it('refuses to change it when the environment fixes it', async () => {
      await expect(update(true, false)).rejects.toThrow(ConflictError);
      expect(settings.settings).toBeNull();
    });
  });
});
