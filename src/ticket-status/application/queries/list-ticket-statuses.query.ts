import { Query } from '../../../shared/domain/query';
import { EnsureWorkspacePermission } from '../../../workspace/domain/services/workspace-ensure-permission';
import { PERMISSIONS, hasPermission } from '../../../workspace/domain/permissions';
import { WorkspaceTicketStatusRepository } from '../../domain/repositories/workspace-ticket-status.repository';
import { TicketStatusCatalog } from '../../domain/ticket-status-catalog';
import { isManageableBehaviour } from '../../domain/ticket-status-rules';
import { TicketStatusResponse, toTicketStatusResponse } from '../ticket-status-response';

interface Props {
  workspaceId: string;
  userId: string;
  isSystemAdmin: boolean;
}

/**
 * The workspace's statuses, by position, for every member: whoever sees a ticket sees its status.
 * Those who manage them also get how many tickets each has, which deleting one needs to know.
 */
export class ListTicketStatusesQuery implements Query<Props, TicketStatusResponse[]> {
  constructor(
    private readonly repository: WorkspaceTicketStatusRepository,
    /** Gives a workspace made without its statuses the defaults, so no behaviour shows empty. */
    private readonly catalog: TicketStatusCatalog,
    private readonly ensurePermission: EnsureWorkspacePermission,
  ) {}

  async execute(props: Props): Promise<TicketStatusResponse[]> {
    const member = await this.ensurePermission.execute({
      workspaceId: props.workspaceId,
      userId: props.userId,
      isSystemAdmin: props.isSystemAdmin,
    });

    const statuses = (await this.catalog.all(props.workspaceId)).filter((s) => isManageableBehaviour(s.behaviour));
    const counts = hasPermission(member.role, PERMISSIONS.WORKSPACE_SETTINGS_MANAGE)
      ? await this.repository.countTickets(props.workspaceId)
      : null;
    return statuses.map((s) => toTicketStatusResponse(s, counts ? counts.get(s.getId()) ?? 0 : undefined));
  }
}
