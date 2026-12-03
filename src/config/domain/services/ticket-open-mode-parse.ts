import { DomainValidationError } from '../../../shared/domain/errors';
import { TicketOpenMode } from '../enums/ticket-open-mode.enum';

const MODES = Object.values(TicketOpenMode) as string[];

/**
 * Where tickets open, as sent in a request: one of the known modes, or null to leave the choice to
 * the level above (a person to their workspace, a workspace to its installation, an installation
 * to the default).
 */
export function parseTicketOpenMode(value: unknown): TicketOpenMode | null {
  if (value === null || value === '') return null;
  if (typeof value !== 'string' || !MODES.includes(value)) {
    throw new DomainValidationError(`Ticket open mode must be one of: ${MODES.join(', ')}`);
  }
  return value as TicketOpenMode;
}
