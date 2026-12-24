import { agentAssignees, isDirectAssignee } from '../../../ticket/domain/ticket-assignees';
import { hasInternalNoteTag } from '../../../email/templates/new-comment.template';
import { isRequesterOnly } from '../../../ticket/domain/ticket-requester-side';
import { User } from '../../../user/domain/entities/user';
import { ForwardedEmail, isForwardSubject, readForwardedEmail } from '../forwarded-email';
import { subjectTicketReferences } from '../subject-ticket-references';
import { IsWorkspaceTeamMember } from '../../../workspace/domain/services/workspace-is-team-member';
import { TicketReplyRecorder } from '../../../ticket/domain/services/ticket-record-reply';
import { randomBytes } from 'crypto';
import { Logger } from '@nestjs/common';
import { EventPublisher } from '../../../shared/domain/event-publisher';
import { textToHtml } from '../../../shared/domain/text-to-html';
import { MailboxRepository } from '../../../mailbox/domain/repositories/mailbox.repository';
import { UserRepository } from '../../../user/domain/repositories/user.repository';
import { WorkspaceMemberRepository } from '../../../workspace/domain/repositories/workspace-member.repository';
import { WorkspaceRepository } from '../../../workspace/domain/repositories/workspace.repository';
import { TicketRepository } from '../../../ticket/domain/repositories/ticket.repository';
import { CreateUser } from '../../../user/domain/services/user-create';
import { AddWorkspaceMember } from '../../../workspace/domain/services/workspace-add-member';
import { CreateTicket } from '../../../ticket/domain/services/ticket-create';
import { CreateComment } from '../../../comment/domain/services/comment-create';
import { CreateAttachment } from '../../../attachment/domain/services/attachment-create';
import { TicketPriority } from '../../../ticket/domain/enums/ticket-priority.enum';
import { TicketSource } from '../../../ticket/domain/enums/ticket-source.enum';
import { TicketStatus } from '../../../ticket/domain/enums/ticket-status.enum';
import { TicketCategoryRepository } from '../../../project/domain/repositories/ticket-category.repository';
import { WorkspaceRole } from '../../../workspace/domain/enums/workspace-role.enum';
import { TicketCreatedEvent, NewCommentEvent, AutomatedCommentEvent } from '../../../email/domain/events';
import { ParsedInboundEmail } from '../../infrastructure/imap/imap-email-parser';
import { EvaluateEmailRules, EmailRuleResult, MatchedEmailRule } from '../../../email-rule/domain/services/email-rule-evaluate';
import { OrganizationRepository } from '../../../organization/domain/repositories/organization.repository';
import { AutoEnrollOrganization } from '../../../organization/domain/services/organization-auto-enroll';
import { RecordAutoCreated } from '../../../audit-log/domain/services/audit-log-record-auto-created';
import { FindRepliedTicket } from './inbound-email-find-ticket';
import { FollowTicket } from '../../../ticket/domain/services/ticket-follow';
import { ticketReferenceOf } from '../../../ticket/domain/ticket-reference';
import { KeepEmailQuote } from '../../../ticket/domain/services/email-quote-keep';
import { ExtractEmailReply } from './email-reply-extract';
import { ResolveTicketCustomerNotices } from '../../../ticket/domain/services/ticket-customer-notices-resolve';
import { mutesSomething, newTicketNoticeOff } from '../../../ticket/domain/team-notices';
import { teamNoticesOnArrival } from '../team-notices-on-arrival';
import { workspaceLanguage } from '../../../workspace/domain/workspace-language';
import { ApplyEmailRuleEffects, RuleEffects, TicketFromRules } from './email-rule-effects-apply';
import { AddressOwner, inboxRivals, receivedAddress, recipientsTaken } from '../../../mailbox/domain/mailbox-address-match';
import { TicketDiscardReason } from '../../../ticket/domain/enums/ticket-discard-reason.enum';
import { WorkspaceEmailSenderRepository } from '../../../workspace/domain/repositories/workspace-email-sender.repository';
import { isClosedStatus } from '../../../ticket/domain/ticket-status-behaviour';
import { DEFAULT_REOPEN_WINDOW_DAYS, TicketCustomerReopener, customerReplyReopens } from '../../../ticket/domain/ticket-reopen-window';
import { ownAddressMatch } from '../own-address';

