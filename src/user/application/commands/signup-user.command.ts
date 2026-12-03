import { Command } from '../../../shared/domain/command';
import { DomainValidationError, ConflictError } from '../../../shared/domain/errors';
import { CreateUser } from '../../domain/services/user-create';
import { UserSignupMethod } from '../../domain/enums/user-signup-method.enum';
import { StartUserSession } from '../../domain/services/user-session-start';
import { CreateAccountForUser } from '../../../account/domain/services/account-create-for-user';
import { AcceptInvitation } from '../../../workspace/domain/services/invitation-accept';
import { EventPublisher } from '../../../shared/domain/event-publisher';
import { WORKSPACE_MEMBERS_JOINED_EVENT, WorkspaceMembersJoinedEvent } from '../../../workspace/domain/workspace-member-events';
import { WorkspaceInvitationRepository } from '../../../workspace/domain/repositories/workspace-invitation.repository';
import { InvitationStatus } from '../../../workspace/domain/enums/invitation-status.enum';
import { CreateAuditLogEntry } from '../../../audit-log/domain/services/audit-log-create';
import { AuditAction } from '../../../audit-log/domain/enums/audit-action.enum';
import { AuditCategory } from '../../../audit-log/domain/enums/audit-category.enum';
import { AuditLevel } from '../../../audit-log/domain/enums/audit-level.enum';
import { RawSignupSource } from '../../domain/user-signup-source';

interface Props {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  invitationToken: string;
  signupSource?: RawSignupSource | null;
  /** The language of the page they signed up on, which starts in the workspace's */
  language?: string | null;
}

export interface SignupResponse {
  accessToken: string;
  refreshToken: string;
  user: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    isEmailVerified: boolean;
  };
}

export class SignupUserCommand implements Command<Props, SignupResponse> {
  constructor(
    private readonly createUser: CreateUser,
    private readonly createAccount: CreateAccountForUser,
    private readonly acceptInvitation: AcceptInvitation,
    private readonly invitationRepository: WorkspaceInvitationRepository,
    private readonly startSession: StartUserSession,
    private readonly createAuditLog: CreateAuditLogEntry,
    private readonly eventPublisher: EventPublisher,
  ) {}

  async execute(props: Props): Promise<SignupResponse> {
    const invitation = await this.invitationRepository.findByToken(props.invitationToken);
    if (!invitation || invitation.status !== InvitationStatus.PENDING) {
      throw new DomainValidationError('Invalid or expired invitation');
    }
    if (invitation.email !== props.email) {
      throw new DomainValidationError('Email does not match the invitation');
    }
    if (invitation.isExpired()) {
      throw new DomainValidationError('Invitation has expired');
    }

    let user;
    try {
      user = await this.createUser.execute({
        email: props.email,
        password: props.password,
        firstName: props.firstName,
        lastName: props.lastName,
        isEmailVerified: true,
        signupMethod: UserSignupMethod.INVITATION,
        signupSource: props.signupSource,
        language: props.language,
      });
    } catch (err) {
      if (err instanceof ConflictError) throw new ConflictError('Email already registered');
      throw err;
    }

    await this.createAccount.execute({
      userId: user.getId(),
      firstName: props.firstName,
    });

    const accepted = await this.acceptInvitation.execute({
      token: props.invitationToken,
      userId: user.getId(),
      userEmail: user.email,
    });
    if (accepted.joined) {
      const joined: WorkspaceMembersJoinedEvent = { workspaceId: accepted.workspaceId, members: [{ userId: user.getId(), role: accepted.role }], actorId: null };
      this.eventPublisher.emit(WORKSPACE_MEMBERS_JOINED_EVENT, joined);
    }

    const { accessToken, refreshToken } = await this.startSession.execute({ user, rememberMe: false });

    await this.createAuditLog.execute({
      action: AuditAction.USER_SIGNED_UP,
      category: AuditCategory.USER,
      level: AuditLevel.INFO,
      source: 'ui',
      entityType: 'user',
      entityId: user.getId(),
      userId: user.getId(),
      workspaceId: invitation.workspaceId,
      metadata: { email: props.email, invitedToWorkspace: invitation.workspaceId },
    });

    return {
      accessToken,
      refreshToken,
      user: {
        id: user.getId(),
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        isEmailVerified: true,
      },
    };
  }
}
