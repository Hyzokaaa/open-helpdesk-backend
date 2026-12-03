import { TicketReferenceFormat } from '../../ticket/domain/ticket-reference';
import { WorkspaceTicketReference } from './entities/workspace-ticket-reference';

/** Gives every ticket of a workspace the reference its number (and organization, when the format includes it) has in a format. */
export interface TicketReferenceRewriter {
  /** Returns how many tickets were rewritten, soft-deleted ones included. */
  rewriteAll(workspaceId: string, format: TicketReferenceFormat): Promise<number>;
  /**
   * Saves the workspace's reference settings and rewrites every ticket in their format, in one
   * transaction: either both happen or neither. Returns how many tickets were rewritten.
   */
  saveFormatAndRewriteAll(settings: WorkspaceTicketReference): Promise<number>;
  /** How many tickets, soft-deleted ones included, have a reference other than theirs in this format. */
  countDiffering(workspaceId: string, format: TicketReferenceFormat): Promise<number>;
}