export interface RouteInboundEmailResult {
  action: 'ticket-created' | 'comment-added' | 'rejected';
  ticketId?: string;
  reason?: string;
  /** Who the message was filed as, when it reached a ticket. */
  authorId?: string;
  /** The email rule that rejected the message, if one did. */
  rule?: { id: string | null; name: string | null };
  /** The email rules that matched and acted on a new ticket, in the order they ran, with what each did. */
  appliedRules?: MatchedEmailRule[];
  /** How many email rules were checked against a new ticket's email, so "none matched" can be told. */
  rulesChecked?: number;
  /** What those rules did beyond the ticket's own fields (followers, people told, emails stopped…). */
  ruleEffects?: RuleEffects;
  /** Why a machine wrote the email (AutomaticEmailReason), when one did: it reached its ticket, and the helpdesk does not answer it. */
  automatic?: string;
  /**
   * An agent forwarded it: the ticket is the forwarded email's, filed by them on its sender's behalf.
   * `reporterEmail` is that sender, as the ticket's activity names whom it was filed for.
   */
  forwardedBy?: { id: string; reporterEmail: string };
  /** The reply was kept as an internal note: it answered the notice of one. */
  internal?: boolean;
}

/**
 * Whether a mailbox takes an email: sent to its own address or to one of its aliases (exact or
 * wildcard), unless a mailbox reading the same inbox (`rivals`) matches it more closely.
 */
export function mailboxTakes(mailbox: AddressOwner, recipients: string[], rivals: AddressOwner[] = []): boolean {
  return recipientsTaken(mailbox, recipients, rivals).length > 0;
}

/** The address it was received on, for replies from it: the closest match it takes (with a wildcard, the address itself). */
export function receivedAddressOf(mailbox: AddressOwner, recipients: string[], rivals: AddressOwner[] = []): string {
  return receivedAddress(mailbox, recipients, rivals);
}

export class RouteInboundEmail {
  private readonly logger = new Logger(RouteInboundEmail.name);

  constructor(
    private readonly mailboxRepository: MailboxRepository,
    private readonly userRepository: UserRepository,
    private readonly memberRepository: WorkspaceMemberRepository,
    private readonly workspaceRepository: WorkspaceRepository,
    private readonly ticketRepository: TicketRepository,
    private readonly createUser: CreateUser,
    private readonly addMember: AddWorkspaceMember,
    private readonly createTicket: CreateTicket,
    private readonly createComment: CreateComment,
    private readonly eventPublisher: EventPublisher,
    private readonly createAttachment?: CreateAttachment,
    private readonly evaluateRules?: EvaluateEmailRules,
    private readonly organizationRepository?: OrganizationRepository,
    private readonly ticketCategoryRepository?: TicketCategoryRepository,
    private readonly recordAutoCreated?: RecordAutoCreated,
    private readonly findRepliedTicket?: FindRepliedTicket,
    private readonly followTicket?: FollowTicket,
    /** Keeps the quote and signature folded; without it they are dropped, as before. */
    private readonly keepQuote?: KeepEmailQuote,
    /** What a reply does to its ticket: the team's first response, or a ticket waiting on the customer back to work. */
    private readonly recordReply?: TicketReplyRecorder,
    /** What rules do beyond the ticket's fields; without it only their fields and assignee are taken. */
    private readonly ruleEffects?: ApplyEmailRuleEffects,
    /** The workspace sender, whose From is one of the helpdesk's own addresses; without it only the mailbox's are known. */
    private readonly senders?: WorkspaceEmailSenderRepository,
    /** Reopens a resolved ticket its customer answers within the window; without it such a reply is only kept. */
    private readonly reopenOnReply?: TicketCustomerReopener,
  ) {}

