interface Props {
  workspaceId: string;
  phone?: string | null;
  website?: string | null;
  /** The opening hours line, written per language ({ en: 'Mon–Fri 9:00–18:00', es: 'L–V 9:00–18:00' }). */
  hours?: Record<string, string> | null;
  /** Addresses that use their own texts (decision: off keeps them, unused). */
  mailboxesWithOwnTemplates?: string[];
}

/**
 * What a workspace adds under every customer email: a phone, a website and its hours. Also which
 * of its addresses use their own texts instead of the workspace's.
 */
export class WorkspaceEmailSettings {
  workspaceId: string;
  phone: string | null;
  website: string | null;
  hours: Record<string, string>;
  mailboxesWithOwnTemplates: string[];

  constructor(props: Props) {
    this.workspaceId = props.workspaceId;
    this.phone = props.phone ?? null;
    this.website = props.website ?? null;
    this.hours = props.hours ?? {};
    this.mailboxesWithOwnTemplates = props.mailboxesWithOwnTemplates ?? [];
  }
}
