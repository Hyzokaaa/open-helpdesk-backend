import { IdGenerator } from '../../../shared/domain/id-generator';
import { NotificationPreference } from '../entities/notification-preference';
import { NotificationPreferenceRepository } from '../repositories/notification-preference.repository';

export interface UpdatePreferenceProps {
  userId: string;
  emailEnabled?: boolean;
  inAppEnabled?: boolean;
  emailTicketCreated?: boolean;
  emailTicketAssigned?: boolean;
  emailStatusChanged?: boolean;
  emailCommentCreated?: boolean;
  emailCsatSurvey?: boolean;
  emailTransferRequest?: boolean;
  inAppTicketCreated?: boolean;
  inAppTicketAssigned?: boolean;
  inAppStatusChanged?: boolean;
  inAppTicketUnassigned?: boolean;
  inAppCommentCreated?: boolean;
  inAppTransferRequest?: boolean;
  inAppInvitationExpired?: boolean;
  inAppUnattendedReply?: boolean;
  emailUnattendedReply?: boolean;
  inAppMentioned?: boolean;
  emailMentioned?: boolean;
  matrixEnabled?: boolean;
  matrixTicketCreated?: boolean;
  matrixTicketAssigned?: boolean;
  matrixStatusChanged?: boolean;
  matrixTicketUnassigned?: boolean;
  matrixCommentCreated?: boolean;
  matrixTransferRequest?: boolean;
  inAppOwnActions?: boolean;
  emailOwnActions?: boolean;
  matrixOwnActions?: boolean;
  matrixUnattendedReply?: boolean;
  matrixMentioned?: boolean;
  bellUnreadOnly?: boolean;
}

export class UpdateNotificationPreference {
  constructor(
    private readonly idGenerator: IdGenerator,
    private readonly repository: NotificationPreferenceRepository,
  ) {}

  async execute(props: UpdatePreferenceProps): Promise<NotificationPreference> {
    let pref = await this.repository.findByUserId(props.userId);

    if (!pref) {
      pref = new NotificationPreference({
        id: this.idGenerator.create(),
        userId: props.userId,
        emailEnabled: true,
        inAppEnabled: true,
        emailTicketCreated: true,
        emailTicketAssigned: true,
        emailStatusChanged: true,
        emailCommentCreated: true,
        emailCsatSurvey: true,
        emailTransferRequest: true,
        inAppTicketCreated: true,
        inAppTicketAssigned: true,
        inAppStatusChanged: true,
        inAppTicketUnassigned: true,
        inAppCommentCreated: true,
        inAppTransferRequest: true,
        inAppInvitationExpired: true,
        inAppUnattendedReply: true,
        emailUnattendedReply: true,
        inAppMentioned: true,
        emailMentioned: true,
        matrixEnabled: false,
        matrixTicketCreated: true,
        matrixTicketAssigned: true,
        matrixStatusChanged: true,
        matrixTicketUnassigned: true,
        matrixCommentCreated: true,
        matrixTransferRequest: true,
        inAppOwnActions: true,
        emailOwnActions: true,
        matrixOwnActions: true,
        matrixUnattendedReply: true,
        matrixMentioned: true,
        bellUnreadOnly: false,
      });
    }

    if (props.emailEnabled !== undefined) pref.emailEnabled = props.emailEnabled;
    if (props.inAppEnabled !== undefined) pref.inAppEnabled = props.inAppEnabled;
    if (props.emailTicketCreated !== undefined) pref.emailTicketCreated = props.emailTicketCreated;
    if (props.emailTicketAssigned !== undefined) pref.emailTicketAssigned = props.emailTicketAssigned;
    if (props.emailStatusChanged !== undefined) pref.emailStatusChanged = props.emailStatusChanged;
    if (props.emailCommentCreated !== undefined) pref.emailCommentCreated = props.emailCommentCreated;
    if (props.emailCsatSurvey !== undefined) pref.emailCsatSurvey = props.emailCsatSurvey;
    if (props.emailTransferRequest !== undefined) pref.emailTransferRequest = props.emailTransferRequest;
    if (props.inAppTicketCreated !== undefined) pref.inAppTicketCreated = props.inAppTicketCreated;
    if (props.inAppTicketAssigned !== undefined) pref.inAppTicketAssigned = props.inAppTicketAssigned;
    if (props.inAppStatusChanged !== undefined) pref.inAppStatusChanged = props.inAppStatusChanged;
    if (props.inAppTicketUnassigned !== undefined) pref.inAppTicketUnassigned = props.inAppTicketUnassigned;
    if (props.inAppCommentCreated !== undefined) pref.inAppCommentCreated = props.inAppCommentCreated;
    if (props.inAppTransferRequest !== undefined) pref.inAppTransferRequest = props.inAppTransferRequest;
    if (props.inAppInvitationExpired !== undefined) pref.inAppInvitationExpired = props.inAppInvitationExpired;
    if (props.inAppUnattendedReply !== undefined) pref.inAppUnattendedReply = props.inAppUnattendedReply;
    if (props.emailUnattendedReply !== undefined) pref.emailUnattendedReply = props.emailUnattendedReply;
    if (props.inAppMentioned !== undefined) pref.inAppMentioned = props.inAppMentioned;
    if (props.emailMentioned !== undefined) pref.emailMentioned = props.emailMentioned;
    if (props.matrixEnabled !== undefined) pref.matrixEnabled = props.matrixEnabled;
    if (props.matrixTicketCreated !== undefined) pref.matrixTicketCreated = props.matrixTicketCreated;
    if (props.matrixTicketAssigned !== undefined) pref.matrixTicketAssigned = props.matrixTicketAssigned;
    if (props.matrixStatusChanged !== undefined) pref.matrixStatusChanged = props.matrixStatusChanged;
    if (props.matrixTicketUnassigned !== undefined) pref.matrixTicketUnassigned = props.matrixTicketUnassigned;
    if (props.matrixCommentCreated !== undefined) pref.matrixCommentCreated = props.matrixCommentCreated;
    if (props.matrixTransferRequest !== undefined) pref.matrixTransferRequest = props.matrixTransferRequest;
    if (props.inAppOwnActions !== undefined) pref.inAppOwnActions = props.inAppOwnActions;
    if (props.emailOwnActions !== undefined) pref.emailOwnActions = props.emailOwnActions;
    if (props.matrixOwnActions !== undefined) pref.matrixOwnActions = props.matrixOwnActions;
    if (props.matrixUnattendedReply !== undefined) pref.matrixUnattendedReply = props.matrixUnattendedReply;
    if (props.matrixMentioned !== undefined) pref.matrixMentioned = props.matrixMentioned;
    if (props.bellUnreadOnly !== undefined) pref.bellUnreadOnly = props.bellUnreadOnly;

    await this.repository.upsert(pref);
    return pref;
  }
}
