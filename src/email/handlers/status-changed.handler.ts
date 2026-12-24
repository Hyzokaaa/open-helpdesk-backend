import { TypeOrmTicketTeamParticipantRepository } from '../../ticket/infrastructure/typeorm/repositories/typeorm-ticket-team-participant.repository';
import { ResolveAssigneePeople } from '../../ticket/domain/services/ticket-assignee-people-resolve';
import { TypeOrmTeamMemberRepository } from '../../team/infrastructure/typeorm/repositories/typeorm-team-member.repository';
import { hasAssignees } from '../../ticket/domain/ticket-assignees';
import { TicketTeamNotice } from '../../ticket/domain/enums/ticket-team-notice.enum';
import { TicketNoticeSilence } from '../../notification/domain/services/notification-ticket-silence';
import { AddTeamActor } from '../../notification/domain/services/notification-team-actor-add';
import { workspaceIsLive } from '../domain/workspace-live';
import { TicketCustomerNotice } from '../../ticket/domain/enums/ticket-customer-notice.enum';
import { SendTicketEmail } from '../domain/services/ticket-email-send';
import { ImapSentCopyStore } from '../../mailbox/infrastructure/imap/imap-sent-copy-store';
import { SaveSentCopy } from '../../mailbox/domain/services/mailbox-save-sent-copy';
import { CreateAuditLogEntry } from '../../audit-log/domain/services/audit-log-create';
import { EmailOptOuts, recordOptedOut } from '../domain/services/email-opt-outs';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { EmailService } from '../domain/email.service';
import { EMAIL_SERVICE } from '../email.constants';
import { StatusChangedTemplate } from '../templates/status-changed.template';
import { CustomerEmailTextService } from '../../email-template/infrastructure/nest/services/customer-email-text.service';
import type { CustomerEmailText } from '../../email-template/domain/services/customer-email-text-render';
import { customerTemplateValues } from '../domain/customer-template-values';
import { isCustomerSideOf } from '../domain/services/email-opt-outs';
import { isRequesterOnly } from '../../ticket/domain/ticket-requester-side';
import { ticketReferenceOf } from '../../ticket/domain/ticket-reference';
import { StatusChangedEvent } from '../domain/events';
import { TypeOrmUserRepository } from '../../user/infrastructure/typeorm/repositories/typeorm-user.repository';
import { TypeOrmNotificationRepository } from '../../notification/infrastructure/typeorm/repositories/typeorm-notification.repository';
import { TypeOrmNotificationPreferenceRepository } from '../../notification/infrastructure/typeorm/repositories/typeorm-notification-preference.repository';
import { UlidGenerator } from '../../shared/infrastructure/ulid-generator';
import { TypeOrmMailboxRepository } from '../../mailbox/infrastructure/typeorm/repositories/typeorm-mailbox.repository';
import { TypeOrmWorkspaceEmailSenderRepository } from '../../workspace/infrastructure/typeorm/repositories/typeorm-workspace-email-sender.repository';
import { TypeOrmTicketRepository } from '../../ticket/infrastructure/typeorm/repositories/typeorm-ticket.repository';
import { TypeOrmTicketParticipantRepository } from '../../ticket/infrastructure/typeorm/repositories/typeorm-ticket-participant.repository';
import { TypeOrmAuditLogRepository } from '../../audit-log/infrastructure/typeorm/repositories/typeorm-audit-log.repository';
import { ResolveTicketStakeholders } from '../../notification/domain/services/notification-resolve-ticket-stakeholders';
import { DispatchNotifications } from '../../notification/domain/services/notification-dispatch';
import { NestEventPublisher } from '../../shared/infrastructure/nest-event-publisher';
import { NotificationType } from '../../notification/domain/enums/notification-type.enum';
import { IsWorkspaceTeamMember } from '../../workspace/domain/services/workspace-is-team-member';
import { WorkspaceFrontendResolver } from '../../shared/infrastructure/workspace-frontend-resolver';
import { TypeOrmWorkspaceMemberRepository } from '../../workspace/infrastructure/typeorm/repositories/typeorm-workspace-member.repository';
import { ResolveWorkspaceAdmins } from '../../notification/domain/services/notification-resolve-workspace-admins';
import { isWorkStatus } from '../../ticket/domain/ticket-status-behaviour';
import { ticketThreadHeaders } from '../domain/ticket-email-thread';
import { eachEmailRecipient } from '../domain/each-email-recipient';
import { RecordEmailSend } from '../../audit-log/domain/services/audit-log-record-email-send';
import { ResolveTicketReplyMailbox } from '../domain/services/ticket-reply-mailbox-resolve';
import { ResolveTicketEmailLink } from '../domain/ticket-email-link';
import { TypeOrmWorkspaceRepository } from '../../workspace/infrastructure/typeorm/repositories/typeorm-workspace.repository';
import { EnsureTicketPortalAccess } from '../../ticket/domain/services/ticket-portal-access-ensure';
import { TypeOrmTicketPortalAccessRepository } from '../../ticket/infrastructure/typeorm/repositories/typeorm-ticket-portal-access.repository';
import { TypeOrmWorkspaceTicketStatusRepository } from '../../ticket-status/infrastructure/typeorm/repositories/typeorm-workspace-ticket-status.repository';
import { TicketStatusNames } from '../../ticket-status/domain/ticket-status-names';
import { t } from '../templates/i18n';
import { LocalizedName, nameIn } from '../../shared/domain/localized-name';
import { User } from '../../user/domain/entities/user';
import { autoGeneratedHeaders } from '../domain/auto-submitted';

