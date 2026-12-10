import { TableLayout } from '../entities/table-layout';

export interface TableLayoutRepository {
  findByUser(userId: string): Promise<TableLayout[]>;
  find(userId: string, tableKey: string): Promise<TableLayout | null>;
  countByUser(userId: string): Promise<number>;
  /** Creates it, or changes the one with the same id. */
  save(layout: TableLayout): Promise<void>;
  delete(userId: string, tableKey: string): Promise<void>;
}
