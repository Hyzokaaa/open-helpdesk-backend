import { Id } from '../../../shared/domain/id';
import { WorkspaceFeature } from '../workspace-features';

interface Props {
  id: string;
  workspaceId: string;
  feature: WorkspaceFeature;
  startedAt: Date;
  endedAt?: Date | null;
}

/**
 * A time during which a workspace did not have a feature it had set up. Kept only where that time
 * matters: how long a custom domain has been redirecting, and the time the SLA was not measured.
 */
export class WorkspaceFeaturePause {
  readonly id: Id;
  workspaceId: string;
  feature: WorkspaceFeature;
  startedAt: Date;
  /** Null while it lasts. */
  endedAt: Date | null;

  constructor(props: Props) {
    this.id = new Id(props.id);
    this.workspaceId = props.workspaceId;
    this.feature = props.feature;
    this.startedAt = props.startedAt;
    this.endedAt = props.endedAt ?? null;
  }

  getId(): string {
    return this.id.get();
  }
}
