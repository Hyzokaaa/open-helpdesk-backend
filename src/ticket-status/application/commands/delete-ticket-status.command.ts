import { Command } from '../../../shared/domain/command';
import { EnsureWorkspacePermission } from '../../../workspace/domain/services/workspace-ensure-permission';
import { DeleteTicketStatus, DeletedTicketStatus } from '../../domain/services/ticket-status-delete';
import { AnnounceMovedTickets } from '../../domain/services/ticket-status-announce-moves';
import { ManagerProps, ensureCanManageTicketStatuses } from './ensure-can-manage-ticket-statuses';

interface Props extends ManagerProps {
  id: string;
  moveTo?: string | null;
  workspaceName: string;
  workspaceSlug: string;
}

export class DeleteTicketStatusCommand implements Command<Props, DeletedTicketStatus> {
  constructor(
    private readonly deleteStatus: DeleteTicketStatus,
    private readonly ensurePermission: EnsureWorkspacePermission,
    private readonly announceMoves: AnnounceMovedTickets,
  ) {}

  async execute(props: Props): Promise<DeletedTicketStatus> {
    await ensureCanManageTicketStatuses(this.ensurePermission, props);
    const result = await this.deleteStatus.execute({ workspaceId: props.workspaceId, id: props.id, moveTo: props.moveTo });
    if (result.movedTo) {
      await this.announceMoves.execute({
        from: result.status,
        to: result.movedTo,
        moved: result.moved,
        reason: 'status-deleted',
        userId: props.userId,
        workspaceId: props.workspaceId,
        workspaceName: props.workspaceName,
        workspaceSlug: props.workspaceSlug,
      });
    }
    return result;
  }
}
