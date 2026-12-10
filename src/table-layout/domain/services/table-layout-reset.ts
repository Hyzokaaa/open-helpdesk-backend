import { TableLayoutRepository } from '../repositories/table-layout.repository';
import { assertTableKey } from '../table-layout-rules';

/** Forgets how one person arranged one table: it shows again as the app lays it out. */
export class ResetTableLayout {
  constructor(private readonly repository: TableLayoutRepository) {}

  async execute(props: { userId: string; tableKey: string }): Promise<void> {
    assertTableKey(props.tableKey);
    await this.repository.delete(props.userId, props.tableKey);
  }
}
