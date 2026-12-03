import { DomainValidationError } from '../../../shared/domain/errors';
import { MatrixClient } from '../matrix-client';

/** The server part of a Matrix ID, or null when it is not one. */
export function matrixServerName(userId: string): string | null {
  const match = /^@[^:\s]+:([A-Za-z0-9.-]+(?::\d+)?)$/.exec(userId.trim());
  return match ? match[1] : null;
}

/**
 * Where the address came from: the server name's .well-known for clients, else the host its
 * .well-known for federation names when a homeserver answers there, else the server name itself
 * answering as a homeserver; or nothing answered and it is only the server name as a guess.
 */
export type MatrixHomeserverSource = 'well-known' | 'server-well-known' | 'server-name' | 'guess';

export interface ResolvedMatrixHomeserver {
  serverName: string;
  homeserverUrl: string;
  source: MatrixHomeserverSource;
}

/**
 * The homeserver a server name leads to, as Matrix clients find it (.well-known/matrix/client),
 * then two fallbacks that are checked before they are used: the host of .well-known/matrix/server
 * (meant for federation, so only when the client API answers there) and the server name itself.
 * Null when none of them gives one.
 */
export async function findMatrixHomeserver(
  client: MatrixClient,
  serverName: string,
): Promise<{ homeserverUrl: string; source: Exclude<MatrixHomeserverSource, 'guess'> } | null> {
  const delegated = await client.discoverHomeserver(serverName);
  if (delegated) return { homeserverUrl: delegated, source: 'well-known' };

  const federation = await client.discoverFederationHost(serverName);
  if (federation && (await client.isHomeserver(federation))) return { homeserverUrl: federation, source: 'server-well-known' };

  const direct = `https://${serverName}`;
  if (await client.isHomeserver(direct)) return { homeserverUrl: direct, source: 'server-name' };
  return null;
}

/**
 * The homeserver a Matrix ID lives on, for the form to fill in. Only suggests: connecting checks
 * the address again (https, reachable) before the password is sent anywhere.
 */
export class ResolveMatrixHomeserver {
  constructor(
    private readonly client: MatrixClient,
    /** Refuses servers the installation does not let this scope reach (see ensurePublicUrl). */
    private readonly ensureReachable: (url: string) => Promise<void>,
  ) {}

  async execute(userId: string): Promise<ResolvedMatrixHomeserver> {
    const serverName = matrixServerName(userId);
    if (!serverName) throw new DomainValidationError('Type the bot\'s full Matrix ID, like @helpdesk:example.org');
    const direct = `https://${serverName}`;

    try {
      await this.ensureReachable(direct);
    } catch {
      // Not to be asked: what is left is the server name, for the person to correct
      return { serverName, homeserverUrl: direct, source: 'guess' };
    }

    const found = await findMatrixHomeserver(this.client, serverName);
    return found ? { serverName, ...found } : { serverName, homeserverUrl: direct, source: 'guess' };
  }
}
