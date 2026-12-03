import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Not, Repository } from 'typeorm';
import { ConflictError, EntityNotFoundError } from '../../../../shared/domain/errors';
import { isUniqueViolation } from '../../../../shared/infrastructure/typeorm/unique-violation';
import { isForeignKeyViolation } from '../../../../shared/infrastructure/typeorm/foreign-key-violation';
import { TicketStatus } from '../../../../ticket/domain/enums/ticket-status.enum';
import { WorkspaceTicketStatus } from '../../../domain/entities/workspace-ticket-status';
import { MovedTicket, TicketStatusAppearance, WorkspaceTicketStatusRepository } from '../../../domain/repositories/workspace-ticket-status.repository';
import { cleanTranslations } from '../../../../shared/domain/localized-name';
import { MAX_TICKET_STATUS_NAME_LENGTH, ensureCanBecomeDefault, ensureCanDeactivate, ensureCanDelete } from '../../../domain/ticket-status-rules';
import { WorkspaceTicketStatusModel } from '../models/workspace-ticket-status.model';

@Injectable()
export class TypeOrmWorkspaceTicketStatusRepository implements WorkspaceTicketStatusRepository {
  constructor(
    @InjectRepository(WorkspaceTicketStatusModel)
    private readonly repository: Repository<WorkspaceTicketStatusModel>,
  ) {}

  async createMany(statuses: WorkspaceTicketStatus[]): Promise<void> {
    // Saved together, in one transaction: a clash on the default of a behaviour leaves none of them
    try {
      await this.repository.save(statuses.map((s) => this.toModel(s)));
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictError('The workspace already has a default status for that behaviour');
      throw error;
    }
  }

  async create(status: WorkspaceTicketStatus): Promise<void> {
    await this.createMany([status]);
  }

  async updateAppearance(status: WorkspaceTicketStatus, changes: TicketStatusAppearance): Promise<void> {
    const set: Partial<Pick<WorkspaceTicketStatusModel, 'name' | 'nameLanguage' | 'translations' | 'color'>> = {};
    if (changes.name !== undefined) {
      set.name = changes.name.name;
      set.nameLanguage = changes.name.nameLanguage;
      set.translations = changes.name.translations;
    }
    if (changes.color !== undefined) set.color = changes.color;
    if (Object.keys(set).length === 0) return;
    const result = await this.repository.update({ id: status.getId() }, set);
    if (!result.affected) throw new EntityNotFoundError('Ticket status not found');
  }

