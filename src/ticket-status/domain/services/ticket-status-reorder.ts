import { DomainValidationError } from '../../../shared/domain/errors';
import { WorkspaceTicketStatus } from '../entities/workspace-ticket-status';
import { WorkspaceTicketStatusRepository } from '../repositories/workspace-ticket-status.repository';
import { isManageableBehaviour } from '../ticket-status-rules';

interface Props {
  workspaceId: string;
  /** Every status that can be managed, each once, in the new order. */
  ids: string[];
}

/**
 * Puts the workspace's statuses in a new order. The ones not available yet (waiting) are not in
 * the list and keep their place among the others.
 */
export class ReorderTicketStatuses {
  constructor(private readonly repository: WorkspaceTicketStatusRepository) {}

  async execute(props: Props): Promise<WorkspaceTicketStatus[]> {
    const all = await this.repository.findByWorkspaceId(props.workspaceId);
    const manageable = all.filter((s) => isManageableBehaviour(s.behaviour));
    const byId = new Map(manageable.map((s) => [s.getId(), s]));

    // The whole list, so an order made on an outdated page cannot lose or repeat a status
    const ids = Array.isArray(props.ids) ? props.ids : [];
    if (ids.length !== manageable.length || new Set(ids).size !== ids.length || !ids.every((id) => byId.has(id))) {
      throw new DomainValidationError('The order must list every status once', 'ticket-status-order-invalid');
    }

    const reordered = ids.map((id) => byId.get(id)!);
    let next = 0;
    const ordered = all.map((s) => (isManageableBehaviour(s.behaviour) ? reordered[next++] : s));
    ordered.forEach((s, position) => { s.position = position; });

    await this.repository.updatePositions(ordered);
    return ordered;
  }
}
