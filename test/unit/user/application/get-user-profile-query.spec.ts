import { GetUserProfileQuery } from '../../../../src/user/application/queries/get-user-profile.query';
import { User } from '../../../../src/user/domain/entities/user';
import { ResolveWorkspaceCreationPolicy } from '../../../../src/workspace/domain/services/workspace-creation-policy-resolve';
import { WorkspaceCreationSettings } from '../../../../src/workspace/domain/entities/workspace-creation-settings';
import { MockUserRepository } from '../../../mocks/mock-user.repository';
import { UserAvatarSource } from '../../../../src/user/domain/enums/user-avatar-source.enum';
import { GravatarAvatarFetcher } from '../../../../src/user/infrastructure/avatar/gravatar-avatar-fetcher';

describe('GetUserProfileQuery capabilities', () => {
  let users: MockUserRepository;

  const seedUser = (id: string, isSystemAdmin: boolean) =>
    users.seed(new User({
      id, email: `${id}@test.local`, password: 'x', firstName: 'A', lastName: 'B',
      isActive: true, isSystemAdmin, isEmailVerified: true, language: 'en', theme: 'system',
    }));

  // Settings saved in the admin panel, and the environment override (null leaves it to the panel)
  const profile = (userId: string, panelSelfService: boolean | null, environmentSelfService: boolean | null = null) => {
    const settings = {
      find: async () => (panelSelfService === null ? null : new WorkspaceCreationSettings({ id: 's', selfService: panelSelfService })),
      save: async () => {},
    };
    const policy = new ResolveWorkspaceCreationPolicy(settings, environmentSelfService);
    return new GetUserProfileQuery(users, undefined, policy).execute({ userId });
  };

  beforeEach(() => {
    users = new MockUserRepository();
    seedUser('root', true);
    seedUser('user', false);
  });

  it('lets a system admin create workspaces', async () => {
    expect((await profile('root', null)).capabilities.createWorkspace).toBe(true);
  });

  it('does not let a regular user by default', async () => {
    expect((await profile('user', null)).capabilities.createWorkspace).toBe(false);
  });

  it('lets a regular user when self-service is on, from the panel or the environment', async () => {
    expect((await profile('user', true)).capabilities.createWorkspace).toBe(true);
    expect((await profile('user', null, true)).capabilities.createWorkspace).toBe(true);
  });

  it('follows the environment over the panel', async () => {
    expect((await profile('user', true, false)).capabilities.createWorkspace).toBe(false);
  });
});

describe('GetUserProfileQuery avatar import', () => {
  const noNetwork = async () => { throw new Error('no network in tests'); };
  const profile = (matrixLinked: boolean | Error) => {
    const users = new MockUserRepository();
    users.seed(new User({
      id: 'u', email: 'u@test.local', password: 'x', firstName: 'A', lastName: 'B',
      isActive: true, isSystemAdmin: false, isEmailVerified: true, language: 'en', theme: 'system',
    }));
    const matrix = {
      source: UserAvatarSource.MATRIX,
      linked: async () => { if (matrixLinked instanceof Error) throw matrixLinked; return matrixLinked; },
      fetch: noNetwork,
    };
    const fetchers = [new GravatarAvatarFetcher(noNetwork), matrix];
    return new GetUserProfileQuery(users, undefined, undefined, fetchers).execute({ userId: 'u' });
  };

  it('says which services their avatar can be imported from, without calling them', async () => {
    expect((await profile(true)).avatarImport).toEqual({ matrix: true, gravatar: true });
    expect((await profile(false)).avatarImport).toEqual({ matrix: false, gravatar: true });
  });

  it('counts a service it cannot tell about as not linked', async () => {
    expect((await profile(new Error('db down'))).avatarImport.matrix).toBe(false);
  });
});
