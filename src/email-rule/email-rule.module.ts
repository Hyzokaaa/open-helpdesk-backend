import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EmailRuleModel } from './infrastructure/typeorm/models/email-rule.model';
import { TypeOrmEmailRuleRepository } from './infrastructure/typeorm/repositories/typeorm-email-rule.repository';
import { TypeOrmEmailRuleReferences } from './infrastructure/typeorm/repositories/typeorm-email-rule-references';
import { EmailRuleController } from './infrastructure/nest/controllers/email-rule.controller';
import { SharedModule } from '../shared/shared.module';
import { WorkspaceModule } from '../workspace/workspace.module';
import { AuditLogModule } from '../audit-log/audit-log.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([EmailRuleModel]),
    SharedModule,
    WorkspaceModule,
    AuditLogModule,
  ],
  controllers: [EmailRuleController],
  providers: [TypeOrmEmailRuleRepository, TypeOrmEmailRuleReferences],
  exports: [TypeOrmEmailRuleRepository, TypeOrmEmailRuleReferences],
})
export class EmailRuleModule {}
