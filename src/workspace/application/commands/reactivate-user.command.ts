import { AccessDeniedError } from '../../../shared/domain/errors';
import { EventPublisher } from '../../../shared/domain/event-publisher';
import { CreateAuditLogEntry } from '../../../audit-log/domain/services/audit-log-create';
import { AuditAction } from '../../../audit-log/domain/enums/audit-action.enum';
import { AuditCategory } from '../../../audit-log/domain/enums/audit-category.enum';
import { AuditLevel } from '../../../audit-log/domain/enums/audit-level.enum';
import { ReactivateUser } from '../../../user/domain/services/user-suspension';
import { USER_ACTIVATION_CHANGED_EVENT, UserActivationChangedEvent } from '../../../user/domain/user-events';
import { WORKSPACE_REACTIVATED_EVENT } from '../../domain/suspension-events';

interface Props {
  userId: string;
  requestingUserId: string;
  requestingUserIsAdmin: boolean;
}

/** Lets a suspended person back in, with the workspaces suspended because of them. */
export class ReactivateUserCommand {
  constructor(
    private readonly reactivate: ReactivateUser,
    private readonly createAuditLog: CreateAuditLogEntry,
    private readonly events: EventPublisher,
  ) {}

  async execute(props: Props): Promise<{ id: string; workspaceIds: string[] }> {
    if (!props.requestingUserIsAdmin) throw new AccessDeniedError('Only system administrators can reactivate a user');
    const { user, workspaceIds, reason } = await this.reactivate.execute({ userId: props.userId });
    for (const workspaceId of workspaceIds) this.events.emit(WORKSPACE_REACTIVATED_EVENT, { workspaceId });
    // Someone deactivated before the suspension stays so
    if (user.isActive) {
      const event: UserActivationChangedEvent = { userId: user.getId(), active: true, actorId: props.requestingUserId };
      this.events.emit(USER_ACTIVATION_CHANGED_EVENT, event);
    }

    const audit = (action: AuditAction, entityType: string, entityId: string, workspaceId: string | null) => this.createAuditLog.execute({
      // The person under security; their workspaces where a workspace's own suspension goes
      action, category: entityType === 'user' ? AuditCategory.SECURITY : AuditCategory.WORKSPACE, level: AuditLevel.INFO, source: 'ui', entityType, entityId,
      userId: props.requestingUserId, workspaceId,
      metadata: { target: `${user.firstName} ${user.lastName} (${user.email})`, reason, ...(entityType === 'user' ? { workspaceIds } : { withOwner: true }) },
    });
    await audit(AuditAction.USER_REACTIVATED, 'user', user.getId(), null);
    for (const workspaceId of workspaceIds) await audit(AuditAction.WORKSPACE_REACTIVATED, 'workspace', workspaceId, workspaceId);
    return { id: user.getId(), workspaceIds };
  }
}
