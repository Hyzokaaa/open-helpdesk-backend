import { Query } from '../../../shared/domain/query';
import { EntityNotFoundError } from '../../../shared/domain/errors';
import { EnsureTicketAccess } from '../../domain/services/ticket-ensure-access';
import { TicketRepository } from '../../domain/repositories/ticket.repository';
import { TicketAiResultRepository } from '../../domain/repositories/ticket-ai-result.repository';
import { aiSourceHash, visibleAiResults } from '../../domain/ticket-ai-source';
import { TicketAiResult } from '../../domain/entities/ticket-ai-result';
import { TicketAiResultKind } from '../../domain/enums/ticket-ai-result-kind.enum';

export interface TicketAiResultView {
  id: string;
  kind: TicketAiResultKind;
  /** The language code of a translation; null for an improvement. */
  language: string | null;
  result: string;
  shared: boolean;
  /** Whether the one reading it asked for it: only they can share it or take it back. */
  mine: boolean;
  /** Who asked for it; null for results from before they had an owner. */
  userId: string | null;
  createdAt: string | null;
}

export function ticketAiResultView(result: TicketAiResult, viewerId: string): TicketAiResultView {
  return {
    id: result.getId(),
    kind: result.kind,
    language: result.language,
    result: result.result,
    shared: result.shared,
    mine: result.userId === viewerId,
    userId: result.userId,
    createdAt: result.createdAt ? result.createdAt.toISOString() : null,
  };
}

interface Props {
  ticketId: string;
  workspaceId: string;
  userId: string;
  isSystemAdmin: boolean;
}

/** The AI results an agent sees on a ticket: their own and the shared ones, of the description as it is now. */
export class ListTicketAiResultsQuery implements Query<Props, TicketAiResultView[]> {
  constructor(
    private readonly ensureTicketAccess: EnsureTicketAccess,
    private readonly ticketRepository: TicketRepository,
    private readonly repository: TicketAiResultRepository,
  ) {}

  async execute(props: Props): Promise<TicketAiResultView[]> {
    const { isTeam } = await this.ensureTicketAccess.viewer(props);
    // The customer side never sees what the AI made for the agents
    if (!isTeam) return [];
    const ticket = await this.ticketRepository.findById(props.ticketId);
    if (!ticket) throw new EntityNotFoundError('Ticket not found');
    return visibleAiResults(await this.repository.findByTicket(props.ticketId), props.userId, aiSourceHash(ticket.description))
      .map((r) => ticketAiResultView(r, props.userId));
  }
}
