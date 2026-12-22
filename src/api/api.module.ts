import { DepartmentModule } from '../department/department.module';
import { ProjectModule } from '../project/project.module';
import { TagModule } from '../tag/tag.module';
import { Module } from '@nestjs/common';
import { SharedModule } from '../shared/shared.module';
import { WorkspaceModule } from '../workspace/workspace.module';
import { TicketModule } from '../ticket/ticket.module';
import { TeamModule } from '../team/team.module';
import { CommentModule } from '../comment/comment.module';
import { UserModule } from '../user/user.module';
import { AuditLogModule } from '../audit-log/audit-log.module';
import { CustomFieldModule } from '../custom-field/custom-field.module';
import { OrganizationModule } from '../organization/organization.module';
import { ApiController } from './infrastructure/nest/controllers/api.controller';

@Module({
  imports: [
    SharedModule,
    WorkspaceModule,
    TicketModule,
    TeamModule,
    DepartmentModule,
    CommentModule,
    UserModule,
    AuditLogModule,
    CustomFieldModule,
    ProjectModule,
    TagModule,
    OrganizationModule,
  ],
  controllers: [ApiController],
})
export class ApiModule {}
