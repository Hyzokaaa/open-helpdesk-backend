import { MailboxType } from '../../../domain/enums/mailbox-type.enum';
import { BadRequestException, Body, Controller, Delete, Get, Inject, Param, Patch, Post } from '@nestjs/common';
import { CurrentUser } from '../../../../shared/nest/decorators/current-user.decorator';
import { AuthUser } from '../../../../shared/nest/strategies/jwt.strategy';
import { UlidGenerator } from '../../../../shared/infrastructure/ulid-generator';
import { EntityNotFoundError } from '../../../../shared/domain/errors';
import { EnsureWorkspacePermission } from '../../../../workspace/domain/services/workspace-ensure-permission';
import { PERMISSIONS } from '../../../../workspace/domain/permissions';
import { TypeOrmWorkspaceRepository } from '../../../../workspace/infrastructure/typeorm/repositories/typeorm-workspace.repository';
import { TypeOrmWorkspaceMemberRepository } from '../../../../workspace/infrastructure/typeorm/repositories/typeorm-workspace-member.repository';
import { TypeOrmMailboxRepository } from '../../typeorm/repositories/typeorm-mailbox.repository';
import { TypeOrmAuditLogRepository } from '../../../../audit-log/infrastructure/typeorm/repositories/typeorm-audit-log.repository';
import { CreateAuditLogEntry } from '../../../../audit-log/domain/services/audit-log-create';
import { AuditAction } from '../../../../audit-log/domain/enums/audit-action.enum';
import { AuditCategory } from '../../../../audit-log/domain/enums/audit-category.enum';
import { AuditLevel } from '../../../../audit-log/domain/enums/audit-level.enum';
import { CreateImapMailbox } from '../../../domain/services/mailbox-create-imap';
import { UpdateMailbox } from '../../../domain/services/mailbox-update';
import { DeleteMailbox } from '../../../domain/services/mailbox-delete';
import { Mailbox } from '../../../domain/entities/mailbox';
import { NestEventPublisher } from '../../../../shared/infrastructure/nest-event-publisher';
import { CreateMailboxRequest } from '../dto/create-mailbox.request';
import { TestMailboxSenderRequest, UpdateMailboxRequest } from '../dto/update-mailbox.request';
import { MailboxSendMode } from '../../../domain/enums/mailbox-send-mode.enum';
import { sameHost } from '../../../domain/entities/mailbox';
import { createSmtpTransport } from '../../../../email/domain/workspace-email-send';
import { TypeOrmWorkspaceEmailSenderRepository } from '../../../../workspace/infrastructure/typeorm/repositories/typeorm-workspace-email-sender.repository';
import { TestMailboxConnectionRequest } from '../dto/test-mailbox-connection.request';
import { connectionErrorDetail } from '../../../../shared/infrastructure/connection-error-detail';
import { connectionErrorKind } from '../../../../shared/infrastructure/connection-error-kind';
import { PASSWORD_REQUIRED, passwordForConnectionTest } from '../../../../shared/domain/stored-password';
import { parseReadFrom } from '../../../domain/mailbox-read-from';
import { TypeOrmTicketRepository } from '../../../../ticket/infrastructure/typeorm/repositories/typeorm-ticket.repository';
import { ApplyMailboxCustomerNoticesToOpenTickets } from '../../../../ticket/domain/services/ticket-customer-notices-apply-mailbox';
import { CustomerNotices, sameMutedNotices } from '../../../../ticket/domain/customer-notices';
import { imapConnectionOptions } from '../../../../shared/infrastructure/imap-connection-options';
import { MailFolderEntry, pickSentFolder } from '../../../domain/mailbox-sent-copy';

@Controller('workspaces/:slug/mailboxes')
export class MailboxController {
  constructor(
    @Inject() private readonly mailboxRepository: TypeOrmMailboxRepository,
    @Inject() private readonly workspaceRepository: TypeOrmWorkspaceRepository,
    @Inject() private readonly memberRepository: TypeOrmWorkspaceMemberRepository,
    @Inject() private readonly idGenerator: UlidGenerator,
    @Inject() private readonly auditLogRepository: TypeOrmAuditLogRepository,
    @Inject() private readonly eventPublisher: NestEventPublisher,
    @Inject() private readonly emailSenderRepository: TypeOrmWorkspaceEmailSenderRepository,
    @Inject() private readonly ticketRepository: TypeOrmTicketRepository,
  ) {}

