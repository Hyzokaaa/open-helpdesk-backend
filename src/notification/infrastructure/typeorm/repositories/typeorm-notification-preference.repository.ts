import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { NotificationPreference } from '../../../domain/entities/notification-preference';
import { NotificationPreferenceRepository } from '../../../domain/repositories/notification-preference.repository';
import { NotificationPreferenceModel } from '../models/notification-preference.model';

@Injectable()
export class TypeOrmNotificationPreferenceRepository
  implements NotificationPreferenceRepository
{
  constructor(
    @InjectRepository(NotificationPreferenceModel)
    private readonly repository: Repository<NotificationPreferenceModel>,
  ) {}

  async findByUserId(userId: string): Promise<NotificationPreference | null> {
    const model = await this.repository.findOneBy({ userId });
    return model ? this.toDomain(model) : null;
  }

  async findByUserIds(
    userIds: string[],
  ): Promise<Map<string, NotificationPreference>> {
    if (userIds.length === 0) return new Map();
    const models = await this.repository.findBy({ userId: In(userIds) });
    const map = new Map<string, NotificationPreference>();
    for (const m of models) {
      map.set(m.userId, this.toDomain(m));
    }
    return map;
  }

  async upsert(preference: NotificationPreference): Promise<void> {
    const model = this.toModel(preference);
    await this.repository.save(model);
  }

  private toDomain(model: NotificationPreferenceModel): NotificationPreference {
    return new NotificationPreference({
      id: model.id,
      userId: model.userId,
      emailEnabled: model.emailEnabled,
      inAppEnabled: model.inAppEnabled,
      emailTicketCreated: model.emailTicketCreated,
      emailTicketAssigned: model.emailTicketAssigned,
      emailStatusChanged: model.emailStatusChanged,
      emailCommentCreated: model.emailCommentCreated,
      emailCsatSurvey: model.emailCsatSurvey,
      emailTransferRequest: model.emailTransferRequest,
      inAppTicketCreated: model.inAppTicketCreated,
      inAppTicketAssigned: model.inAppTicketAssigned,
      inAppStatusChanged: model.inAppStatusChanged,
      inAppTicketUnassigned: model.inAppTicketUnassigned,
      inAppCommentCreated: model.inAppCommentCreated,
      inAppTransferRequest: model.inAppTransferRequest,
      inAppInvitationExpired: model.inAppInvitationExpired,
      inAppUnattendedReply: model.inAppUnattendedReply,
      emailUnattendedReply: model.emailUnattendedReply,
      inAppMentioned: model.inAppMentioned,
      emailMentioned: model.emailMentioned,
      matrixEnabled: model.matrixEnabled,
      matrixTicketCreated: model.matrixTicketCreated,
      matrixTicketAssigned: model.matrixTicketAssigned,
      matrixStatusChanged: model.matrixStatusChanged,
      matrixTicketUnassigned: model.matrixTicketUnassigned,
      matrixCommentCreated: model.matrixCommentCreated,
      matrixTransferRequest: model.matrixTransferRequest,
      inAppOwnActions: model.inAppOwnActions,
      emailOwnActions: model.emailOwnActions,
      matrixOwnActions: model.matrixOwnActions,
      matrixUnattendedReply: model.matrixUnattendedReply,
      matrixMentioned: model.matrixMentioned,
      bellUnreadOnly: model.bellUnreadOnly,
    });
  }

  private toModel(
    pref: NotificationPreference,
  ): NotificationPreferenceModel {
    const model = new NotificationPreferenceModel();
    model.id = pref.getId();
    model.userId = pref.userId;
    model.emailEnabled = pref.emailEnabled;
    model.inAppEnabled = pref.inAppEnabled;
    model.emailTicketCreated = pref.emailTicketCreated;
    model.emailTicketAssigned = pref.emailTicketAssigned;
    model.emailStatusChanged = pref.emailStatusChanged;
    model.emailCommentCreated = pref.emailCommentCreated;
    model.emailCsatSurvey = pref.emailCsatSurvey;
    model.emailTransferRequest = pref.emailTransferRequest;
    model.inAppTicketCreated = pref.inAppTicketCreated;
    model.inAppTicketAssigned = pref.inAppTicketAssigned;
    model.inAppStatusChanged = pref.inAppStatusChanged;
    model.inAppTicketUnassigned = pref.inAppTicketUnassigned;
    model.inAppCommentCreated = pref.inAppCommentCreated;
    model.inAppTransferRequest = pref.inAppTransferRequest;
    model.inAppInvitationExpired = pref.inAppInvitationExpired;
    model.inAppUnattendedReply = pref.inAppUnattendedReply;
    model.emailUnattendedReply = pref.emailUnattendedReply;
    model.inAppMentioned = pref.inAppMentioned;
    model.emailMentioned = pref.emailMentioned;
    model.matrixEnabled = pref.matrixEnabled;
    model.matrixTicketCreated = pref.matrixTicketCreated;
    model.matrixTicketAssigned = pref.matrixTicketAssigned;
    model.matrixStatusChanged = pref.matrixStatusChanged;
    model.matrixTicketUnassigned = pref.matrixTicketUnassigned;
    model.matrixCommentCreated = pref.matrixCommentCreated;
    model.matrixTransferRequest = pref.matrixTransferRequest;
    model.inAppOwnActions = pref.inAppOwnActions;
    model.emailOwnActions = pref.emailOwnActions;
    model.matrixOwnActions = pref.matrixOwnActions;
    model.matrixUnattendedReply = pref.matrixUnattendedReply;
    model.matrixMentioned = pref.matrixMentioned;
    model.bellUnreadOnly = pref.bellUnreadOnly;
    return model;
  }
}
