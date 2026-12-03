import { DomainValidationError, EntityNotFoundError } from '../../../shared/domain/errors';
import { WorkspaceRepository } from '../repositories/workspace.repository';
import { MAX_REOPEN_WINDOW_DAYS } from '../../../ticket/domain/ticket-reopen-window';

interface Props {
  workspaceId: string;
  days: unknown;
}

/** Sets how many days after it is resolved the customer writing reopens a ticket (0: never). */
export class SetWorkspaceReopenWindow {
  constructor(private readonly repository: WorkspaceRepository) {}

  async execute(props: Props): Promise<{ before: number; after: number }> {
    const days = props.days;
    if (typeof days !== 'number' || !Number.isInteger(days) || days < 0 || days > MAX_REOPEN_WINDOW_DAYS) {
      throw new DomainValidationError(`Days must be a whole number from 0 to ${MAX_REOPEN_WINDOW_DAYS}`);
    }
    const workspace = await this.repository.findById(props.workspaceId);
    if (!workspace) throw new EntityNotFoundError('Workspace not found');

    const before = workspace.reopenWindowDays;
    workspace.reopenWindowDays = days;
    await this.repository.update(workspace);
    return { before, after: days };
  }
}
