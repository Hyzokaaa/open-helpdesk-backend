interface Props {
  workspaceId: string;
  workspaceName: string;
  workspaceSlug: string;
  workspaceCreatedAt: Date;
  tickets: number;
  customerEmails: number;
}

/** What one workspace did in a window of time: the tickets it opened and the customers it emailed. */
export class WorkspaceActivity {
  readonly workspaceId: string;
  readonly workspaceName: string;
  readonly workspaceSlug: string;
  readonly workspaceCreatedAt: Date;
  readonly tickets: number;
  readonly customerEmails: number;

  constructor(props: Props) {
    this.workspaceId = props.workspaceId;
    this.workspaceName = props.workspaceName;
    this.workspaceSlug = props.workspaceSlug;
    this.workspaceCreatedAt = props.workspaceCreatedAt;
    this.tickets = props.tickets;
    this.customerEmails = props.customerEmails;
  }
}
