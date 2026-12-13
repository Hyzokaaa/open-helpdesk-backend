import { AccessDeniedError, EntityNotFoundError } from '../../../shared/domain/errors';
import { TicketAiResult } from '../entities/ticket-ai-result';
import { TicketAiResultRepository } from '../repositories/ticket-ai-result.repository';

interface Props {
  ticketId: string;
  resultId: string;
  userId: string;
  /** Whether they may edit the ticket's description: then they may also remove a shared result. */
  canEditDescription: boolean;
}

/** Removes a result: its owner always; a shared one also whoever may edit the description, as it is part of it for the agents. */
export class RemoveTicketAiResult {
  constructor(private readonly repository: TicketAiResultRepository) {}

  async execute(props: Props): Promise<TicketAiResult> {
    const result = await this.repository.findById(props.resultId);
    if (!result || result.ticketId !== props.ticketId) throw new EntityNotFoundError('AI result not found');
    const own = result.userId === props.userId;
    // Someone else's private result does not exist for them
    if (!own && !result.shared) throw new EntityNotFoundError('AI result not found');
    if (!own && !props.canEditDescription) throw new AccessDeniedError('You cannot remove a shared result');
    await this.repository.delete(props.resultId);
    return result;
  }
}
