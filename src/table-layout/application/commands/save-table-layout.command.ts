import { Command } from '../../../shared/domain/command';
import { SaveTableLayout } from '../../domain/services/table-layout-save';
import { TableLayoutInput } from '../../domain/table-layout-rules';
import { TableLayoutResponse, toTableLayoutResponse } from '../table-layout-response';

interface Props extends TableLayoutInput {
  userId: string;
  tableKey: string;
}

export class SaveTableLayoutCommand implements Command<Props, TableLayoutResponse> {
  constructor(private readonly saveLayout: SaveTableLayout) {}

  async execute(props: Props): Promise<TableLayoutResponse> {
    return toTableLayoutResponse(await this.saveLayout.execute(props));
  }
}
