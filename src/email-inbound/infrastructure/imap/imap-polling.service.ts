import { TypeOrmTicketTeamParticipantRepository } from '../../../ticket/infrastructure/typeorm/repositories/typeorm-ticket-team-participant.repository';
import { ResolveAssigneePeople } from '../../../ticket/domain/services/ticket-assignee-people-resolve';
import { departmentNewTicketAssignees } from '../../../department/domain/services/department-new-ticket-assignees-resolver';
import { TypeOrmDepartmentRepository } from '../../../department/infrastructure/typeorm/repositories/typeorm-department.repository';
import { TypeOrmTeamRepository } from '../../../team/infrastructure/typeorm/repositories/typeorm-team.repository';
import { TypeOrmSystemSafetySettingsRepository } from '../../../config/infrastructure/typeorm/repositories/typeorm-system-safety-settings.repository';
import { MailWhileSuspended } from '../../../config/domain/enums/mail-while-suspended.enum';
import { mailboxTakes } from '../../domain/services/route-inbound-email';
import { inboxRivals } from '../../../mailbox/domain/mailbox-address-match';
import { TypeOrmDepartmentMemberRepository } from '../../../department/infrastructure/typeorm/repositories/typeorm-department-member.repository';
import { TypeOrmDepartmentTeamRepository } from '../../../department/infrastructure/typeorm/repositories/typeorm-department-team.repository';
import { TypeOrmTeamMemberRepository } from '../../../team/infrastructure/typeorm/repositories/typeorm-team-member.repository';
import { FindDepartmentAgents } from '../../../department/domain/services/department-agents-find';
import { WorkspaceFeatureAccess } from '../../../workspace/infrastructure/nest/services/workspace-feature-access';
import { TypeOrmCustomFieldDefinitionRepository } from '../../../custom-field/infrastructure/typeorm/repositories/typeorm-custom-field-definition.repository';
import { TypeOrmProjectRepository } from '../../../project/infrastructure/typeorm/repositories/typeorm-project.repository';
import { NoticeService } from '../../../notification/infrastructure/nest/services/notice.service';
import { ApplyEmailRuleEffects } from '../../domain/services/email-rule-effects-apply';
import { RecordTicketReplyCommand } from '../../../ticket/application/commands/record-ticket-reply.command';
import { RecordTicketReply } from '../../../ticket/domain/services/ticket-record-reply';
import { IsWorkspaceTeamMember } from '../../../workspace/domain/services/workspace-is-team-member';
import { createHash } from 'crypto';
import { Inject, Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { ModuleRef } from '@nestjs/core';
import { INBOUND_MAIL_HOLD, INBOUND_MAIL_HOLD_CHANGED_EVENT, InboundMailHold } from '../../domain/inbound-mail-hold';
import { FindUnreadMailWorkspaces } from '../../domain/services/inbound-mail-unread-workspaces-find';
import { WORKSPACE_REACTIVATED_EVENT, WORKSPACE_SUSPENDED_EVENT } from '../../../workspace/domain/suspension-events';
import { UlidGenerator } from '../../../shared/infrastructure/ulid-generator';
import { NestEventPublisher } from '../../../shared/infrastructure/nest-event-publisher';
import { BcryptPasswordHasher } from '../../../shared/infrastructure/bcrypt-password-hasher';
import { TypeOrmMailboxRepository } from '../../../mailbox/infrastructure/typeorm/repositories/typeorm-mailbox.repository';
import { TypeOrmUserRepository } from '../../../user/infrastructure/typeorm/repositories/typeorm-user.repository';
import { TypeOrmWorkspaceMemberRepository } from '../../../workspace/infrastructure/typeorm/repositories/typeorm-workspace-member.repository';
import { TypeOrmWorkspaceRepository } from '../../../workspace/infrastructure/typeorm/repositories/typeorm-workspace.repository';
import { TypeOrmWorkspaceEmailSenderRepository } from '../../../workspace/infrastructure/typeorm/repositories/typeorm-workspace-email-sender.repository';
import { TypeOrmTicketRepository } from '../../../ticket/infrastructure/typeorm/repositories/typeorm-ticket.repository';
import { TypeOrmWorkspaceTicketStatusRepository } from '../../../ticket-status/infrastructure/typeorm/repositories/typeorm-workspace-ticket-status.repository';
import { TicketStatusCatalog } from '../../../ticket-status/domain/ticket-status-catalog';
import { TypeOrmCommentRepository } from '../../../comment/infrastructure/typeorm/repositories/typeorm-comment.repository';
import { TypeOrmTicketParticipantRepository } from '../../../ticket/infrastructure/typeorm/repositories/typeorm-ticket-participant.repository';
import { TypeOrmTicketPortalAccessRepository } from '../../../ticket/infrastructure/typeorm/repositories/typeorm-ticket-portal-access.repository';
import { EnsureTicketPortalAccess } from '../../../ticket/domain/services/ticket-portal-access-ensure';
import { TypeOrmEmailQuoteRepository } from '../../../ticket/infrastructure/typeorm/repositories/typeorm-email-quote.repository';
import { KeepEmailQuote } from '../../../ticket/domain/services/email-quote-keep';
import { imapConnectionOptions } from '../../../shared/infrastructure/imap-connection-options';
import { FindRepliedTicket } from '../../domain/services/inbound-email-find-ticket';
import { processedEmailKey } from '../../domain/processed-email-key';
import { AddTicketParticipant } from '../../../ticket/domain/services/ticket-add-participant';
import { FollowTicket } from '../../../ticket/domain/services/ticket-follow';
import { TypeOrmAuditLogRepository } from '../../../audit-log/infrastructure/typeorm/repositories/typeorm-audit-log.repository';
import { CreateAuditLogEntry } from '../../../audit-log/domain/services/audit-log-create';
import { RecordAutoCreated } from '../../../audit-log/domain/services/audit-log-record-auto-created';
import { AuditAction } from '../../../audit-log/domain/enums/audit-action.enum';
import { AuditCategory } from '../../../audit-log/domain/enums/audit-category.enum';
import { AuditLevel } from '../../../audit-log/domain/enums/audit-level.enum';
import { CreateUser } from '../../../user/domain/services/user-create';
import { AddWorkspaceMember } from '../../../workspace/domain/services/workspace-add-member';
import { CreateTicket } from '../../../ticket/domain/services/ticket-create';
import { CreateComment } from '../../../comment/domain/services/comment-create';
import { RouteInboundEmail } from '../../domain/services/route-inbound-email';
import { CreateAttachment } from '../../../attachment/domain/services/attachment-create';
import { TypeOrmAttachmentRepository } from '../../../attachment/infrastructure/typeorm/repositories/typeorm-attachment.repository';
import { StorageService } from '../../../shared/domain/storage-service';
import { STORAGE_SERVICE } from '../../../shared/shared.module';
import { MailboxType } from '../../../mailbox/domain/enums/mailbox-type.enum';
import { Mailbox } from '../../../mailbox/domain/entities/mailbox';
import { ImapEmailParser, ImapEnvelope } from './imap-email-parser';
import { ProcessedEmailRepository } from '../typeorm/repositories/processed-email.repository';
import { TypeOrmEmailRuleRepository } from '../../../email-rule/infrastructure/typeorm/repositories/typeorm-email-rule.repository';
import { TypeOrmOrganizationRepository } from '../../../organization/infrastructure/typeorm/repositories/typeorm-organization.repository';
import { TypeOrmTicketCategoryRepository } from '../../../project/infrastructure/typeorm/repositories/typeorm-ticket-category.repository';
import { EvaluateEmailRules } from '../../../email-rule/domain/services/email-rule-evaluate';
import { connectionErrorDetail } from '../../../shared/infrastructure/connection-error-detail';
import { TypeOrmSystemLanguageSettingsRepository } from '../../../user/infrastructure/typeorm/repositories/typeorm-system-language-settings.repository';
import { arrivedBeforeConnecting, imapSearchSince, isReadable, readSince } from '../../../mailbox/domain/mailbox-read-from';
import { ReopenTicket } from '../../../ticket/domain/services/ticket-reopen';
import { ReopenTicketCommand } from '../../../ticket/application/commands/reopen-ticket.command';
import { TicketReopenReason } from '../../../ticket/domain/enums/ticket-reopen-reason.enum';
import { userAuditLabel } from '../../../user/domain/user-audit-label';
import { EnsureWorkspacePermission } from '../../../workspace/domain/services/workspace-ensure-permission';
import { DEFAULT_POLL_INTERVAL } from '../../../shared/domain/mail-address';

const REFRESH_INTERVAL = 60000;

interface PollerState {
  mailboxId: string;
  configHash: string;
  timer: ReturnType<typeof setTimeout> | null;
  processing: boolean;
  backoff: number;
  lastPollTime: Date | null;
}

@Injectable()
export class ImapPollingService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(ImapPollingService.name);
  private pollers = new Map<string, PollerState>();
  private refreshTimer: ReturnType<typeof setInterval> | null = null;
  private stopping = false;
  /** Nothing is polled before the application has bootstrapped (migrations run in other modules' onModuleInit) */
  private started = false;
  /** Set by an extension (none in the core): workspaces whose mail is held without being suspended. */
  private mailHold: InboundMailHold | null = null;

  constructor(
    @Inject() private readonly mailboxRepository: TypeOrmMailboxRepository,
    @Inject() private readonly userRepository: TypeOrmUserRepository,
    @Inject() private readonly memberRepository: TypeOrmWorkspaceMemberRepository,
    @Inject() private readonly workspaceRepository: TypeOrmWorkspaceRepository,
    @Inject() private readonly ticketRepository: TypeOrmTicketRepository,
    @Inject() private readonly ticketStatusRepository: TypeOrmWorkspaceTicketStatusRepository,
    @Inject() private readonly commentRepository: TypeOrmCommentRepository,
    @Inject() private readonly idGenerator: UlidGenerator,
    @Inject() private readonly passwordHasher: BcryptPasswordHasher,
    @Inject() private readonly eventPublisher: NestEventPublisher,
    @Inject() private readonly processedEmailRepository: ProcessedEmailRepository,
    @Inject() private readonly attachmentRepository: TypeOrmAttachmentRepository,
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
    @Inject() private readonly auditLogRepository: TypeOrmAuditLogRepository,
    @Inject() private readonly emailRuleRepository: TypeOrmEmailRuleRepository,
    @Inject() private readonly organizationRepository: TypeOrmOrganizationRepository,
    @Inject() private readonly ticketCategoryRepository: TypeOrmTicketCategoryRepository,
    @Inject() private readonly participantRepository: TypeOrmTicketParticipantRepository,
    @Inject() private readonly portalAccessRepository: TypeOrmTicketPortalAccessRepository,
    @Inject() private readonly emailQuoteRepository: TypeOrmEmailQuoteRepository,
    @Inject() private readonly languageSettingsRepository: TypeOrmSystemLanguageSettingsRepository,
    @Inject() private readonly departmentMemberRepository: TypeOrmDepartmentMemberRepository,
    @Inject() private readonly departmentTeamRepository: TypeOrmDepartmentTeamRepository,
    @Inject() private readonly teamMemberRepository: TypeOrmTeamMemberRepository,
    @Inject() private readonly customFieldRepository: TypeOrmCustomFieldDefinitionRepository,
    private readonly features: WorkspaceFeatureAccess,
    @Inject() private readonly projectRepository: TypeOrmProjectRepository,
    @Inject() private readonly notices: NoticeService,
    /** The workspace sender: an email from its address is the helpdesk's own, never a ticket. */
    @Inject() private readonly emailSenderRepository: TypeOrmWorkspaceEmailSenderRepository,
    /** What happens to mail received while its workspace was suspended (the installation chooses) */
    @Inject() private readonly safetySettings: TypeOrmSystemSafetySettingsRepository,
    @Inject() private readonly departmentRepository: TypeOrmDepartmentRepository,
    @Inject() private readonly teamRepository: TypeOrmTeamRepository,
    @Inject() private readonly ticketTeamParticipantRepository: TypeOrmTicketTeamParticipantRepository,
    /** To find an optional inbound mail hold an extension may register */
    private readonly moduleRef: ModuleRef,
  ) {}

  /**
   * Runs after every module's onModuleInit, so the database is up to date (an extension runs its
   * migrations there) and the hold provider is registered before the first poll.
   */
  async onApplicationBootstrap() {
    if (this.stopping || this.started) return;
    this.started = true;
    try {
      this.mailHold = this.moduleRef.get<InboundMailHold>(INBOUND_MAIL_HOLD, { strict: false });
      this.logger.log('Inbound mail hold found: held workspaces are not read');
    } catch {
      this.mailHold = null;
    }
    await this.refreshPollers();
    if (this.stopping) return;
    this.refreshTimer = setInterval(() => this.refreshPollers(), REFRESH_INTERVAL);
  }

  /**
   * Reads the mailbox once. `since` is where the search starts; with `respectReadFrom` (a poll the
   * admin asked for) nothing before the mailbox's "read from" moment is taken either; without it,
   * it is an import of old mail, and what it opens is not told to the departments' agents.
   */
  async importMailbox(mailboxId: string, since: Date | null, respectReadFrom = false): Promise<{ processed: number; rejected: number; total: number }> {
    const mailbox = await this.mailboxRepository.findById(mailboxId);
    if (!mailbox || !mailbox.imapHost || !mailbox.imapUser || !mailbox.imapPass) {
      throw new Error('Mailbox not found or IMAP not configured');
    }

    const fetched = await this.fetchMessages({
      host: mailbox.imapHost,
      port: mailbox.imapPort ?? 993,
      user: mailbox.imapUser,
      pass: mailbox.imapPass,
      tls: mailbox.imapTls ?? true,
      encryption: mailbox.encryption,
      folder: mailbox.imapFolder ?? 'INBOX',
      // A poll searches a day earlier (SINCE ignores the zone); the exact filter and the Message-ID drop the extra
      since: respectReadFrom ? imapSearchSince(readSince(since, mailbox.readFrom)) : since,
      readFrom: respectReadFrom ? mailbox.readFrom : null,
    });

    const parser = new ImapEmailParser();
    const router = this.createRouter();
    const rivals = await this.rivalsOf(mailbox);
    let processed = 0;
    let rejected = 0;

    for (const msg of fetched) {
      const result = await this.processMessage(msg, parser, router, mailbox.getId(), mailbox.workspaceId, mailbox, rivals, !respectReadFrom);
      if (result === 'created') processed++;
      else if (result === 'rejected') rejected++;
    }

    this.logger.log(`IMAP import [${mailbox.address}]: processed ${processed}, rejected ${rejected}, total ${fetched.length}`);
    return { processed, rejected, total: fetched.length };
  }

  async refreshNow(): Promise<void> {
    await this.refreshPollers();
  }

  stopPoller(mailboxId: string): void {
    const state = this.pollers.get(mailboxId);
    if (state) {
      if (state.timer) clearTimeout(state.timer);
      this.pollers.delete(mailboxId);
      this.logger.log(`IMAP poller stopped immediately: ${mailboxId}`);
    }
  }

  /** A mailbox was created or changed: its poller starts, stops or restarts now. */
  @OnEvent('mailbox.saved')
  async handleMailboxSaved(): Promise<void> {
    await this.refreshPollers().catch((err) => this.logger.warn(`Refreshing the IMAP pollers failed: ${err instanceof Error ? err.message : err}`));
  }

  /** A workspace suspended, reactivated, held or released: its mailboxes stop or start now, not at the next refresh */
  @OnEvent(WORKSPACE_SUSPENDED_EVENT)
  @OnEvent(WORKSPACE_REACTIVATED_EVENT)
  @OnEvent(INBOUND_MAIL_HOLD_CHANGED_EVENT)
  async handleWorkspaceSuspension(): Promise<void> {
    await this.refreshPollers().catch((err) => this.logger.warn(`Refreshing the IMAP pollers failed: ${err instanceof Error ? err.message : err}`));
  }

  @OnEvent('mailbox.deleted')
  handleMailboxDeleted(event: { mailboxId: string }): void {
    this.stopPoller(event.mailboxId);
  }

  onModuleDestroy() {
    this.stopping = true;
    if (this.refreshTimer) clearInterval(this.refreshTimer);
    for (const [, state] of this.pollers) {
      if (state.timer) clearTimeout(state.timer);
    }
    this.pollers.clear();
  }

  private async refreshPollers() {
    if (this.stopping || !this.started) return;

    // Load IMAP mailboxes from DB; a deleted workspace's are not polled until it is restored,
    // and its mail waits on the server (the first poll after a restore fetches it, deduplicated)
    // A suspended workspace's are not polled either: its mail waits on the server until it is reactivated
    // A held one's (an extension may hold some) likewise; a hold that fails holds nothing
    const unreadWorkspaceIds = await new FindUnreadMailWorkspaces(
      this.workspaceRepository,
      this.mailHold,
      (err) => this.logger.warn(`The inbound mail hold failed, no workspace held: ${err instanceof Error ? err.message : err}`),
    ).execute();
    const dbMailboxes = (await this.mailboxRepository.findAllByType(MailboxType.IMAP))
      // Only workspace mailboxes: the installation no longer has one of its own
      .filter((m) => !!m.workspaceId && !unreadWorkspaceIds.has(m.workspaceId));

    // Build active set
    const activeIds = new Set<string>();

    for (const mailbox of dbMailboxes) {
      if (!mailbox.isActive) continue;
      activeIds.add(mailbox.getId());
      const hash = this.configHash(mailbox);
      const existing = this.pollers.get(mailbox.getId());

      if (existing && existing.configHash === hash) continue;

      // New or changed — stop old, start new
      if (existing?.timer) clearTimeout(existing.timer);

      const state: PollerState = {
        mailboxId: mailbox.getId(),
        configHash: hash,
        timer: null,
        processing: false,
        backoff: 1000,
        lastPollTime: null,
      };
      this.pollers.set(mailbox.getId(), state);
      this.logger.log(`IMAP poller started: ${mailbox.address} (${mailbox.imapUser}@${mailbox.imapHost})`);
      this.pollMailbox(mailbox, state);
    }

    // Stop pollers for removed mailboxes
    for (const [id, state] of this.pollers) {
      if (!activeIds.has(id)) {
        if (state.timer) clearTimeout(state.timer);
        this.pollers.delete(id);
        this.logger.log(`IMAP poller stopped: ${id}`);
      }
    }
  }

  private async pollMailbox(mailbox: Mailbox, state: PollerState) {
    if (this.stopping || state.processing || !this.pollers.has(mailbox.getId())) return;
    state.processing = true;
    const pollStart = Date.now();

    try {
      // Recorded as the mailbox's error, so its settings say what to do
      if (mailbox.imapPassUnreadable) throw new Error('The saved password can no longer be read (the encryption key changed): enter it again');
      const fetched = await this.fetchMessages({
        host: mailbox.imapHost!,
        port: mailbox.imapPort!,
        user: mailbox.imapUser!,
        pass: mailbox.imapPass!,
        tls: mailbox.imapTls ?? true,
        encryption: mailbox.encryption,
        folder: mailbox.imapFolder ?? 'INBOX',
        // Never below "read from", also on the first poll after a restart. Searched a day earlier, as
        // SINCE compares dates without their zone; the exact internal-date filter and the Message-ID
        // dedupe drop what was already read
        since: imapSearchSince(readSince(state.lastPollTime, mailbox.readFrom)),
        readFrom: mailbox.readFrom,
      });

      state.lastPollTime = new Date();

      if (fetched.length > 0) {
        const parser = new ImapEmailParser();
        const router = this.createRouter();
        const rivals = await this.rivalsOf(mailbox);
        let count = 0;
        const processedUids: number[] = [];

        for (const msg of fetched) {
          const result = await this.processMessage(msg, parser, router, mailbox.getId(), mailbox.workspaceId, mailbox, rivals);
          if (result === 'created') {
            count++;
            processedUids.push(msg.uid);
          }
        }

        if (count > 0) this.logger.log(`IMAP [${mailbox.address}]: processed ${count} email(s)`);

        if (processedUids.length > 0 && mailbox.postProcessAction !== 'none') {
          await this.postProcessEmails(mailbox, processedUids);
        }
      }

      // Mark success
      const recoveredFrom = mailbox.lastError;
      mailbox.lastSyncAt = new Date();
      mailbox.lastSyncDuration = Date.now() - pollStart;
      mailbox.lastError = null;
      await this.mailboxRepository.updateSyncState(mailbox.getId(), { lastSyncAt: mailbox.lastSyncAt, lastSyncDuration: mailbox.lastSyncDuration, lastError: null });

      // A poll every few seconds per mailbox: only the ones that brought mail, or ended a failure, are worth an entry
      if (fetched.length > 0 || recoveredFrom) {
        this.emitAudit(AuditAction.IMAP_POLL_COMPLETED, mailbox.getId(), mailbox.workspaceId, {
          address: mailbox.address,
          fetched: fetched.length,
          duration: Date.now() - pollStart,
          ...(recoveredFrom ? { recoveredFrom } : {}),
        }).catch(() => {});
      }

      state.backoff = 1000;
      if (this.pollers.has(mailbox.getId())) {
        state.timer = setTimeout(() => this.pollMailbox(mailbox, state), (mailbox.pollInterval ?? DEFAULT_POLL_INTERVAL) * 1000);
      }
    } catch (err) {
      const errMsg = connectionErrorDetail(err);
      this.logger.error(`IMAP [${mailbox.address}] poll failed: ${errMsg}`);

      // Retries back off but keep failing the same way: recorded when the mailbox starts failing or the error changes
      if (mailbox.lastError !== errMsg) {
        this.emitAudit(AuditAction.IMAP_POLL_FAILED, mailbox.getId(), mailbox.workspaceId, { address: mailbox.address, error: errMsg }, AuditLevel.ERROR).catch(() => {});
      }

      // Mark error
      mailbox.lastError = errMsg;
      try { await this.mailboxRepository.updateSyncState(mailbox.getId(), { lastError: errMsg }); } catch (e) {
        this.logger.warn(`Failed to persist mailbox error state for ${mailbox.address}: ${e instanceof Error ? e.message : e}`);
      }

      if (this.pollers.has(mailbox.getId())) {
        state.timer = setTimeout(() => this.pollMailbox(mailbox, state), state.backoff);
        state.backoff = Math.min(state.backoff * 2, 60000);
      }
    } finally {
      state.processing = false;
    }
  }

  private async fetchMessages(config: ImapConfig): Promise<FetchedMessage[]> {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { ImapFlow } = require('imapflow');

    const client = new ImapFlow(imapConnectionOptions({
      host: config.host,
      port: config.port,
      user: config.user,
      pass: config.pass,
      encryption: config.encryption,
      tls: config.tls,
    }));

    client.on('error', (err: Error) => {
      this.logger.error(`IMAP client error for ${config.user}@${config.host}: ${err.message}`, err.stack);
    });

    const results: FetchedMessage[] = [];

    try {
      await client.connect();

      const lock = await client.getMailboxLock(config.folder);
      try {
        const status = await client.status(config.folder, { messages: true });
        if (status.messages === 0) {
          return results;
        }

        const query = config.since ? { since: config.since } : { all: true };
        const messages = client.fetch(query, {
          envelope: true,
          source: true,
          uid: true,
          internalDate: true,
        });

        for await (const msg of messages) {
          // SINCE only knows days: what arrived earlier that day is left out here, by its exact time
          const internalDate = msg.internalDate ? new Date(msg.internalDate) : null;
          if (!isReadable(internalDate, config.readFrom)) continue;
          results.push({
            uid: msg.uid,
            envelope: this.mapEnvelope(msg.envelope),
            body: msg.source?.toString('utf-8') ?? '',
            internalDate,
          });
        }
      } finally {
        lock.release();
      }
    } finally {
      try { await client.logout(); } catch (e) {
        this.logger.debug(`IMAP logout failed for ${config.user}@${config.host}: ${e instanceof Error ? e.message : e}`);
      }
    }

    return results;
  }

  /** The mailboxes reading the same inbox as this one: an email they match more closely is theirs. */
  private async rivalsOf(mailbox: Mailbox): Promise<Mailbox[]> {
    if (!mailbox.workspaceId) return [];
    return inboxRivals(mailbox, await this.mailboxRepository.findAllByWorkspaceId(mailbox.workspaceId));
  }

  private async processMessage(msg: FetchedMessage, parser: ImapEmailParser, router: RouteInboundEmail, mailboxId?: string, workspaceId?: string | null, mailbox?: Mailbox, rivals: Mailbox[] = [], imported = false): Promise<'created' | 'rejected' | 'skipped'> {
    try {
      // Marked per mailbox: a mailbox that skips a message must not hide it from another one on the same inbox
      const markKey = mailboxId ?? 'system';
      // Its Message-ID, or a fingerprint of the message when it has none: read once either way
      const readKey = processedEmailKey(msg.envelope.messageId, msg.body);
      if (readKey) {
        const alreadyProcessed = await this.processedEmailRepository.exists(readKey, markKey);
        if (alreadyProcessed) return 'skipped';
      }

      const parsed = await parser.parse(msg.envelope, msg.body);
      if (mailboxId) parsed.mailboxId = mailboxId;
      // When the server received it, not the Date the sender wrote (wrong clocks, late forwards, forged)
      const arrivedAt = msg.internalDate ?? parsed.date;
      if (imported || arrivedBeforeConnecting(arrivedAt, mailbox?.createdAt)) parsed.oldMail = true;

      // Only email sent to the mailbox's address or one of its aliases becomes a ticket
      if (mailbox) {
        // Sent to it, and not matched more closely by a mailbox reading the same inbox (that one takes it)
        const matches = mailboxTakes(mailbox, parsed.toAddresses, rivals);

        if (!matches) {
          if (readKey) {
            await this.processedEmailRepository.markProcessed(readKey, markKey);
          }
          return 'skipped';
        }
      }

      // Mail that waited on the server while the workspace was suspended: as the installation chose
      if (workspaceId && arrivedAt) {
        const workspace = await this.workspaceRepository.findById(workspaceId);
        if (workspace?.arrivedWhileSuspended(arrivedAt)) {
          const mode = (await this.safetySettings.find())?.mailWhileSuspended ?? MailWhileSuspended.QUIET;
          if (mode === MailWhileSuspended.DISCARD) {
            if (readKey) await this.processedEmailRepository.markProcessed(readKey, markKey);
            this.logger.log(`IMAP: left out email received while the workspace was suspended — from ${parsed.fromAddress}`);
            // Left out on purpose, but not without a trace
            if (mailboxId) {
              this.emitAudit(AuditAction.EMAIL_RECEIVED, mailboxId, workspaceId, {
                from: parsed.fromAddress, subject: parsed.subject, action: 'rejected', ticketId: null, reason: 'received-while-suspended',
              }, AuditLevel.WARNING).catch(() => {});
            }
            return 'skipped';
          }
          if (mode === MailWhileSuspended.QUIET) parsed.withoutCustomerEmails = true;
        }
      }

      this.logger.log(`IMAP: processing email from ${parsed.fromAddress} — subject: ${parsed.subject}`);

      const result = await router.execute(parsed);
      this.logger.log(`IMAP: routed ${result.action}${result.ticketId ? ` (ticket: ${result.ticketId})` : ''}`);

      // Meant for a deleted workspace: not marked as processed, so a restore can still take it
      // nor for a suspended one: it is read once the workspace is reactivated
      if (result.reason === 'workspace-deleted' || result.reason === 'workspace-suspended') return 'skipped';

      if (readKey) {
        await this.processedEmailRepository.markProcessed(readKey, markKey);
      }

      if (mailboxId) {
        // A rejected message says why, and which rule rejected it
        this.emitAudit(AuditAction.EMAIL_RECEIVED, mailboxId, workspaceId ?? null, {
          from: parsed.fromAddress,
          subject: parsed.subject,
          action: result.action,
          ticketId: result.ticketId ?? null,
          ...(result.reason ? { reason: result.reason } : {}),
          ...(result.rule ? { rule: result.rule.name, ruleId: result.rule.id } : {}),
          ...(result.appliedRules ? { rules: result.appliedRules } : {}),
          ...(result.ruleEffects ? { ruleEffects: result.ruleEffects } : {}),
          // Written by a machine: taken, and never answered
          ...(result.automatic ? { automatic: result.automatic } : {}),
        }, result.action === 'rejected' ? AuditLevel.WARNING : undefined).catch(() => {});
      }

      // The ticket's own activity shows mail like any other ticket or reply
      if (result.ticketId && workspaceId && result.action !== 'rejected') {
        new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository).execute({
          action: result.action === 'ticket-created' ? AuditAction.TICKET_CREATED : AuditAction.COMMENT_CREATED,
          entityType: 'ticket',
          entityId: result.ticketId,
          // A forward is filed by the agent who forwarded it, on behalf of its sender, as from the dashboard
          userId: result.forwardedBy?.id ?? result.authorId ?? null,
          workspaceId,
          // The rules that shaped a new ticket, so its activity explains how it came out
          metadata: { from: parsed.fromAddress, subject: parsed.subject, ...(mailboxId ? { mailboxId } : {}), ...(result.forwardedBy ? { forwarded: true, reporterId: result.authorId, reporterEmail: result.forwardedBy.reporterEmail } : {}), ...(result.internal ? { internal: true } : {}), ...(result.appliedRules ? { rules: result.appliedRules } : {}), ...(result.rulesChecked ? { rulesChecked: result.rulesChecked } : {}), ...(result.ruleEffects ? { ruleEffects: result.ruleEffects } : {}) },
          category: AuditCategory.TICKET,
          level: AuditLevel.INFO,
          source: 'email',
        }).catch(() => {});
      }

      return result.action === 'rejected' ? 'rejected' : 'created';
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Unknown error';
      this.logger.error(`IMAP: failed to process message UID ${msg.uid}: ${errMsg}`);
      // Lost mail would otherwise leave no trace outside the server log
      if (mailboxId) {
        this.emitAudit(AuditAction.EMAIL_PROCESSING_FAILED, mailboxId, workspaceId ?? null, {
          from: msg.envelope.from ?? null,
          subject: msg.envelope.subject ?? null,
          uid: msg.uid,
          error: errMsg,
        }, AuditLevel.ERROR).catch(() => {});
      }
      return 'skipped';
    }
  }

  /** A change restarts the mailbox's poller; the password counts too, or a new one would wait for a restart. */
  private configHash(mailbox: Mailbox): string {
    const password = createHash('sha256').update(`${mailbox.imapPass ?? ''}:${mailbox.imapPassUnreadable}`).digest('hex');
    return `${password}:${mailbox.imapHost}:${mailbox.imapPort}:${mailbox.imapUser}:${mailbox.imapTls}:${mailbox.encryption}:${mailbox.imapFolder}:${mailbox.pollInterval}:${mailbox.isActive}:${mailbox.addressMode}:${JSON.stringify(mailbox.acceptedAddresses)}:${mailbox.readFrom?.toISOString() ?? ''}`;
  }

  private mapEnvelope(envelope: any): ImapEnvelope {
    const from = envelope.from?.[0]?.address ?? '';
    const fromName = envelope.from?.[0]?.name ?? undefined;
    const to = (envelope.to ?? []).map((a: any) => a.address ?? '');
    const cc = (envelope.cc ?? []).map((a: any) => a.address ?? '');
    const date = envelope.date ? new Date(envelope.date) : undefined;
    return {
      from,
      fromName,
      to,
      cc,
      subject: envelope.subject ?? '',
      messageId: envelope.messageId ?? '',
      inReplyTo: envelope.inReplyTo ?? undefined,
      date: date && !isNaN(date.getTime()) ? date : undefined,
    };
  }

  private extractTextFromMime(raw: string): string {
    const headerEnd = raw.indexOf('\r\n\r\n');
    if (headerEnd === -1) return raw;

    const body = raw.substring(headerEnd + 4);
    const contentType = raw.substring(0, headerEnd);
    const boundaryMatch = contentType.match(/boundary="?([^"\r\n]+)"?/i);

    if (!boundaryMatch) return this.decodeQuotedPrintable(body);

    const boundary = boundaryMatch[1];
    const parts = body.split(`--${boundary}`);

    for (const part of parts) {
      if (part.match(/content-type:\s*text\/plain/i)) {
        const ph = part.indexOf('\r\n\r\n');
        if (ph !== -1) return this.decodeQuotedPrintable(part.substring(ph + 4));
      }
    }

    for (const part of parts) {
      if (part.match(/content-type:\s*text\/html/i)) {
        const ph = part.indexOf('\r\n\r\n');
        if (ph !== -1) return this.decodeQuotedPrintable(part.substring(ph + 4));
      }
    }

    return body;
  }

  private decodeQuotedPrintable(text: string): string {
    return text
      .replace(/=\r?\n/g, '')
      .replace(/=([0-9A-Fa-f]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
  }

  private async emitAudit(action: AuditAction, mailboxId: string, workspaceId: string | null, metadata: Record<string, unknown>, level: AuditLevel = AuditLevel.INFO): Promise<void> {
    try {
      const service = new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository);
      await service.execute({
        action,
        entityType: 'mailbox',
        entityId: mailboxId,
        userId: null,
        workspaceId: workspaceId ?? null,
        metadata,
        category: AuditCategory.EMAIL,
        level,
        source: 'system',
      });
    } catch {
      // fire-and-forget: never break polling loop
    }
  }

  private createRouter(): RouteInboundEmail {
    const createUser = new CreateUser(this.idGenerator, this.userRepository, this.passwordHasher, this.languageSettingsRepository);
    const addMember = new AddWorkspaceMember(this.idGenerator, this.memberRepository);
    const createTicket = new CreateTicket(this.idGenerator, this.ticketRepository, new EnsureTicketPortalAccess(this.idGenerator, this.portalAccessRepository), new TicketStatusCatalog(this.ticketStatusRepository, this.idGenerator), departmentNewTicketAssignees({ departments: this.departmentRepository, teams: this.teamRepository, teamMembers: this.teamMemberRepository, members: this.memberRepository }));
    const createComment = new CreateComment(this.idGenerator, this.commentRepository);
    const createAttachment = new CreateAttachment(this.idGenerator, this.attachmentRepository, this.storage);
    const evaluateRules = new EvaluateEmailRules(this.emailRuleRepository);

    return new RouteInboundEmail(
      this.mailboxRepository,
      this.userRepository,
      this.memberRepository,
      this.workspaceRepository,
      this.ticketRepository,
      createUser,
      addMember,
      createTicket,
      createComment,
      this.eventPublisher,
      createAttachment,
      evaluateRules,
      this.organizationRepository,
      this.ticketCategoryRepository,
      new RecordAutoCreated(new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository)),
      new FindRepliedTicket(this.ticketRepository, this.commentRepository, this.participantRepository, this.ticketTeamParticipantRepository),
      new FollowTicket(new AddTicketParticipant(this.idGenerator, this.participantRepository), new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository), this.userRepository, this.participantRepository),
      new KeepEmailQuote(this.idGenerator, this.emailQuoteRepository),
      new RecordTicketReplyCommand(
        new RecordTicketReply(this.ticketRepository, new IsWorkspaceTeamMember(this.memberRepository, this.userRepository), new TicketStatusCatalog(this.ticketStatusRepository, this.idGenerator)),
        this.eventPublisher,
        new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository),
      ),
      new ApplyEmailRuleEffects(this.idGenerator, this.memberRepository, new FindDepartmentAgents(this.departmentMemberRepository, this.departmentTeamRepository, this.teamMemberRepository), this.customFieldRepository, this.projectRepository, this.participantRepository, this.notices, this.features, new ResolveAssigneePeople(this.teamMemberRepository, this.memberRepository), this.teamRepository),
      this.emailSenderRepository,
      // The customer answering a resolved ticket within the window reopens it, as from the portal
      {
        execute: (props) => new ReopenTicketCommand(
          new ReopenTicket(this.ticketRepository, this.memberRepository, new TicketStatusCatalog(this.ticketStatusRepository, this.idGenerator)),
          new EnsureWorkspacePermission(this.memberRepository),
          this.eventPublisher,
          new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository),
          userAuditLabel(this.userRepository),
        ).execute({ ...props, reason: TicketReopenReason.CUSTOMER_REPLY, isSystemAdmin: false, byCustomerReply: true }),
      },
    );
  }

  private async postProcessEmails(mailbox: Mailbox, uids: number[]): Promise<void> {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { ImapFlow } = require('imapflow');

    const client = new ImapFlow(imapConnectionOptions({
      host: mailbox.imapHost!,
      port: mailbox.imapPort,
      user: mailbox.imapUser!,
      pass: mailbox.imapPass!,
      encryption: mailbox.encryption ?? 'tls',
    }));

    try {
      await client.connect();
      const folder = mailbox.imapFolder ?? 'INBOX';
      const lock = await client.getMailboxLock(folder);

      try {
        const uidSet = uids.join(',');

        if (mailbox.postProcessAction === 'mark-read') {
          await client.messageFlagsAdd({ uid: uidSet }, ['\\Seen']);
          this.logger.log(`IMAP [${mailbox.address}]: marked ${uids.length} email(s) as read`);
        } else if (mailbox.postProcessAction === 'move' && mailbox.postProcessFolder) {
          await client.messageMove({ uid: uidSet }, mailbox.postProcessFolder);
          this.logger.log(`IMAP [${mailbox.address}]: moved ${uids.length} email(s) to ${mailbox.postProcessFolder}`);
        }
      } finally {
        lock.release();
      }
    } catch (err) {
      this.logger.error(`IMAP [${mailbox.address}] post-processing failed: ${err instanceof Error ? err.message : err}`);
    } finally {
      try { await client.logout(); } catch {}
    }
  }
}

interface ImapConfig {
  host: string;
  port: number;
  user: string;
  pass: string;
  tls: boolean;
  encryption?: string;
  folder: string;
  since: Date | null;
  /** Messages that arrived before this are skipped; null takes everything found. */
  readFrom: Date | null;
}

interface FetchedMessage {
  uid: number;
  envelope: ImapEnvelope;
  body: string;
  /** When the server received it (not the sender's Date header); null if the server does not say */
  internalDate?: Date | null;
}
