import { AccessDeniedError, EntityNotFoundError } from '../../../shared/domain/errors';
import { TicketAiResult } from '../entities/ticket-ai-result';
import { TicketAiResultRepository } from '../repositories/ticket-ai-result.repository';

interface Props {
  ticketId: string;
  resultId: string;
  userId: string;
  shared: boolean;
}

/** Shows a result to every agent of the ticket, or takes it back. Only its owner decides. */
export class ShareTicketAiResult {
  constructor(private readonly repository: TicketAiResultRepository) {}

  async execute(props: Props): Promise<TicketAiResult> {
    const result = await this.repository.findById(props.resultId);
    if (!result || result.ticketId !== props.ticketId) throw new EntityNotFoundError('AI result not found');
    if (result.userId !== props.userId) throw new AccessDeniedError('Only who asked for it can share it');
    result.shared = props.shared;
    await this.repository.update(result);
    return result;
  }
}
