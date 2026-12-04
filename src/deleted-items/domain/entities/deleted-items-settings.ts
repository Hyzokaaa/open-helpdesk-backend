import { Id } from '../../../shared/domain/id';

interface Props {
  id: string;
  retentionDays?: number | null;
}

/** How long the installation keeps deleted items before purging them for good; null keeps them. */
export class DeletedItemsSettings {
  readonly id: Id;
  retentionDays: number | null;

  constructor(props: Props) {
    this.id = new Id(props.id);
    this.retentionDays = props.retentionDays ?? null;
  }

  getId(): string {
    return this.id.get();
  }
}
