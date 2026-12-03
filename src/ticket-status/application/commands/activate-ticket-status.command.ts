import { Command } from '../../../shared/domain/command';
import { EnsureWorkspacePermission } from '../../../workspace/domain/services/workspace-ensure-permission';
import { WorkspaceTicketStatus } from '../../domain/entities/workspace-ticket-status';
import { ActivateTicketStatus } from '../../domain/services/ticket-status-activate';
import { ManagerProps, ensureCanManageTicketStatuses } from './ensure-can-manage-ticket-statuses';

interface Props extends ManagerProps {
  id: string;
}

export class ActivateTicketStatusCommand implements Command<Props, WorkspaceTicketStatus> {
  constructor(
    private readonly activateStatus: ActivateTicketStatus,
    private readonly ensurePermission: EnsureWorkspacePermission,
  ) {}

  async execute(props: Props): Promise<WorkspaceTicketStatus> {
    await ensureCanManageTicketStatuses(this.ensurePermission, props);
    return this.activateStatus.execute({ workspaceId: props.workspaceId, id: props.id });
  }
}
