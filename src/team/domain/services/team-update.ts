import { DomainValidationError, EntityNotFoundError } from '../../../shared/domain/errors';
import { sameName } from '../../../shared/domain/unique-name';
import { TEAM_NAME_TAKEN } from './team-create';
import { TeamRepository } from '../repositories/team.repository';
import { Team } from '../entities/team';

interface UpdateTeamProps {
  id: string;
  /** The workspace of the caller; an item of any other workspace is not found. */
  workspaceId: string;
  name?: string;
  description?: string | null;
}

export class UpdateTeam {
  constructor(private readonly repository: TeamRepository) {}

  async execute(props: UpdateTeamProps): Promise<Team> {
    const team = await this.repository.findById(props.id);
    if (!team || team.workspaceId !== props.workspaceId) {
      throw new EntityNotFoundError('Team not found');
    }

    if (props.name !== undefined) {
      const others = await this.repository.findByWorkspaceId(props.workspaceId);
      if (others.some((t) => t.getId() !== team.getId() && sameName(t.name, props.name!))) {
        throw new DomainValidationError('A team with this name already exists', TEAM_NAME_TAKEN);
      }
      team.name = props.name;
    }
    if (props.description !== undefined) team.description = props.description;

    await this.repository.update(team);
    return team;
  }
}
