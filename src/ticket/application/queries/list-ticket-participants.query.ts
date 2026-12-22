import { ParticipantRole } from '../../domain/enums/participant-role.enum';
import { Query } from '../../../shared/domain/query';
import { TicketParticipantRepository } from '../../domain/repositories/ticket-participant.repository';
import { EnsureTicketAccess } from '../../domain/services/ticket-ensure-access';
import { UserRepository } from '../../../user/domain/repositories/user.repository';
import { DescribeWorkspacePeople } from '../../../workspace/domain/services/workspace-people-describe';

interface Props {
  ticketId: string;
  workspaceId: string;
  userId: string;
  isSystemAdmin: boolean;
}

export interface TicketParticipantResponse {
  id: string;
  userId: string;
  firstName: string;
  lastName: string;
  /** Null for a customer: the followers' addresses are the team's business. */
  email: string | null;
  role: string;
  /** Their role in the workspace, for their card; null once they left it. Only with the photos wired. */
  workspaceRole?: string | null;
  avatarUrl?: string | null;
}

export class ListTicketParticipantsQuery implements Query<Props, TicketParticipantResponse[]> {
  constructor(
    private readonly participantRepository: TicketParticipantRepository,
    private readonly userRepository: UserRepository,
    private readonly ensureTicketAccess: EnsureTicketAccess,
    private readonly describePeople?: DescribeWorkspacePeople,
  ) {}

  async execute(props: Props): Promise<TicketParticipantResponse[]> {
    const { isTeam, isStaff } = await this.ensureTicketAccess.viewer(props);

    // A customer sees who follows it, never who collaborates: that is the staff's internal side
    const participants = (await this.participantRepository.findByTicketId(props.ticketId))
      .filter((p) => isStaff || p.role !== ParticipantRole.COLLABORATOR);
    if (participants.length === 0) return [];

    const users = await this.userRepository.findByIds(participants.map((p) => p.userId));
    const byId = new Map(users.map((u) => [u.getId(), u]));
    const cards = this.describePeople
      ? await this.describePeople.execute(props.workspaceId, participants.map((p) => p.userId), { withEmail: false })
      : null;

    const result: TicketParticipantResponse[] = [];
    for (const p of participants) {
      const u = byId.get(p.userId);
      if (!u) continue;
      result.push({
        id: p.getId(),
        userId: p.userId,
        firstName: u.firstName,
        lastName: u.lastName,
        email: isTeam ? u.email : null,
        role: p.role,
        ...(cards && { workspaceRole: cards[p.userId]?.role ?? null, avatarUrl: cards[p.userId]?.avatarUrl ?? null }),
      });
    }
    return result;
  }
}
