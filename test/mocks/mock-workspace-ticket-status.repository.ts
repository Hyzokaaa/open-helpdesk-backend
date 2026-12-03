import { ConflictError, EntityNotFoundError } from '../../src/shared/domain/errors';
import { ensureCanBecomeDefault, ensureCanDeactivate, ensureCanDelete } from '../../src/ticket-status/domain/ticket-status-rules';
import { TicketStatus } from '../../src/ticket/domain/enums/ticket-status.enum';
import { WorkspaceTicketStatus } from '../../src/ticket-status/domain/entities/workspace-ticket-status';
import { MovedTicket, TicketStatusAppearance, WorkspaceTicketStatusRepository } from '../../src/ticket-status/domain/repositories/workspace-ticket-status.repository';
import { TicketStatusCatalog } from '../../src/ticket-status/domain/ticket-status-catalog';
import { FakeIdGenerator } from './fake-id-generator';

/** What a read gives, as a database does: changing it changes nothing stored. */
function copy(status: WorkspaceTicketStatus): WorkspaceTicketStatus {
  return new WorkspaceTicketStatus({ ...status, id: status.getId(), translations: { ...status.translations } });
}

/** A ticket as far as its status goes: enough to count and move them. */
export interface MockStatusTicket {
  id: string;
  workspaceId: string;
  statusId: string;
  name?: string;
  /** In the trash. */
  deleted?: boolean;
}

export class MockWorkspaceTicketStatusRepository implements WorkspaceTicketStatusRepository {
  statuses: WorkspaceTicketStatus[] = [];
  tickets: MockStatusTicket[] = [];
  /** The default language of each workspace, as its settings keep it. */
  languages = new Map<string, string>();

  async findWorkspaceLanguage(workspaceId: string): Promise<string | null> {
    return this.languages.get(workspaceId) ?? null;
  }

  async create(status: WorkspaceTicketStatus): Promise<void> {
    await this.createMany([status]);
  }

  async updateAppearance(status: WorkspaceTicketStatus, changes: TicketStatusAppearance): Promise<void> {
    const stored = this.stored(status.getId());
    if (changes.name !== undefined) Object.assign(stored, changes.name);
    if (changes.color !== undefined) stored.color = changes.color;
  }

  // As the transactions do: the rules are checked again on the rows as they are now, not as the caller read them

  async makeDefault(status: WorkspaceTicketStatus): Promise<void> {
    ensureCanBecomeDefault(this.behaviourOf(status), status.getId());
    for (const other of this.behaviourOf(status)) other.isDefault = other.getId() === status.getId();
  }

  async deactivate(status: WorkspaceTicketStatus, moveTicketsTo: string | null = null): Promise<MovedTicket[]> {
    ensureCanDeactivate(this.behaviourOf(status), status.getId(), moveTicketsTo);
    const moved = moveTicketsTo ? this.moveTickets(status.getId(), moveTicketsTo) : [];
    this.stored(status.getId()).isActive = false;
    return moved;
  }

  async activate(status: WorkspaceTicketStatus): Promise<void> {
    this.stored(status.getId()).isActive = true;
  }

  async updatePositions(statuses: WorkspaceTicketStatus[]): Promise<void> {
    for (const status of statuses) {
      const stored = this.statuses.find((s) => s.getId() === status.getId());
      if (stored) stored.position = status.position;
    }
  }

  async countTickets(workspaceId: string): Promise<Map<string, number>> {
    const counts = new Map<string, number>();
    for (const t of this.tickets.filter((t) => t.workspaceId === workspaceId)) counts.set(t.statusId, (counts.get(t.statusId) ?? 0) + 1);
    return counts;
  }

  async delete(status: WorkspaceTicketStatus, moveTicketsTo: string | null): Promise<MovedTicket[]> {
    const id = status.getId();
    ensureCanDelete(this.behaviourOf(status), id, moveTicketsTo);
    // As the foreign key does: a status still in use cannot go
    if (!moveTicketsTo && this.tickets.some((t) => t.statusId === id)) throw new ConflictError('Tickets still use this status', 'ticket-status-in-use');
    const moved = moveTicketsTo ? this.moveTickets(id, moveTicketsTo) : [];
    this.statuses = this.statuses.filter((s) => s.getId() !== id);
    return moved;
  }

  private moveTickets(from: string, to: string): MovedTicket[] {
    const using = this.tickets.filter((t) => t.statusId === from);
    for (const t of using) t.statusId = to;
    return using.map((t) => ({ id: t.id, name: t.name ?? t.id, deleted: t.deleted ?? false }));
  }

  private stored(id: string): WorkspaceTicketStatus {
    const stored = this.statuses.find((s) => s.getId() === id);
    if (!stored) throw new EntityNotFoundError('Ticket status not found');
    return stored;
  }

  private behaviourOf(status: WorkspaceTicketStatus): WorkspaceTicketStatus[] {
    return this.statuses.filter((s) => s.workspaceId === status.workspaceId && s.behaviour === status.behaviour);
  }

  async createMany(statuses: WorkspaceTicketStatus[]): Promise<void> {
    // As the unique index does: a second default for a behaviour fails the whole batch
    for (const s of statuses) {
      const clash = s.isDefault && [...this.statuses, ...statuses].some(
        (o) => o !== s && o.isDefault && o.workspaceId === s.workspaceId && o.behaviour === s.behaviour,
      );
      if (clash) throw new ConflictError(`Duplicate default '${s.behaviour}' status in workspace ${s.workspaceId}`);
    }
    this.statuses.push(...statuses.map(copy));
  }

  async findById(id: string): Promise<WorkspaceTicketStatus | null> {
    const found = this.statuses.find((s) => s.getId() === id);
    return found ? copy(found) : null;
  }

  async findByWorkspaceId(workspaceId: string): Promise<WorkspaceTicketStatus[]> {
    return this.statuses.filter((s) => s.workspaceId === workspaceId).sort((a, b) => a.position - b.position).map(copy);
  }

  async findDefault(workspaceId: string, behaviour: TicketStatus): Promise<WorkspaceTicketStatus | null> {
    const found = this.statuses.find((s) => s.workspaceId === workspaceId && s.behaviour === behaviour && s.isDefault);
    return found ? copy(found) : null;
  }
}

/**
 * A catalog whose workspaces get their default statuses on first use, with ids of their own
 * ("status-1"...), so the ids tests expect from their own generators do not move.
 */
export function fakeTicketStatusCatalog(repository = new MockWorkspaceTicketStatusRepository()): TicketStatusCatalog {
  return new TicketStatusCatalog(repository, new FakeIdGenerator('status'));
}
