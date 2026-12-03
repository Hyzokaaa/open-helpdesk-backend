import { EntityNotFoundError } from '../../../shared/domain/errors';
import { TicketReferenceFormat, ticketReferenceFormatOf } from '../../../ticket/domain/ticket-reference';
import { WorkspaceTicketReference } from '../entities/workspace-ticket-reference';
import { WorkspaceRepository } from '../repositories/workspace.repository';
import { WorkspaceTicketReferenceRepository } from '../repositories/workspace-ticket-reference.repository';
import { TicketReferenceRewriter } from '../ticket-reference-rewriter';
import { ensureWorkspaceNameTyped } from './workspace-ticket-reference-convert';
import {
  TicketReferenceChanges,
  TicketReferenceSnapshot,
  applyTicketReferenceChanges,
  ticketReferenceSnapshot,
} from './workspace-ticket-reference-update';

interface Props extends TicketReferenceChanges {
  workspaceId: string;
  /** The workspace's name, typed by whoever converts to confirm. */
  confirmName: string;
}

/**
 * Changes how the workspace shows its ticket references and gives every existing ticket its
 * reference in the new format, in one transaction: if the rewrite fails, the format stays as it was.
 * Confirmed with the workspace's name, like a conversion on its own.
 */
export class UpdateAndConvertTicketReferences {
  constructor(
    private readonly workspaceRepository: WorkspaceRepository,
    private readonly referenceRepository: WorkspaceTicketReferenceRepository,
    private readonly rewriter: TicketReferenceRewriter,
  ) {}

  async execute(props: Props): Promise<{
    settings: WorkspaceTicketReference;
    before: TicketReferenceSnapshot;
    after: TicketReferenceSnapshot;
    converted: number;
    format: TicketReferenceFormat;
  }> {
    const workspace = await this.workspaceRepository.findById(props.workspaceId);
    if (!workspace) throw new EntityNotFoundError('Workspace not found');
    ensureWorkspaceNameTyped(props.confirmName, workspace.name);

    const current = (await this.referenceRepository.findByWorkspaceId(props.workspaceId)) ?? new WorkspaceTicketReference({ workspaceId: props.workspaceId });
    const settings = applyTicketReferenceChanges(props.workspaceId, current, props);
    const converted = await this.rewriter.saveFormatAndRewriteAll(settings);
    return { settings, before: ticketReferenceSnapshot(current), after: ticketReferenceSnapshot(settings), converted, format: ticketReferenceFormatOf(settings) };
  }
}
