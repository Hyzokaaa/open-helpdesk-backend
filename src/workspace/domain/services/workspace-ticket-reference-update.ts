import { randomBytes } from 'crypto';
import { DomainValidationError } from '../../../shared/domain/errors';
import { WorkspaceTicketReference } from '../entities/workspace-ticket-reference';
import { WorkspaceTicketReferenceRepository } from '../repositories/workspace-ticket-reference.repository';
import {
  TicketReferenceStyle,
  normalizeTicketReferencePrefix,
} from '../../../ticket/domain/ticket-reference';

/** What can change in how a workspace shows its ticket references; a field left out stays as it is. */
export interface TicketReferenceChanges {
  style?: string;
  prefix?: string;
  includeOrganization?: boolean;
}

interface Props extends TicketReferenceChanges {
  workspaceId: string;
}

export interface TicketReferenceSnapshot {
  style: string;
  prefix: string;
  includeOrganization: boolean;
}

export function ticketReferenceSnapshot(settings: WorkspaceTicketReference): TicketReferenceSnapshot {
  return { style: settings.style, prefix: settings.prefix, includeOrganization: settings.includeOrganization };
}

/**
 * The workspace's reference settings with the changes applied, as a new object: nothing is saved.
 * The key of the random references is created the first time they are turned on and kept from then
 * on, also if the workspace goes back to sequential: turning random on again brings back the very
 * same references.
 */
export function applyTicketReferenceChanges(
  workspaceId: string,
  current: WorkspaceTicketReference | null,
  changes: TicketReferenceChanges,
): WorkspaceTicketReference {
  const settings = new WorkspaceTicketReference({ workspaceId, ...(current ?? {}) });

  if (changes.style !== undefined) {
    if (!Object.values(TicketReferenceStyle).includes(changes.style as TicketReferenceStyle)) {
      throw new DomainValidationError('Ticket reference style must be sequential or random');
    }
    settings.style = changes.style;
    if (changes.style === TicketReferenceStyle.RANDOM && !settings.secret) {
      settings.secret = randomBytes(32).toString('hex');
    }
  }

  if (changes.prefix !== undefined) {
    const prefix = normalizeTicketReferencePrefix(changes.prefix);
    if (!prefix) throw new DomainValidationError('The prefix must be 1 to 10 letters or digits');
    settings.prefix = prefix;
  }

  if (changes.includeOrganization !== undefined) {
    if (typeof changes.includeOrganization !== 'boolean') {
      throw new DomainValidationError('Including the organization must be true or false');
    }
    settings.includeOrganization = changes.includeOrganization;
  }

  return settings;
}

/** Sets how the workspace shows its ticket references, for new tickets; existing ones keep theirs. */
export class UpdateTicketReferenceFormat {
  constructor(private readonly repository: WorkspaceTicketReferenceRepository) {}

  async execute(props: Props): Promise<{ settings: WorkspaceTicketReference; before: TicketReferenceSnapshot; after: TicketReferenceSnapshot }> {
    const current = (await this.repository.findByWorkspaceId(props.workspaceId)) ?? new WorkspaceTicketReference({ workspaceId: props.workspaceId });
    const settings = applyTicketReferenceChanges(props.workspaceId, current, props);
    await this.repository.save(settings);
    return { settings, before: ticketReferenceSnapshot(current), after: ticketReferenceSnapshot(settings) };
  }
}
