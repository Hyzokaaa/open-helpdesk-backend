import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { TypeOrmTeamMemberRepository } from '../../typeorm/repositories/typeorm-team-member.repository';
import { WorkspaceMemberRemovedEvent } from '../../../../workspace/domain/workspace-member-events';

/** Who leaves a workspace leaves its teams: they no longer have the teams' tickets. */
@Injectable()
export class TeamMemberLeftListener {
  private readonly logger = new Logger(TeamMemberLeftListener.name);

  constructor(private readonly teamMembers: TypeOrmTeamMemberRepository) {}

  @OnEvent('workspace.member.removed')
  async onMemberRemoved(event: WorkspaceMemberRemovedEvent): Promise<void> {
    try {
      await this.teamMembers.deleteByWorkspaceAndUser(event.workspaceId, event.userId);
    } catch (error) {
      this.logger.error(`Taking ${event.userId} out of the teams of ${event.workspaceId} failed: ${(error as Error).message}`);
    }
  }
}
