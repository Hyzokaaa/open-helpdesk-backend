import { Id } from '../../../shared/domain/id';
import { TicketStatus } from '../../../ticket/domain/enums/ticket-status.enum';
import { NameTranslations } from '../../../shared/domain/localized-name';

interface Props {
  id: string;
  workspaceId: string;
  behaviour: TicketStatus;
  name: string;
  nameLanguage?: string | null;
  translations?: NameTranslations;
  color: string;
  position: number;
  isDefault: boolean;
  isActive: boolean;
  isSystem: boolean;
}

/**
 * A status of a workspace's tickets. Its behaviour is chosen when it is created and never changes;
 * each behaviour has one default status, the one used when only the behaviour is said.
 */
export class WorkspaceTicketStatus {
  readonly id: Id;
  workspaceId: string;
  readonly behaviour: TicketStatus;
  /** As written, in `nameLanguage`; the name the API gives. */
  name: string;
  /** The language it was written in; null when not known (an old import). */
  nameLanguage: string | null;
  /**
   * What it is called in other languages: a built-in one has one for each language the app is
   * written in, until somebody renames it; one an admin wrote has none and reads the same everywhere.
   */
  translations: NameTranslations;
  /** A palette token (blue, green...), as categories and tags use. */
  color: string;
  position: number;
  isDefault: boolean;
  isActive: boolean;
  /** Seeded with the workspace. */
  isSystem: boolean;

  constructor(props: Props) {
    this.id = new Id(props.id);
    this.workspaceId = props.workspaceId;
    this.behaviour = props.behaviour;
    this.name = props.name;
    this.nameLanguage = props.nameLanguage ?? null;
    this.translations = props.translations ?? {};
    this.color = props.color;
    this.position = props.position;
    this.isDefault = props.isDefault;
    this.isActive = props.isActive;
    this.isSystem = props.isSystem;
  }

  getId(): string {
    return this.id.get();
  }
}
