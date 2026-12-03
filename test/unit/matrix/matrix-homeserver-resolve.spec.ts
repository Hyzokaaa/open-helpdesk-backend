import { ResolveMatrixHomeserver } from '../../../src/matrix/domain/services/matrix-homeserver-resolve';
import { DomainValidationError } from '../../../src/shared/domain/errors';
import { PrivateNetworkUrlError } from '../../../src/shared/infrastructure/private-network';
import { FakeMatrixClient } from '../../mocks/mock-matrix';

describe('Finding the homeserver of a Matrix ID', () => {
  let client: FakeMatrixClient;
  let reached: string[];
  const resolve = (userId: string, ensureReachable = async (url: string) => { reached.push(url); }) =>
    new ResolveMatrixHomeserver(client, ensureReachable).execute(userId);

  beforeEach(() => {
    client = new FakeMatrixClient();
    reached = [];
  });

  it("follows the server name's .well-known", async () => {
    client.wellKnown['example.org'] = 'https://matrix.example.org';
    expect(await resolve('@bot:example.org')).toEqual({ serverName: 'example.org', homeserverUrl: 'https://matrix.example.org', source: 'well-known' });
    expect(reached).toEqual(['https://example.org']);
  });

  it('falls back on the host the federation .well-known names, only when a homeserver answers there', async () => {
    client.federation['fed.org'] = 'https://matrix.fed.org';
    expect(await resolve('@bot:fed.org')).toMatchObject({ homeserverUrl: 'https://fed.org', source: 'guess' });

    client.homeservers.add('https://matrix.fed.org');
    expect(await resolve('@bot:fed.org')).toEqual({ serverName: 'fed.org', homeserverUrl: 'https://matrix.fed.org', source: 'server-well-known' });

    // The clients' .well-known comes first
    client.wellKnown['fed.org'] = 'https://client.fed.org';
    expect(await resolve('@bot:fed.org')).toMatchObject({ homeserverUrl: 'https://client.fed.org', source: 'well-known' });
  });

  it('uses the server name when a homeserver answers there, and only guesses it otherwise', async () => {
    client.homeservers.add('https://direct.org');
    expect(await resolve('@bot:direct.org')).toMatchObject({ homeserverUrl: 'https://direct.org', source: 'server-name' });
    expect(await resolve('@bot:nothing.org')).toMatchObject({ homeserverUrl: 'https://nothing.org', source: 'guess' });
  });

  it('asks nothing of a server the scope may not reach', async () => {
    client.wellKnown['inside.lan'] = 'https://matrix.inside.lan';
    const refuse = async () => { throw new PrivateNetworkUrlError(); };
    expect(await resolve('@bot:inside.lan', refuse)).toMatchObject({ homeserverUrl: 'https://inside.lan', source: 'guess' });
  });

  it('refuses what is not a Matrix ID', async () => {
    await expect(resolve('bot@example.org')).rejects.toBeInstanceOf(DomainValidationError);
  });
});
