import { IdGenerator } from '../../../shared/domain/id-generator';
import { WorkspaceTicketStatus } from '../entities/workspace-ticket-status';
import { WorkspaceTicketStatusRepository } from '../repositories/workspace-ticket-status.repository';
import { DEFAULT_TICKET_STATUSES } from '../default-ticket-statuses';
import { builtInStatusName } from '../ticket-status-public-name';

/**
 * Gives a workspace the default status of every behaviour it lacks; one that has them all is left
 * as it is, so it can run again. They are named in the workspace's language (English when the app
 * is not written in it), with their names in every other language as translations.
 */
export class SeedDefaultTicketStatuses {
  constructor(
    private readonly idGenerator: IdGenerator,
    private readonly repository: WorkspaceTicketStatusRepository,
  ) {}

  async execute(workspaceId: string): Promise<WorkspaceTicketStatus[]> {
    const existing = await this.repository.findByWorkspaceId(workspaceId);
    const covered = new Set(existing.filter((s) => s.isDefault).map((s) => s.behaviour));
    if (DEFAULT_TICKET_STATUSES.every((def) => covered.has(def.behaviour))) return [];
    const language = await this.repository.findWorkspaceLanguage(workspaceId);
    const statuses = DEFAULT_TICKET_STATUSES
      .filter((def) => !covered.has(def.behaviour))
      .map((def) => new WorkspaceTicketStatus({
        id: this.idGenerator.create(),
        workspaceId,
        behaviour: def.behaviour,
        ...builtInStatusName(def.behaviour, language),
        color: def.color,
        position: def.position,
        isDefault: true,
        isActive: true,
        isSystem: true,
      }));
    if (statuses.length) await this.repository.createMany(statuses);
    return statuses;
  }
}
