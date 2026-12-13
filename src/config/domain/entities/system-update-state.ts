interface Props {
  id: string;
  runningVersion: string | null;
  announcedVersion: string | null;
  announcedAt: Date | null;
}

/**
 * What the installation knows about its own updates: the version it last started on, and the update
 * a script announced it was putting in (so the backend does not announce it a second time on start).
 */
export class SystemUpdateState {
  readonly id: string;
  runningVersion: string | null;
  /** The version an update said it was putting in, until it says how it ended. */
  announcedVersion: string | null;
  announcedAt: Date | null;

  constructor(props: Props) {
    this.id = props.id;
    this.runningVersion = props.runningVersion;
    this.announcedVersion = props.announcedVersion;
    this.announcedAt = props.announcedAt;
  }
}
