import { Command } from '../../../shared/domain/command';
import { EnsureWorkspacePermission } from '../../../workspace/domain/services/workspace-ensure-permission';
import { DeactivateTicketStatus, DeactivatedTicketStatus } from '../../domain/services/ticket-status-deactivate';
import { AnnounceMovedTickets } from '../../domain/services/ticket-status-announce-moves';
import { ManagerProps, ensureCanManageTicketStatuses } from './ensure-can-manage-ticket-statuses';

interface Props extends ManagerProps {
  id: string;
  moveTo?: string | null;
  workspaceName: string;
  workspaceSlug: string;
}

export class DeactivateTicketStatusCommand implements Command<Props, DeactivatedTicketStatus> {
  constructor(
    private readonly deactivateStatus: DeactivateTicketStatus,
    private readonly ensurePermission: EnsureWorkspacePermission,
    private readonly announceMoves: AnnounceMovedTickets,
  ) {}

  async execute(props: Props): Promise<DeactivatedTicketStatus> {
    await ensureCanManageTicketStatuses(this.ensurePermission, props);
    const result = await this.deactivateStatus.execute({ workspaceId: props.workspaceId, id: props.id, moveTo: props.moveTo });
    if (result.movedTo) {
      await this.announceMoves.execute({
        from: result.status,
        to: result.movedTo,
        moved: result.moved,
        reason: 'status-deactivated',
        userId: props.userId,
        workspaceId: props.workspaceId,
        workspaceName: props.workspaceName,
        workspaceSlug: props.workspaceSlug,
      });
    }
    return result;
  }
}