/** The names of the statuses, each reader's in their language; null (a status gone) words the behaviour. */
interface StatusNames {
  oldStatusName: LocalizedName | null;
  newStatusName: LocalizedName | null;
}

function statusText(behaviour: string, name: LocalizedName | null, lang: string): string {
  return name ? nameIn(name, lang) : t(`status.${behaviour}`, lang);
}

@Injectable()
export class StatusChangedHandler {
  private readonly logger = new Logger(StatusChangedHandler.name);

  constructor(
    @Inject(EMAIL_SERVICE) private readonly emailService: EmailService,
    private readonly userRepository: TypeOrmUserRepository,
    private readonly notificationRepository: TypeOrmNotificationRepository,
    private readonly preferenceRepository: TypeOrmNotificationPreferenceRepository,
    private readonly idGenerator: UlidGenerator,
    private readonly mailboxRepository: TypeOrmMailboxRepository,
    private readonly ticketRepository: TypeOrmTicketRepository,
    private readonly participantRepository: TypeOrmTicketParticipantRepository,
    private readonly emailSenderRepository: TypeOrmWorkspaceEmailSenderRepository,
    private readonly auditLogRepository: TypeOrmAuditLogRepository,
    private readonly frontendResolver: WorkspaceFrontendResolver,
    private readonly memberRepository: TypeOrmWorkspaceMemberRepository,
    private readonly portalAccessRepository: TypeOrmTicketPortalAccessRepository,
    private readonly workspaceRepository: TypeOrmWorkspaceRepository,
    private readonly events: NestEventPublisher,
    private readonly ticketStatusRepository: TypeOrmWorkspaceTicketStatusRepository,
    /** Absent in tests that build the handler by hand: no copy is saved in Sent. */
    private readonly sentCopyStore?: ImapSentCopyStore,
    /** Absent in tests that build the handler by hand: the app's own wording. */
    private readonly customerEmailText?: CustomerEmailTextService,
    /** Members of the teams a ticket is assigned to; absent in tests that build the handler by hand. */
    private readonly teamMemberRepository?: TypeOrmTeamMemberRepository,
    /** Teams following or collaborating; absent in tests that build the handler by hand. */
    private readonly ticketTeamParticipantRepository?: TypeOrmTicketTeamParticipantRepository,
  ) {}

  /** The workspace's wording and footer for a customer's email, or the app's text. */
  private customerText(props: Parameters<CustomerEmailTextService['forEmail']>[0]): Promise<CustomerEmailText> {
    return this.customerEmailText ? this.customerEmailText.forEmail(props) : Promise.resolve({ custom: null, footerExtra: [] });
  }

  @OnEvent('ticket.statusChanged')
  async handle(event: StatusChangedEvent): Promise<void> {
    // A suspended workspace sends nothing: no email and no notice, to the team or the customer
    if (!(await workspaceIsLive(this.workspaceRepository, event.workspaceId))) return;
    // A quiet change comes with an assignment, which already notified the people involved
    if (event.quiet) return;
    const names = new TicketStatusNames(this.ticketStatusRepository);
    const statuses: StatusNames = { oldStatusName: await names.nameOf(event.oldStatusId), newStatusName: await names.nameOf(event.newStatusId) };
    await this.notifyUnassigned(event, statuses);
    await this.notifyStakeholders(event, statuses);
  }

