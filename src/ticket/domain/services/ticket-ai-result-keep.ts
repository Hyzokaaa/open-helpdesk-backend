import { IdGenerator } from '../../../shared/domain/id-generator';
import { TicketAiResult } from '../entities/ticket-ai-result';
import { TicketAiResultKind } from '../enums/ticket-ai-result-kind.enum';
import { TicketAiResultRepository } from '../repositories/ticket-ai-result.repository';

interface Props {
  workspaceId: string;
  ticketId: string;
  userId: string;
  kind: TicketAiResultKind;
  language: string | null;
  sourceHash: string;
  result: string;
}

/** Keeps a new result for the person who asked, private, in place of the one they had for the same thing. */
export class KeepTicketAiResult {
  constructor(
    private readonly idGenerator: IdGenerator,
    private readonly repository: TicketAiResultRepository,
  ) {}

  async execute(props: Props): Promise<TicketAiResult> {
    const previous = (await this.repository.findByTicket(props.ticketId))
      .filter((r) => r.userId === props.userId && r.kind === props.kind && r.language === props.language);
    for (const old of previous) await this.repository.delete(old.getId());

    const result = new TicketAiResult({
      id: this.idGenerator.create(),
      workspaceId: props.workspaceId,
      ticketId: props.ticketId,
      userId: props.userId,
      kind: props.kind,
      language: props.language,
      sourceHash: props.sourceHash,
      result: props.result,
      shared: false,
    });
    await this.repository.create(result);
    return result;
  }
}
