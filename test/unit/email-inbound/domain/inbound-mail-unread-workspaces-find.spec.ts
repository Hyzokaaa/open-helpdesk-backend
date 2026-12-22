import { FindUnreadMailWorkspaces } from '../../../../src/email-inbound/domain/services/inbound-mail-unread-workspaces-find';
import { InboundMailHold } from '../../../../src/email-inbound/domain/inbound-mail-hold';
import { WorkspaceRepository } from '../../../../src/workspace/domain/repositories/workspace.repository';
import { Workspace } from '../../../../src/workspace/domain/entities/workspace';

/** In memory: the two lookups the poller makes on the workspaces. */
class MockWorkspaceLookups implements Pick<WorkspaceRepository, 'findDeleted' | 'findSuspendedIds'> {
  constructor(private readonly deleted: string[], private readonly suspended: string[]) {}

  async findDeleted(): Promise<Workspace[]> {
    return this.deleted.map((id) => ({ getId: () => id }) as Workspace);
  }

  async findSuspendedIds(): Promise<string[]> {
    return this.suspended;
  }
}

class MockInboundMailHold implements InboundMailHold {
  constructor(private readonly held: string[] | Error) {}

  async heldWorkspaceIds(): Promise<string[]> {
    if (this.held instanceof Error) throw this.held;
    return this.held;
  }
}

describe('FindUnreadMailWorkspaces', () => {
  const workspaces = () => new MockWorkspaceLookups(['ws-deleted'], ['ws-suspended']);

  it('without a hold provider, only deleted and suspended workspaces are left unread (today\'s behaviour)', async () => {
    const ids = await new FindUnreadMailWorkspaces(workspaces(), null).execute();
    expect([...ids].sort()).toEqual(['ws-deleted', 'ws-suspended']);
  });

  it('adds the workspaces a hold provider holds', async () => {
    const ids = await new FindUnreadMailWorkspaces(workspaces(), new MockInboundMailHold(['ws-held', 'ws-suspended'])).execute();
    expect([...ids].sort()).toEqual(['ws-deleted', 'ws-held', 'ws-suspended']);
  });

  it('a hold that holds nothing changes nothing', async () => {
    const ids = await new FindUnreadMailWorkspaces(workspaces(), new MockInboundMailHold([])).execute();
    expect([...ids].sort()).toEqual(['ws-deleted', 'ws-suspended']);
  });

  it('a hold that fails holds nothing and reports the failure', async () => {
    const failures: unknown[] = [];
    const ids = await new FindUnreadMailWorkspaces(
      workspaces(),
      new MockInboundMailHold(new Error('down')),
      (error) => failures.push(error),
    ).execute();
    expect([...ids].sort()).toEqual(['ws-deleted', 'ws-suspended']);
    expect(failures).toHaveLength(1);
  });
});
