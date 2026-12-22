import { TeamMemberLeftListener } from './infrastructure/nest/services/team-member-left.listener';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SharedModule } from '../shared/shared.module';
import { WorkspaceModule } from '../workspace/workspace.module';
import { UserModule } from '../user/user.module';
import { AuditLogModule } from '../audit-log/audit-log.module';
import { TeamModel } from './infrastructure/typeorm/models/team.model';
import { TeamMemberModel } from './infrastructure/typeorm/models/team-member.model';
import { TypeOrmTeamRepository } from './infrastructure/typeorm/repositories/typeorm-team.repository';
import { TypeOrmTeamMemberRepository } from './infrastructure/typeorm/repositories/typeorm-team-member.repository';
import { TeamController } from './infrastructure/nest/controllers/team.controller';

@Module({
  imports: [
    SharedModule,
    WorkspaceModule,
    UserModule,
    AuditLogModule,
    TypeOrmModule.forFeature([TeamModel, TeamMemberModel]),
  ],
  controllers: [TeamController],
  providers: [TypeOrmTeamRepository, TypeOrmTeamMemberRepository, TeamMemberLeftListener],
  exports: [TypeOrmTeamRepository, TypeOrmTeamMemberRepository],
})
export class TeamModule {}
