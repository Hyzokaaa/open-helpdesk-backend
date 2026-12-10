import { TableLayout } from '../../src/table-layout/domain/entities/table-layout';
import { TableLayoutRepository } from '../../src/table-layout/domain/repositories/table-layout.repository';

export class MockTableLayoutRepository implements TableLayoutRepository {
  layouts: TableLayout[] = [];

  async findByUser(userId: string): Promise<TableLayout[]> {
    return this.layouts.filter((l) => l.userId === userId);
  }

  async find(userId: string, tableKey: string): Promise<TableLayout | null> {
    return this.layouts.find((l) => l.userId === userId && l.tableKey === tableKey) ?? null;
  }

  async countByUser(userId: string): Promise<number> {
    return this.layouts.filter((l) => l.userId === userId).length;
  }

  async save(layout: TableLayout): Promise<void> {
    this.layouts = [...this.layouts.filter((l) => l.getId() !== layout.getId()), layout];
  }

  async delete(userId: string, tableKey: string): Promise<void> {
    this.layouts = this.layouts.filter((l) => !(l.userId === userId && l.tableKey === tableKey));
  }
}