  private async notifyUnassigned(event: StatusChangedEvent, statuses: StatusNames): Promise<void> {
    const ticket = await this.ticketRepository.findById(event.ticketId);
    if (!ticket || ticket.workspaceId !== event.workspaceId) return;
    // Work means somebody is expected on it: an unassigned ticket in work has left the queue
    // without an owner, so admins and supervisors should assign it
    if (hasAssignees(ticket) || !isWorkStatus(ticket.status)) return;

    const resolveAdmins = new ResolveWorkspaceAdmins(this.memberRepository, this.userRepository);
    const admins = await resolveAdmins.execute({ workspaceId: event.workspaceId });
    // The author is included on purpose, so whoever moved it is reminded it still needs an owner: an
    // agent, or a system admin from outside. A customer whose reply moved it never hears of it.
    const remindAuthor = !admins.some((u) => u.getId() === event.changedById)
      && (await new IsWorkspaceTeamMember(this.memberRepository, this.userRepository).execute({ workspaceId: event.workspaceId, userId: event.changedById }));
    const users = remindAuthor ? [...admins, ...(await this.userRepository.findByIds([event.changedById]))] : admins;
    if (users.length === 0) return;

    // In-app only: it is a call to action inside the app.
    const dispatch = new DispatchNotifications(this.idGenerator, this.notificationRepository, this.preferenceRepository, this.events, new EmailOptOuts(this.memberRepository, this.userRepository, this.ticketRepository), new TicketNoticeSilence(this.ticketRepository, this.memberRepository));
    await dispatch.execute({
      users,
      type: NotificationType.TICKET_UNASSIGNED,
      teamNotice: TicketTeamNotice.ASSIGNMENT,
      title: (user: User) => `${event.ticketName}: ${statusText(event.newStatus, statuses.newStatusName, user.language)}`,
      ticketId: event.ticketId,
      workspaceSlug: event.workspaceSlug,
      workspaceId: event.workspaceId,
      inAppPrefKey: 'inAppTicketUnassigned',
      matrix: { prefKey: 'matrixTicketUnassigned', notice: { kind: 'needs-assignee', newStatus: event.newStatus, newStatusName: statuses.newStatusName } },
    });
  }

