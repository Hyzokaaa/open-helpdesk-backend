import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Not, Repository } from 'typeorm';
import { TicketAiResult } from '../../../domain/entities/ticket-ai-result';
import { TicketAiResultRepository } from '../../../domain/repositories/ticket-ai-result.repository';
import { TicketAiResultModel } from '../models/ticket-ai-result.model';

@Injectable()
export class TypeOrmTicketAiResultRepository implements TicketAiResultRepository {
  constructor(
    @InjectRepository(TicketAiResultModel)
    private readonly repository: Repository<TicketAiResultModel>,
  ) {}

  async create(result: TicketAiResult): Promise<void> {
    await this.repository.save(this.toModel(result));
  }

  async update(result: TicketAiResult): Promise<void> {
    await this.repository.update({ id: result.getId() }, { result: result.result, shared: result.shared, sourceHash: result.sourceHash });
  }

  async delete(id: string): Promise<void> {
    await this.repository.delete({ id });
  }

  async findById(id: string): Promise<TicketAiResult | null> {
    const model = await this.repository.findOneBy({ id });
    return model ? this.toEntity(model) : null;
  }

  async findByTicket(ticketId: string): Promise<TicketAiResult[]> {
    const models = await this.repository.find({ where: { ticketId, commentId: IsNull() }, order: { createdAt: 'DESC', id: 'DESC' } });
    return models.map((m) => this.toEntity(m));
  }

  async deleteStale(ticketId: string, sourceHash: string): Promise<void> {
    await this.repository.delete({ ticketId, commentId: IsNull(), sourceHash: Not(sourceHash) });
  }

  private toModel(result: TicketAiResult): TicketAiResultModel {
    const model = new TicketAiResultModel();
    model.id = result.getId();
    model.workspaceId = result.workspaceId;
    model.ticketId = result.ticketId;
    model.commentId = result.commentId;
    model.userId = result.userId;
    model.kind = result.kind;
    model.language = result.language;
    model.sourceHash = result.sourceHash;
    model.result = result.result;
    model.shared = result.shared;
    return model;
  }

  private toEntity(m: TicketAiResultModel): TicketAiResult {
    return new TicketAiResult({
      id: m.id, workspaceId: m.workspaceId, ticketId: m.ticketId, commentId: m.commentId, userId: m.userId,
      kind: m.kind, language: m.language, sourceHash: m.sourceHash, result: m.result, shared: m.shared, createdAt: m.createdAt,
    });
  }
}
