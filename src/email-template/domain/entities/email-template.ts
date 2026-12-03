import { Id } from '../../../shared/domain/id';
import { EmailTemplateKind } from '../email-template-kind';

interface Props {
  id: string;
  workspaceId: string;
  /** Null: the workspace's own; an address's texts otherwise (used while it has them on). */
  mailboxId: string | null;
  kind: EmailTemplateKind;
  /** The language it is written in (en, es…); a customer reading another one still gets it when it is the only one. */
  lang: string;
  subject?: string | null;
  headline?: string | null;
  body?: string | null;
  before?: string | null;
  after?: string | null;
  updatedById?: string | null;
  updatedAt?: Date | null;
}

/** One email worded by the workspace (or one of its addresses), in one language. */
export class EmailTemplate {
  readonly id: Id;
  workspaceId: string;
  mailboxId: string | null;
  kind: EmailTemplateKind;
  lang: string;
  subject: string | null;
  headline: string | null;
  body: string | null;
  before: string | null;
  after: string | null;
  updatedById: string | null;
  readonly updatedAt: Date | null;

  constructor(props: Props) {
    this.id = new Id(props.id);
    this.workspaceId = props.workspaceId;
    this.mailboxId = props.mailboxId;
    this.kind = props.kind;
    this.lang = props.lang;
    this.subject = props.subject ?? null;
    this.headline = props.headline ?? null;
    this.body = props.body ?? null;
    this.before = props.before ?? null;
    this.after = props.after ?? null;
    this.updatedById = props.updatedById ?? null;
    this.updatedAt = props.updatedAt ?? null;
  }

  getId(): string {
    return this.id.get();
  }
}
