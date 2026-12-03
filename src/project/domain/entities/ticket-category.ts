import { Id } from '../../../shared/domain/id';
import { NameTranslations } from '../../../shared/domain/localized-name';

interface Props {
  id: string;
  name: string;
  nameLanguage?: string | null;
  translations?: NameTranslations;
  slug: string;
  color: string;
  workspaceId: string;
}

export class TicketCategory {
  readonly id: Id;
  /** As written, in `nameLanguage`; the name the API gives. */
  name: string;
  /** The language it was written in; null when not known (made before 1.41). */
  nameLanguage: string | null;
  /** What it is called in other languages: the built-in ones until renamed; none for one an admin wrote. */
  translations: NameTranslations;
  slug: string;
  color: string;
  workspaceId: string;

  constructor(props: Props) {
    this.id = new Id(props.id);
    this.name = props.name;
    this.nameLanguage = props.nameLanguage ?? null;
    this.translations = props.translations ?? {};
    this.slug = props.slug;
    this.color = props.color;
    this.workspaceId = props.workspaceId;
  }

  getId(): string {
    return this.id.get();
  }
}
