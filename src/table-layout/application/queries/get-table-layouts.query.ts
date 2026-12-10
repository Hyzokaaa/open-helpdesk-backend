import { Query } from '../../../shared/domain/query';
import { FindTableLayouts } from '../../domain/services/table-layouts-find';
import { TableLayoutResponse, toTableLayoutResponse } from '../table-layout-response';

export class GetTableLayoutsQuery implements Query<{ userId: string }, TableLayoutResponse[]> {
  constructor(private readonly findLayouts: FindTableLayouts) {}

  async execute(props: { userId: string }): Promise<TableLayoutResponse[]> {
    return (await this.findLayouts.execute(props.userId)).map(toTableLayoutResponse);
  }
}
