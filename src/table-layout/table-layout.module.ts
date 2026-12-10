import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SharedModule } from '../shared/shared.module';
import { TableLayoutModel } from './infrastructure/typeorm/models/table-layout.model';
import { TypeOrmTableLayoutRepository } from './infrastructure/typeorm/repositories/typeorm-table-layout.repository';
import { TableLayoutController } from './infrastructure/nest/controllers/table-layout.controller';

/** How each person arranged the app's tables (column order, widths, hidden columns). */
@Module({
  imports: [SharedModule, TypeOrmModule.forFeature([TableLayoutModel])],
  controllers: [TableLayoutController],
  providers: [TypeOrmTableLayoutRepository],
})
export class TableLayoutModule {}
