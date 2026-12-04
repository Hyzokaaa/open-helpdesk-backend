import { WorkspaceActivity } from '../entities/workspace-activity';
import { AbuseSignal } from '../enums/abuse-signal.enum';

export interface AbuseActivityRepository {
  /**
   * The activity since that moment of every workspace that had some, except suspended ones (already
   * dealt with). One deleted since then still counts: deleting it must not hide what it did.
   */
  activitySince(since: Date): Promise<WorkspaceActivity[]>;
  /** When the installation's admins were last alerted of this workspace for this, or null */
  lastAlertAt(workspaceId: string, signal: AbuseSignal): Promise<Date | null>;
}
