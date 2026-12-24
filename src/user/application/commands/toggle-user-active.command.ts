import { Command } from '../../../shared/domain/command';
import { AccessDeniedError } from '../../../shared/domain/errors';
import { ToggleUserActive } from '../../domain/services/user-toggle-active';
import { RevokeUserSessions } from '../../domain/services/user-sessions-revoke';
import { CreateAuditLogEntry } from '../../../audit-log/domain/services/audit-log-create';
import { EventPublisher } from '../../../shared/domain/event-publisher';
import { USER_ACTIVATION_CHANGED_EVENT, UserActivationChangedEvent } from '../../domain/user-events';
import { AuditAction } from '../../../audit-log/domain/enums/audit-action.enum';
import { AuditCategory } from '../../../audit-log/domain/enums/audit-category.enum';
import { AuditLevel } from '../../../audit-log/domain/enums/audit-level.enum';

interface Props {
  targetUserId: string;
  isActive: boolean;
  requestingUserIsAdmin: boolean;
  requestingUserId: string;
}

export interface ToggleUserActiveResponse {
  id: string;
  isActive: boolean;
}

export class ToggleUserActiveCommand implements Command<Props, ToggleUserActiveResponse> {
  constructor(
    private readonly toggleActive: ToggleUserActive,
    private readonly createAuditLog: CreateAuditLogEntry,
    private readonly revokeSessions?: RevokeUserSessions,
    private readonly eventPublisher?: EventPublisher,
  ) {}

  async execute(props: Props): Promise<ToggleUserActiveResponse> {
    if (!props.requestingUserIsAdmin) {
      throw new AccessDeniedError('Only system admins can activate/deactivate users');
    }

    const { user, changed } = await this.toggleActive.execute({
      targetUserId: props.targetUserId,
      isActive: props.isActive,
      requestingUserId: props.requestingUserId,
    });
    // A deactivated user is out at once, not when their access token expires
    if (!props.isActive) await this.revokeSessions?.execute({ userId: props.targetUserId });
    if (changed) {
      const event: UserActivationChangedEvent = { userId: user.getId(), active: user.isActive, actorId: props.requestingUserId };
      this.eventPublisher?.emit(USER_ACTIVATION_CHANGED_EVENT, event);
    }

    await this.createAuditLog.execute({
      action: props.isActive ? AuditAction.USER_ACTIVATED : AuditAction.USER_DEACTIVATED,
      category: AuditCategory.USER,
      level: props.isActive ? AuditLevel.INFO : AuditLevel.WARNING,
      source: 'ui',
      entityType: 'user',
      entityId: props.targetUserId,
      userId: props.requestingUserId,
      workspaceId: null,
      metadata: { target: `${user.firstName} ${user.lastName} (${user.email})`, isActive: props.isActive },
    });

    return { id: user.getId(), isActive: user.isActive };
  }
}
