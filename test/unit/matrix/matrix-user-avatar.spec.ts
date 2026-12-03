import { MatrixBot } from '../../../src/matrix/domain/entities/matrix-bot';
import { MatrixIdentity } from '../../../src/matrix/domain/entities/matrix-identity';
import { MatrixApiError, parseMxcUri } from '../../../src/matrix/domain/matrix-client';
import { FindMatrixDirectBot } from '../../../src/matrix/domain/services/matrix-direct-bot-find';
import { FetchMatrixUserAvatar } from '../../../src/matrix/domain/services/matrix-user-avatar-fetch';
import { HttpMatrixClient } from '../../../src/matrix/infrastructure/http/http-matrix-client';
import { User } from '../../../src/user/domain/entities/user';
import { WorkspaceMember } from '../../../src/workspace/domain/entities/workspace-member';
import { WorkspaceRole } from '../../../src/workspace/domain/enums/workspace-role.enum';
import { MockUserRepository } from '../../mocks/mock-user.repository';
import { MockWorkspaceMemberRepository } from '../../mocks/mock-workspace-member.repository';
import { FakeMatrixClient, FakeSecretCipher, MockMatrixBotRepository, MockMatrixIdentityRepository } from '../../mocks/mock-matrix';

const identity = (userId: string, verified: boolean) => new MatrixIdentity({
  id: `i-${userId}`, userId, matrixUserId: `@${userId}:example.org`, verifiedAt: verified ? new Date('2026-11-01') : null,
  codeHash: null, codeExpiresAt: null, codeAttempts: 0, codeSentAt: null, codeSends: 0, sendWindowStartedAt: null,
});

// Ana is an agent of ws-1, whose notices go out through the installation's bot
describe('The picture of a user\'s Matrix account', () => {
  let client: FakeMatrixClient;
  let identities: MockMatrixIdentityRepository;
  let bots: MockMatrixBotRepository;
  const fetchAvatar = (userId = 'ana', maxBytes = 1024) => {
    const users = new MockUserRepository();
    users.seed(new User({ id: userId, email: `${userId}@acme.test`, password: 'x', firstName: userId, lastName: 'T', isActive: true, isSystemAdmin: false, isEmailVerified: true, language: 'en', theme: 'system' }));
    const members = new MockWorkspaceMemberRepository();
    members.seed(new WorkspaceMember({ id: 'm-1', workspaceId: 'ws-1', userId, role: WorkspaceRole.AGENT }));
    return new FetchMatrixUserAvatar(identities, new FindMatrixDirectBot(bots, members, users), client, new FakeSecretCipher());
  };

  beforeEach(async () => {
    client = new FakeMatrixClient();
    identities = new MockMatrixIdentityRepository();
    bots = new MockMatrixBotRepository();
    await bots.save(new MatrixBot({ id: 'helpdesk', workspaceId: null, homeserverUrl: 'https://m.example.org', userId: '@helpdesk:example.org', deviceId: null, encryptedAccessToken: 'enc:bot-token' }));
    client.avatars['@ana:example.org'] = 'mxc://example.org/abc';
    client.media['mxc://example.org/abc'] = Buffer.from('picture');
  });

  it('is downloaded with the token of the bot that sends them their notices', async () => {
    await identities.save(identity('ana', true));

    await expect(fetchAvatar().execute({ userId: 'ana', maxBytes: 1024 })).resolves.toEqual(Buffer.from('picture'));
    expect(client.mediaCalls).toEqual([
      { kind: 'profile', target: '@ana:example.org', token: 'bot-token' },
      { kind: 'download', target: 'mxc://example.org/abc', token: 'bot-token' },
    ]);
    await expect(fetchAvatar().linked('ana')).resolves.toBe(true);
  });

  it('is not looked for until the account is verified', async () => {
    await identities.save(identity('ana', false));

    await expect(fetchAvatar().execute({ userId: 'ana', maxBytes: 1024 })).resolves.toBeNull();
    await expect(fetchAvatar().linked('ana')).resolves.toBe(false);
    expect(client.mediaCalls).toEqual([]);
  });

  it('is none when the account has no picture, or no bot can reach them', async () => {
    await identities.save(identity('ana', true));
    delete client.avatars['@ana:example.org'];
    await expect(fetchAvatar().execute({ userId: 'ana', maxBytes: 1024 })).resolves.toBeNull();

    client.avatars['@ana:example.org'] = 'mxc://example.org/abc';
    await bots.delete('helpdesk');
    await expect(fetchAvatar().execute({ userId: 'ana', maxBytes: 1024 })).resolves.toBeNull();
  });

  it('reads mxc:// addresses and nothing else', () => {
    expect(parseMxcUri('mxc://example.org/AbC_12-x')).toEqual({ server: 'example.org', mediaId: 'AbC_12-x' });
    expect(parseMxcUri('mxc://example.org:8448/abc')).toEqual({ server: 'example.org:8448', mediaId: 'abc' });
    for (const uri of ['https://example.org/abc', 'mxc://example.org/../x', 'mxc://exa mple.org/abc', 'mxc://example.org/a/b', 'mxc://example.org/']) {
      expect(parseMxcUri(uri)).toBeNull();
    }
  });
});

