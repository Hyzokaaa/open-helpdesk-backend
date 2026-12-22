import { IdGenerator } from '../../../shared/domain/id-generator';
import { DomainValidationError } from '../../../shared/domain/errors';
import { sameName } from '../../../shared/domain/unique-name';
import { Team } from '../entities/team';
import { TeamRepository } from '../repositories/team.repository';

interface CreateTeamProps {
  name: string;
  description: string | null;
  workspaceId: string;
}

/** Two teams of a workspace never share a name: whoever mentions or picks one must tell them apart. */
export const TEAM_NAME_TAKEN = 'team-name-taken';

export class CreateTeam {
  constructor(
    private readonly idGenerator: IdGenerator,
    private readonly repository: TeamRepository,
  ) {}

  async execute(props: CreateTeamProps): Promise<Team> {
    const others = await this.repository.findByWorkspaceId(props.workspaceId);
    if (others.some((t) => sameName(t.name, props.name))) {
      throw new DomainValidationError('A team with this name already exists', TEAM_NAME_TAKEN);
    }
    const team = new Team({
      id: this.idGenerator.create(),
      name: props.name,
      description: props.description,
      workspaceId: props.workspaceId,
    });

    await this.repository.create(team);
    return team;
  }
}
