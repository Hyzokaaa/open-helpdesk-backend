import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, Repository } from 'typeorm';
import { PaginatedResult } from '../../../../shared/domain/paginated-result';
import { Comment } from '../../../domain/entities/comment';
import { CommentRepository } from '../../../domain/repositories/comment.repository';
import { CommentModel } from '../models/comment.model';

import { CommentAutomation } from '../../../domain/entities/comment';
@Injectable()
export class TypeOrmCommentRepository implements CommentRepository {
  constructor(
    @InjectRepository(CommentModel)
    private readonly repository: Repository<CommentModel>,
  ) {}

  async create(comment: Comment): Promise<void> {
    const model = this.toModel(comment);
    await this.repository.save(model);
  }

  async findById(id: string): Promise<Comment | null> {
    const model = await this.repository.findOneBy({ id });
    return model ? this.toDomain(model) : null;
  }

  async findByTicketId(
    ticketId: string,
    page: number,
    limit: number,
    options: { includeInternal?: boolean } = {},
  ): Promise<PaginatedResult<Comment>> {
    const [models, total] = await this.repository.findAndCount({
      where: options.includeInternal ? { ticketId } : { ticketId, internal: false },
      order: { createdAt: 'ASC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    return {
      items: models.map((m) => this.toDomain(m)),
      total,
      page,
      limit,
    };
  }

  async findInternalIds(ticketId: string): Promise<string[]> {
    return (await this.repository.find({ select: { id: true }, where: { ticketId, internal: true } })).map((m) => m.id);
  }

  async hasCommentBy(ticketId: string, authorId: string, from: Date, to: Date): Promise<boolean> {
    // A note is not what the customer is told: it is no closing comment
    return (await this.repository.count({ where: { ticketId, authorId, internal: false, createdAt: Between(from, to) } })) > 0;
  }

  /** For the customer portal: never the internal notes. */
  async findByTicketIdWithDates(ticketId: string): Promise<Array<{ id: string; content: string; authorId: string | null; automatedBy: CommentAutomation | null; createdAt: Date }>> {
    const models = await this.repository.find({
      where: { ticketId, internal: false },
      order: { createdAt: 'ASC' },
    });
    return models.map((m) => ({
      id: m.id,
      content: m.content,
      authorId: m.authorId,
      automatedBy: m.automatedBy ?? null,
      createdAt: m.createdAt,
    }));
  }

  async update(comment: Comment): Promise<void> {
    const model = this.toModel(comment);
    await this.repository.save(model);
  }

  private toDomain(model: CommentModel): Comment {
    return new Comment({
      id: model.id,
      content: model.content,
      ticketId: model.ticketId,
      authorId: model.authorId,
      automatedBy: model.automatedBy ?? null,
      mentionedUserIds: model.mentionedUserIds?.filter(Boolean) ?? [],
      internal: model.internal ?? false,
      createdAt: model.createdAt,
      editedAt: model.editedAt ?? null,
    });
  }

  private toModel(comment: Comment): CommentModel {
    const model = new CommentModel();
    model.id = comment.getId();
    model.content = comment.content;
    model.ticketId = comment.ticketId;
    model.authorId = comment.authorId;
    model.automatedBy = comment.automatedBy;
    model.mentionedUserIds = comment.mentionedUserIds;
    model.internal = comment.internal;
    model.editedAt = comment.editedAt;
    return model;
  }
}
