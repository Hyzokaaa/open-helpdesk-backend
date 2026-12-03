import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SharedModule } from '../shared/shared.module';
import { WorkspaceModule } from '../workspace/workspace.module';
import { AuditLogModule } from '../audit-log/audit-log.module';
import { MailboxModel } from './infrastructure/typeorm/models/mailbox.model';
import { TypeOrmMailboxRepository } from './infrastructure/typeorm/repositories/typeorm-mailbox.repository';
import { MailboxController } from './infrastructure/nest/controllers/mailbox.controller';
import { TicketModel } from '../ticket/infrastructure/typeorm/models/ticket.model';
import { TypeOrmTicketRepository } from '../ticket/infrastructure/typeorm/repositories/typeorm-ticket.repository';
import { ImapSentCopyStore } from './infrastructure/imap/imap-sent-copy-store';

@Module({
  // The ticket repository is provided here, as AttachmentModule does, rather than importing
  // TicketModule: TicketModule reaches back to this module through WorkspaceModule
  imports: [SharedModule, forwardRef(() => WorkspaceModule), AuditLogModule, TypeOrmModule.forFeature([MailboxModel, TicketModel])],
  controllers: [MailboxController],
  providers: [
    TypeOrmMailboxRepository,
    TypeOrmTicketRepository,
    // One for the whole app: it holds the per-mailbox queues and their IMAP connections
    { provide: ImapSentCopyStore, useFactory: () => new ImapSentCopyStore() },
  ],
  exports: [TypeOrmMailboxRepository, ImapSentCopyStore],
})
export class MailboxModule {}