  async execute(parsed: ParsedInboundEmail): Promise<RouteInboundEmailResult> {
    // 1. Find the mailbox: the one that read the email when it takes that address (its own or an
    // alias), else the workspace mailbox whose address it was sent to
    const recipients = parsed.toAddresses.map((a) => a.toLowerCase());
    let mailbox = null;
    // Mailboxes reading the same inbox as the one that read it: what they match more closely is theirs
    let rivals: AddressOwner[] = [];
    // The mailbox that read it, which may not be the one it is for
    let pollerMailbox = null;
    if (parsed.mailboxId) {
      pollerMailbox = await this.mailboxRepository.findById(parsed.mailboxId);
      if (pollerMailbox?.workspaceId) rivals = inboxRivals(pollerMailbox, await this.mailboxRepository.findAllByWorkspaceId(pollerMailbox.workspaceId));
      if (pollerMailbox?.isActive && pollerMailbox.workspaceId && mailboxTakes(pollerMailbox, recipients, rivals)) mailbox = pollerMailbox;
    }
    if (!mailbox) {
      for (const addr of recipients) {
        const found = await this.mailboxRepository.findByAddress(addr);
        if (found && found.isActive && found.workspaceId) {
          mailbox = found;
          break;
        }
      }
    }

    if (!mailbox || !mailbox.workspaceId) {
      this.logger.warn(`No active mailbox found for addresses: ${parsed.toAddresses.join(', ')}`);
      return { action: 'rejected', reason: 'unknown-mailbox' };
    }
    // Which of its addresses the email was sent to, so replies can come from that one
    const receivedAddress = receivedAddressOf(mailbox, recipients, mailbox.getId() === parsed.mailboxId ? rivals : []);

    const workspaceId = mailbox.workspaceId;

    // A deleted workspace takes no mail, not even replies to its tickets; the poller leaves the
    // message unprocessed so it can still be picked up if the workspace is restored
    const workspace = await this.workspaceRepository.findById(workspaceId);
    if (!workspace) {
      // Suspended meanwhile (it was live when the poll began): left for after it is reactivated
      if ((await this.workspaceRepository.findByIdIncludingSuspended(workspaceId))?.isSuspended()) {
        return { action: 'rejected', reason: 'workspace-suspended' };
      }
      const deleted = await this.workspaceRepository.findDeletedById(workspaceId);
      return { action: 'rejected', reason: deleted ? 'workspace-deleted' : 'workspace-not-found' };
    }

    // What the helpdesk sent coming back to it is never a ticket nor a reply: that is how loops start.
    // Only its own emails (they carry its marker): someone writing from that account is taken as anyone
    if (parsed.sentByHelpdesk && await this.fromOwnAddress(parsed.fromAddress, [mailbox, ...(pollerMailbox && pollerMailbox !== mailbox && pollerMailbox.workspaceId === workspaceId ? [pollerMailbox] : [])], workspaceId)) {
      this.logger.warn(`Email from one of the helpdesk's own addresses rejected: ${parsed.fromAddress} — ${parsed.subject}`);
      return { action: 'rejected', reason: 'own-address' };
    }

    // An agent forwarding an email: the ticket is the email they forward, from whoever wrote it, filed
    // by the agent (registered by them, theirs to work on). Only a new conversation, and only an agent
    // the receiving server vouches for: anyone can write an agent's address in From. A customer
    // forwarding someone else's email opens it as their own, as always
    let forward: { by: User; note: string; assign: boolean } | null = null;
    const forwardInfo = await this.agentForward(parsed, workspaceId, [mailbox, ...(pollerMailbox && pollerMailbox !== mailbox && pollerMailbox.workspaceId === workspaceId ? [pollerMailbox] : [])]);
    if (forwardInfo) {
      const { forwarder, forwarded, assign } = forwardInfo;
      forward = { by: forwarder, note: forwarded.note, assign };
      this.logger.log(`Forwarded by ${parsed.fromAddress}: opened for ${forwarded.fromAddress} — ${forwarded.subject}`);
      // The forwarded email's files: an .eml's own instead of the .eml, never a signature's logos
      const files = (forwarded.source === 'attachment'
        ? [...parsed.attachments.filter((a) => a.mimeType !== 'message/rfc822'), ...(parsed.attachedMessage?.attachments ?? [])]
        : parsed.attachments).filter((a) => !a.inline);
      parsed = {
        ...parsed,
        fromAddress: forwarded.fromAddress,
        fromName: forwarded.fromName,
        subject: forwarded.subject || parsed.subject,
        body: forwarded.body || '(No content)',
        // The HTML part is the forward as a whole (note, header block and all): the text is the email
        html: undefined,
        date: forwarded.date ?? parsed.date,
        attachments: files,
      };
    }

    // 2. Evaluate email rules (before creating user/member)
    let ruleResult: EmailRuleResult = { action: 'proceed', appliedRules: [] };
    if (this.evaluateRules) {
      ruleResult = await this.evaluateRules.execute(
        { fromAddress: parsed.fromAddress, toAddresses: parsed.toAddresses, subject: parsed.subject },
        workspaceId,
        mailbox.getId(),
      );
      if (ruleResult.action === 'reject') {
        this.logger.log(`Email rejected by rule "${ruleResult.rejectedBy?.name}": ${parsed.fromAddress} — ${parsed.subject}`);
        return {
          action: 'rejected',
          reason: 'rule-rejected',
          rule: { id: ruleResult.rejectedBy?.id ?? null, name: ruleResult.rejectedBy?.name ?? null },
        };
      }
    }

    // 3. Find or create user (only if not rejected)
    let user = await this.userRepository.findByEmail(parsed.fromAddress);
    const userCreated = !user;
    if (!user) {
      const { firstName, lastName } = this.extractNameFromEmail(parsed.fromName, parsed.fromAddress);
      user = await this.createUser.execute({
        email: parsed.fromAddress,
        password: randomBytes(32).toString('hex'),
        firstName,
        lastName,
        isEmailVerified: true,
        autoCreated: true,
        // Replies reach them in the workspace's language, when an admin picked one
        language: workspaceLanguage(workspace),
      });
      this.logger.log(`Auto-created user: ${parsed.fromAddress} (${firstName} ${lastName})`);
    }

    // 3. Ensure workspace membership
    const existingMember = await this.memberRepository.findByWorkspaceAndUser(
      workspaceId,
      user.getId(),
    );
    let addedMemberId: string | null = null;
    if (!existingMember) {
      const added = await this.addMember.execute({
        workspaceId: workspaceId,
        userId: user.getId(),
        role: WorkspaceRole.USER,
      });
      addedMemberId = added.getId();
      this.logger.log(`Added ${parsed.fromAddress} as USER to workspace ${workspaceId}`);
    }
    await this.recordAutoCreated?.execute({
      via: 'inbound-email',
      user: { id: user.getId(), email: user.email },
      userCreated,
      member: addedMemberId ? { id: addedMemberId, role: WorkspaceRole.USER } : null,
      workspaceId,
      actorUserId: null,
      source: 'email',
    });

    // 4. Route: reply to existing ticket or create new. A closed ticket is closed until reopened:
    // the customer writing to it reopens it within the workspace's window, or opens a follow-up
    let followUpOfId: string | null = null;
    {
      const findReplied = this.findRepliedTicket ?? new FindRepliedTicket(this.ticketRepository);
      const ticket = await findReplied.execute({
        thread: parsed.thread,
        subject: parsed.subject,
        workspaceId,
        senderId: user.getId(),
      });
      // A machine's answer (an out-of-office reply, a bounce) never reopens anything: it is only kept
      // The team writing by email to a closed ticket does not reopen it either: only its customers do,
      // and its requester also when on the team (they write as anyone who asks)
      const sender = ticket && isClosedStatus(ticket.status) && !parsed.automatic && !isRequesterOnly(ticket, user.getId())
        ? await this.memberRepository.findByWorkspaceAndUser(workspaceId, user.getId())
        : null;
      const fromTeam = !!sender && [WorkspaceRole.ADMIN, WorkspaceRole.SUPERVISOR, WorkspaceRole.AGENT].includes(sender.role);
      if (ticket && isClosedStatus(ticket.status) && !parsed.automatic && !fromTeam) {
        const closedWorkspace = await this.workspaceRepository.findById(workspaceId);
        const windowDays = closedWorkspace?.reopenWindowDays ?? DEFAULT_REOPEN_WINDOW_DAYS;
        if (!customerReplyReopens(ticket, windowDays)) {
          followUpOfId = ticket.getId();
        } else if (this.reopenOnReply && closedWorkspace) {
          const said = new ExtractEmailReply().execute({ text: parsed.body, html: parsed.html }).reply.trim();
          await this.reopenOnReply.execute({
            ticketId: ticket.getId(),
            workspaceId,
            workspaceName: closedWorkspace.name,
            workspaceSlug: closedWorkspace.slug,
            userId: user.getId(),
            // What they wrote is why: the reopen tells the team with it, the reply below keeps it whole
            note: (said || parsed.subject || '(no text)').slice(0, 1000),
            windowDays,
            ...(parsed.withoutCustomerEmails && { withoutCustomerEmails: true }),
          });
        }
      }
      if (ticket && !followUpOfId) {
        // An agent answering by email the notice of an internal note writes a note too: what they
        // say, and the note it quotes, never reach the customer
        const agent = await new IsWorkspaceTeamMember(this.memberRepository, this.userRepository).execute({ workspaceId, userId: user.getId() });
        // The note tag in the subject alone is not enough for its requester: they only write notes on
        // it when they answer one they were sent (because they follow it or were mentioned)
        const internal = agent && (await findReplied.answersInternalNote(parsed.thread, ticket.getId())
          || (hasInternalNoteTag(parsed.subject) && !isRequesterOnly(ticket, user.getId())));
        // A reply: what the sender wrote becomes the comment, the quote is folded under it
        const extracted = new ExtractEmailReply().execute({ text: parsed.body, html: parsed.html });
        const comment = await this.createComment.execute({
          content: textToHtml(extracted.reply),
          ticketId: ticket.getId(),
          authorId: user.getId(),
          ...(internal && { internal: true }),
        });
        await this.keepQuote?.execute({ ticketId: ticket.getId(), commentId: comment.getId(), quoted: extracted.quoted, method: extracted.method });

        // A machine's answer (an out-of-office reply, a bounce) is kept on the ticket for the team, and
        // that is all: it does not follow the ticket, nothing emails it, and it does not count as the
        // customer answering (a ticket waiting on them keeps waiting)
        const automatic = parsed.automatic ?? null;

        // As in the app: whoever joins the conversation by email follows it from then on, unless they have it (by name or through a team)
        if (!automatic && this.followTicket && user.getId() !== ticket.reporterId && !isDirectAssignee(ticket, user.getId())
          && !(await this.ticketRepository.isAssignedTo(ticket.getId(), user.getId()))) {
          await this.followTicket.execute({ ticketId: ticket.getId(), workspaceId, userId: user.getId(), actorId: user.getId(), reason: 'comment', source: 'email' });
        }

        // Files first, so the notification can list them
        await this.uploadAttachments(parsed, ticket.getId(), comment.getId(), user.getId());

        const workspace = await this.workspaceRepository.findById(workspaceId);
        if (workspace) {
          const event: NewCommentEvent = {
            ticketId: ticket.getId(),
            ticketName: ticket.name,
            ticketNumber: ticketReferenceOf(ticket),
            commentId: comment.getId(),
            authorId: user.getId(),
            authorName: `${user.firstName} ${user.lastName}`.trim(),
            commentContent: comment.content,
            assignees: ticket.assignees,
            mentionedUserIds: [],
            workspaceId: workspace.getId(),
            workspaceName: workspace.name,
            workspaceSlug: workspace.slug,
            mailboxId: mailbox.getId(),
            ...(automatic && { automatic: true }),
            ...(parsed.withoutCustomerEmails && { withoutCustomerEmails: true }),
            ...(internal && { internal: true }),
          };
          this.eventPublisher.emit('comment.created', event);
          // A note is not an answer: no first response, and a ticket waiting on the customer keeps waiting
          if (!automatic && !internal) await this.recordReply?.execute({ ticketId: ticket.getId(), authorId: user.getId(), workspaceName: workspace.name, workspaceSlug: workspace.slug, source: 'email' });
        }

        return { action: 'comment-added', ticketId: ticket.getId(), authorId: user.getId(), ...(automatic && { automatic }), ...(internal && { internal: true }) };
      }
    }

    // 5. Create new ticket (in the workspace found at the start)
    // The ticket's organization: a rule's first, else the one of the sender's email domain. Only the
    // domain makes the sender a member of it: a rule is about the ticket, not the person (a shared
    // no-reply@ sending for many clients would otherwise join the first organization a rule names)
    const ofDomain = this.organizationRepository
      ? (await new AutoEnrollOrganization(this.organizationRepository).execute(parsed.fromAddress, workspaceId)).organizationId
      : null;
    const organizationId: string | null = ruleResult.organizationId ?? ofDomain;
    if (ofDomain) {
      const member = await this.memberRepository.findByWorkspaceAndUser(workspaceId, user.getId());
      if (member && !member.organizationId) {
        member.organizationId = ofDomain;
        await this.memberRepository.update(member);
      }
    }

    // What the rules set, checked against the workspace; the sender flagged before anything is sent
    let fromRules: TicketFromRules = { assignees: ruleResult.assignees ?? [], projectId: null, customFields: {}, doNotEmail: ruleResult.doNotEmail ?? null, customerMuted: null };
    let effects: RuleEffects = {};
    if (this.ruleEffects && ruleResult.appliedRules.length > 0) {
      ({ ticket: fromRules, effects } = await this.ruleEffects.before(ruleResult, workspaceId, user));
    }

    // The email that opens a ticket is taken whole (a forward is its content); only its signature is folded
    const opening = new ExtractEmailReply().keepWhole(parsed.body);
    const { ticket, reporterAccess, unassignedWork, assignedByDepartment, departmentSkipped } = await this.createTicket.execute({
      name: parsed.subject,
      description: textToHtml(opening.reply),
      priority: ruleResult.priority ?? TicketPriority.MEDIUM,
      categoryId: ruleResult.category ?? (this.ticketCategoryRepository ? (await this.ticketCategoryRepository.findBySlugAndWorkspace('issue', workspaceId))?.getId() ?? '' : ''),
      workspaceId: workspaceId,
      reporterId: user.getId(),
      tagIds: ruleResult.tagIds ?? [],
      source: TicketSource.EMAIL,
      mailboxId: mailbox.getId(),
      receivedAddress,
      originDate: parsed.date ?? null,
      departmentId: ruleResult.departmentId ?? null,
      organizationId,
      // A forward is the forwarder's to work on, unless a rule says whose it is
      assignees: fromRules.assignees.length ? fromRules.assignees : agentAssignees(forward?.assign ? forward.by.getId() : null),
      registeredById: forward?.by.getId() ?? null,
      projectId: fromRules.projectId,
      customFields: fromRules.customFields,
      statusId: ruleResult.statusId ?? null,
      statusCountsInMetrics: ruleResult.statusCountsInMetrics,
      // Written to a closed ticket after its window: a new one, linked to it
      followUpOfId,
      // Copied once: a later change of the mailbox leaves this ticket as it was born
      customerNotices: new ResolveTicketCustomerNotices().execute({
        mailbox: { id: mailbox.getId(), address: mailbox.address, customerNotices: mailbox.customerNotices },
        // The notifications actions say what and by which ways; a plain "do not email" stops every email
        rule: fromRules.customerMuted
          ? { ...fromRules.customerMuted.rule, muted: fromRules.customerMuted.muted, mutedChannels: fromRules.customerMuted.mutedChannels }
          : fromRules.doNotEmail,
        // A machine wrote it: the customer side gets nothing, so the helpdesk never answers a robot
        automaticSender: parsed.automatic ?? null,
      }),
      discardReason: TicketDiscardReason.EMAIL_RULE,
    });

    await this.keepQuote?.execute({ ticketId: ticket.getId(), commentId: null, quoted: opening.quoted, method: opening.method });

    // What the team does not hear of it, before anyone is told: the rules' notifications, and a
    // ticket a rule resolved on arrival without asking to tell the team
    const teamNotices = teamNoticesOnArrival({
      silence: ruleResult.teamSilenced,
      resolvedQuietly: ticket.status === TicketStatus.RESOLVED && ruleResult.statusNotifiesTeam !== true ? ruleResult.statusRule : null,
    });
    if (mutesSomething(teamNotices)) {
      ticket.teamNotices = teamNotices;
      await this.ticketRepository.setTeamNotices(ticket.getId(), teamNotices);
    }

    const ticketEvent: TicketCreatedEvent = {
      ticketId: ticket.getId(),
      ticketName: ticket.name,
      priority: ticket.priority,
      categoryId: ticket.categoryId,
      reporterId: user.getId(),
      reporterName: `${user.firstName} ${user.lastName}`.trim(),
      workspaceId: workspace.getId(),
      workspaceName: workspace.name,
      workspaceSlug: workspace.slug,
      portalToken: reporterAccess.token,
      source: 'email',
      mailboxId: mailbox.getId(),
      receivedAddress,
      ...(parsed.withoutCustomerEmails && { withoutCustomerEmails: true }),
      ...(parsed.oldMail && { oldMail: true as const }),
      ...(assignedByDepartment && { assignedByDepartment }),
      ...(departmentSkipped && { departmentSkipped }),
    };
    if (this.ruleEffects && ruleResult.appliedRules.length > 0) {
      const { noticeSent, ...done } = await this.ruleEffects.after(ruleResult, ticket, { id: workspace.getId(), slug: workspace.slug }, effects, unassignedWork, newTicketNoticeOff(ticket.teamNotices));
      effects = done;
      if (noticeSent) ticketEvent.toldByRule = noticeSent;
    }

    // Files first, so the notices can carry them
    await this.uploadAttachments(parsed, ticket.getId(), null, user.getId());

    // What the agent wrote above the forward is for the agents only: an internal note, told to nobody
    if (forward?.note.trim()) {
      await this.createComment.execute({ content: textToHtml(forward.note), ticketId: ticket.getId(), authorId: forward.by.getId(), internal: true });
    }

    this.eventPublisher.emit('ticket.created', ticketEvent);

    // The rules' automatic messages, after the ticket's own notices; never for a machine's email
    // or one taken quietly, which the customer side is not written to
    for (const auto of ruleResult.comments ?? []) {
      const comment = await this.createComment.execute({
        ticketId: ticket.getId(),
        content: textToHtml(auto.text),
        authorId: null,
        automatedBy: { ruleId: auto.rule.id, ruleName: auto.rule.name },
      });
      if (parsed.automatic || parsed.withoutCustomerEmails) continue;
      const automated: AutomatedCommentEvent = {
        ticketId: ticket.getId(),
        ticketName: ticket.name,
        ticketNumber: ticketReferenceOf(ticket),
        commentId: comment.getId(),
        commentContent: comment.content,
        assignees: ticket.assignees,
        workspaceId: workspace.getId(),
        workspaceName: workspace.name,
        workspaceSlug: workspace.slug,
        mailboxId: mailbox.getId(),
        ruleName: auto.rule.name,
      };
      this.eventPublisher.emit('comment.automated', automated);
    }

    return {
      action: 'ticket-created',
      ticketId: ticket.getId(),
      authorId: user.getId(),
      ...(ruleResult.appliedRules.length > 0 ? { appliedRules: ruleResult.appliedRules } : {}),
      ...(ruleResult.checked ? { rulesChecked: ruleResult.checked } : {}),
      ...(Object.keys(effects).length > 0 ? { ruleEffects: effects } : {}),
      ...(parsed.automatic ? { automatic: parsed.automatic } : {}),
      ...(forward && { forwardedBy: { id: forward.by.getId(), reporterEmail: user.email } }),
    };
  }

