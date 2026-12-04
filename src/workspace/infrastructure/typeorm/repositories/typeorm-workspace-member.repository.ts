import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { WorkspaceMember } from '../../../domain/entities/workspace-member';
import { WorkspaceRole } from '../../../domain/enums/workspace-role.enum';
import { WorkspaceMemberRepository } from '../../../domain/repositories/workspace-member.repository';
import { WorkspaceMemberModel } from '../models/workspace-member.model';
import { TicketCustomerNotice } from '../../../../ticket/domain/enums/ticket-customer-notice.enum';

@Injectable()
export class TypeOrmWorkspaceMemberRepository implements WorkspaceMemberRepository {
  constructor(
    @InjectRepository(WorkspaceMemberModel)
    private readonly repository: Repository<WorkspaceMemberModel>,
  ) {}

  async create(member: WorkspaceMember): Promise<void> {
    const model = this.toModel(member);
    await this.repository.save(model);
  }

  async findByWorkspaceId(workspaceId: string): Promise<WorkspaceMember[]> {
    const models = await this.repository.findBy({ workspaceId });
    return models.map((m) => this.toDomain(m));
  }

  async findByUserId(userId: string): Promise<WorkspaceMember[]> {
    const models = await this.repository.findBy({ userId });
    return models.map((m) => this.toDomain(m));
  }

  async findByWorkspaceAndUser(
    workspaceId: string,
    userId: string,
  ): Promise<WorkspaceMember | null> {
    // With whether the workspace is suspended: the one lookup every member request goes through
    const model = await this.repository
      .createQueryBuilder('member')
      .leftJoin('member.workspace', 'workspace')
      .addSelect(['workspace.id', 'workspace.suspendedAt'])
      .where('member.workspaceId = :workspaceId AND member.userId = :userId', { workspaceId, userId })
      .getOne();
    return model ? this.toDomain(model) : null;
  }

  async update(member: WorkspaceMember): Promise<void> {
    const model = this.toModel(member);
    await this.repository.save(model);
  }

  async delete(id: string): Promise<void> {
    await this.repository.delete(id);
  }

  async findByWorkspaceIdOrderByCreatedAt(workspaceId: string): Promise<WorkspaceMember[]> {
    const models = await this.repository.find({
      where: { workspaceId },
      order: { createdAt: 'ASC' },
    });
    return models.map((m) => this.toDomain(m));
  }

  async countByOrganizationId(organizationId: string): Promise<number> {
    return this.repository.countBy({ organizationId });
  }

  async findByOrganizationId(organizationId: string): Promise<WorkspaceMember[]> {
    const models = await this.repository.findBy({ organizationId });
    return models.map((m) => this.toDomain(m));
  }

  private toDomain(model: WorkspaceMemberModel): WorkspaceMember {
    return new WorkspaceMember({
      id: model.id,
      workspaceId: model.workspaceId,
      userId: model.userId,
      role: model.role as WorkspaceRole,
      organizationId: model.organizationId ?? null,
      emailsDisabled: model.emailsDisabled ?? false,
      emailsDisabledReason: model.emailsDisabledReason ?? null,
      suspended: model.suspended ?? false,
      mutedCustomerNotices: (model.mutedCustomerNotices ?? []) as TicketCustomerNotice[],
      notes: model.notes ?? null,
      joinedAt: model.createdAt ?? null,
      workspaceSuspended: !!model.workspace?.suspendedAt,
    });
  }

  private toModel(member: WorkspaceMember): WorkspaceMemberModel {
    const model = new WorkspaceMemberModel();
    model.id = member.getId();
    model.workspaceId = member.workspaceId;
    model.userId = member.userId;
    model.role = member.role;
    model.organizationId = member.organizationId;
    model.emailsDisabled = member.emailsDisabled;
    model.emailsDisabledReason = member.emailsDisabled ? member.emailsDisabledReason : null;
    model.suspended = member.suspended;
    model.mutedCustomerNotices = member.mutedCustomerNotices;
    model.notes = member.notes;
    return model;
  }
}
