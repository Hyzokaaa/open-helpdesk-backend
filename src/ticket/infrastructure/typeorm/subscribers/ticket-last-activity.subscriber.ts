import { Injectable } from '@nestjs/common';
import { DataSource, EntitySubscriberInterface, InsertEvent } from 'typeorm';
import { AuditLogEntryModel } from '../../../../audit-log/infrastructure/typeorm/models/audit-log-entry.model';

/**
 * A ticket's last activity is the last thing a person did on it, as its history records it: every
 * action on a ticket (opening, answering, editing, moving, attaching…) writes a history entry with
 * its author, so following the history keeps the date right for actions added later too, and an
 * internal write to the ticket (an AI cache, a flag) does not count.
 *
 * It runs inside the insert's own transaction, so the date and the entry go together. Only forwards:
 * an entry dated earlier (an import keeping its dates) leaves a later activity as it is. Plain SQL,
 * so the ticket's updatedAt stays as it was.
 */
@Injectable()
export class TicketLastActivitySubscriber implements EntitySubscriberInterface<AuditLogEntryModel> {
  constructor(dataSource: DataSource) {
    dataSource.subscribers.push(this);
  }

  listenTo() {
    return AuditLogEntryModel;
  }

  async afterInsert(event: InsertEvent<AuditLogEntryModel>): Promise<void> {
    const entry = event.entity;
    if (!entry || entry.entityType !== 'ticket' || !entry.userId || !entry.entityId) return;
    const at = entry.createdAt ?? new Date();
    await event.manager.query(
      `UPDATE tickets SET "lastActivityAt" = $1 WHERE id = $2 AND "lastActivityAt" < $1`,
      [at, entry.entityId],
    );
  }
}
