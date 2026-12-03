import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { WorkspaceEmailSender } from '../../../domain/entities/workspace-email-sender';
import { WorkspaceEmailSenderRepository } from '../../../domain/repositories/workspace-email-sender.repository';
import { WorkspaceEmailSenderModel } from '../models/workspace-email-sender.model';
import { EnvSecretCipher } from '../../../../shared/infrastructure/aes-secret-cipher';
import { readStoredSecret, writeStoredSecret } from '../../../../shared/domain/stored-secret';
import { TypeOrmMailboxRepository } from '../../../../mailbox/infrastructure/typeorm/repositories/typeorm-mailbox.repository';
import { attachLinkedMailbox } from '../../../domain/workspace-email-sender-mailbox';

@Injectable()
export class TypeOrmWorkspaceEmailSenderRepository implements WorkspaceEmailSenderRepository {
  constructor(
    @InjectRepository(WorkspaceEmailSenderModel)
    private readonly repository: Repository<WorkspaceEmailSenderModel>,
    private readonly cipher: EnvSecretCipher,
    /** Loads the mailbox a sender is linked to, with its passwords readable, on every read. */
    private readonly mailboxes: TypeOrmMailboxRepository,
  ) {}

  async create(sender: WorkspaceEmailSender): Promise<void> {
    await this.repository.save(this.toModel(sender));
  }

  async findByWorkspaceId(workspaceId: string): Promise<WorkspaceEmailSender | null> {
    const model = await this.repository.findOneBy({ workspaceId });
    if (!model) return null;
    const sender = this.toDomain(model);
    // Its current settings, read now: a change on the mailbox counts for the sender at once
    if (sender.mailboxId) attachLinkedMailbox(sender, await this.mailboxes.findById(sender.mailboxId));
    return sender;
  }

  async update(sender: WorkspaceEmailSender): Promise<void> {
    await this.repository.save(this.toModel(sender));
  }

  async delete(workspaceId: string): Promise<void> {
    await this.repository.delete({ workspaceId });
  }

  private toDomain(model: WorkspaceEmailSenderModel): WorkspaceEmailSender {
    const smtpPass = readStoredSecret(this.cipher, model.smtpPass);
    return new WorkspaceEmailSender({
      id: model.id,
      workspaceId: model.workspaceId,
      smtpHost: model.smtpHost,
      smtpPort: model.smtpPort,
      smtpUser: model.smtpUser,
      smtpPass: smtpPass.value ?? '',
      smtpPassUnreadable: smtpPass.unreadable,
      smtpFrom: model.smtpFrom,
      encryption: model.encryption,
      fromName: model.fromName,
      fromEmail: model.fromEmail,
      mailboxId: model.mailboxId ?? null,
    });
  }

  private toModel(sender: WorkspaceEmailSender): WorkspaceEmailSenderModel {
    const model = new WorkspaceEmailSenderModel();
    model.id = sender.getId();
    model.workspaceId = sender.workspaceId;
    model.smtpHost = sender.smtpHost;
    model.smtpPort = sender.smtpPort;
    model.smtpUser = sender.smtpUser;
    // An unreadable password nobody replaced stays as it was saved, in case the old key comes back
    if (!(sender.smtpPassUnreadable && !sender.smtpPass)) model.smtpPass = writeStoredSecret(this.cipher, sender.smtpPass) as string;
    model.smtpFrom = sender.smtpFrom;
    model.encryption = sender.encryption;
    model.fromName = sender.fromName;
    model.fromEmail = sender.fromEmail;
    // Only the id: the mailbox itself is never written through the sender
    model.mailboxId = sender.mailboxId;
    return model;
  }
}