  /**
   * The email an agent forwards, when this is one to open as such: a new conversation, a forward
   * whose sender can be read, written by an agent of the workspace the receiving server vouches for.
   * Not when it carries the helpdesk's own email (it would open a ticket for the helpdesk itself), nor
   * one that already belongs to a ticket (its reference in the subject): that stays the agent's email.
   * The agent gets it assigned only if they are a member (a system admin may not be).
   */
  private async agentForward(parsed: ParsedInboundEmail, workspaceId: string, mailboxes: AddressOwner[]): Promise<{ forwarder: User; forwarded: ForwardedEmail; assign: boolean } | null> {
    if (parsed.thread.ticketIds.length > 0 || parsed.thread.commentIds.length > 0) return null;
    if (!parsed.senderAuthenticated || !isForwardSubject(parsed.subject)) return null;
    // Who writes is checked before the body is read
    const forwarder = await this.userRepository.findByEmail(parsed.fromAddress);
    if (!forwarder || !(await new IsWorkspaceTeamMember(this.memberRepository, this.userRepository).execute({ workspaceId, userId: forwarder.getId() }))) return null;
    const forwarded = readForwardedEmail(parsed);
    if (!forwarded || forwarded.fromAddress === parsed.fromAddress.toLowerCase()) return null;
    if (await this.fromOwnAddress(forwarded.fromAddress, mailboxes, workspaceId)) return null;
    for (const reference of subjectTicketReferences(forwarded.subject)) {
      if (await this.ticketRepository.findByReference(workspaceId, reference)) return null;
    }
    const member = await this.memberRepository.findByWorkspaceAndUser(workspaceId, forwarder.getId());
    return { forwarder, forwarded, assign: !!member };
  }