  @Get()
  async list(@Param('slug') slug: string, @CurrentUser() user: AuthUser) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    await this.ensurePermission(workspaceId, user);

    const mailboxes = (await this.mailboxRepository.findAllByWorkspaceId(workspaceId)).filter((m) => m.type === MailboxType.IMAP);
    // One grouped count for the whole list: what "apply to open tickets" would change
    const openTickets = await this.ticketRepository.countOpenByMailbox(workspaceId);
    return mailboxes.map((m) => ({
      id: m.getId(),
      address: m.address,
      type: m.type,
      isActive: m.isActive,
      imapHost: m.imapHost,
      imapPort: m.imapPort,
      imapUser: m.imapUser,
      hasPassword: !!m.imapPass,
      // Saved encrypted, but the key changed: it has to be typed again
      passwordUnreadable: m.imapPassUnreadable,
      imapTls: m.imapTls,
      encryption: m.encryption,
      imapFolder: m.imapFolder,
      pollInterval: m.pollInterval,
      lastSyncAt: m.lastSyncAt,
      lastSyncDuration: m.lastSyncDuration,
      lastError: m.lastError,
      addressMode: m.addressMode,
      acceptedAddresses: m.acceptedAddresses,
      // The template for its new tickets: { muted: 'all' | kinds[] }
      customerNotices: m.customerNotices,
      readFrom: m.readFrom,
      pausedAt: m.pausedAt,
      postProcessAction: m.postProcessAction,
      postProcessFolder: m.postProcessFolder,
      // How replies to its tickets go out; never the SMTP password itself
      sendMode: m.sendMode,
      smtpHost: m.smtpHost,
      smtpPort: m.smtpPort,
      smtpUser: m.smtpUser,
      hasSmtpPassword: !!m.smtpPass,
      smtpPasswordUnreadable: m.smtpPassUnreadable,
      smtpEncryption: m.smtpEncryption,
      fromName: m.fromName,
      fromAddress: m.fromAddress,
      lastSendError: m.lastSendError,
      lastSendErrorAt: m.lastSendErrorAt,
      catchAllRemoved: m.catchAllRemoved,
      replyFromAlias: m.replyFromAlias,
      // A copy of what it sends in its Sent folder; null folder: detected
      saveSentCopy: m.saveSentCopy,
      sentFolder: m.sentFolder,
      lastSentCopyError: m.lastSentCopyError,
      lastSentCopyErrorAt: m.lastSentCopyErrorAt,
      openTicketCount: openTickets.get(m.getId()) ?? 0,
    }));
  }

  @Post()
  async create(
    @Param('slug') slug: string,
    @Body() body: CreateMailboxRequest,
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    await this.ensurePermission(workspaceId, user);

    const service = new CreateImapMailbox(this.idGenerator, this.mailboxRepository);
    const mailbox = await service.execute({
      workspaceId,
      address: body.address,
      imapHost: body.imapHost,
      imapPort: body.imapPort,
      imapUser: body.imapUser,
      imapPass: body.imapPass,
      imapTls: body.imapTls,
      encryption: body.encryption,
      imapFolder: body.imapFolder,
      pollInterval: body.pollInterval,
      addressMode: body.addressMode,
      acceptedAddresses: body.acceptedAddresses,
      customerNotices: body.customerNotices,
      readFrom: parseReadFrom(body.readFrom) ?? null,
      startPaused: body.startPaused,
      postProcessAction: body.postProcessAction,
      postProcessFolder: body.postProcessFolder,
      // Saved with it, not by a later edit: an active mailbox starts reading (and replying) right away
      sendMode: body.sendMode,
      smtpHost: body.smtpHost,
      smtpPort: body.smtpPort,
      smtpUser: body.smtpUser,
      smtpPass: body.smtpPass,
      smtpEncryption: body.smtpEncryption,
      fromName: body.fromName,
      fromAddress: body.fromAddress,
      replyFromAlias: body.replyFromAlias,
      // Absent: the domain decides by how it sends (defaultSaveSentCopy)
      saveSentCopy: body.saveSentCopy,
      sentFolder: body.sentFolder,
    }).catch(async (err: unknown) => {
      // Recorded after the permission check, so only a member allowed to try leaves this entry
      await new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository).execute({
        action: AuditAction.MAILBOX_CREATE_FAILED,
        entityType: 'mailbox',
        entityId: workspaceId,
        userId: user.userId,
        workspaceId,
        metadata: { address: body.address, imapHost: body.imapHost, imapPort: body.imapPort, error: err instanceof Error ? err.message : String(err) },
        category: AuditCategory.CONFIG,
        level: AuditLevel.WARNING,
        source: 'ui',
      }).catch(() => undefined);
      throw err;
    });

    const auditLog = new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository);
    await auditLog.execute({
      action: AuditAction.MAILBOX_CREATED,
      entityType: 'mailbox',
      entityId: mailbox.getId(),
      userId: user.userId,
      workspaceId: workspaceId,
      metadata: {
        address: mailbox.address,
        type: mailbox.type,
        imapHost: mailbox.imapHost,
        imapFolder: mailbox.imapFolder,
        pollInterval: mailbox.pollInterval,
        addressMode: mailbox.addressMode,
        acceptedAddresses: mailbox.acceptedAddresses,
        isActive: mailbox.isActive,
        readFrom: mailbox.readFrom?.toISOString() ?? null,
        customerNotices: mailbox.customerNotices,
        sendMode: mailbox.sendMode,
        smtpHost: mailbox.smtpHost,
        smtpPort: mailbox.smtpPort,
        smtpUser: mailbox.smtpUser,
        smtpEncryption: mailbox.smtpEncryption,
        fromName: mailbox.fromName,
        fromAddress: mailbox.fromAddress,
        replyFromAlias: mailbox.replyFromAlias,
        saveSentCopy: mailbox.saveSentCopy,
        sentFolder: mailbox.sentFolder,
        // Never the password itself: only whether the IMAP one is used instead
        ...(mailbox.smtpHost && { smtpUsesImapPassword: mailbox.reusesImapPassword() }),
      },
      category: AuditCategory.CONFIG,
      level: AuditLevel.INFO,
      source: 'ui',
    });
    // An active mailbox starts reading now, not at the next refresh of the pollers
    this.eventPublisher.emit('mailbox.saved', { mailboxId: mailbox.getId() });

    return {
      id: mailbox.getId(),
      address: mailbox.address,
      type: mailbox.type,
      isActive: mailbox.isActive,
    };
  }

  @Patch(':mailboxId')
  async update(
    @Param('slug') slug: string,
    @Param('mailboxId') mailboxId: string,
    @Body() body: UpdateMailboxRequest,
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    await this.ensurePermission(workspaceId, user);

    const existing = await this.mailboxRepository.findById(mailboxId);
    if (!existing || existing.workspaceId !== workspaceId) {
      throw new EntityNotFoundError('Mailbox not found');
    }
    // Copied before the edit: the comparison and the audit below must not see the saved values, also
    // when the repository hands back the same object it then saves
    const existingNotices: CustomerNotices = { ...existing.customerNotices };
    const before = {
      imapHost: existing.imapHost,
      imapFolder: existing.imapFolder,
      pollInterval: existing.pollInterval,
      addressMode: existing.addressMode,
      acceptedAddresses: [...(existing.acceptedAddresses ?? [])],
      isActive: existing.isActive,
      sendMode: existing.sendMode,
      smtpHost: existing.smtpHost,
      smtpPort: existing.smtpPort,
      smtpUser: existing.smtpUser,
      smtpEncryption: existing.smtpEncryption,
      fromName: existing.fromName,
      fromAddress: existing.fromAddress,
      replyFromAlias: existing.replyFromAlias,
      saveSentCopy: existing.saveSentCopy,
      sentFolder: existing.sentFolder,
      readFrom: existing.readFrom?.toISOString() ?? null,
      pausedAt: existing.pausedAt?.toISOString() ?? null,
      customerNotices: existingNotices,
    };

    if (body.postProcessAction === 'move' && body.postProcessFolder) {
      await this.ensureImapFolder(existing, body.postProcessFolder);
    }

    const service = new UpdateMailbox(this.mailboxRepository, this.emailSenderRepository);
    const mailbox = await service.execute({
      id: mailboxId,
      workspaceId,
      address: body.address,
      isActive: body.isActive,
      imapHost: body.imapHost,
      imapPort: body.imapPort,
      imapUser: body.imapUser,
      imapPass: body.imapPass,
      imapTls: body.imapTls,
      encryption: body.encryption,
      imapFolder: body.imapFolder,
      pollInterval: body.pollInterval,
      addressMode: body.addressMode,
      acceptedAddresses: body.acceptedAddresses,
      customerNotices: body.customerNotices,
      readFrom: parseReadFrom(body.readFrom),
      postProcessAction: body.postProcessAction,
      postProcessFolder: body.postProcessFolder,
      sendMode: body.sendMode,
      smtpHost: body.smtpHost,
      smtpPort: body.smtpPort,
      smtpUser: body.smtpUser,
      smtpPass: body.smtpPass,
      smtpEncryption: body.smtpEncryption,
      fromName: body.fromName,
      fromAddress: body.fromAddress,
      replyFromAlias: body.replyFromAlias,
      saveSentCopy: body.saveSentCopy,
      sentFolder: body.sentFolder,
    });

    // Asked for with the change: its open tickets take the new choice too; closed ones never do
    const noticesChanged = !sameMutedNotices(existingNotices, mailbox.customerNotices);
    const applied = body.applyToOpenTickets === true && noticesChanged;
    const ticketsChanged = applied
      ? await new ApplyMailboxCustomerNoticesToOpenTickets(this.ticketRepository).execute({
        workspaceId,
        mailbox: { id: mailbox.getId(), address: mailbox.address, customerNotices: mailbox.customerNotices },
      })
      : 0;

    const auditLog = new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository);
    await auditLog.execute({
      action: AuditAction.MAILBOX_UPDATED,
      entityType: 'mailbox',
      entityId: mailbox.getId(),
      userId: user.userId,
      workspaceId: workspaceId,
      metadata: {
        address: mailbox.address,
        before,
        after: {
          imapHost: mailbox.imapHost,
          imapFolder: mailbox.imapFolder,
          pollInterval: mailbox.pollInterval,
          addressMode: mailbox.addressMode,
          acceptedAddresses: mailbox.acceptedAddresses,
          isActive: mailbox.isActive,
          sendMode: mailbox.sendMode,
          smtpHost: mailbox.smtpHost,
          smtpPort: mailbox.smtpPort,
          smtpUser: mailbox.smtpUser,
          smtpEncryption: mailbox.smtpEncryption,
          fromName: mailbox.fromName,
          fromAddress: mailbox.fromAddress,
          replyFromAlias: mailbox.replyFromAlias,
          saveSentCopy: mailbox.saveSentCopy,
          sentFolder: mailbox.sentFolder,
          readFrom: mailbox.readFrom?.toISOString() ?? null,
          pausedAt: mailbox.pausedAt?.toISOString() ?? null,
          customerNotices: mailbox.customerNotices,
        },
        // Never the password itself: only that it changed, and whether the IMAP one is used instead
        ...(body.smtpPass !== undefined && { smtpPasswordChanged: true, smtpUsesImapPassword: mailbox.reusesImapPassword() }),
        ...(applied && { applyToOpenTickets: true, ticketsChanged }),
      },
      category: AuditCategory.CONFIG,
      level: AuditLevel.INFO,
      source: 'ui',
    });
    // A new "read from" or pause takes effect now, not at the next refresh of the pollers
    this.eventPublisher.emit('mailbox.saved', { mailboxId: mailbox.getId() });

    return {
      id: mailbox.getId(),
      address: mailbox.address,
      type: mailbox.type,
      isActive: mailbox.isActive,
      // How many open tickets took the new customer emails choice; 0 when none were asked to
      ticketsChanged,
    };
  }

  @Post('test-connection')
  async testConnection(
    @Param('slug') slug: string,
    @Body() body: TestMailboxConnectionRequest,
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    await this.ensurePermission(workspaceId, user);

    // Only a mailbox of this workspace lends its saved password
    const found = body.mailboxId ? await this.mailboxRepository.findById(body.mailboxId) : null;
    const existing = found?.workspaceId === workspaceId ? found : null;
    const password = passwordForConnectionTest(
      { host: body.imapHost, user: body.imapUser, password: body.imapPass },
      existing && { host: existing.imapHost, user: existing.imapUser, password: existing.imapPass },
    );
    if (!password) return { ...PASSWORD_REQUIRED, folders: [], sentFolder: null };

    try {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const { ImapFlow } = require('imapflow');

      const client = new ImapFlow(imapConnectionOptions({
        host: body.imapHost,
        port: body.imapPort,
        user: body.imapUser,
        pass: password,
        encryption: body.encryption,
        tls: body.imapTls,
      }));

      client.on('error', () => {});

      await client.connect();

      const folders: string[] = [];
      const mailboxes: MailFolderEntry[] = await client.list();
      for (const mb of mailboxes) {
        folders.push(mb.path);
      }
      // The folder the server marks as Sent, so the settings can show which one is detected
      const sentFolder = pickSentFolder(mailboxes);

      try { await client.logout(); } catch { /* ignore */ }

      const auditLog = new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository);
      await auditLog.execute({
        action: AuditAction.MAILBOX_TEST_CONNECTION,
        entityType: 'mailbox',
        entityId: body.mailboxId ?? workspaceId,
        userId: user.userId,
        workspaceId,
        metadata: { host: body.imapHost, port: body.imapPort, success: true },
        category: AuditCategory.CONFIG,
        level: AuditLevel.INFO,
        source: 'ui',
      });

      return { success: true, folders, sentFolder };
    } catch (err) {
      const msg = connectionErrorDetail(err);
      const errorCode = connectionErrorKind(err);

      const auditLog = new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository);
      await auditLog.execute({
        action: AuditAction.MAILBOX_TEST_CONNECTION,
        entityType: 'mailbox',
        entityId: body.mailboxId ?? workspaceId,
        userId: user.userId,
        workspaceId,
        metadata: { host: body.imapHost, port: body.imapPort, success: false, error: msg, errorCode },
        category: AuditCategory.CONFIG,
        level: AuditLevel.WARNING,
        source: 'ui',
      });

      return { success: false, error: msg, errorCode, folders: [], sentFolder: null };
    }
  }

  /**
   * Checks the way a mailbox would send: signs in to its SMTP server (no email is sent), or, when
   * it replies as the workspace sender, says whether the workspace has one: without it, it sends nothing.
   */
  @Post('test-sender')
  async testSender(
    @Param('slug') slug: string,
    @Body() body: TestMailboxSenderRequest,
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    await this.ensurePermission(workspaceId, user);

    // The way that is gone, or one never known, is refused as saving it would be
    if (!(Object.values(MailboxSendMode) as string[]).includes(body.sendMode)) {
      return body.sendMode === 'workspace-as-address'
        ? { success: false, error: 'This way of sending no longer exists: reply with the address\'s own account or as the workspace sender', errorCode: 'send-mode-removed' }
        : { success: false, error: 'Unknown way of sending', errorCode: 'unknown-send-mode' };
    }
    if (body.sendMode !== MailboxSendMode.OWN_SMTP) {
      const workspaceSender = await this.emailSenderRepository.findByWorkspaceId(workspaceId);
      if (!workspaceSender?.hasServer()) {
        return { success: false, error: 'The workspace has no sender: set it up first, or let this address reply with its own account', errorCode: 'no-workspace-sender' };
      }
      return { success: true };
    }
    if (!body.smtpHost || !body.smtpPort) return { success: false, error: 'Fill in the outgoing server and its port', errorCode: 'missing-settings' };

    // Only a mailbox of this workspace lends its saved password, and only to the server it is for
    const found = body.mailboxId ? await this.mailboxRepository.findById(body.mailboxId) : null;
    const existing = found?.workspaceId === workspaceId ? found : null;
    // An empty password (as an empty user) means "the receiving account": never a saved SMTP one
    const useReceivingAccount = body.smtpPass === '';
    const user_ = (useReceivingAccount ? '' : body.smtpUser || existing?.smtpUser) || body.imapUser || existing?.imapUser || existing?.address || '';
    let password = useReceivingAccount ? null : passwordForConnectionTest(
      { host: body.smtpHost, user: user_, password: body.smtpPass },
      existing && { host: existing.smtpHost, user: existing.smtpUser || existing.imapUser, password: existing.smtpPass },
    );
    // The IMAP password, only for SMTP on the same server as IMAP
    if (!password && existing?.imapPass && sameHost(body.smtpHost, existing.imapHost) && sameHost(body.smtpHost, body.imapHost ?? existing.imapHost)) {
      password = existing.imapPass;
    }
    if (!password) return { ...PASSWORD_REQUIRED };

    const encryption = body.smtpEncryption ?? 'tls';
    try {
      await createSmtpTransport({ host: body.smtpHost, port: body.smtpPort, user: user_, pass: password, secure: body.smtpPort === 465, encryption }).verify();
      await this.recordSenderTest(workspaceId, user.userId, body, true);
      return { success: true };
    } catch (err) {
      const error = connectionErrorDetail(err);
      const errorCode = connectionErrorKind(err);
      await this.recordSenderTest(workspaceId, user.userId, body, false, error, errorCode);
      return { success: false, error, errorCode };
    }
  }

  private async recordSenderTest(workspaceId: string, userId: string, body: TestMailboxSenderRequest, success: boolean, error?: string, errorCode?: string) {
    await new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository).execute({
      action: AuditAction.MAILBOX_TEST_CONNECTION,
      entityType: 'mailbox',
      entityId: body.mailboxId ?? workspaceId,
      userId,
      workspaceId,
      metadata: { kind: 'smtp', host: body.smtpHost, port: body.smtpPort, success, ...(error && { error, errorCode }) },
      category: AuditCategory.CONFIG,
      level: success ? AuditLevel.INFO : AuditLevel.WARNING,
      source: 'ui',
    });
  }

  @Delete(':mailboxId')
  async remove(
    @Param('slug') slug: string,
    @Param('mailboxId') mailboxId: string,
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    await this.ensurePermission(workspaceId, user);

    const existing = await this.mailboxRepository.findById(mailboxId);
    if (!existing || existing.workspaceId !== workspaceId) {
      throw new EntityNotFoundError('Mailbox not found');
    }

    const service = new DeleteMailbox(this.mailboxRepository, this.emailSenderRepository);
    const { workspaceSenderCopied } = await service.execute(mailboxId);
    this.eventPublisher.emit('mailbox.deleted', { mailboxId });

    const auditLog = new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository);
    await auditLog.execute({
      action: AuditAction.MAILBOX_DELETED,
      entityType: 'mailbox',
      entityId: mailboxId,
      userId: user.userId,
      workspaceId: workspaceId,
      metadata: { address: existing.address, ...(workspaceSenderCopied && { workspaceSenderCopied: true }) },
      category: AuditCategory.CONFIG,
      level: AuditLevel.INFO,
      source: 'ui',
    });
    if (workspaceSenderCopied) {
      // The workspace sender changed too: from the mailbox to a copy of its server. Never the password
      await auditLog.execute({
        action: AuditAction.EMAIL_SENDER_CONFIGURED,
        entityType: 'email-sender',
        entityId: workspaceId,
        userId: user.userId,
        workspaceId,
        metadata: {
          reason: 'linked-mailbox-deleted',
          smtpHost: existing.smtpHost,
          smtpFrom: existing.address,
          before: { mailbox: existing.address },
          after: { mailbox: null, smtpHost: existing.smtpHost, smtpPort: existing.smtpPort, smtpFrom: existing.address, encryption: existing.smtpEncryption ?? 'tls', fromName: existing.fromName, fromEmail: existing.address },
        },
        category: AuditCategory.CONFIG,
        level: AuditLevel.INFO,
        source: 'ui',
      });
    }
  }

  private async resolveWorkspaceId(slug: string): Promise<string> {
    const workspace = await this.workspaceRepository.findBySlug(slug);
    if (!workspace) throw new EntityNotFoundError('Workspace not found');
    return workspace.getId();
  }

  private async ensureImapFolder(mailbox: Mailbox, folderName: string): Promise<void> {
    if (!mailbox.imapHost || !mailbox.imapUser || !mailbox.imapPass) {
      throw new BadRequestException('IMAP credentials are required to validate the folder');
    }

    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { ImapFlow } = require('imapflow');
    const client = new ImapFlow(imapConnectionOptions({
      host: mailbox.imapHost,
      port: mailbox.imapPort,
      user: mailbox.imapUser,
      pass: mailbox.imapPass,
      encryption: mailbox.encryption ?? 'tls',
    }));

    try {
      await client.connect();
      const list = await client.list();
      const exists = list.some((f: any) => f.path === folderName);

      if (!exists) {
        try {
          await client.mailboxCreate(folderName);
        } catch {
          throw new BadRequestException(
            `Folder "${folderName}" not found and could not be created automatically. Please create it manually in your email provider.`,
          );
        }
      }
    } catch (err) {
      if (err instanceof BadRequestException) throw err;
      throw new BadRequestException(`Could not connect to IMAP server to validate folder: ${connectionErrorDetail(err)}`);
    } finally {
      try { await client.logout(); } catch {}
    }
  }

  private async ensurePermission(workspaceId: string, user: AuthUser) {
    const ensurePermission = new EnsureWorkspacePermission(this.memberRepository);
    await ensurePermission.execute({
      workspaceId,
      userId: user.userId,
      permission: PERMISSIONS.WORKSPACE_SETTINGS_MANAGE,
      isSystemAdmin: user.isSystemAdmin,
    });
  }
}
