import { SetBranding } from '../../../../src/workspace/domain/services/workspace-set-branding';
import { Workspace } from '../../../../src/workspace/domain/entities/workspace';
import { AvatarStyle } from '../../../../src/config/domain/enums/avatar-style.enum';
import { parseAvatarStyle } from '../../../../src/config/domain/services/avatar-style-parse';
import { DomainValidationError } from '../../../../src/shared/domain/errors';
import { MockWorkspaceRepository } from '../../../mocks/mock-workspace.repository';

describe('parseAvatarStyle', () => {
  it('takes every known style', () => {
    for (const style of Object.values(AvatarStyle)) expect(parseAvatarStyle(style)).toBe(style);
  });

  it('reads null or an empty value as "keep the level above"', () => {
    expect(parseAvatarStyle(null)).toBeNull();
    expect(parseAvatarStyle('')).toBeNull();
  });

  it('rejects anything else', () => {
    for (const value of ['Blobs', 'robots', 'unicorns', 42, {}, undefined]) {
      expect(() => parseAvatarStyle(value)).toThrow(DomainValidationError);
    }
  });
});

describe('SetBranding: avatar style', () => {
  let workspaces: MockWorkspaceRepository;
  let service: SetBranding;

  beforeEach(() => {
    workspaces = new MockWorkspaceRepository();
    workspaces.seed(new Workspace({ id: 'ws-1', name: 'Acme', slug: 'acme', description: '', appName: 'Acme Desk' }));
    service = new SetBranding(workspaces);
  });

  it('starts by keeping the installation choice', async () => {
    expect((await workspaces.findById('ws-1'))!.avatarStyle).toBeNull();
  });

  it('saves the chosen style and leaves the name alone', async () => {
    await service.execute({ workspaceId: 'ws-1', avatarStyle: 'blobs' });
    const saved = (await workspaces.findById('ws-1'))!;
    expect(saved.avatarStyle).toBe(AvatarStyle.BLOBS);
    expect(saved.appName).toBe('Acme Desk');
  });

  it('goes back to the installation choice with null', async () => {
    await service.execute({ workspaceId: 'ws-1', avatarStyle: 'gray' });
    await service.execute({ workspaceId: 'ws-1', avatarStyle: null });
    expect((await workspaces.findById('ws-1'))!.avatarStyle).toBeNull();
  });

  it('keeps the style when a change leaves it out', async () => {
    await service.execute({ workspaceId: 'ws-1', avatarStyle: 'initials' });
    await service.execute({ workspaceId: 'ws-1', appName: 'Acme' });
    expect((await workspaces.findById('ws-1'))!.avatarStyle).toBe(AvatarStyle.INITIALS);
  });

  it('refuses an unknown style without saving anything', async () => {
    await expect(service.execute({ workspaceId: 'ws-1', appName: 'Other', avatarStyle: 'unicorns' })).rejects.toThrow(DomainValidationError);
    const saved = (await workspaces.findById('ws-1'))!;
    expect(saved.appName).toBe('Acme Desk');
    expect(saved.avatarStyle).toBeNull();
  });
});
