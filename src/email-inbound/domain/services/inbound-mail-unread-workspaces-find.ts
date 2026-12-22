import { WorkspaceRepository } from '../../../workspace/domain/repositories/workspace.repository';
import { InboundMailHold } from '../inbound-mail-hold';

/**
 * The workspaces whose mailboxes are not read now: deleted (until restored), suspended (until reactivated)
 * and those an optional hold provider holds. Their mail waits on the server.
 *
 * A hold that fails holds nothing: reading mail goes on as without a provider, and the failure is reported.
 */
export class FindUnreadMailWorkspaces {
  constructor(
    private readonly workspaceRepository: Pick<WorkspaceRepository, 'findDeleted' | 'findSuspendedIds'>,
    private readonly hold: InboundMailHold | null,
    private readonly onHoldFailure: (error: unknown) => void = () => {},
  ) {}

  async execute(): Promise<Set<string>> {
    const ids = new Set<string>([
      ...(await this.workspaceRepository.findDeleted()).map((w) => w.getId()),
      ...(await this.workspaceRepository.findSuspendedIds()),
    ]);
    if (this.hold) {
      try {
        for (const id of await this.hold.heldWorkspaceIds()) ids.add(id);
      } catch (error) {
        this.onHoldFailure(error);
      }
    }
    return ids;
  }
}
