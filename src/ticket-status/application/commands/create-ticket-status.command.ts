import { Command } from '../../../shared/domain/command';
import { EnsureWorkspacePermission } from '../../../workspace/domain/services/workspace-ensure-permission';
import { WorkspaceTicketStatus } from '../../domain/entities/workspace-ticket-status';
import { CreateTicketStatus } from '../../domain/services/ticket-status-create';
import { ManagerProps, ensureCanManageTicketStatuses } from './ensure-can-manage-ticket-statuses';

interface Props extends ManagerProps {
  behaviour: string;
  name: string;
  color: string;
}

export class CreateTicketStatusCommand implements Command<Props, WorkspaceTicketStatus> {
  constructor(
    private readonly createStatus: CreateTicketStatus,
    private readonly ensurePermission: EnsureWorkspacePermission,
  ) {}

  async execute(props: Props): Promise<WorkspaceTicketStatus> {
    await ensureCanManageTicketStatuses(this.ensurePermission, props);
    return this.createStatus.execute({
      workspaceId: props.workspaceId,
      behaviour: props.behaviour,
      name: props.name,
      color: props.color,
    });
  }
}
