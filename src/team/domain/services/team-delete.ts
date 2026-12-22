import { EntityNotFoundError } from '../../../shared/domain/errors';
import { TeamRepository } from '../repositories/team.repository';

interface DeleteTeamProps {
  id: string;
  /** The workspace of the caller; an item of any other workspace is not found. */
  workspaceId: string;
}

export class DeleteTeam {
  constructor(private readonly repository: TeamRepository) {}

  async execute(props: DeleteTeamProps): Promise<void> {
    const team = await this.repository.findById(props.id);
    if (!team || team.workspaceId !== props.workspaceId) {
      throw new EntityNotFoundError('Team not found');
    }

    await this.repository.softDelete(props.id);
  }
}
