import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TableLayout } from '../../../domain/entities/table-layout';
import { TableLayoutRepository } from '../../../domain/repositories/table-layout.repository';
import { TableLayoutModel } from '../models/table-layout.model';

@Injectable()
export class TypeOrmTableLayoutRepository implements TableLayoutRepository {
  constructor(
    @InjectRepository(TableLayoutModel)
    private readonly repository: Repository<TableLayoutModel>,
  ) {}

  async findByUser(userId: string): Promise<TableLayout[]> {
    return (await this.repository.findBy({ userId })).map(toDomain);
  }

  async find(userId: string, tableKey: string): Promise<TableLayout | null> {
    const model = await this.repository.findOneBy({ userId, tableKey });
    return model ? toDomain(model) : null;
  }

  countByUser(userId: string): Promise<number> {
    return this.repository.countBy({ userId });
  }

  async save(layout: TableLayout): Promise<void> {
    await this.repository.save({
      id: layout.getId(),
      userId: layout.userId,
      tableKey: layout.tableKey,
      order: layout.order,
      widths: layout.widths,
      hidden: layout.hidden,
    });
  }

  async delete(userId: string, tableKey: string): Promise<void> {
    await this.repository.delete({ userId, tableKey });
  }
}

function toDomain(model: TableLayoutModel): TableLayout {
  return new TableLayout({
    id: model.id,
    userId: model.userId,
    tableKey: model.tableKey,
    order: model.order ?? [],
    widths: model.widths ?? {},
    hidden: model.hidden ?? [],
  });
}
