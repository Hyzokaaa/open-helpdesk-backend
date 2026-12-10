import { Body, Controller, Delete, Get, Inject, Post, Put, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../../../../shared/nest/decorators/current-user.decorator';
import { AuthUser } from '../../../../shared/nest/strategies/jwt.strategy';
import { AccessDeniedError } from '../../../../shared/domain/errors';
import { UlidGenerator } from '../../../../shared/infrastructure/ulid-generator';
import { TypeOrmAuditLogRepository } from '../../../../audit-log/infrastructure/typeorm/repositories/typeorm-audit-log.repository';
import { CreateAuditLogEntry } from '../../../../audit-log/domain/services/audit-log-create';
import { TypeOrmSystemAiSettingsRepository } from '../../typeorm/repositories/typeorm-system-ai-settings.repository';
import { ProviderAiClientFactory } from '../../provider-ai-client-factory';
import { ProviderAiModelSource } from '../../provider-ai-model-source';
import { ListSystemAiModelsQuery } from '../../../application/queries/list-system-ai-models.query';
import { ListAiModels } from '../../../domain/services/ai-models-list';
import { GetSystemAiSettingsQuery } from '../../../application/queries/get-system-ai-settings.query';
import { SaveSystemAiSettingsCommand } from '../../../application/commands/save-system-ai-settings.command';
import { DeleteSystemAiSettingsCommand } from '../../../application/commands/delete-system-ai-settings.command';
import { TestSystemAiSettingsCommand } from '../../../application/commands/test-system-ai-settings.command';
import { SaveSystemAiSettings } from '../../../domain/services/system-ai-settings-save';
import { TestAiConnection } from '../../../domain/services/ai-connection-test';
import { AiPriceCatalogRequest, AiPriceListRequest, AiModelKeyRequest, AiModelPriceRequest, SystemAiModelsRequest, SystemAiSettingsRequest } from '../dto/system-ai-settings.request';
import { TypeOrmAiModelPriceRepository } from '../../typeorm/repositories/typeorm-ai-model-price.repository';
import { TypeOrmAiPublishedPriceRepository } from '../../typeorm/repositories/typeorm-ai-published-price.repository';
import { ListAiPricesQuery } from '../../../application/queries/list-ai-prices.query';
import { ModelsDevPriceListSource } from '../../prices/models-dev-price-list-source';
import { RELEASE_AI_PRICES } from '../../prices/release-ai-prices';
import { TypeOrmAiPriceCatalogSettingsRepository } from '../../typeorm/repositories/typeorm-ai-price-catalog-settings.repository';
import { RefreshAiPriceCatalog } from '../../../domain/services/ai-price-catalog-refresh';
import { UpdateAiPriceCatalogSettings } from '../../../domain/services/ai-price-catalog-settings-update';
import { GetAiPriceCatalogQuery } from '../../../application/queries/get-ai-price-catalog.query';
import { SetAiPriceAutoRefreshCommand } from '../../../application/commands/set-ai-price-auto-refresh.command';
import { RefreshAiPricesCommand } from '../../../application/commands/refresh-ai-prices.command';
import { FindAiModelPrice } from '../../../domain/services/ai-model-price-find';
import { SaveAiModelPrice } from '../../../domain/services/ai-model-price-save';
import { GetAiModelPriceQuery } from '../../../application/queries/get-ai-model-price.query';
import { SaveAiModelPriceCommand } from '../../../application/commands/save-ai-model-price.command';
import { DeleteAiModelPriceCommand } from '../../../application/commands/delete-ai-model-price.command';

/** The installation's AI provider, in Administration. System administrators only. */
@Controller('system/ai-settings')
export class SystemAiSettingsController {
  constructor(
    @Inject() private readonly repository: TypeOrmSystemAiSettingsRepository,
    @Inject() private readonly factory: ProviderAiClientFactory,
    @Inject() private readonly modelSource: ProviderAiModelSource,
    @Inject() private readonly idGenerator: UlidGenerator,
    @Inject() private readonly auditLogRepository: TypeOrmAuditLogRepository,
    @Inject() private readonly priceRepository: TypeOrmAiModelPriceRepository,
    @Inject() private readonly publishedPrices: TypeOrmAiPublishedPriceRepository,
    @Inject() private readonly catalogSettings: TypeOrmAiPriceCatalogSettingsRepository,
    @Inject() private readonly priceListSource: ModelsDevPriceListSource,
  ) {}

  private ensureAdmin(user: AuthUser) {
    if (!user.isSystemAdmin) throw new AccessDeniedError('System admin required');
  }

  private auditLog() {
    return new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository);
  }

  @Get()
  get(@CurrentUser() user: AuthUser) {
    this.ensureAdmin(user);
    return new GetSystemAiSettingsQuery(this.repository).execute();
  }

  @Post()
  save(@Body() body: SystemAiSettingsRequest, @CurrentUser() user: AuthUser) {
    this.ensureAdmin(user);
    const command = new SaveSystemAiSettingsCommand(new SaveSystemAiSettings(this.idGenerator, this.repository), this.auditLog());
    return command.execute({ input: body, userId: user.userId });
  }

  @Delete()
  async remove(@CurrentUser() user: AuthUser) {
    this.ensureAdmin(user);
    await new DeleteSystemAiSettingsCommand(this.repository, this.auditLog()).execute({ userId: user.userId });
    return { message: 'AI settings removed' };
  }

  /** Each test is a real, paid request to the provider: a few per minute are plenty. */
  @Post('test')
  @Throttle({ default: { ttl: 60000, limit: 10 } })
  test(@Body() body: SystemAiSettingsRequest, @CurrentUser() user: AuthUser) {
    this.ensureAdmin(user);
    const command = new TestSystemAiSettingsCommand(this.repository, new TestAiConnection(this.factory), this.auditLog());
    return command.execute({ input: body, userId: user.userId });
  }

  /** The provider's models, to suggest while the model is typed. No tokens are spent, but it calls out: limited like the test. */
  @Post('models')
  @Throttle({ default: { ttl: 60000, limit: 20 } })
  models(@Body() body: SystemAiModelsRequest, @CurrentUser() user: AuthUser) {
    this.ensureAdmin(user);
    return new ListSystemAiModelsQuery(this.repository, new ListAiModels(this.modelSource)).execute({ input: body });
  }

  /** The prices known for a model: the one set here and the published one. */
  @Get('price')
  price(@Query() query: AiModelKeyRequest, @CurrentUser() user: AuthUser) {
    this.ensureAdmin(user);
    return new GetAiModelPriceQuery(new FindAiModelPrice(this.priceRepository, this.publishedPrices)).execute(query);
  }

  @Put('price')
  setPrice(@Body() body: AiModelPriceRequest, @CurrentUser() user: AuthUser) {
    this.ensureAdmin(user);
    const command = new SaveAiModelPriceCommand(new SaveAiModelPrice(this.idGenerator, this.priceRepository), this.auditLog());
    return command.execute({ input: body, userId: user.userId });
  }

  @Delete('price')
  async removePrice(@Query() query: AiModelKeyRequest, @CurrentUser() user: AuthUser) {
    this.ensureAdmin(user);
    await new DeleteAiModelPriceCommand(this.priceRepository, this.auditLog()).execute({ ...query, userId: user.userId });
    return { message: 'AI model price removed' };
  }

  /** Every priced model, published or set here, with search and pages. */
  @Get('prices')
  prices(@Query() query: AiPriceListRequest, @CurrentUser() user: AuthUser) {
    this.ensureAdmin(user);
    return new ListAiPricesQuery(this.publishedPrices).execute({
      provider: query.provider, search: query.q, sortBy: query.sort, sortOrder: query.order, page: query.page, limit: query.limit,
    });
  }

  /** Where the published prices come from, and whether they are refreshed daily. */
  @Get('price-catalog')
  priceCatalogStatus(@CurrentUser() user: AuthUser) {
    this.ensureAdmin(user);
    return new GetAiPriceCatalogQuery(this.catalogSettings, RELEASE_AI_PRICES.version).execute();
  }

  @Put('price-catalog')
  async setPriceCatalog(@Body() body: AiPriceCatalogRequest, @CurrentUser() user: AuthUser) {
    this.ensureAdmin(user);
    await new SetAiPriceAutoRefreshCommand(new UpdateAiPriceCatalogSettings(this.catalogSettings), this.auditLog()).execute({ autoRefresh: body.autoRefresh, userId: user.userId });
    return this.priceCatalogStatus(user);
  }

  /** Downloads the published prices now. It calls out: a few per minute are plenty. */
  @Post('price-catalog/refresh')
  @Throttle({ default: { ttl: 60000, limit: 5 } })
  async refreshPriceCatalog(@CurrentUser() user: AuthUser) {
    this.ensureAdmin(user);
    const refresh = new RefreshAiPriceCatalog(this.catalogSettings, this.publishedPrices, this.priceListSource);
    const result = await new RefreshAiPricesCommand(refresh, this.auditLog()).execute({ userId: user.userId });
    return result;
  }
}
