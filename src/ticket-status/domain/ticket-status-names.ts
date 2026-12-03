import { WorkspaceTicketStatusRepository } from './repositories/workspace-ticket-status.repository';
import { LocalizedName } from '../../shared/domain/localized-name';

/**
 * The names notices give a ticket's statuses: each channel reads them in its reader's language
 * (`nameIn`). A built-in status has a name in every language; one an admin wrote reads the same in
 * all. Null for a status that no longer exists: the channel words its behaviour.
 */
export class TicketStatusNames {
  constructor(private readonly repository: WorkspaceTicketStatusRepository) {}

  async nameOf(statusId: string | null | undefined): Promise<LocalizedName | null> {
    if (!statusId) return null;
    const status = await this.repository.findById(statusId);
    return status ? { name: status.name, translations: status.translations } : null;
  }
}
