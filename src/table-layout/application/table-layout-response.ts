import { TableLayout } from '../domain/entities/table-layout';

export interface TableLayoutResponse {
  tableKey: string;
  order: string[];
  widths: Record<string, number>;
  hidden: string[];
}

export function toTableLayoutResponse(layout: TableLayout): TableLayoutResponse {
  return { tableKey: layout.tableKey, order: layout.order, widths: layout.widths, hidden: layout.hidden };
}
