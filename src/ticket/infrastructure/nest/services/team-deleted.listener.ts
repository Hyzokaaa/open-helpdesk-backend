import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { TypeOrmTicketRepository } from '../../typeorm/repositories/typeorm-ticket.repository';
import { TypeOrmTicketTeamParticipantRepository } from '../../typeorm/repositories/typeorm-ticket-team-participant.repository';
import { TypeOrmWorkspaceTicketStatusRepository } from '../../../../ticket-status/infrastructure/typeorm/repositories/typeorm-workspace-ticket-status.repository';
import { TypeOrmWorkspaceRepository } from '../../../../workspace/infrastructure/typeorm/repositories/typeorm-workspace.repository';
import { UlidGenerator } from '../../../../shared/infrastructure/ulid-generator';
import { NestEventPublisher } from '../../../../shared/infrastructure/nest-event-publisher';
import { TicketStatusCatalog } from '../../../../ticket-status/domain/ticket-status-catalog';
import { ReleaseTeamTickets } from '../../../domain/services/ticket-release-team';
import { StatusChangedEvent, TicketAssignedEvent } from '../../../../email/domain/events';

export interface TeamDeletedEvent {
  teamId: string;
  workspaceId: string;
  deletedById: string;
}

/** A deleted team leaves its tickets: told as any assignment change, so people, webhooks and screens follow. */
@Injectable()
export class TeamDeletedListener {
  private readonly logger = new Logger(TeamDeletedListener.name);

  constructor(
    private readonly ticketRepository: TypeOrmTicketRepository,
    private readonly ticketStatusRepository: TypeOrmWorkspaceTicketStatusRepository,
    private readonly workspaceRepository: TypeOrmWorkspaceRepository,
    private readonly idGenerator: UlidGenerator,
    private readonly eventPublisher: NestEventPublisher,
    private readonly teamParticipantRepository: TypeOrmTicketTeamParticipantRepository,
  ) {}

  @OnEvent('team.deleted')
  async onTeamDeleted(event: TeamDeletedEvent): Promise<void> {
    try {
      const workspace = await this.workspaceRepository.findById(event.workspaceId);
      const statuses = new TicketStatusCatalog(this.ticketStatusRepository, this.idGenerator);
      const released = await new ReleaseTeamTickets(this.ticketRepository, statuses, this.teamParticipantRepository).execute(event.teamId);
      for (const { ticket, previousAssignees, previousStatus, previousStatusId } of released) {
        const base = { ticketId: ticket.getId(), ticketName: ticket.name, workspaceId: ticket.workspaceId, workspaceName: workspace?.name ?? '', workspaceSlug: workspace?.slug ?? '' };
        const moved = ticket.status !== previousStatus;
        const assigned: TicketAssignedEvent = {
          ...base,
          assignees: ticket.assignees,
          previousAssignees,
          assignedById: event.deletedById,
          fromTeamDeletion: true,
          ...(moved && { statusChange: { oldStatus: previousStatus, newStatus: ticket.status, oldStatusId: previousStatusId, newStatusId: ticket.statusId } }),
        };
        this.eventPublisher.emit('ticket.assigned', assigned);
        if (moved) {
          const statusChanged: StatusChangedEvent = {
            ...base, oldStatus: previousStatus, newStatus: ticket.status, oldStatusId: previousStatusId, newStatusId: ticket.statusId,
            changedById: event.deletedById, quiet: true,
          };
          this.eventPublisher.emit('ticket.statusChanged', statusChanged);
        }
      }
    } catch (error) {
      this.logger.error(`Releasing the tickets of team ${event.teamId} failed: ${(error as Error).message}`);
    }
  }
}
