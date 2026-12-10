import { Id } from '../../../shared/domain/id';

interface Props {
  id: string;
  userId: string;
  tableKey: string;
  order: string[];
  widths: Record<string, number>;
  hidden: string[];
}

/**
 * How one person arranged one table: the order of its columns, the widths they dragged and the
 * columns they hid. Column keys the table no longer has are kept and ignored by the app.
 */
export class TableLayout {
  readonly id: Id;
  userId: string;
  /** Which table: "tickets", "workspace.members", "admin.users"… */
  tableKey: string;
  order: string[];
  /** Pixels, only for the columns the person resized; the rest keep their natural width. */
  widths: Record<string, number>;
  hidden: string[];

  constructor(props: Props) {
    this.id = new Id(props.id);
    this.userId = props.userId;
    this.tableKey = props.tableKey;
    this.order = props.order;
    this.widths = props.widths;
    this.hidden = props.hidden;
  }

  getId(): string {
    return this.id.get();
  }
}
