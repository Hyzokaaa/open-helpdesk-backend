import { Id } from '../../../shared/domain/id';

interface Props {
  id: string;
  name: string;
  description: string | null;
  notes: string | null;
  logo: string | null;
  /** A square image for small places (lists, the ticket); absent means none. */
  icon?: string | null;
  domains: string[];
  reference: string | null;
  workspaceId: string;
}

export class Organization {
  readonly id: Id;
  name: string;
  description: string | null;
  notes: string | null;
  logo: string | null;
  /** A square image (storage key), shown where the logo does not fit. */
  icon: string | null;
  domains: string[];
  /** Short code (ACME), unique in the workspace: ticket references can carry it, the API finds the organization by it. */
  reference: string | null;
  workspaceId: string;

  constructor(props: Props) {
    this.id = new Id(props.id);
    this.name = props.name;
    this.description = props.description;
    this.notes = props.notes;
    this.logo = props.logo;
    this.icon = props.icon ?? null;
    this.domains = props.domains;
    this.reference = props.reference;
    this.workspaceId = props.workspaceId;
  }

  getId(): string {
    return this.id.get();
  }
}
