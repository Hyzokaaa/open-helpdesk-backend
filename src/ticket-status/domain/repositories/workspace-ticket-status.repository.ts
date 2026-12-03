import { TicketStatus } from '../../../ticket/domain/enums/ticket-status.enum';
import { NameTranslations } from '../../../shared/domain/localized-name';
import { WorkspaceTicketStatus } from '../entities/workspace-ticket-status';

/** What a rename or a recolour writes; a name always brings its language and translations. */
export interface TicketStatusAppearance {
  name?: { name: string; nameLanguage: string | null; translations: NameTranslations };
  color?: string;
}

/** A ticket a status handed over to another, as the history and the webhooks tell it. */
export interface MovedTicket {
  id: string;
  name: string;
  /** In the trash: it moves like the rest, but nothing outside is told about it. */
  deleted: boolean;
}

/*
 * The changes write only what they change and check the rules again on the rows as they are in the
 * database, locked, so two requests at once can never leave a behaviour without a default or bring
 * back what the other one changed. A rule broken meanwhile is a ConflictError with the rule's code.
 */
export interface WorkspaceTicketStatusRepository {
  /** All or nothing: a second default for a behaviour makes it fail with a ConflictError. */
  createMany(statuses: WorkspaceTicketStatus[]): Promise<void>;
  /** A second default for its behaviour makes it fail with a ConflictError. */
  create(status: WorkspaceTicketStatus): Promise<void>;
  /** Writes only what is given: a new name comes with its language and translations. */
  updateAppearance(status: WorkspaceTicketStatus, changes: TicketStatusAppearance): Promise<void>;
  /** Makes it the default of its behaviour, taking it from the previous one; it must still be active. */
  makeDefault(status: WorkspaceTicketStatus): Promise<void>;
  /**
   * It must still not be the default, and another status of its behaviour must still be active.
   * With `moveTicketsTo`, which must still be an active status of its behaviour, its tickets move
   * there in the same transaction. Returns the tickets moved.
   */
  deactivate(status: WorkspaceTicketStatus, moveTicketsTo?: string | null): Promise<MovedTicket[]>;
  activate(status: WorkspaceTicketStatus): Promise<void>;
  /** Writes only the positions of these statuses, all or none. */
  updatePositions(statuses: WorkspaceTicketStatus[]): Promise<void>;
  findById(id: string): Promise<WorkspaceTicketStatus | null>;
  /** By position. */
  findByWorkspaceId(workspaceId: string): Promise<WorkspaceTicketStatus[]>;
  findDefault(workspaceId: string, behaviour: TicketStatus): Promise<WorkspaceTicketStatus | null>;
  /** The language the workspace's built-in statuses are named in: its default language; null when it has none. */
  findWorkspaceLanguage(workspaceId: string): Promise<string | null>;
  /** How many tickets of the workspace each status has, deleted tickets included; a status with none is left out. */
  countTickets(workspaceId: string): Promise<Map<string, number>>;
  /**
   * Deletes a status that is still not a default, first moving its tickets to `moveTicketsTo` when
   * given, which must still be an active status of the same workspace and behaviour; all in one
   * transaction. Returns the tickets moved. A ticket still on it fails with a ConflictError.
   */
  delete(status: WorkspaceTicketStatus, moveTicketsTo: string | null): Promise<MovedTicket[]>;
}
