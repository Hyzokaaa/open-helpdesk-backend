import { Command } from '../../../shared/domain/command';
import { CreateAuditLogEntry } from '../../../audit-log/domain/services/audit-log-create';
import { AuditAction } from '../../../audit-log/domain/enums/audit-action.enum';
import { AuditCategory } from '../../../audit-log/domain/enums/audit-category.enum';
import { AuditLevel } from '../../../audit-log/domain/enums/audit-level.enum';
import { NoticeSender } from '../../../notification/domain/services/notice-send';
import { ABUSE_ALERT_NOTICE } from '../../../notification/domain/core-notice-kinds';
import { NoticeText } from '../../../notification/domain/notice-kind';
import { AbuseAlertLimits } from '../../../config/domain/entities/system-safety-settings';
import { AbuseFinding, DetectAbuse } from '../../domain/services/abuse-detect';
import { AbuseSignal } from '../../domain/enums/abuse-signal.enum';

/** Where the alert takes the admin: the workspaces, where one is suspended. */
export const ABUSE_ALERT_PATH = '/dashboard/admin/workspaces';

const WHAT: Record<AbuseSignal, NoticeText> = {
  [AbuseSignal.TICKETS]: { en: 'tickets opened', es: 'tickets abiertos' },
  [AbuseSignal.CUSTOMER_EMAILS]: { en: 'emails to customers', es: 'correos a clientes' },
};

interface Props {
  limits: AbuseAlertLimits;
  now?: Date;
}

/**
 * Looks at the last hour and tells the installation's admins of each workspace past its limits.
 * The audit entry is written first: it is what keeps the same alert from coming again tomorrow,
 * whether or not every channel got it.
 */
export class RaiseAbuseAlertsCommand implements Command<Props, AbuseFinding[]> {
  constructor(
    private readonly detect: DetectAbuse,
    private readonly createAuditLog: CreateAuditLogEntry,
    private readonly notices: NoticeSender,
  ) {}

  async execute(props: Props): Promise<AbuseFinding[]> {
    const findings = await this.detect.execute(props.limits, props.now);
    for (const finding of findings) {
      const { activity, signal, count, limit, newWorkspace } = finding;
      await this.createAuditLog.execute({
        action: AuditAction.ABUSE_ALERT_RAISED,
        category: AuditCategory.SECURITY,
        level: AuditLevel.WARNING,
        source: 'system',
        entityType: 'workspace',
        entityId: activity.workspaceId,
        userId: null,
        // The installation's record, not the workspace's: its own admins (maybe the abusers) must not read it
        workspaceId: null,
        metadata: { signal, count, limit, newWorkspace, tickets: activity.tickets, customerEmails: activity.customerEmails, name: activity.workspaceName, slug: activity.workspaceSlug },
      });
      await this.notices.send({
        kind: ABUSE_ALERT_NOTICE.key,
        // The installation's notice, not the workspace's: its own admins are not the ones told
        workspace: null,
        data: { workspace: activity.workspaceName, count: String(count), limit: String(limit), what: WHAT[signal] },
        path: ABUSE_ALERT_PATH,
      });
    }
    return findings;
  }
}
