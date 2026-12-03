import { ConflictError, DomainValidationError, EntityNotFoundError } from '../../shared/domain/errors';
import { SELECTABLE_STATUSES } from '../../ticket/domain/ticket-status-behaviour';
import { TicketStatus } from '../../ticket/domain/enums/ticket-status.enum';
import { WorkspaceTicketStatus } from './entities/workspace-ticket-status';
import { WorkspaceTicketStatusRepository } from './repositories/workspace-ticket-status.repository';
import { isTicketStatusColor } from './ticket-status-colors';

/** What a workspace may have at most: those the settings show, inactive ones included. */
export const MAX_TICKET_STATUSES = 50;

export const MAX_TICKET_STATUS_NAME_LENGTH = 48;

/** Whether the statuses of a behaviour can be seen and managed: those a ticket can be moved to. */
export function isManageableBehaviour(behaviour: TicketStatus): boolean {
  return SELECTABLE_STATUSES.includes(behaviour);
}

/**
 * One of the workspace's statuses that can be managed. A status of another workspace, or of a
 * behaviour not available yet, is not found, so no request can reach either.
 */
export async function findManageableStatus(
  repository: WorkspaceTicketStatusRepository,
  workspaceId: string,
  id: string,
): Promise<WorkspaceTicketStatus> {
  const status = await repository.findById(id);
  if (!status || status.workspaceId !== workspaceId || !isManageableBehaviour(status.behaviour)) {
    throw new EntityNotFoundError('Ticket status not found');
  }
  return status;
}

/** A name as it is stored: trimmed, 1 to 48 characters. Empty is null, which only callers allowing it accept. */
export function normalizeTicketStatusName(name: string | null): string | null {
  const trimmed = (name ?? '').trim();
  if (!trimmed) return null;
  if (trimmed.length > MAX_TICKET_STATUS_NAME_LENGTH) {
    throw new DomainValidationError(`The name must be 1 to ${MAX_TICKET_STATUS_NAME_LENGTH} characters`, 'ticket-status-name-invalid');
  }
  return trimmed;
}

/** Whether another status of the workspace already has this name, ignoring case. */
export function isTicketStatusNameTaken(statuses: WorkspaceTicketStatus[], name: string, exceptId?: string): boolean {
  const wanted = name.toLocaleLowerCase();
  return statuses.some((s) => s.getId() !== exceptId && s.name.toLocaleLowerCase() === wanted);
}

/*
 * The rules that keep every behaviour with one active default, checked on the statuses of a
 * behaviour as they are. The services check them first, for a clear answer; the repositories check
 * them again on the rows locked in their transaction, where a request that came in between shows up.
 */

function lockedStatus(statuses: WorkspaceTicketStatus[], id: string): WorkspaceTicketStatus {
  const status = statuses.find((s) => s.getId() === id);
  if (!status) throw new EntityNotFoundError('Ticket status not found');
  return status;
}

export function ensureCanBecomeDefault(statuses: WorkspaceTicketStatus[], id: string): void {
  if (!lockedStatus(statuses, id).isActive) {
    throw new ConflictError('An inactive status cannot be the default', 'ticket-status-default-inactive');
  }
}

/** `statuses` are those of the behaviour of the one deactivated, so a destination outside them does something else. */
export function ensureCanDeactivate(statuses: WorkspaceTicketStatus[], id: string, moveTo: string | null = null): void {
  if (lockedStatus(statuses, id).isDefault) {
    throw new ConflictError('Make another status the default before deactivating this one', 'ticket-status-is-default');
  }
  if (!statuses.some((s) => s.getId() !== id && s.isActive)) {
    throw new ConflictError('A behaviour needs at least one active status', 'ticket-status-last-active');
  }
  ensureCanMoveTicketsTo(statuses, id, moveTo);
}

/** `statuses` are those of the behaviour of the one deleted, so a destination outside them does something else. */
export function ensureCanDelete(statuses: WorkspaceTicketStatus[], id: string, moveTo: string | null): void {
  if (lockedStatus(statuses, id).isDefault) {
    throw new ConflictError('Make another status the default before deleting this one', 'ticket-status-is-default');
  }
  ensureCanMoveTicketsTo(statuses, id, moveTo);
}

function ensureCanMoveTicketsTo(statuses: WorkspaceTicketStatus[], id: string, moveTo: string | null): void {
  if (moveTo === null) return;
  const destination = statuses.find((s) => s.getId() === moveTo);
  if (!destination || destination.getId() === id || !destination.isActive) {
    throw new ConflictError('The status chosen for its tickets is no longer available', 'ticket-status-move-unavailable');
  }
}

/**
 * The status the tickets of `status` move to when it is deleted or deactivated: another active
 * status of its workspace and behaviour, so no ticket changes what it does.
 */
export async function findTicketsDestination(
  repository: WorkspaceTicketStatusRepository,
  status: WorkspaceTicketStatus,
  moveTo: string,
): Promise<WorkspaceTicketStatus> {
  const destination = await repository.findById(moveTo);
  if (
    !destination
    || destination.workspaceId !== status.workspaceId
    || destination.getId() === status.getId()
    || destination.behaviour !== status.behaviour
    || !destination.isActive
  ) {
    throw new DomainValidationError('Its tickets can only move to another active status that does the same', 'ticket-status-move-invalid');
  }
  return destination;
}

export function ensureTicketStatusColor(color: unknown): void {
  if (!isTicketStatusColor(color)) {
    throw new DomainValidationError('The colour must be one of the palette', 'ticket-status-color-invalid');
  }
}
