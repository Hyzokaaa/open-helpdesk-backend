import { DomainValidationError } from '../../../shared/domain/errors';
import { WorkspaceTicketStatus } from '../entities/workspace-ticket-status';
import { MovedTicket, WorkspaceTicketStatusRepository } from '../repositories/workspace-ticket-status.repository';
import { findManageableStatus, findTicketsDestination } from '../ticket-status-rules';

interface Props {
  workspaceId: string;
  id: string;
  /** Where its tickets go when it has any: another active status of the same behaviour. */
  moveTo?: string | null;
}

export interface DeletedTicketStatus {
  status: WorkspaceTicketStatus;
  /** Null when it had no tickets. */
  movedTo: WorkspaceTicketStatus | null;
  moved: MovedTicket[];
}

/**
 * Deletes one of the workspace's own statuses. One in use takes its tickets to another status of
 * the same behaviour first, in the same transaction, so no ticket changes behaviour here. The
 * seeded statuses and the defaults stay; they can be renamed or deactivated instead.
 */
export class DeleteTicketStatus {
  constructor(private readonly repository: WorkspaceTicketStatusRepository) {}

  async execute(props: Props): Promise<DeletedTicketStatus> {
    const status = await findManageableStatus(this.repository, props.workspaceId, props.id);
    if (status.isSystem) {
      throw new DomainValidationError('A status the workspace started with cannot be deleted', 'ticket-status-system');
    }
    if (status.isDefault) {
      throw new DomainValidationError('Make another status the default before deleting this one', 'ticket-status-is-default');
    }

    const used = (await this.repository.countTickets(props.workspaceId)).get(status.getId()) ?? 0;
    if (used === 0) {
      await this.repository.delete(status, null);
      return { status, movedTo: null, moved: [] };
    }

    if (!props.moveTo) {
      throw new DomainValidationError('Choose the status its tickets move to', 'ticket-status-move-required');
    }
    const movedTo = await findTicketsDestination(this.repository, status, props.moveTo);
    const moved = await this.repository.delete(status, movedTo.getId());
    return { status, movedTo, moved };
  }
}
