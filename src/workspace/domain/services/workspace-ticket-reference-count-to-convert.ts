import { ticketReferenceFormatOf } from '../../../ticket/domain/ticket-reference';
import { WorkspaceTicketReferenceRepository } from '../repositories/workspace-ticket-reference.repository';
import { TicketReferenceRewriter } from '../ticket-reference-rewriter';
import { TicketReferenceChanges, applyTicketReferenceChanges } from './workspace-ticket-reference-update';

/**
 * How many tickets a conversion would change: those whose reference is not the one their number
 * has in the workspace's format, the saved one or, with changes, the one they would make (nothing
 * is saved). Zero means converting would do nothing.
 */
export class CountTicketsToConvert {
  constructor(
    private readonly referenceRepository: WorkspaceTicketReferenceRepository,
    private readonly rewriter: TicketReferenceRewriter,
  ) {}

  async execute(props: { workspaceId: string; changes?: TicketReferenceChanges }): Promise<number> {
    const current = await this.referenceRepository.findByWorkspaceId(props.workspaceId);
    const settings = props.changes ? applyTicketReferenceChanges(props.workspaceId, current, props.changes) : current;
    return this.rewriter.countDiffering(props.workspaceId, ticketReferenceFormatOf(settings));
  }
}