  /**
   * Whether the sender is one of the helpdesk's own addresses (see ownAddressMatch): only an exact
   * match, the addresses it really sends from. One that only falls under a wildcard alias
   * ("*@acme.example") is someone of that domain, a colleague or a customer, never the helpdesk
   * itself (it never sends from a wildcard): taken as any other sender, so no legitimate email is lost.
   */
  private async fromOwnAddress(fromAddress: string, mailboxes: AddressOwner[], workspaceId: string): Promise<boolean> {
    const sender = await this.senders?.findByWorkspaceId(workspaceId);
    const senderFrom = sender?.hasServer() ? sender.getSmtpConfig().from : null;
    // What any of its mailboxes sends as, when not its own address: replies come back to that one too
    const sendsAs = (await this.mailboxRepository.findAllByWorkspaceId(workspaceId)).flatMap((m) => (m.fromAddress ? [m.fromAddress] : []));
    return ownAddressMatch(fromAddress, mailboxes, senderFrom, sendsAs) === 'exact';
  }

  private extractNameFromEmail(
    displayName: string | undefined,
    email: string,
  ): { firstName: string; lastName: string } {
    if (displayName?.trim()) {
      let clean = displayName.trim();
      // Reject garbage names (Exchange internal addresses, encoded strings)
      if (clean.includes('+20') || clean.includes('_o=') || clean.includes('_ou=') || clean.length > 80) {
        return { firstName: email.split('@')[0].substring(0, 40), lastName: '' };
      }
      const parts = clean.split(/\s+/);
      const firstName = parts[0].substring(0, 40);
      const lastName = parts.slice(1).join(' ').substring(0, 40);
      return { firstName, lastName };
    }
    return { firstName: email.split('@')[0].substring(0, 40), lastName: '' };
  }

  private async uploadAttachments(
    parsed: ParsedInboundEmail,
    ticketId: string,
    commentId: string | null,
    userId: string,
  ): Promise<void> {
    if (!this.createAttachment || parsed.attachments.length === 0) return;

    for (const att of parsed.attachments) {
      try {
        await this.createAttachment.execute({
          buffer: att.content,
          originalName: att.filename,
          mimeType: att.mimeType,
          size: att.size,
          ticketId,
          commentId,
          uploadedById: userId,
        });
        this.logger.log(`Attachment uploaded: ${att.filename} (${att.size} bytes)`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unknown error';
        this.logger.error(`Failed to upload attachment ${att.filename}: ${msg}`);
      }
    }
  }
}
