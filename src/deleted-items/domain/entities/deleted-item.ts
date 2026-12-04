import { DeletedItemKind } from '../enums/deleted-item-kind.enum';

interface Props {
  kind: DeletedItemKind;
  id: string;
  workspaceId: string;
  workspaceName: string;
  workspaceSlug: string;
  name: string;
  /** What people know it by besides its name (a ticket's or an organization's reference), if any */
  reference: string | null;
  deletedAt: Date;
}

/** Something deleted and kept: it is out of every list and lookup until restored or purged. */
export class DeletedItem {
  readonly kind: DeletedItemKind;
  readonly id: string;
  readonly workspaceId: string;
  readonly workspaceName: string;
  readonly workspaceSlug: string;
  readonly name: string;
  readonly reference: string | null;
  readonly deletedAt: Date;

  constructor(props: Props) {
    this.kind = props.kind;
    this.id = props.id;
    this.workspaceId = props.workspaceId;
    this.workspaceName = props.workspaceName;
    this.workspaceSlug = props.workspaceSlug;
    this.name = props.name;
    this.reference = props.reference;
    this.deletedAt = props.deletedAt;
  }
}
