import { WorkspaceTicketStatus } from '../entities/workspace-ticket-status';
import { WorkspaceTicketStatusRepository } from '../repositories/workspace-ticket-status.repository';
import { findManageableStatus } from '../ticket-status-rules';

interface Props {
  workspaceId: string;
  id: string;
}

/** Puts a deactivated status back in use. */
export class ActivateTicketStatus {
  constructor(private readonly repository: WorkspaceTicketStatusRepository) {}

  async execute(props: Props): Promise<WorkspaceTicketStatus> {
    const status = await findManageableStatus(this.repository, props.workspaceId, props.id);
    if (status.isActive) return status;

    await this.repository.activate(status);
    status.isActive = true;
    return status;
  }
}
