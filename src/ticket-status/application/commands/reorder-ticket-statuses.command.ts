import { Command } from '../../../shared/domain/command';
import { EnsureWorkspacePermission } from '../../../workspace/domain/services/workspace-ensure-permission';
import { WorkspaceTicketStatus } from '../../domain/entities/workspace-ticket-status';
import { ReorderTicketStatuses } from '../../domain/services/ticket-status-reorder';
import { ManagerProps, ensureCanManageTicketStatuses } from './ensure-can-manage-ticket-statuses';

interface Props extends ManagerProps {
  ids: string[];
}

export class ReorderTicketStatusesCommand implements Command<Props, WorkspaceTicketStatus[]> {
  constructor(
    private readonly reorderStatuses: ReorderTicketStatuses,
    private readonly ensurePermission: EnsureWorkspacePermission,
  ) {}

  async execute(props: Props): Promise<WorkspaceTicketStatus[]> {
    await ensureCanManageTicketStatuses(this.ensurePermission, props);
    return this.reorderStatuses.execute({ workspaceId: props.workspaceId, ids: props.ids });
  }
}
