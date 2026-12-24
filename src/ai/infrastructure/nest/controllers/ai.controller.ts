import { TypeOrmTicketTeamParticipantRepository } from '../../../../ticket/infrastructure/typeorm/repositories/typeorm-ticket-team-participant.repository';
import { Body, Controller, Inject, Post } from '@nestjs/common';
import { CurrentUser } from '../../../../shared/nest/decorators/current-user.decorator';
import { AuthUser } from '../../../../shared/nest/strategies/jwt.strategy';
import { AIService } from '../../../domain/ai.service';
import { ImproveText } from '../../../domain/services/improve-text';
import { TranslateText } from '../../../domain/services/translate-text';
import { AI_SERVICE } from '../../../ai.constants';
import { TypeOrmAiUsageRepository } from '../../typeorm/repositories/typeorm-ai-usage.repository';
import { TypeOrmAiUsageRecordRepository } from '../../typeorm/repositories/typeorm-ai-usage-record.repository';
import { UlidGenerator } from '../../../../shared/infrastructure/ulid-generator';
import { CreateAiUsageRecord } from '../../../domain/services/ai-usage-record-create';
import { FindAiModelPrice } from '../../../domain/services/ai-model-price-find';
import { ResolveAiUsageCost } from '../../../domain/services/ai-usage-cost-resolve';
import { TypeOrmAiModelPriceRepository } from '../../typeorm/repositories/typeorm-ai-model-price.repository';
import { TypeOrmAiPublishedPriceRepository } from '../../typeorm/repositories/typeorm-ai-published-price.repository';
import { TypeOrmWorkspaceRepository } from '../../../../workspace/infrastructure/typeorm/repositories/typeorm-workspace.repository';
import { TypeOrmWorkspaceMemberRepository } from '../../../../workspace/infrastructure/typeorm/repositories/typeorm-workspace-member.repository';
import { EnsureWorkspacePermission } from '../../../../workspace/domain/services/workspace-ensure-permission';
import { AuditAiUse } from '../../../domain/services/ai-use-audit';
import { CreateAuditLogEntry } from '../../../../audit-log/domain/services/audit-log-create';
import { TypeOrmAuditLogRepository } from '../../../../audit-log/infrastructure/typeorm/repositories/typeorm-audit-log.repository';
import { TypeOrmTicketRepository } from '../../../../ticket/infrastructure/typeorm/repositories/typeorm-ticket.repository';
import { TypeOrmTicketParticipantRepository } from '../../../../ticket/infrastructure/typeorm/repositories/typeorm-ticket-participant.repository';
import { TypeOrmTicketAiResultRepository } from '../../../../ticket/infrastructure/typeorm/repositories/typeorm-ticket-ai-result.repository';
import { EnsureTicketAccess } from '../../../../ticket/domain/services/ticket-ensure-access';
import { FindReusableTicketAiResult } from '../../../../ticket/domain/services/ticket-ai-result-find-reusable';
import { KeepTicketAiResult } from '../../../../ticket/domain/services/ticket-ai-result-keep';
import { RequestTicketAiResultCommand } from '../../../application/commands/request-ticket-ai-result.command';
import { WorkspaceFeature } from '../../../../workspace/domain/workspace-features';
import { RequiresFeature } from '../../../../workspace/infrastructure/nest/decorators/requires-feature.decorator';
import { RequestTicketAiResultRequest } from '../dto/request-ticket-ai-result.request';

@Controller('ai')
@RequiresFeature(WorkspaceFeature.AI)
export class AIController {
  constructor(
    @Inject(AI_SERVICE) private readonly aiService: AIService,
    @Inject() private readonly aiUsageRepository: TypeOrmAiUsageRepository,
    @Inject() private readonly aiUsageRecordRepository: TypeOrmAiUsageRecordRepository,
    @Inject() private readonly aiModelPriceRepository: TypeOrmAiModelPriceRepository,
    @Inject() private readonly publishedPrices: TypeOrmAiPublishedPriceRepository,
    @Inject() private readonly idGenerator: UlidGenerator,
    @Inject() private readonly workspaceRepository: TypeOrmWorkspaceRepository,
    @Inject() private readonly memberRepository: TypeOrmWorkspaceMemberRepository,
    @Inject() private readonly auditLogRepository: TypeOrmAuditLogRepository,
    @Inject() private readonly ticketRepository: TypeOrmTicketRepository,
    @Inject() private readonly participantRepository: TypeOrmTicketParticipantRepository,
    @Inject() private readonly aiResultRepository: TypeOrmTicketAiResultRepository,
    @Inject() private readonly ticketTeamParticipantRepository: TypeOrmTicketTeamParticipantRepository,
  ) {}

  /** Improves or translates a ticket's description for the agent who asks; a result already made of it is handed out again. */
  @Post('ticket-results')
  requestTicketResult(@Body() body: RequestTicketAiResultRequest, @CurrentUser() user: AuthUser) {
    const ensurePermission = new EnsureWorkspacePermission(this.memberRepository);
    const command = new RequestTicketAiResultCommand(
      new ImproveText(this.aiService),
      new TranslateText(this.aiService),
      ensurePermission,
      new EnsureTicketAccess(this.ticketRepository, ensurePermission, this.participantRepository, this.ticketTeamParticipantRepository),
      this.workspaceRepository,
      this.ticketRepository,
      new FindReusableTicketAiResult(this.aiResultRepository),
      new KeepTicketAiResult(this.idGenerator, this.aiResultRepository),
      this.aiUsageRepository,
      this.createUsageRecord(),
      this.auditAiUse(),
    );
    return command.execute({
      workspaceSlug: body.workspaceSlug,
      ticketId: body.ticketId,
      userId: user.userId,
      isSystemAdmin: user.isSystemAdmin,
      kind: body.kind,
      language: body.language,
    });
  }

  private auditAiUse(): AuditAiUse {
    return new AuditAiUse(new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository), this.ticketRepository);
  }

  private createUsageRecord(): CreateAiUsageRecord {
    const resolveCost = new ResolveAiUsageCost(new FindAiModelPrice(this.aiModelPriceRepository, this.publishedPrices));
    return new CreateAiUsageRecord(this.idGenerator, this.aiUsageRecordRepository, resolveCost);
  }
}
