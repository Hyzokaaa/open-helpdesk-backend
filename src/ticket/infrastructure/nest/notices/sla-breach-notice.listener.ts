import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { TypeOrmTicketRepository } from '../../typeorm/repositories/typeorm-ticket.repository';
import { TypeOrmTeamMemberRepository } from '../../../../team/infrastructure/typeorm/repositories/typeorm-team-member.repository';
import { TypeOrmWorkspaceMemberRepository } from '../../../../workspace/infrastructure/typeorm/repositories/typeorm-workspace-member.repository';
import { TypeOrmWorkspaceRepository } from '../../../../workspace/infrastructure/typeorm/repositories/typeorm-workspace.repository';
import { NoticeService } from '../../../../notification/infrastructure/nest/services/notice.service';
import { SLA_BREACHED_NOTICE } from '../../../../notification/domain/core-notice-kinds';
import { TicketSlaBreachedEvent } from '../../../../email/domain/events';
import { ResolveAssigneePeople } from '../../../domain/services/ticket-assignee-people-resolve';
import { FindSlaBreachRecipients } from '../../../domain/services/ticket-sla-breach-recipients';
import { TeamNoticeChannel } from '../../../domain/enums/ticket-team-notice.enum';

/** Tells whoever has a ticket that it missed its SLA, on the ways they and the ticket leave on. */
@Injectable()
export class SlaBreachNoticeListener {
  private readonly logger = new Logger(SlaBreachNoticeListener.name);

  constructor(
    private readonly tickets: TypeOrmTicketRepository,
    private readonly teamMembers: TypeOrmTeamMemberRepository,
    private readonly members: TypeOrmWorkspaceMemberRepository,
    private readonly workspaces: TypeOrmWorkspaceRepository,
    private readonly notices: NoticeService,
  ) {}

  @OnEvent('ticket.slaBreached')
  async onBreach(event: TicketSlaBreachedEvent): Promise<void> {
    try {
      const ticket = await this.tickets.findById(event.ticketId);
      const workspace = await this.workspaces.findById(event.workspaceId);
      if (!ticket || !workspace || ticket.workspaceId !== workspace.getId()) return;
      const userIds = await new FindSlaBreachRecipients(new ResolveAssigneePeople(this.teamMembers, this.members)).execute(ticket);
      if (!userIds.length) return;
      // The ways the ticket's agent notices leave off stay off for this one too
      const off = ticket.teamNotices.mutedChannels;
      await this.notices.send({
        kind: SLA_BREACHED_NOTICE.key,
        workspace: { id: workspace.getId(), slug: workspace.slug },
        userIds,
        data: { ticket: ticket.name },
        path: `/dashboard/workspaces/${workspace.slug}/tickets/${ticket.getId()}`,
        ticket: { id: ticket.getId(), name: ticket.name },
        fromWorkspace: true,
        channels: {
          ...(off.includes(TeamNoticeChannel.IN_APP) && { inApp: false }),
          ...(off.includes(TeamNoticeChannel.EMAIL) && { email: false }),
          ...(off.includes(TeamNoticeChannel.CHAT) && { matrix: false }),
        },
      });
    } catch (error) {
      this.logger.warn(`SLA notice for ticket ${event.ticketId} failed: ${(error as Error).message}`);
    }
  }
}
