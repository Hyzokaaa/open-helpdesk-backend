import { Body, Controller, Delete, Get, HttpCode, Inject, Param, Put } from '@nestjs/common';
import { CurrentUser } from '../../../../shared/nest/decorators/current-user.decorator';
import { AuthUser } from '../../../../shared/nest/strategies/jwt.strategy';
import { UlidGenerator } from '../../../../shared/infrastructure/ulid-generator';
import { GetTableLayoutsQuery } from '../../../application/queries/get-table-layouts.query';
import { SaveTableLayoutCommand } from '../../../application/commands/save-table-layout.command';
import { ResetTableLayoutCommand } from '../../../application/commands/reset-table-layout.command';
import { FindTableLayouts } from '../../../domain/services/table-layouts-find';
import { SaveTableLayout } from '../../../domain/services/table-layout-save';
import { ResetTableLayout } from '../../../domain/services/table-layout-reset';
import { TypeOrmTableLayoutRepository } from '../../typeorm/repositories/typeorm-table-layout.repository';
import { SaveTableLayoutRequest } from '../dto/save-table-layout.request';

/**
 * The person's own arrangement of the app's tables: column order, widths and hidden columns.
 * Not audited: it only changes how their own screen looks, and every resize would be an entry.
 */
@Controller('users/me/table-layouts')
export class TableLayoutController {
  constructor(
    @Inject() private readonly repository: TypeOrmTableLayoutRepository,
    @Inject() private readonly idGenerator: UlidGenerator,
  ) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return new GetTableLayoutsQuery(new FindTableLayouts(this.repository)).execute({ userId: user.userId });
  }

  @Put(':tableKey')
  save(@Param('tableKey') tableKey: string, @Body() body: SaveTableLayoutRequest, @CurrentUser() user: AuthUser) {
    const service = new SaveTableLayout(this.idGenerator, this.repository);
    return new SaveTableLayoutCommand(service).execute({ ...body, tableKey, userId: user.userId });
  }

  @Delete(':tableKey')
  @HttpCode(204)
  async reset(@Param('tableKey') tableKey: string, @CurrentUser() user: AuthUser) {
    await new ResetTableLayoutCommand(new ResetTableLayout(this.repository)).execute({ tableKey, userId: user.userId });
  }
}
