import { EntityNotFoundError } from '../../../shared/domain/errors';
import { Ticket } from '../entities/ticket';
import { TicketRepository } from '../repositories/ticket.repository';
import { TeamNotices, parseTeamNotices } from '../team-notices';

interface Props {
  ticketId: string;
  workspaceId: string;
  /** `'all'` or the events that are off; `[]` with no ways off turns everything on. Anything else is refused. */
  muted: unknown;
  /** The ways that are off for every event; none when left out. */
  mutedChannels?: unknown;
  /** The agent who changed it. */
  by: { userId: string; name: string };
  now?: Date;
}

export interface SetTicketTeamNoticesResult {
  ticket: Ticket;
  before: TeamNotices;
  after: TeamNotices;
}

/**
 * An agent decides what the team hears of one ticket: which events, by which ways. Only what
 * happens from now on changes: nothing that was not told is sent late.
 */
export class SetTicketTeamNotices {
  constructor(private readonly repository: TicketRepository) {}

  async execute(props: Props): Promise<SetTicketTeamNoticesResult> {
    const parsed = parseTeamNotices(props.muted, props.mutedChannels);
    const ticket = await this.repository.findById(props.ticketId);
    if (!ticket || ticket.workspaceId !== props.workspaceId) throw new EntityNotFoundError('Ticket not found');

    const before = ticket.teamNotices;
    const after: TeamNotices = {
      ...parsed,
      setBy: { by: 'agent', label: props.by.name, id: props.by.userId, at: (props.now ?? new Date()).toISOString() },
    };
    ticket.teamNotices = after;
    await this.repository.setTeamNotices(ticket.getId(), after);
    return { ticket, before, after };
  }
}
