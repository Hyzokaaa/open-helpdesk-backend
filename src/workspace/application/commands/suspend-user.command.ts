import { AccessDeniedError } from '../../../shared/domain/errors';
import { EventPublisher } from '../../../shared/domain/event-publisher';
import { CreateAuditLogEntry } from '../../../audit-log/domain/services/audit-log-create';
import { AuditAction } from '../../../audit-log/domain/enums/audit-action.enum';
import { AuditCategory } from '../../../audit-log/domain/enums/audit-category.enum';
import { AuditLevel } from '../../../audit-log/domain/enums/audit-level.enum';
import { SuspendUser } from '../../../user/domain/services/user-suspension';
import { USER_ACTIVATION_CHANGED_EVENT, UserActivationChangedEvent } from '../../../user/domain/user-events';
import { WORKSPACE_SUSPENDED_EVENT } from '../../domain/suspension-events';

interface Props {
  userId: string;
  reason: unknown;
  requestingUserId: string;
  requestingUserIsAdmin: boolean;
}

/** Suspends a person (signed out everywhere at once) and the workspaces they own. */
export class SuspendUserCommand {
  constructor(
    private readonly suspend: SuspendUser,
    private readonly createAuditLog: CreateAuditLogEntry,
    private readonly events: EventPublisher,
  ) {}

  async execute(props: Props): Promise<{ id: string; workspaceIds: string[] }> {
    if (!props.requestingUserIsAdmin) throw new AccessDeniedError('Only system administrators can suspend a user');
    const { user, workspaceIds, deactivated } = await this.suspend.execute({ userId: props.userId, reason: props.reason, suspendedById: props.requestingUserId });
    for (const workspaceId of workspaceIds) this.events.emit(WORKSPACE_SUSPENDED_EVENT, { workspaceId });
    if (deactivated) {
      const event: UserActivationChangedEvent = { userId: user.getId(), active: false, actorId: props.requestingUserId };
      this.events.emit(USER_ACTIVATION_CHANGED_EVENT, event);
    }

    const audit = (action: AuditAction, entityType: string, entityId: string, workspaceId: string | null) => this.createAuditLog.execute({
      // The person under security; their workspaces where a workspace's own suspension goes
      action, category: entityType === 'user' ? AuditCategory.SECURITY : AuditCategory.WORKSPACE, level: AuditLevel.WARNING, source: 'ui', entityType, entityId,
      userId: props.requestingUserId, workspaceId,
      metadata: { target: `${user.firstName} ${user.lastName} (${user.email})`, reason: user.suspendedReason, ...(entityType === 'user' ? { workspaceIds } : { withOwner: true }) },
    });
    await audit(AuditAction.USER_SUSPENDED, 'user', user.getId(), null);
    for (const workspaceId of workspaceIds) await audit(AuditAction.WORKSPACE_SUSPENDED, 'workspace', workspaceId, workspaceId);
    return { id: user.getId(), workspaceIds };
  }
}
