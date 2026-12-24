import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SharedModule } from '../shared/shared.module';
import { WorkspaceFeaturePauseModel } from './infrastructure/typeorm/models/workspace-feature-pause.model';
import { TypeOrmWorkspaceFeaturePauseRepository } from './infrastructure/typeorm/repositories/typeorm-workspace-feature-pause.repository';
import { TypeOrmWorkspaceFeatureUseRepository } from './infrastructure/typeorm/repositories/typeorm-workspace-feature-use.repository';
import { WorkspaceFeatureAccess } from './infrastructure/nest/services/workspace-feature-access';

/** Which features each workspace has, and what it uses of them. Global: emails, jobs and routes of any module ask it. */
@Global()
@Module({
  imports: [SharedModule, TypeOrmModule.forFeature([WorkspaceFeaturePauseModel])],
  providers: [TypeOrmWorkspaceFeaturePauseRepository, TypeOrmWorkspaceFeatureUseRepository, WorkspaceFeatureAccess],
  exports: [TypeOrmWorkspaceFeatureUseRepository, WorkspaceFeatureAccess],
})
export class WorkspaceFeaturesModule {}
