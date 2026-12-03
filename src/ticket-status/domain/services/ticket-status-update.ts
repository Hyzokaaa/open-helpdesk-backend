import { ConflictError, DomainValidationError } from '../../../shared/domain/errors';
import { WorkspaceTicketStatus } from '../entities/workspace-ticket-status';
import { TicketStatusAppearance, WorkspaceTicketStatusRepository } from '../repositories/workspace-ticket-status.repository';
import { builtInStatusName } from '../ticket-status-public-name';
import {
  ensureTicketStatusColor,
  findManageableStatus,
  isTicketStatusNameTaken,
  normalizeTicketStatusName,
} from '../ticket-status-rules';

interface Props {
  workspaceId: string;
  id: string;
  /**
   * A new name, in the workspace's language, which drops its translations: it reads the same in
   * every language. Empty or null gives a built-in status back its name in every language.
   */
  name?: string | null;
  color?: string;
  /** Only true changes something: a behaviour stops having a default only by giving it to another status. */
  isDefault?: boolean;
}

export interface TicketStatusSnapshot {
  name: string;
  color: string;
  isDefault: boolean;
}

/** Renames, recolours or makes a status the default of its behaviour. Its behaviour never changes. */
export class UpdateTicketStatus {
  constructor(private readonly repository: WorkspaceTicketStatusRepository) {}

  async execute(props: Props): Promise<{ status: WorkspaceTicketStatus; before: TicketStatusSnapshot; after: TicketStatusSnapshot }> {
    const status = await findManageableStatus(this.repository, props.workspaceId, props.id);
    const before = snapshot(status);
    const appearance: TicketStatusAppearance = {};

    if (props.name !== undefined) {
      const name = normalizeTicketStatusName(props.name);
      if (name === null && !status.isSystem) {
        throw new DomainValidationError('The name must be 1 to 48 characters', 'ticket-status-name-invalid');
      }
      const language = await this.repository.findWorkspaceLanguage(props.workspaceId);
      const named = name === null
        ? builtInStatusName(status.behaviour, language)
        : { name, nameLanguage: language, translations: {} };
      if (isTicketStatusNameTaken(await this.repository.findByWorkspaceId(props.workspaceId), named.name, status.getId())) {
        throw new ConflictError('Another status already has this name', 'ticket-status-name-taken');
      }
      // Saving the same name keeps its translations: nothing was renamed
      if (named.name !== status.name || name === null) appearance.name = named;
    }

    if (props.color !== undefined) {
      ensureTicketStatusColor(props.color);
      appearance.color = props.color;
    }

    if (props.isDefault === false && status.isDefault) {
      throw new DomainValidationError('Make another status the default of this behaviour instead', 'ticket-status-default-required');
    }
    const becomesDefault = props.isDefault === true && !status.isDefault;
    if (becomesDefault && !status.isActive) {
      throw new DomainValidationError('An inactive status cannot be the default', 'ticket-status-default-inactive');
    }

    // Only what changes is written, so a request changing something else at the same time keeps its change
    if (becomesDefault) await this.repository.makeDefault(status);
    await this.repository.updateAppearance(status, appearance);
    if (appearance.name) Object.assign(status, appearance.name);
    if (appearance.color !== undefined) status.color = appearance.color;
    if (becomesDefault) status.isDefault = true;
    return { status, before, after: snapshot(status) };
  }
}

function snapshot(status: WorkspaceTicketStatus): TicketStatusSnapshot {
  return { name: status.name, color: status.color, isDefault: status.isDefault };
}