  private async notifyStakeholders(event: StatusChangedEvent, statuses: StatusNames): Promise<void> {
    const resolveStakeholders = new ResolveTicketStakeholders(this.ticketRepository, this.participantRepository, this.userRepository, new ResolveAssigneePeople(this.teamMemberRepository, this.memberRepository), this.ticketTeamParticipantRepository);
    const stakeholders = await resolveStakeholders.execute({
      ticketId: event.ticketId,
      excludeUserId: event.changedById,
    });
    // Whoever changed it, when on the team, as their "my own actions" switches allow; its requester
    // never hears of what they did (their answer taking it out of waiting), as a customer does not
    const changed = await this.ticketRepository.findById(event.ticketId);
    const users = isRequesterOnly(changed, event.changedById)
      ? stakeholders
      : await new AddTeamActor(this.memberRepository, this.userRepository).execute({ users: stakeholders, actorId: event.changedById, workspaceId: event.workspaceId });
    if (users.length === 0) return;

    const dispatch = new DispatchNotifications(this.idGenerator, this.notificationRepository, this.preferenceRepository, this.events, new EmailOptOuts(this.memberRepository, this.userRepository, this.ticketRepository), new TicketNoticeSilence(this.ticketRepository, this.memberRepository));
    const { emailRecipients, optedOut, muted, mutedNotice } = await dispatch.execute({
      users,
      type: NotificationType.STATUS_CHANGED,
      customerNotice: TicketCustomerNotice.STATUS_CHANGED,
      teamNotice: TicketTeamNotice.STATUS_CHANGED,
      title: (user: User) => `${event.ticketName}: ${statusText(event.oldStatus, statuses.oldStatusName, user.language)} → ${statusText(event.newStatus, statuses.newStatusName, user.language)}`,
      ticketId: event.ticketId,
      workspaceSlug: event.workspaceSlug,
      workspaceId: event.workspaceId,
      inAppPrefKey: 'inAppStatusChanged',
      emailPrefKey: 'emailStatusChanged',
      actorId: event.changedById,
      matrix: { prefKey: 'matrixStatusChanged', notice: { kind: 'status-changed', oldStatus: event.oldStatus, newStatus: event.newStatus, ...statuses } },
    });
    const recorder = new RecordEmailSend(this.idGenerator, this.auditLogRepository);
    await recordOptedOut(recorder, optedOut, { type: 'ticket-notification', workspaceId: event.workspaceId, ticketId: event.ticketId, ticketName: event.ticketName });
    if (mutedNotice) await recordOptedOut(recorder, muted, { type: 'status-change', workspaceId: event.workspaceId, ticketId: event.ticketId, ticketName: event.ticketName, muted: mutedNotice });

    if (emailRecipients.size === 0) return;

    const template = new StatusChangedTemplate();
    const links = await this.frontendResolver.links(event.workspaceId, event.workspaceSlug);
    const ticket = await this.ticketRepository.findById(event.ticketId);
    const ticketNumber = ticket ? ticketReferenceOf(ticket) : undefined;
    // The ticket's own mailbox, or one the workspace reads, so a reply by email reaches the ticket
    const mailbox = await new ResolveTicketReplyMailbox(this.mailboxRepository, this.emailSenderRepository).execute({
      ticketMailboxId: ticket?.mailboxId,
      workspaceId: event.workspaceId,
    });
    const emailDomain = mailbox ? mailbox.address.split('@')[1] : null;
    // Its thread goes out as the mailbox it came in through, when that mailbox sends on its own
    const ticketEmail = new SendTicketEmail(this.emailService, this.mailboxRepository, this.emailSenderRepository, this.saveSentCopy());
    const sender = await ticketEmail.resolve(event.workspaceId, ticket?.mailboxId, ticket?.receivedAddress);
    const usersByEmail = new Map(users.map((u) => [u.email.toLowerCase(), u]));
    const resolveLink = new ResolveTicketEmailLink(new EnsureTicketPortalAccess(this.idGenerator, this.portalAccessRepository));
    const workspace = await this.workspaceRepository.findById(event.workspaceId);

    for (const [lang, emails] of eachEmailRecipient(emailRecipients)) {
      // The portal for customers, the dashboard for the team
      const recipient = usersByEmail.get(emails[0].toLowerCase());
      const member = recipient ? await this.memberRepository.findByWorkspaceAndUser(event.workspaceId, recipient.getId()) : null;
      const ticketUrl = await resolveLink.execute({
        links,
        ticketId: event.ticketId,
        userId: recipient?.getId() ?? null,
        role: member?.role ?? null,
        isSystemAdmin: recipient?.isSystemAdmin ?? false,
        portalEnabled: workspace?.portalEnabled ?? true,
        autoCreated: recipient?.autoCreated ?? false,
      });
      // A customer's copy carries the workspace's wording and footer; the team's stays as it is
      const customer = !!recipient && isCustomerSideOf(ticket, member, recipient);
      const text = !customer ? { custom: null, footerExtra: [] } : await this.customerText({
        workspaceId: event.workspaceId,
        mailboxId: ticket?.mailboxId ?? null,
        kind: TicketCustomerNotice.STATUS_CHANGED,
        lang,
        workspaceLang: workspace?.defaultLanguage,
        values: customerTemplateValues({
          recipient, ticket, ticketTitle: event.ticketName, ticketReference: ticketNumber, ticketUrl,
          workspaceName: event.workspaceName, mailboxAddress: mailbox?.address, lang,
          statusName: statuses.newStatusName ? nameIn(statuses.newStatusName, lang) : null,
        }),
      });
      const subject = template.subject({ ticketName: event.ticketName, ticketNumber, ticketUrl, oldStatus: event.oldStatus, newStatus: event.newStatus, ...statuses, workspaceName: event.workspaceName, custom: text.custom, lang });
      const result = await ticketEmail.send(sender, {
        ...autoGeneratedHeaders(),
        to: emails,
        subject,
        html: template.html({ ticketName: event.ticketName, ticketNumber, ticketUrl, oldStatus: event.oldStatus, newStatus: event.newStatus, ...statuses, workspaceName: event.workspaceName, canReply: !!mailbox, custom: text.custom, footerExtra: text.footerExtra, lang }),
        ...(emailDomain && ticketThreadHeaders(event.ticketId, emailDomain, `status-${event.ticketId}-${Date.now()}`)),
        ...(mailbox && { replyTo: mailbox.address }),
      }, { toTeam: !customer });
      await new RecordEmailSend(this.idGenerator, this.auditLogRepository).execute({
        result, type: 'status-change', to: emails, subject, workspaceId: event.workspaceId, ticketId: event.ticketId, ticketName: event.ticketName,
      });
    }
  }

  /** Saves what goes out as a mailbox in its Sent folder, when the mailbox asks for it. */
  private saveSentCopy(): SaveSentCopy | undefined {
    return this.sentCopyStore && new SaveSentCopy(this.sentCopyStore, this.mailboxRepository, new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository));
  }
}
