import { TicketOpenMode, DEFAULT_TICKET_OPEN_MODE } from '../../../src/config/domain/enums/ticket-open-mode.enum';
import { parseTicketOpenMode } from '../../../src/config/domain/services/ticket-open-mode-parse';
import { UpdateSystemInterface } from '../../../src/config/domain/services/system-interface-settings-update';
import { SystemInterfaceSettings } from '../../../src/config/domain/entities/system-interface-settings';
import { SystemInterfaceSettingsRepository } from '../../../src/config/domain/repositories/system-interface-settings.repository';
import { SetWorkspaceTicketOpenMode } from '../../../src/workspace/domain/services/workspace-set-ticket-open-mode';
import { Workspace } from '../../../src/workspace/domain/entities/workspace';
import { UpdateUserProfile } from '../../../src/user/domain/services/user-update-profile';
import { User } from '../../../src/user/domain/entities/user';
import { DomainValidationError } from '../../../src/shared/domain/errors';
import { MockWorkspaceRepository } from '../../mocks/mock-workspace.repository';
import { MockUserRepository } from '../../mocks/mock-user.repository';

class MemorySystemInterfaceRepository implements SystemInterfaceSettingsRepository {
  saved: SystemInterfaceSettings | null = null;
  async find() { return this.saved; }
  async save(settings: SystemInterfaceSettings) { this.saved = new SystemInterfaceSettings({ ...settings }); }
}

describe('parseTicketOpenMode', () => {
  it('takes every known mode', () => {
    for (const mode of Object.values(TicketOpenMode)) expect(parseTicketOpenMode(mode)).toBe(mode);
  });

  it('reads null or an empty value as "keep the level above"', () => {
    expect(parseTicketOpenMode(null)).toBeNull();
    expect(parseTicketOpenMode('')).toBeNull();
  });

  it('rejects anything else', () => {
    for (const value of ['Page', 'modal', 'tab', 1, {}, undefined]) {
      expect(() => parseTicketOpenMode(value)).toThrow(DomainValidationError);
    }
  });

  it('opens tickets on their own page by default', () => {
    expect(DEFAULT_TICKET_OPEN_MODE).toBe(TicketOpenMode.PAGE);
  });
});

describe('UpdateSystemInterface: where the installation opens tickets', () => {
  const ids = { create: () => 'settings-1' };

  it('saves the first choice on an installation that never chose', async () => {
    const repository = new MemorySystemInterfaceRepository();
    const result = await new UpdateSystemInterface(ids, repository).execute({ ticketOpenMode: 'page' });
    expect(result).toEqual({ before: null, after: TicketOpenMode.PAGE });
    expect(repository.saved?.ticketOpenMode).toBe(TicketOpenMode.PAGE);
  });

  it('keeps the choice when a change leaves it out, and goes back to the default with null', async () => {
    const repository = new MemorySystemInterfaceRepository();
    const service = new UpdateSystemInterface(ids, repository);
    await service.execute({ ticketOpenMode: 'page' });
    await service.execute({});
    expect(repository.saved?.ticketOpenMode).toBe(TicketOpenMode.PAGE);
    await service.execute({ ticketOpenMode: null });
    expect(repository.saved?.ticketOpenMode).toBeNull();
  });

  it('refuses an unknown mode without saving anything', async () => {
    const repository = new MemorySystemInterfaceRepository();
    await expect(new UpdateSystemInterface(ids, repository).execute({ ticketOpenMode: 'modal' })).rejects.toThrow(DomainValidationError);
    expect(repository.saved).toBeNull();
  });
});

describe('SetWorkspaceTicketOpenMode', () => {
  let workspaces: MockWorkspaceRepository;

  beforeEach(() => {
    workspaces = new MockWorkspaceRepository();
    workspaces.seed(new Workspace({ id: 'ws-1', name: 'Acme', slug: 'acme', description: '' }));
  });

  it('starts by keeping the installation choice', async () => {
    expect((await workspaces.findById('ws-1'))!.ticketOpenMode).toBeNull();
  });

  it('saves its own choice and goes back to the installation\'s with null', async () => {
    const service = new SetWorkspaceTicketOpenMode(workspaces);
    expect(await service.execute({ workspaceId: 'ws-1', ticketOpenMode: 'page' })).toEqual({ before: null, after: TicketOpenMode.PAGE });
    expect((await workspaces.findById('ws-1'))!.ticketOpenMode).toBe(TicketOpenMode.PAGE);
    await service.execute({ workspaceId: 'ws-1', ticketOpenMode: null });
    expect((await workspaces.findById('ws-1'))!.ticketOpenMode).toBeNull();
  });

  it('refuses an unknown mode and leaves the workspace as it was', async () => {
    await expect(new SetWorkspaceTicketOpenMode(workspaces).execute({ workspaceId: 'ws-1', ticketOpenMode: 'tab' })).rejects.toThrow(DomainValidationError);
    expect((await workspaces.findById('ws-1'))!.ticketOpenMode).toBeNull();
  });
});

describe('UpdateUserProfile: where tickets open for the person', () => {
  let users: MockUserRepository;

  beforeEach(async () => {
    users = new MockUserRepository();
    await users.create(new User({
      id: 'u-1', email: 'ana@acme.test', password: 'hashed', firstName: 'Ana', lastName: 'Test',
      isActive: true, isSystemAdmin: false, isEmailVerified: true, language: 'en', theme: 'system',
    }));
  });

  it('starts by keeping each workspace\'s choice', async () => {
    expect((await users.findById('u-1'))!.ticketOpenMode).toBeNull();
  });

  it('saves their own choice, keeps it on other changes and clears it with null', async () => {
    const service = new UpdateUserProfile(users);
    await service.execute({ userId: 'u-1', ticketOpenMode: 'panel' });
    expect((await users.findById('u-1'))!.ticketOpenMode).toBe(TicketOpenMode.PANEL);
    await service.execute({ userId: 'u-1', theme: 'dark' });
    expect((await users.findById('u-1'))!.ticketOpenMode).toBe(TicketOpenMode.PANEL);
    await service.execute({ userId: 'u-1', ticketOpenMode: null });
    expect((await users.findById('u-1'))!.ticketOpenMode).toBeNull();
  });

  it('refuses an unknown mode without saving anything', async () => {
    await expect(new UpdateUserProfile(users).execute({ userId: 'u-1', theme: 'dark', ticketOpenMode: 'modal' })).rejects.toThrow(DomainValidationError);
    const user = (await users.findById('u-1'))!;
    expect(user.theme).toBe('system');
    expect(user.ticketOpenMode).toBeNull();
  });
});
