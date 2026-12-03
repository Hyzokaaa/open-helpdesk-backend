import { EntityNotFoundError } from '../../../shared/domain/errors';
import { WorkspaceRepository } from '../repositories/workspace.repository';
import { TicketOpenMode } from '../../../config/domain/enums/ticket-open-mode.enum';
import { parseTicketOpenMode } from '../../../config/domain/services/ticket-open-mode-parse';

interface Props {
  workspaceId: string;
  /** One of the modes, or null to keep the installation's. */
  ticketOpenMode: unknown;
}

/** Sets where the workspace's tickets open; checked before the workspace is looked up or saved. */
export class SetWorkspaceTicketOpenMode {
  constructor(private readonly repository: WorkspaceRepository) {}

  async execute(props: Props): Promise<{ before: TicketOpenMode | null; after: TicketOpenMode | null }> {
    const mode = parseTicketOpenMode(props.ticketOpenMode);
    const workspace = await this.repository.findById(props.workspaceId);
    if (!workspace) throw new EntityNotFoundError('Workspace not found');

    const before = workspace.ticketOpenMode;
    workspace.ticketOpenMode = mode;
    await this.repository.update(workspace);
    return { before, after: mode };
  }
}
