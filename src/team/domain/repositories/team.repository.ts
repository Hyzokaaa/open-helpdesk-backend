import { Team } from '../entities/team';

export interface TeamRepository {
  create(team: Team): Promise<void>;
  findById(id: string): Promise<Team | null>;
  findByWorkspaceId(workspaceId: string): Promise<Team[]>;
  update(team: Team): Promise<void>;
  softDelete(id: string): Promise<void>;
}
