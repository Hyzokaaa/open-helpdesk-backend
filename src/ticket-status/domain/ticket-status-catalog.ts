import { ConflictError, DomainValidationError } from '../../shared/domain/errors';
import { IdGenerator } from '../../shared/domain/id-generator';
import { TicketStatus } from '../../ticket/domain/enums/ticket-status.enum';
import { WorkspaceTicketStatus } from './entities/workspace-ticket-status';
import { WorkspaceTicketStatusRepository } from './repositories/workspace-ticket-status.repository';
import { SeedDefaultTicketStatuses } from './services/ticket-status-seed';

/** What a request says about the status it wants: a concrete one, a behaviour, or both. */
export interface TicketStatusRequest {
  status?: TicketStatus;
  statusId?: string;
}

/**
 * The statuses a workspace's tickets can take. Every action that moves a ticket by behaviour (the
 * queue, work, resolved) lands on that behaviour's default status from here.
 */
export class TicketStatusCatalog {
  constructor(
    private readonly repository: WorkspaceTicketStatusRepository,
    /** Only for a workspace made without its statuses, which gets them on first use. */
    private readonly idGenerator: IdGenerator,
  ) {}

  async defaultFor(workspaceId: string, behaviour: TicketStatus): Promise<WorkspaceTicketStatus> {
    const found = await this.repository.findDefault(workspaceId, behaviour);
    if (found) return found;

    await this.seed(workspaceId);
    const seeded = await this.repository.findDefault(workspaceId, behaviour);
    if (!seeded) throw new Error(`Workspace ${workspaceId} has no default '${behaviour}' ticket status`);
    return seeded;
  }

  /** All the workspace's statuses, by position, with the default of every behaviour. */
  async all(workspaceId: string): Promise<WorkspaceTicketStatus[]> {
    const statuses = await this.repository.findByWorkspaceId(workspaceId);
    const covered = new Set(statuses.filter((s) => s.isDefault).map((s) => s.behaviour));
    if (Object.values(TicketStatus).every((b) => covered.has(b))) return statuses;

    await this.seed(workspaceId);
    return this.repository.findByWorkspaceId(workspaceId);
  }

  /**
   * A workspace created by a path that does not seed them (cloud's signup, say) gets them now.
   * Two requests may race to do it: the loser's insert fails and both read the winner's.
   */
  private async seed(workspaceId: string): Promise<void> {
    try {
      await new SeedDefaultTicketStatuses(this.idGenerator, this.repository).execute(workspaceId);
    } catch (error) {
      // Only the clash with the request that seeded first is expected: the caller reads its statuses
      if (!(error instanceof ConflictError)) throw error;
    }
  }

  /** One of the workspace's statuses; null when it is not one of them. */
  async findById(workspaceId: string, id: string): Promise<WorkspaceTicketStatus | null> {
    const status = await this.repository.findById(id);
    return status && status.workspaceId === workspaceId ? status : null;
  }

  /**
   * The status a request asks for. The concrete status wins; only the behaviour lands on its
   * default; both must agree. It must be one of the workspace's and active, except the one the
   * ticket already has (`current`), which it keeps even when deactivated.
   */
  async requested(workspaceId: string, request: TicketStatusRequest, current?: string): Promise<WorkspaceTicketStatus> {
    if (!request.statusId) {
      if (!request.status) throw new DomainValidationError('Say the status: statusId or status', 'ticket-status-required');
      return this.defaultFor(workspaceId, request.status);
    }

    const status = await this.findById(workspaceId, request.statusId);
    if (!status) throw new DomainValidationError('Ticket status not found', 'ticket-status-unknown');
    if (request.status && request.status !== status.behaviour) {
      throw new DomainValidationError(
        `Status ${request.statusId} behaves as '${status.behaviour}', not '${request.status}'`,
        'ticket-status-mismatch',
      );
    }
    if (!status.isActive && status.getId() !== current) {
      throw new DomainValidationError('That ticket status is deactivated', 'ticket-status-inactive');
    }
    return status;
  }
}
