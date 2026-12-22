import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Team } from '../../../domain/entities/team';
import { TeamRepository } from '../../../domain/repositories/team.repository';
import { TeamModel } from '../models/team.model';

@Injectable()
export class TypeOrmTeamRepository implements TeamRepository {
  constructor(
    @InjectRepository(TeamModel)
    private readonly repository: Repository<TeamModel>,
  ) {}

  async create(team: Team): Promise<void> {
    const model = this.toModel(team);
    await this.repository.save(model);
  }

  async findById(id: string): Promise<Team | null> {
    const model = await this.repository.findOneBy({ id });
    return model ? this.toDomain(model) : null;
  }

  async findByWorkspaceId(workspaceId: string): Promise<Team[]> {
    const models = await this.repository.findBy({ workspaceId });
    return models.map((m) => this.toDomain(m));
  }

  async update(team: Team): Promise<void> {
    const model = this.toModel(team);
    await this.repository.save(model);
  }

  async softDelete(id: string): Promise<void> {
    await this.repository.softDelete(id);
  }

  private toDomain(model: TeamModel): Team {
    return new Team({
      id: model.id,
      name: model.name,
      description: model.description,
      workspaceId: model.workspaceId,
    });
  }

  private toModel(team: Team): TeamModel {
    const model = new TeamModel();
    model.id = team.getId();
    model.name = team.name;
    model.description = team.description;
    model.workspaceId = team.workspaceId;
    return model;
  }
}
