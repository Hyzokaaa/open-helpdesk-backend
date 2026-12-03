import { DomainValidationError } from '../../../shared/domain/errors';
import { WorkspaceTicketStatus } from '../entities/workspace-ticket-status';
import { MovedTicket, WorkspaceTicketStatusRepository } from '../repositories/workspace-ticket-status.repository';
import { findManageableStatus, findTicketsDestination } from '../ticket-status-rules';

interface Props {
  workspaceId: string;
  id: string;
  /** Where its tickets go, if they should not keep it: another active status of the same behaviour. */
  moveTo?: string | null;
}

export interface DeactivatedTicketStatus {
  status: WorkspaceTicketStatus;
  /** Null when its tickets keep it, or it had none. */
  movedTo: WorkspaceTicketStatus | null;
  moved: MovedTicket[];
}

/**
 * Takes a status out of use: nobody can choose it any more. Its tickets keep it, or move to
 * another status of the same behaviour in the same transaction when one is given.
 * Every behaviour keeps its default and at least one active status.
 */
export class DeactivateTicketStatus {
  constructor(private readonly repository: WorkspaceTicketStatusRepository) {}

  async execute(props: Props): Promise<DeactivatedTicketStatus> {
    const status = await findManageableStatus(this.repository, props.workspaceId, props.id);
    if (!status.isActive) return { status, movedTo: null, moved: [] };

    if (status.isDefault) {
      throw new DomainValidationError('Make another status the default before deactivating this one', 'ticket-status-is-default');
    }
    const statuses = await this.repository.findByWorkspaceId(props.workspaceId);
    const otherActive = statuses.some((s) => s.getId() !== status.getId() && s.behaviour === status.behaviour && s.isActive);
    if (!otherActive) {
      throw new DomainValidationError('A behaviour needs at least one active status', 'ticket-status-last-active');
    }

    const movedTo = props.moveTo ? await findTicketsDestination(this.repository, status, props.moveTo) : null;
    const moved = await this.repository.deactivate(status, movedTo?.getId() ?? null);
    status.isActive = false;
    // Nothing to move is the same as keeping them: no destination to tell
    return { status, movedTo: moved.length > 0 ? movedTo : null, moved };
  }
}
