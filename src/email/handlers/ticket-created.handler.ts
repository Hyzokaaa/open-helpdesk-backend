import { TypeOrmTicketTeamParticipantRepository } from '../../ticket/infrastructure/typeorm/repositories/typeorm-ticket-team-participant.repository';
import { ResolveAssigneePeople } from '../../ticket/domain/services/ticket-assignee-people-resolve';
import { TypeOrmTeamMemberRepository } from '../../team/infrastructure/typeorm/repositories/typeorm-team-member.repository';
import { AddTeamActor } from '../../notification/domain/services/notification-team-actor-add';
import { workspaceIsLive } from '../domain/workspace-live';
import { TicketCustomerNotice } from '../../ticket/domain/enums/ticket-customer-notice.enum';
import { SendTicketEmail } from '../domain/services/ticket-email-send';
import { ImapSentCopyStore } from '../../mailbox/infrastructure/imap/imap-sent-copy-store';
import { SaveSentCopy } from '../../mailbox/domain/services/mailbox-save-sent-copy';
import { CreateAuditLogEntry } from '../../audit-log/domain/services/audit-log-create';
import { EmailOptOuts, isCustomerSideOf, mutedNoticeOf, recordOptedOut } from '../domain/services/email-opt-outs';
import { isRequesterOnly } from '../../ticket/domain/ticket-requester-side';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { nameIn } from '../../shared/domain/localized-name';
import { OnEvent } from '@nestjs/event-emitter';
import { EmailService } from '../domain/email.service';
import { EMAIL_SERVICE } from '../email.constants';
import { TicketCreatedTemplate } from '../templates/ticket-created.template';
import { TicketConfirmationTemplate } from '../templates/ticket-confirmation.template';
import { CustomerEmailTextService } from '../../email-template/infrastructure/nest/services/customer-email-text.service';
import type { CustomerEmailText } from '../../email-template/domain/services/customer-email-text-render';
import { customerTemplateValues } from '../domain/customer-template-values';
import { TicketCreatedEvent } from '../domain/events';
import { TypeOrmUserRepository } from '../../user/infrastructure/typeorm/repositories/typeorm-user.repository';
import { TypeOrmNotificationRepository } from '../../notification/infrastructure/typeorm/repositories/typeorm-notification.repository';
import { TypeOrmNotificationPreferenceRepository } from '../../notification/infrastructure/typeorm/repositories/typeorm-notification-preference.repository';
import { UlidGenerator } from '../../shared/infrastructure/ulid-generator';
import { TypeOrmMailboxRepository } from '../../mailbox/infrastructure/typeorm/repositories/typeorm-mailbox.repository';
import { TypeOrmWorkspaceEmailSenderRepository } from '../../workspace/infrastructure/typeorm/repositories/typeorm-workspace-email-sender.repository';
import { TypeOrmWorkspaceMemberRepository } from '../../workspace/infrastructure/typeorm/repositories/typeorm-workspace-member.repository';
import { TypeOrmWorkspaceRepository } from '../../workspace/infrastructure/typeorm/repositories/typeorm-workspace.repository';
import { TypeOrmTicketPortalAccessRepository } from '../../ticket/infrastructure/typeorm/repositories/typeorm-ticket-portal-access.repository';
import { EnsureTicketPortalAccess } from '../../ticket/domain/services/ticket-portal-access-ensure';
import { ResolveTicketEmailLink } from '../domain/ticket-email-link';
import { ResolveWorkspaceAdmins } from '../../notification/domain/services/notification-resolve-workspace-admins';
import { TypeOrmTicketRepository } from '../../ticket/infrastructure/typeorm/repositories/typeorm-ticket.repository';
import { TypeOrmTicketParticipantRepository } from '../../ticket/infrastructure/typeorm/repositories/typeorm-ticket-participant.repository';
import { TypeOrmAuditLogRepository } from '../../audit-log/infrastructure/typeorm/repositories/typeorm-audit-log.repository';
import { ResolveTicketStakeholders } from '../../notification/domain/services/notification-resolve-ticket-stakeholders';
import { TicketNoticeSilence } from '../../notification/domain/services/notification-ticket-silence';
import { TicketTeamNotice } from '../../ticket/domain/enums/ticket-team-notice.enum';
import { ResolveDepartmentAgents } from '../../notification/domain/services/notification-resolve-department-agents';
import { FindDepartmentAgents } from '../../department/domain/services/department-agents-find';
import { TypeOrmDepartmentRepository } from '../../department/infrastructure/typeorm/repositories/typeorm-department.repository';
import { TypeOrmDepartmentMemberRepository } from '../../department/infrastructure/typeorm/repositories/typeorm-department-member.repository';
import { TypeOrmDepartmentTeamRepository } from '../../department/infrastructure/typeorm/repositories/typeorm-department-team.repository';
import { Ticket } from '../../ticket/domain/entities/ticket';
import { User } from '../../user/domain/entities/user';
import { DispatchNotifications, NotifiedChannels } from '../../notification/domain/services/notification-dispatch';
import { NestEventPublisher } from '../../shared/infrastructure/nest-event-publisher';
import { NotificationType } from '../../notification/domain/enums/notification-type.enum';
import { WorkspaceFrontendResolver } from '../../shared/infrastructure/workspace-frontend-resolver';
import { RecordEmailSend } from '../../audit-log/domain/services/audit-log-record-email-send';
import { autoGeneratedHeaders } from '../domain/auto-submitted';

