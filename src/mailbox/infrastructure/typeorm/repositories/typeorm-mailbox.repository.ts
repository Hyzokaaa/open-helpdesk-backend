import { MailboxSendMode } from '../../../domain/enums/mailbox-send-mode.enum';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Mailbox } from '../../../domain/entities/mailbox';
import { MailboxRepository, MailboxSyncState } from '../../../domain/repositories/mailbox.repository';
import { MailboxType } from '../../../domain/enums/mailbox-type.enum';
import { MailboxModel } from '../models/mailbox.model';
import { EnvSecretCipher } from '../../../../shared/infrastructure/aes-secret-cipher';
import { readStoredSecret, writeStoredSecret } from '../../../../shared/domain/stored-secret';
import { cleanCustomerNotices } from '../../../../ticket/domain/customer-notices';

@Injectable()
export class TypeOrmMailboxRepository implements MailboxRepository {
  constructor(
    @InjectRepository(MailboxModel)
    private readonly repository: Repository<MailboxModel>,
    private readonly cipher: EnvSecretCipher,
  ) {}

  async create(mailbox: Mailbox): Promise<void> {
    const model = this.toModel(mailbox);
    await this.repository.save(model);
  }

  async findById(id: string): Promise<Mailbox | null> {
    const model = await this.repository.findOneBy({ id });
    return model ? this.toDomain(model) : null;
  }

  async findByAddress(address: string): Promise<Mailbox | null> {
    const model = await this.repository.findOneBy({ address });
    return model ? this.toDomain(model) : null;
  }

  async findByWorkspaceId(workspaceId: string): Promise<Mailbox | null> {
    const model = await this.repository.findOneBy({ workspaceId });
    return model ? this.toDomain(model) : null;
  }

  async findAllByWorkspaceId(workspaceId: string): Promise<Mailbox[]> {
    const models = await this.repository.findBy({ workspaceId });
    return models.map((m) => this.toDomain(m));
  }

  async findAllByType(type: MailboxType): Promise<Mailbox[]> {
    const models = await this.repository.find({
      where: { type, isActive: true },
    });
    return models.map((m) => this.toDomain(m));
  }

  async update(mailbox: Mailbox): Promise<void> {
    const model = this.toModel(mailbox);
    await this.repository.save(model);
  }

  async updateSyncState(id: string, state: MailboxSyncState): Promise<void> {
    await this.repository.update(id, state);
  }

  async updateSendState(id: string, state: { lastSendError: string | null; lastSendErrorAt: Date | null }): Promise<void> {
    await this.repository.update(id, state);
  }

  async updateSentCopyState(id: string, state: { lastSentCopyError: string | null; lastSentCopyErrorAt: Date | null }): Promise<void> {
    await this.repository.update(id, state);
  }

  async delete(id: string): Promise<void> {
    await this.repository.delete(id);
  }

  private toDomain(model: MailboxModel): Mailbox {
    const imapPass = readStoredSecret(this.cipher, model.imapPass);
    const smtpPass = readStoredSecret(this.cipher, model.smtpPass);
    return new Mailbox({
      id: model.id,
      address: model.address,
      workspaceId: model.workspaceId,
      isActive: model.isActive,
      type: model.type as MailboxType,
      imapHost: model.imapHost,
      imapPort: model.imapPort,
      imapUser: model.imapUser,
      imapPass: imapPass.value,
      imapPassUnreadable: imapPass.unreadable,
      imapTls: model.imapTls,
      encryption: model.encryption,
      imapFolder: model.imapFolder,
      pollInterval: model.pollInterval,
      lastSyncAt: model.lastSyncAt,
      lastSyncDuration: model.lastSyncDuration,
      lastError: model.lastError,
      addressMode: model.addressMode,
      acceptedAddresses: model.acceptedAddresses,
      // A template: only what is muted, never who set it
      customerNotices: { muted: cleanCustomerNotices(model.customerNotices).muted },
      readFrom: model.readFrom ?? null,
      pausedAt: model.pausedAt ?? null,
      postProcessAction: model.postProcessAction,
      postProcessFolder: model.postProcessFolder,
      sendMode: (model.sendMode as MailboxSendMode) ?? MailboxSendMode.WORKSPACE,
      smtpHost: model.smtpHost,
      smtpPort: model.smtpPort,
      smtpUser: model.smtpUser,
      smtpPass: smtpPass.value,
      smtpPassUnreadable: smtpPass.unreadable,
      smtpEncryption: model.smtpEncryption,
      fromName: model.fromName,
      fromAddress: model.fromAddress ?? null,
      lastSendError: model.lastSendError,
      lastSendErrorAt: model.lastSendErrorAt,
      catchAllRemoved: model.catchAllRemoved ?? false,
      replyFromAlias: model.replyFromAlias ?? true,
      saveSentCopy: model.saveSentCopy ?? false,
      sentFolder: model.sentFolder ?? null,
      lastSentCopyError: model.lastSentCopyError ?? null,
      lastSentCopyErrorAt: model.lastSentCopyErrorAt ?? null,
      createdAt: model.createdAt ?? null,
    });
  }

  private toModel(mailbox: Mailbox): MailboxModel {
    const model = new MailboxModel();
    model.id = mailbox.getId();
    model.address = mailbox.address;
    model.workspaceId = mailbox.workspaceId;
    model.isActive = mailbox.isActive;
    model.type = mailbox.type;
    model.imapHost = mailbox.imapHost;
    model.imapPort = mailbox.imapPort;
    model.imapUser = mailbox.imapUser;
    // An unreadable password nobody replaced stays as it was saved, in case the old key comes back
    if (!(mailbox.imapPassUnreadable && !mailbox.imapPass)) model.imapPass = writeStoredSecret(this.cipher, mailbox.imapPass);
    model.imapTls = mailbox.imapTls;
    model.encryption = mailbox.encryption;
    model.imapFolder = mailbox.imapFolder;
    model.pollInterval = mailbox.pollInterval;
    model.lastSyncAt = mailbox.lastSyncAt;
    model.lastSyncDuration = mailbox.lastSyncDuration;
    model.lastError = mailbox.lastError;
    model.addressMode = mailbox.addressMode;
    model.acceptedAddresses = mailbox.acceptedAddresses;
    model.customerNotices = { muted: mailbox.customerNotices.muted };
    model.readFrom = mailbox.readFrom;
    model.pausedAt = mailbox.pausedAt;
    model.postProcessAction = mailbox.postProcessAction;
    model.postProcessFolder = mailbox.postProcessFolder;
    model.sendMode = mailbox.sendMode;
    model.smtpHost = mailbox.smtpHost;
    model.smtpPort = mailbox.smtpPort;
    model.smtpUser = mailbox.smtpUser;
    if (!(mailbox.smtpPassUnreadable && !mailbox.smtpPass)) model.smtpPass = writeStoredSecret(this.cipher, mailbox.smtpPass);
    model.smtpEncryption = mailbox.smtpEncryption;
    model.fromName = mailbox.fromName;
    model.fromAddress = mailbox.fromAddress;
    model.lastSendError = mailbox.lastSendError;
    model.lastSendErrorAt = mailbox.lastSendErrorAt;
    model.catchAllRemoved = mailbox.catchAllRemoved;
    model.replyFromAlias = mailbox.replyFromAlias;
    model.saveSentCopy = mailbox.saveSentCopy;
    model.sentFolder = mailbox.sentFolder;
    model.lastSentCopyError = mailbox.lastSentCopyError;
    model.lastSentCopyErrorAt = mailbox.lastSentCopyErrorAt;
    return model;
  }
}
