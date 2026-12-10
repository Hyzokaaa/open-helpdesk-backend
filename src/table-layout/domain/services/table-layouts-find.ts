import { TableLayout } from '../entities/table-layout';
import { TableLayoutRepository } from '../repositories/table-layout.repository';

/** Every table one person arranged, loaded once by the app. */
export class FindTableLayouts {
  constructor(private readonly repository: TableLayoutRepository) {}

  execute(userId: string): Promise<TableLayout[]> {
    return this.repository.findByUser(userId);
  }
}
