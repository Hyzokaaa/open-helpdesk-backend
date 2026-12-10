import { Body, Controller, Inject, Post } from '@nestjs/common';
import { CurrentUser } from '../../../../shared/nest/decorators/current-user.decorator';
import { AuthUser } from '../../../../shared/nest/strategies/jwt.strategy';
import { AIService } from '../../../domain/ai.service';
import { ImproveText } from '../../../domain/services/improve-text';
import { TranslateText } from '../../../domain/services/translate-text';
import { ImproveTextCommand } from '../../../application/commands/improve-text.command';
import { TranslateTextCommand } from '../../../application/commands/translate-text.command';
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
import { ImproveTextRequest } from '../dto/improve-text.request';
import { TranslateTextRequest } from '../dto/translate-text.request';

@Controller('ai')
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
  ) {}

  @Post('improve')
  improve(@Body() body: ImproveTextRequest, @CurrentUser() user: AuthUser) {
    const command = new ImproveTextCommand(
      new ImproveText(this.aiService),
      new EnsureWorkspacePermission(this.memberRepository),
      this.workspaceRepository,
      this.aiUsageRepository,
      this.createUsageRecord(),
    );
    return command.execute({
      workspaceSlug: body.workspaceSlug,
      userId: user.userId,
      isSystemAdmin: user.isSystemAdmin,
      text: body.text,
      language: body.language,
    });
  }

  @Post('translate')
  translate(@Body() body: TranslateTextRequest, @CurrentUser() user: AuthUser) {
    const command = new TranslateTextCommand(
      new TranslateText(this.aiService),
      new EnsureWorkspacePermission(this.memberRepository),
      this.workspaceRepository,
      this.aiUsageRepository,
      this.createUsageRecord(),
    );
    return command.execute({
      workspaceSlug: body.workspaceSlug,
      userId: user.userId,
      isSystemAdmin: user.isSystemAdmin,
      text: body.text,
      targetLanguage: body.targetLanguage,
    });
  }

  private createUsageRecord(): CreateAiUsageRecord {
    const resolveCost = new ResolveAiUsageCost(new FindAiModelPrice(this.aiModelPriceRepository, this.publishedPrices));
    return new CreateAiUsageRecord(this.idGenerator, this.aiUsageRecordRepository, resolveCost);
  }
}