  async makeDefault(status: WorkspaceTicketStatus): Promise<void> {
    try {
      await this.repository.manager.transaction(async (manager) => {
        ensureCanBecomeDefault(await this.lockBehaviour(manager, status), status.getId());
        // The previous default steps down first: the unique index allows one default per behaviour at any moment
        await manager.update(
          WorkspaceTicketStatusModel,
          { workspaceId: status.workspaceId, behaviour: status.behaviour, isDefault: true, id: Not(status.getId()) },
          { isDefault: false },
        );
        await manager.update(WorkspaceTicketStatusModel, { id: status.getId() }, { isDefault: true });
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictError('The workspace already has a default status for that behaviour');
      throw error;
    }
  }

  async deactivate(status: WorkspaceTicketStatus, moveTicketsTo: string | null = null): Promise<MovedTicket[]> {
    return this.repository.manager.transaction(async (manager) => {
      // The destination is one of the behaviour's rows, locked: it cannot be deactivated or deleted meanwhile
      ensureCanDeactivate(await this.lockBehaviour(manager, status), status.getId(), moveTicketsTo);
      const moved = moveTicketsTo ? await this.moveTickets(manager, status.getId(), moveTicketsTo) : [];
      await manager.update(WorkspaceTicketStatusModel, { id: status.getId() }, { isActive: false });
      return moved;
    });
  }

  async activate(status: WorkspaceTicketStatus): Promise<void> {
    const result = await this.repository.update({ id: status.getId() }, { isActive: true });
    if (!result.affected) throw new EntityNotFoundError('Ticket status not found');
  }

  async updatePositions(statuses: WorkspaceTicketStatus[]): Promise<void> {
    if (statuses.length === 0) return;
    await this.repository.manager.transaction(async (manager) => {
      // Locked in id order, as every change here locks, so two of them never wait on each other
      await manager.getRepository(WorkspaceTicketStatusModel).find({
        where: { workspaceId: statuses[0].workspaceId },
        order: { id: 'ASC' },
        lock: { mode: 'pessimistic_write' },
      });
      for (const status of statuses) {
        await manager.update(WorkspaceTicketStatusModel, { id: status.getId() }, { position: status.position });
      }
    });
  }

  async countTickets(workspaceId: string): Promise<Map<string, number>> {
    // Deleted tickets keep their status and must move with the rest, so they count too
    const rows: { statusId: string; count: number }[] = await this.repository.manager.query(
      `SELECT "statusId", COUNT(*)::int AS count FROM tickets WHERE "workspaceId" = $1 GROUP BY "statusId"`,
      [workspaceId],
    );
    return new Map(rows.map((r) => [r.statusId, Number(r.count)]));
  }

  async delete(status: WorkspaceTicketStatus, moveTicketsTo: string | null): Promise<MovedTicket[]> {
    try {
      return await this.repository.manager.transaction(async (manager) => {
        // The destination is one of the behaviour's rows, locked: it cannot be deactivated or deleted meanwhile
        ensureCanDelete(await this.lockBehaviour(manager, status), status.getId(), moveTicketsTo);
        const moved = moveTicketsTo ? await this.moveTickets(manager, status.getId(), moveTicketsTo) : [];
        await manager.delete(WorkspaceTicketStatusModel, { id: status.getId() });
        return moved;
      });
    } catch (error) {
      // A ticket took the status after it was found unused
      if (isForeignKeyViolation(error)) throw new ConflictError('Tickets still use this status', 'ticket-status-in-use');
      throw error;
    }
  }

  /** Every ticket on `from`, deleted ones too, now on `to`. Same behaviour, so the tickets' status column stays as it is. */
  private async moveTickets(manager: EntityManager, from: string, to: string): Promise<MovedTicket[]> {
    const [rows]: [{ id: string; name: string; deletedAt: Date | null }[], number] = await manager.query(
      `UPDATE tickets SET "statusId" = $2 WHERE "statusId" = $1 RETURNING id, name, "deletedAt"`,
      [from, to],
    );
    return rows.map((r) => ({ id: r.id, name: r.name, deleted: r.deletedAt !== null }));
  }

  /** The statuses of the behaviour of this one in its workspace, locked until the transaction ends, in id order. */
  private async lockBehaviour(manager: EntityManager, status: WorkspaceTicketStatus): Promise<WorkspaceTicketStatus[]> {
    const models = await manager.getRepository(WorkspaceTicketStatusModel).find({
      where: { workspaceId: status.workspaceId, behaviour: status.behaviour },
      order: { id: 'ASC' },
      lock: { mode: 'pessimistic_write' },
    });
    return models.map((m) => this.toDomain(m));
  }

  async findById(id: string): Promise<WorkspaceTicketStatus | null> {
    const model = await this.repository.findOneBy({ id });
    return model ? this.toDomain(model) : null;
  }

  async findByWorkspaceId(workspaceId: string): Promise<WorkspaceTicketStatus[]> {
    const models = await this.repository.find({ where: { workspaceId }, order: { position: 'ASC', createdAt: 'ASC' } });
    return models.map((m) => this.toDomain(m));
  }

  async findDefault(workspaceId: string, behaviour: TicketStatus): Promise<WorkspaceTicketStatus | null> {
    const model = await this.repository.findOneBy({ workspaceId, behaviour, isDefault: true });
    return model ? this.toDomain(model) : null;
  }

  async findWorkspaceLanguage(workspaceId: string): Promise<string | null> {
    const [row]: { language: string | null }[] = await this.repository.manager.query(
      `SELECT metadata->>'defaultLanguage' AS language FROM workspaces WHERE id = $1`,
      [workspaceId],
    );
    return row?.language ?? null;
  }

  private toDomain(model: WorkspaceTicketStatusModel): WorkspaceTicketStatus {
    return new WorkspaceTicketStatus({
      id: model.id,
      workspaceId: model.workspaceId,
      behaviour: model.behaviour as TicketStatus,
      name: model.name,
      nameLanguage: model.nameLanguage,
      translations: cleanTranslations(model.translations, MAX_TICKET_STATUS_NAME_LENGTH),
      color: model.color,
      position: model.position,
      isDefault: model.isDefault,
      isActive: model.isActive,
      isSystem: model.isSystem,
    });
  }

  private toModel(status: WorkspaceTicketStatus): WorkspaceTicketStatusModel {
    const model = new WorkspaceTicketStatusModel();
    model.id = status.getId();
    model.workspaceId = status.workspaceId;
    model.behaviour = status.behaviour;
    model.name = status.name;
    model.nameLanguage = status.nameLanguage;
    model.translations = status.translations;
    model.color = status.color;
    model.position = status.position;
    model.isDefault = status.isDefault;
    model.isActive = status.isActive;
    model.isSystem = status.isSystem;
    return model;
  }
}
