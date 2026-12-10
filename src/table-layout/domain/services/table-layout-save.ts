import { IdGenerator } from '../../../shared/domain/id-generator';
import { DomainValidationError } from '../../../shared/domain/errors';
import { TableLayout } from '../entities/table-layout';
import { TableLayoutRepository } from '../repositories/table-layout.repository';
import { MAX_LAYOUTS_PER_USER, TableLayoutInput, assertTableKey, normalizeTableLayout } from '../table-layout-rules';

interface Props extends TableLayoutInput {
  userId: string;
  tableKey: string;
}

/** Keeps how one person arranged one table, replacing what they had for it. */
export class SaveTableLayout {
  constructor(
    private readonly idGenerator: IdGenerator,
    private readonly repository: TableLayoutRepository,
  ) {}

  async execute(props: Props): Promise<TableLayout> {
    assertTableKey(props.tableKey);
    const values = normalizeTableLayout(props);

    const existing = await this.repository.find(props.userId, props.tableKey);
    if (!existing && (await this.repository.countByUser(props.userId)) >= MAX_LAYOUTS_PER_USER) {
      throw new DomainValidationError('Too many table layouts');
    }
    const layout = new TableLayout({
      id: existing?.getId() ?? this.idGenerator.create(),
      userId: props.userId,
      tableKey: props.tableKey,
      ...values,
    });
    await this.repository.save(layout);
    return layout;
  }
}
