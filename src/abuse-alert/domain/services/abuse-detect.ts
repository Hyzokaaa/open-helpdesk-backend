import { AbuseAlertLimits, NEW_WORKSPACE_DAYS } from '../../../config/domain/entities/system-safety-settings';
import { WorkspaceActivity } from '../entities/workspace-activity';
import { AbuseSignal } from '../enums/abuse-signal.enum';
import { AbuseActivityRepository } from '../repositories/abuse-activity.repository';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
/** One alert a day per workspace and reason: enough to act on, never a flood */
export const ABUSE_REALERT_HOURS = 24;

export interface AbuseFinding {
  activity: WorkspaceActivity;
  signal: AbuseSignal;
  count: number;
  limit: number;
  /** The lower limits applied: the workspace is younger than NEW_WORKSPACE_DAYS */
  newWorkspace: boolean;
}

/**
 * Finds the live workspaces whose last hour went past the installation's limits and that were not
 * alerted of for that reason lately. Nothing while the alerts are off.
 */
export class DetectAbuse {
  constructor(private readonly repository: AbuseActivityRepository) {}

  async execute(limits: AbuseAlertLimits, now: Date = new Date()): Promise<AbuseFinding[]> {
    if (!limits.enabled) return [];
    const findings: AbuseFinding[] = [];
    for (const activity of await this.repository.activitySince(new Date(now.getTime() - HOUR_MS))) {
      const newWorkspace = now.getTime() - activity.workspaceCreatedAt.getTime() < NEW_WORKSPACE_DAYS * DAY_MS;
      const checks: [AbuseSignal, number, number][] = [
        [AbuseSignal.TICKETS, activity.tickets, newWorkspace ? limits.newWorkspaceTicketsPerHour : limits.ticketsPerHour],
        [AbuseSignal.CUSTOMER_EMAILS, activity.customerEmails, newWorkspace ? limits.newWorkspaceCustomerEmailsPerHour : limits.customerEmailsPerHour],
      ];
      for (const [signal, count, limit] of checks) {
        if (count <= limit) continue;
        const last = await this.repository.lastAlertAt(activity.workspaceId, signal);
        if (last && now.getTime() - last.getTime() < ABUSE_REALERT_HOURS * HOUR_MS) continue;
        findings.push({ activity, signal, count, limit, newWorkspace });
      }
    }
    return findings;
  }
}
