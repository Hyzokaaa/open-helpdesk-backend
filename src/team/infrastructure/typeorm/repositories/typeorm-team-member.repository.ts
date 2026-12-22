import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TeamMember } from '../../../domain/entities/team-member';
import { TeamMemberRepository } from '../../../domain/repositories/team-member.repository';
import { TeamMemberModel } from '../models/team-member.model';

@Injectable()
export class TypeOrmTeamMemberRepository implements TeamMemberRepository {
  constructor(
    @InjectRepository(TeamMemberModel)
    private readonly repository: Repository<TeamMemberModel>,
  ) {}

  async create(member: TeamMember): Promise<void> {
    const model = this.toModel(member);
    await this.repository.save(model);
  }

  async delete(teamId: string, userId: string): Promise<void> {
    await this.repository.delete({ teamId, userId });
  }

  async findByTeamId(teamId: string): Promise<TeamMember[]> {
    const models = await this.repository.findBy({ teamId });
    return models.map((m) => this.toDomain(m));
  }

  async findByUserId(userId: string): Promise<TeamMember[]> {
    const models = await this.repository.findBy({ userId });
    return models.map((m) => this.toDomain(m));
  }

  async findByWorkspaceAndUser(workspaceId: string, userId: string): Promise<TeamMember[]> {
    const models = await this.repository
      .createQueryBuilder('dm')
      .innerJoin('dm.team', 'team')
      .where('team.workspaceId = :workspaceId', { workspaceId })
      .andWhere('dm.userId = :userId', { userId })
      .getMany();
    return models.map((m) => this.toDomain(m));
  }

  async deleteByWorkspaceAndUser(workspaceId: string, userId: string): Promise<number> {
    const rows: unknown[] = await this.repository.query(
      `DELETE FROM team_members tm USING teams t WHERE t.id = tm."teamId" AND t."workspaceId" = $1 AND tm."userId" = $2 RETURNING tm.id`,
      [workspaceId, userId],
    );
    return rows.length;
  }

  private toDomain(model: TeamMemberModel): TeamMember {
    return new TeamMember({
      id: model.id,
      teamId: model.teamId,
      userId: model.userId,
    });
  }

  private toModel(member: TeamMember): TeamMemberModel {
    const model = new TeamMemberModel();
    model.id = member.getId();
    model.teamId = member.teamId;
    model.userId = member.userId;
    return model;
  }
}