import { TypeOrmTicketCategoryRepository } from '../../project/infrastructure/typeorm/repositories/typeorm-ticket-category.repository';
import { ticketReferenceOf } from '../../ticket/domain/ticket-reference';
import { eachEmailRecipient } from '../domain/each-email-recipient';
import { ticketThreadHeaders } from '../domain/ticket-email-thread';
import { ResolveTicketReplyMailbox } from '../domain/services/ticket-reply-mailbox-resolve';

@Injectable()
export class TicketCreatedHandler {
  private readonly logger = new Logger(TicketCreatedHandler.name);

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
    private readonly memberRepository: TypeOrmWorkspaceMemberRepository,
    private readonly frontendResolver: WorkspaceFrontendResolver,
    private readonly categoryRepository: TypeOrmTicketCategoryRepository,
    private readonly workspaceRepository: TypeOrmWorkspaceRepository,
    private readonly portalAccessRepository: TypeOrmTicketPortalAccessRepository,
    private readonly events: NestEventPublisher,
    /** Absent in tests that build the handler by hand: no copy is saved in Sent. */
    private readonly sentCopyStore?: ImapSentCopyStore,
    /** Absent in tests that build the handler by hand: the app's own wording. */
    private readonly customerEmailText?: CustomerEmailTextService,
    /** Members of the teams a ticket is assigned to; absent in tests that build the handler by hand. */
    private readonly teamMemberRepository?: TypeOrmTeamMemberRepository,
    /** Teams following or collaborating; absent in tests that build the handler by hand. */
    private readonly ticketTeamParticipantRepository?: TypeOrmTicketTeamParticipantRepository,
    /** The ticket's department and its agents; absent in tests that build the handler by hand: a department tells nobody. */
    private readonly departmentRepository?: TypeOrmDepartmentRepository,
    private readonly departmentMemberRepository?: TypeOrmDepartmentMemberRepository,
    private readonly departmentTeamRepository?: TypeOrmDepartmentTeamRepository,
  ) {}

  /** The workspace's wording and footer for a customer's email, or the app's text. */
  private customerText(props: Parameters<CustomerEmailTextService['forEmail']>[0]): Promise<CustomerEmailText> {
    return this.customerEmailText ? this.customerEmailText.forEmail(props) : Promise.resolve({ custom: null, footerExtra: [] });
  }

  @OnEvent('ticket.created')
  async handle(event: TicketCreatedEvent): Promise<void> {
    // A suspended workspace sends nothing: no email and no notice, to the team or the customer
    if (!(await workspaceIsLive(this.workspaceRepository, event.workspaceId))) return;
    // What the ticket keeps from its team (an email rule's silence) is left out where each one is told
    await this.notifyStakeholders(event);
    await this.sendReporterConfirmation(event);
  }

  private async notifyStakeholders(event: TicketCreatedEvent): Promise<void> {
    const resolveStakeholders = new ResolveTicketStakeholders(this.ticketRepository, this.participantRepository, this.userRepository, new ResolveAssigneePeople(this.teamMemberRepository, this.memberRepository), this.ticketTeamParticipantRepository);
    const ticketStakeholders = await resolveStakeholders.execute({
      ticketId: event.ticketId,
      excludeUserId: event.reporterId,
    });

    const resolveAdmins = new ResolveWorkspaceAdmins(this.memberRepository, this.userRepository);
    const admins = await resolveAdmins.execute({
      workspaceId: event.workspaceId,
      excludeUserId: event.reporterId,
    });

    const stakeholderIds = new Set(ticketStakeholders.map((u) => u.getId()));
    const extraAdmins = admins.filter((u) => !stakeholderIds.has(u.getId()));

    // Whoever opened it, when on the team, as their "my own actions" switches allow; an agent who
    // asks for something hears of it as its requester instead (the confirmation), not as the team
    const opened = await this.ticketRepository.findById(event.ticketId);
    // Left in its department's queue: the department's agents too, whoever is not told already (not for each old email, imported or from before the mailbox was connected)
    const known = [...ticketStakeholders, ...extraAdmins];
    const knownIds = new Set(known.map((u) => u.getId()));
    const departmentOnly = opened && !event.oldMail ? (await this.departmentAgents(opened)).filter((u) => !knownIds.has(u.getId())) : [];
    const users = isRequesterOnly(opened, event.reporterId)
      ? [...known, ...departmentOnly]
      : await new AddTeamActor(this.memberRepository, this.userRepository).execute({ users: [...known, ...departmentOnly], actorId: event.reporterId, workspaceId: event.workspaceId });
    if (users.length === 0) return;

    const dispatch = new DispatchNotifications(
      this.idGenerator, this.notificationRepository, this.preferenceRepository, this.events,
      new EmailOptOuts(this.memberRepository, this.userRepository, this.ticketRepository),
      new TicketNoticeSilence(this.ticketRepository, this.memberRepository),
    );
    const { emailRecipients } = await dispatch.execute({
      users,
      type: NotificationType.TICKET_CREATED,
      teamNotice: TicketTeamNotice.CREATED,
      title: `${event.reporterName}: ${event.ticketName}`,
      ticketId: event.ticketId,
      workspaceSlug: event.workspaceSlug,
      workspaceId: event.workspaceId,
      inAppPrefKey: 'inAppTicketCreated',
      emailPrefKey: 'emailTicketCreated',
      // An agent who registered it for somebody else knows of it too: told as the department only as their switches allow
      actorId: [event.reporterId, ...departmentOnly.map((u) => u.getId()).filter((id) => id === opened?.registeredById)],
      skip: toldByRuleAmong(event, departmentOnly),
      matrix: { prefKey: 'matrixTicketCreated', notice: { kind: 'ticket-created' } },
    });

    if (emailRecipients.size === 0) return;

    const template = new TicketCreatedTemplate();
    const links = await this.frontendResolver.links(event.workspaceId, event.workspaceSlug);
    const ticketUrl = links.team(`tickets/${event.ticketId}`);
    const mailbox = event.mailboxId
      ? await this.mailboxRepository.findById(event.mailboxId)
      : null;
    const emailDomain = mailbox ? mailbox.address.split('@')[1] : null;
    // Notices to the agents go out as the workspace sender, whatever mailbox the ticket came through
    const ticketEmail = new SendTicketEmail(this.emailService, this.mailboxRepository, this.emailSenderRepository);
    // The event carries the category id; recipients need its name
    const category = event.categoryId ? await this.categoryRepository.findById(event.categoryId) : null;
    const createdTicket = await this.ticketRepository.findById(event.ticketId);
    const createdTicketNumber = createdTicket ? ticketReferenceOf(createdTicket) : undefined;

    for (const [lang, emails] of eachEmailRecipient(emailRecipients)) {
      // In the reader's language when the category has a name there
      const categoryName = category ? nameIn(category, lang) : '';
      const subject = template.subject({ ticketName: event.ticketName, ticketUrl, reporterName: event.reporterName, priority: event.priority, category: categoryName, workspaceName: event.workspaceName, lang });
      const result = await ticketEmail.sendToTeam(event.workspaceId, {
        ...autoGeneratedHeaders(),
        to: emails,
        subject,
        html: template.html({ ticketName: event.ticketName, ticketNumber: createdTicketNumber, ticketUrl, reporterName: event.reporterName, priority: event.priority, category: categoryName, workspaceName: event.workspaceName, lang }),
        ...(emailDomain && { messageId: `<ticket-${event.ticketId}@${emailDomain}>` }),
        ...(mailbox && { replyTo: mailbox.address }),
      });
      await new RecordEmailSend(this.idGenerator, this.auditLogRepository).execute({
        result, type: 'ticket-notification', to: emails, subject, workspaceId: event.workspaceId, ticketId: event.ticketId, ticketName: event.ticketName,
      });
    }
  }

  /** The agents of the department it waits in with nobody assigned; nobody otherwise. */
  private async departmentAgents(ticket: Ticket): Promise<User[]> {
    if (!this.departmentRepository || !this.departmentMemberRepository || !this.departmentTeamRepository || !this.teamMemberRepository) return [];
    const agents = new FindDepartmentAgents(this.departmentMemberRepository, this.departmentTeamRepository, this.teamMemberRepository);
    const told = await new ResolveDepartmentAgents(this.departmentRepository, agents, this.memberRepository, this.userRepository).forNewTicket(ticket);
    return told?.agents ?? [];
  }

  private async sendReporterConfirmation(event: TicketCreatedEvent): Promise<void> {
    // Mail that waited out a suspension comes in without telling the customer, days later
    if (event.withoutCustomerEmails) return;
    const creator = await this.userRepository.findById(event.reporterId);
    if (!creator) return;

    // Its requester is told their ticket was received, whatever way it came in (email, portal,
    // opened for them in the dashboard or by themselves there): a customer, or someone of the team
    // who asked for something, as any customer is. Someone of the team who opens it assigned to
    // themselves, or through the API without naming a customer, already knows.
    const created = await this.ticketRepository.findById(event.ticketId);
    const member = await this.memberRepository.findByWorkspaceAndUser(event.workspaceId, creator.getId());
    if (!isCustomerSideOf(created, member, creator)) return;

    // A contact that must not be written to (an admin, a rule) or a ticket that mutes its confirmation
    // (copied from its mailbox when it was created) gets the ticket, not the email
    const blocks = await new EmailOptOuts(this.memberRepository, this.userRepository, this.ticketRepository)
      .check(event.workspaceId, [creator], event.ticketId, TicketCustomerNotice.RECEIVED);
    const blocked = blocks.reasons.get(creator.getId());
    if (blocked) {
      await recordOptedOut(new RecordEmailSend(this.idGenerator, this.auditLogRepository), [creator], {
        type: 'confirmation', workspaceId: event.workspaceId, ticketId: event.ticketId, ticketName: event.ticketName,
        ...(blocked === 'customer-notice-muted' && { muted: mutedNoticeOf(blocks.customerNotices, TicketCustomerNotice.RECEIVED) }),
      });
      return;
    }

    const lang = creator.language || 'en';
    const links = await this.frontendResolver.links(event.workspaceId, event.workspaceSlug);
    // Their portal link while the portal is open; once it is closed, the dashboard or no link at all
    const workspace = await this.workspaceRepository.findById(event.workspaceId);
    const ticketUrl = await new ResolveTicketEmailLink(new EnsureTicketPortalAccess(this.idGenerator, this.portalAccessRepository)).execute({
      links,
      ticketId: event.ticketId,
      userId: creator.getId(),
      role: member?.role ?? null,
      isSystemAdmin: creator.isSystemAdmin,
      portalEnabled: workspace?.portalEnabled ?? true,
      autoCreated: creator.autoCreated,
    });
    const template = new TicketConfirmationTemplate();
    // The mailbox it came through, or one the workspace reads, so the customer can answer by email
    const mailbox = await new ResolveTicketReplyMailbox(this.mailboxRepository, this.emailSenderRepository).execute({
      ticketMailboxId: event.mailboxId,
      workspaceId: event.workspaceId,
    });
    // Its thread goes out as the mailbox it came in through, when that mailbox sends on its own
    const ticketEmail = new SendTicketEmail(this.emailService, this.mailboxRepository, this.emailSenderRepository, this.saveSentCopy());
    const sender = await ticketEmail.resolve(event.workspaceId, event.mailboxId, event.receivedAddress);
    const ticket = await this.ticketRepository.findById(event.ticketId);
    const ticketNumber = ticket ? ticketReferenceOf(ticket) : undefined;
    const emailDomain = mailbox ? mailbox.address.split('@')[1] : null;

    const text = await this.customerText({
      workspaceId: event.workspaceId,
      mailboxId: ticket?.mailboxId ?? event.mailboxId ?? null,
      kind: TicketCustomerNotice.RECEIVED,
      lang,
      workspaceLang: workspace?.defaultLanguage,
      values: customerTemplateValues({
        recipient: creator, ticket, ticketTitle: event.ticketName, ticketReference: ticketNumber, ticketUrl,
        workspaceName: event.workspaceName, mailboxAddress: mailbox?.address, lang,
      }),
    });
    const subject = template.subject({ ticketName: event.ticketName, ticketNumber, ticketUrl, custom: text.custom, lang });
    const result = await ticketEmail.send(sender, {
      ...autoGeneratedHeaders(),
      to: [creator.email],
      subject,
      html: template.html({ ticketName: event.ticketName, ticketNumber, ticketUrl, canReply: !!mailbox, workspaceName: event.workspaceName, custom: text.custom, footerExtra: text.footerExtra, lang }),
      // In the ticket's thread, so the customer's reply to this email lands on the ticket
      ...(emailDomain && ticketThreadHeaders(event.ticketId, emailDomain, `confirmation-${event.ticketId}`)),
      ...(mailbox && { replyTo: mailbox.address }),
    });
    await new RecordEmailSend(this.idGenerator, this.auditLogRepository).execute({
      result, type: 'confirmation', to: [creator.email], subject, workspaceId: event.workspaceId, ticketId: event.ticketId, ticketName: event.ticketName, ticketReference: ticketNumber,
    });
  }

  /** Saves what goes out as a mailbox in its Sent folder, when the mailbox asks for it. */
  private saveSentCopy(): SaveSentCopy | undefined {
    return this.sentCopyStore && new SaveSentCopy(this.sentCopyStore, this.mailboxRepository, new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository));
  }
}

/** Who of the department's agents an email rule's "notify" already told of the ticket, on each channel: once is enough. */
function toldByRuleAmong(event: TicketCreatedEvent, departmentOnly: User[]): NotifiedChannels | undefined {
  const told = event.toldByRule;
  if (!told) return undefined;
  const ids = new Set(departmentOnly.map((u) => u.getId()));
  const among = (list: string[]) => new Set(list.filter((id) => ids.has(id)));
  return { inApp: among(told.inApp), email: among(told.email), matrix: among(told.matrix) };
}