describe('HttpMatrixClient and media', () => {
  const realFetch = global.fetch;
  let fetched: Array<{ url: string; auth: string | null }>;
  const client = () => new HttpMatrixClient(new MockMatrixBotRepository() as any);
  /** Answers by URL; a URL missing here answers 404 M_UNRECOGNIZED, as an older server does. */
  const serve = (answers: Record<string, () => Response>) => {
    global.fetch = (async (url: string, init?: RequestInit) => {
      fetched.push({ url, auth: new Headers(init?.headers).get('authorization') });
      return answers[url]?.() ?? new Response(JSON.stringify({ errcode: 'M_UNRECOGNIZED', error: 'Unrecognized request' }), { status: 404 });
    }) as typeof fetch;
  };
  const V1 = 'https://m.example.org/_matrix/client/v1/media/download/example.org/abc';
  const V3 = 'https://m.example.org/_matrix/media/v3/download/example.org/abc';

  beforeEach(() => { fetched = []; });
  afterEach(() => { global.fetch = realFetch; });

  it('reads the profile picture\'s address, none when it is not set', async () => {
    serve({ 'https://m.example.org/_matrix/client/v3/profile/%40ana%3Aexample.org/avatar_url': () => new Response(JSON.stringify({ avatar_url: 'mxc://example.org/abc' })) });
    await expect(client().profileAvatarUrl('https://m.example.org/', 'tok', '@ana:example.org')).resolves.toBe('mxc://example.org/abc');
    expect(fetched[0].auth).toBe('Bearer tok');
    serve({ 'https://m.example.org/_matrix/client/v3/profile/%40ana%3Aexample.org/avatar_url': () => new Response(JSON.stringify({ errcode: 'M_NOT_FOUND' }), { status: 404 }) });
    await expect(client().profileAvatarUrl('https://m.example.org', 'tok', '@ana:example.org')).resolves.toBeNull();
  });

  it('downloads through authenticated media, with the token', async () => {
    serve({ [V1]: () => new Response(new Uint8Array([1, 2, 3])) });
    await expect(client().downloadMedia('https://m.example.org', 'tok', 'mxc://example.org/abc', 100)).resolves.toEqual(Buffer.from([1, 2, 3]));
    expect(fetched).toEqual([{ url: V1, auth: 'Bearer tok' }]);
  });

  it('falls back to the older media API on a server that does not know the new one', async () => {
    serve({ [V3]: () => new Response(new Uint8Array([4, 5])) });
    await expect(client().downloadMedia('https://m.example.org', 'tok', 'mxc://example.org/abc', 100)).resolves.toEqual(Buffer.from([4, 5]));
    expect(fetched.map((f) => f.url)).toEqual([V1, V3]);
  });

  it('does not fall back when the media itself is missing, and refuses one too large', async () => {
    serve({ [V1]: () => new Response(JSON.stringify({ errcode: 'M_NOT_FOUND' }), { status: 404 }) });
    await expect(client().downloadMedia('https://m.example.org', 'tok', 'mxc://example.org/abc', 100)).rejects.toMatchObject({ status: 404, errcode: 'M_NOT_FOUND' });
    expect(fetched).toHaveLength(1);

    serve({ [V1]: () => new Response(new Uint8Array(101)) });
    await expect(client().downloadMedia('https://m.example.org', 'tok', 'mxc://example.org/abc', 100)).rejects.toBeInstanceOf(MatrixApiError);
    await expect(client().downloadMedia('https://m.example.org', 'tok', 'https://evil.test/x', 100)).rejects.toMatchObject({ status: 400 });
  });
});
