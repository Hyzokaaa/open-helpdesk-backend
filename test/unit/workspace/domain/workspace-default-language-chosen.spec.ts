import { Workspace } from '../../../../src/workspace/domain/entities/workspace';
import { WorkspaceMember } from '../../../../src/workspace/domain/entities/workspace-member';
import { WorkspaceRole } from '../../../../src/workspace/domain/enums/workspace-role.enum';
import { User } from '../../../../src/user/domain/entities/user';
import { CreateWorkspace } from '../../../../src/workspace/domain/services/workspace-create';
import { UpdateWorkspaceDefaultLanguage } from '../../../../src/workspace/domain/services/workspace-update-default-language';
import { ApplyWorkspaceDefaultLanguage } from '../../../../src/workspace/domain/services/workspace-default-language-apply';
import { workspaceLanguage } from '../../../../src/workspace/domain/workspace-language';
import { DomainValidationError } from '../../../../src/shared/domain/errors';
import { MockWorkspaceRepository } from '../../../mocks/mock-workspace.repository';
import { MockWorkspaceMemberRepository } from '../../../mocks/mock-workspace-member.repository';
import { MockUserRepository } from '../../../mocks/mock-user.repository';
import { UpdateUserProfile } from '../../../../src/user/domain/services/user-update-profile';
import { FakeIdGenerator } from '../../../mocks/fake-id-generator';

const user = (id: string, language: string) => new User({
  id, email: `${id}@acme.com`, password: 'hashed:x', firstName: id, lastName: '',
  isActive: true, isSystemAdmin: false, isEmailVerified: true, language, theme: 'system',
});

describe('The workspace default language, once picked', () => {
  let workspaces: MockWorkspaceRepository;

  beforeEach(() => {
    workspaces = new MockWorkspaceRepository();
  });

  it('leads nothing beyond invitations while it is only the creator\'s', async () => {
    const workspace = await new CreateWorkspace(new FakeIdGenerator('ws'), workspaces)
      .execute({ name: 'Support', description: '', defaultLanguage: 'en' });

    expect(workspace.defaultLanguage).toBe('en');
    expect(workspaceLanguage(workspace)).toBeNull();
  });

  it('leads the portal and new users when picked while creating it', async () => {
    const workspace = await new CreateWorkspace(new FakeIdGenerator('ws'), workspaces)
      .execute({ name: 'Support', description: '', defaultLanguage: 'en-GB', defaultLanguageChosen: true });

    expect(workspaceLanguage(workspace)).toBe('en-GB');
    expect(workspaceLanguage(await workspaces.findById(workspace.getId()))).toBe('en-GB');
  });

  it('counts as picked once changed in the settings', async () => {
    workspaces.seed(new Workspace({ id: 'ws-1', name: 'Support', slug: 'support', description: '', defaultLanguage: 'en' }));

    await new UpdateWorkspaceDefaultLanguage(workspaces).execute({ workspaceId: 'ws-1', language: 'en-GB' });

    expect(workspaceLanguage(await workspaces.findById('ws-1'))).toBe('en-GB');
  });
});

describe('ApplyWorkspaceDefaultLanguage', () => {
  let workspaces: MockWorkspaceRepository;
  let members: MockWorkspaceMemberRepository;
  let users: MockUserRepository;
  let service: ApplyWorkspaceDefaultLanguage;

  beforeEach(() => {
    workspaces = new MockWorkspaceRepository();
    members = new MockWorkspaceMemberRepository();
    users = new MockUserRepository();
    service = new ApplyWorkspaceDefaultLanguage(workspaces, members, users);
    users.seed(user('agent', 'en'));
    users.seed(user('customer', 'es'));
    users.seed(user('british', 'en-GB'));
    users.seed(user('elsewhere', 'en'));
    members.seed(new WorkspaceMember({ id: 'm-1', workspaceId: 'ws-1', userId: 'agent', role: WorkspaceRole.ADMIN }));
    members.seed(new WorkspaceMember({ id: 'm-2', workspaceId: 'ws-1', userId: 'customer', role: WorkspaceRole.USER }));
    members.seed(new WorkspaceMember({ id: 'm-3', workspaceId: 'ws-1', userId: 'british', role: WorkspaceRole.AGENT }));
    members.seed(new WorkspaceMember({ id: 'm-4', workspaceId: 'ws-2', userId: 'elsewhere', role: WorkspaceRole.AGENT }));
  });

  it('gives every member, customers too, the picked language and counts who changed', async () => {
    workspaces.seed(new Workspace({ id: 'ws-1', name: 'Support', slug: 'support', description: '', defaultLanguage: 'en-GB', defaultLanguageChosen: true }));

    const result = await service.execute({ workspaceId: 'ws-1' });

    expect(result).toEqual({ language: 'en-GB', members: 3, changed: 2, kept: 0 });
    expect((await users.findById('agent'))!.language).toBe('en-GB');
    expect((await users.findById('customer'))!.language).toBe('en-GB');
    expect((await users.findById('elsewhere'))!.language).toBe('en');
  });

  it('leaves alone whoever changed their own language in Preferences', async () => {
    workspaces.seed(new Workspace({ id: 'ws-1', name: 'Support', slug: 'support', description: '', defaultLanguage: 'en-GB', defaultLanguageChosen: true }));
    await new UpdateUserProfile(users).execute({ userId: 'customer', language: 'es' });

    const result = await service.execute({ workspaceId: 'ws-1' });

    expect(result).toEqual({ language: 'en-GB', members: 3, changed: 1, kept: 1 });
    expect((await users.findById('customer'))!.language).toBe('es');
    expect((await users.findById('agent'))!.language).toBe('en-GB');
  });

  it('refuses a language nobody picked, set by itself from the creator\'s', async () => {
    workspaces.seed(new Workspace({ id: 'ws-1', name: 'Support', slug: 'support', description: '', defaultLanguage: 'en' }));

    await expect(service.execute({ workspaceId: 'ws-1' })).rejects.toThrow(DomainValidationError);
    expect((await users.findById('customer'))!.language).toBe('es');
  });
});
