import { Command } from '../../../shared/domain/command';
import { EnsureWorkspacePermission } from '../../../workspace/domain/services/workspace-ensure-permission';
import { WorkspaceTicketStatus } from '../../domain/entities/workspace-ticket-status';
import { TicketStatusSnapshot, UpdateTicketStatus } from '../../domain/services/ticket-status-update';
import { ManagerProps, ensureCanManageTicketStatuses } from './ensure-can-manage-ticket-statuses';

interface Props extends ManagerProps {
  id: string;
  name?: string | null;
  color?: string;
  isDefault?: boolean;
}

interface Result {
  status: WorkspaceTicketStatus;
  before: TicketStatusSnapshot;
  after: TicketStatusSnapshot;
}

export class UpdateTicketStatusCommand implements Command<Props, Result> {
  constructor(
    private readonly updateStatus: UpdateTicketStatus,
    private readonly ensurePermission: EnsureWorkspacePermission,
  ) {}

  async execute(props: Props): Promise<Result> {
    await ensureCanManageTicketStatuses(this.ensurePermission, props);
    return this.updateStatus.execute({
      workspaceId: props.workspaceId,
      id: props.id,
      name: props.name,
      color: props.color,
      isDefault: props.isDefault,
    });
  }
}
