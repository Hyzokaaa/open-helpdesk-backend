import { TicketAiResult } from '../entities/ticket-ai-result';
import { TicketAiResultKind } from '../enums/ticket-ai-result-kind.enum';
import { TicketAiResultRepository } from '../repositories/ticket-ai-result.repository';
import { visibleAiResults } from '../ticket-ai-source';

interface Props {
  ticketId: string;
  userId: string;
  kind: TicketAiResultKind;
  language: string | null;
  sourceHash: string;
}

/**
 * A result already made of the same text, for the same thing: the asker's own first, else the newest
 * shared one. Handing it out again costs nothing, so asking twice never pays twice.
 */
export class FindReusableTicketAiResult {
  constructor(private readonly repository: TicketAiResultRepository) {}

  async execute(props: Props): Promise<TicketAiResult | null> {
    const same = visibleAiResults(await this.repository.findByTicket(props.ticketId), props.userId, props.sourceHash)
      .filter((r) => r.kind === props.kind && r.language === props.language);
    return same.find((r) => r.userId === props.userId) ?? same.find((r) => r.shared) ?? null;
  }
}
