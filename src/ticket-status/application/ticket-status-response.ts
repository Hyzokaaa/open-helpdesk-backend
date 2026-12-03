import { WorkspaceTicketStatus } from '../domain/entities/workspace-ticket-status';

export interface TicketStatusResponse {
  id: string;
  behaviour: string;
  /** As written, in `nameLanguage`. */
  name: string;
  nameLanguage: string | null;
  /** What it is called in other languages; each person reads theirs, else the name. Empty: the same everywhere. */
  translations: Record<string, string>;
  color: string;
  position: number;
  isDefault: boolean;
  isActive: boolean;
  isSystem: boolean;
  /** Tickets on it, deleted ones included; only for those who manage the statuses. */
  ticketCount?: number;
}

export function toTicketStatusResponse(status: WorkspaceTicketStatus, ticketCount?: number): TicketStatusResponse {
  return {
    id: status.getId(),
    behaviour: status.behaviour,
    name: status.name,
    nameLanguage: status.nameLanguage,
    translations: status.translations,
    color: status.color,
    position: status.position,
    isDefault: status.isDefault,
    isActive: status.isActive,
    isSystem: status.isSystem,
    ...(ticketCount !== undefined ? { ticketCount } : {}),
  };
}
