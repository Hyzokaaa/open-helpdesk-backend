import { ConflictError, DomainValidationError } from '../../../shared/domain/errors';
import { IdGenerator } from '../../../shared/domain/id-generator';
import { TicketStatus } from '../../../ticket/domain/enums/ticket-status.enum';
import { WorkspaceTicketStatus } from '../entities/workspace-ticket-status';
import { WorkspaceTicketStatusRepository } from '../repositories/workspace-ticket-status.repository';
import {
  MAX_TICKET_STATUSES,
  ensureTicketStatusColor,
  isManageableBehaviour,
  isTicketStatusNameTaken,
  normalizeTicketStatusName,
} from '../ticket-status-rules';

interface Props {
  workspaceId: string;
  behaviour: string;
  name: string;
  color: string;
}

/**
 * Adds a status of the workspace's own, after all the others. Its behaviour is chosen now and
 * never changes; it is not the default of its behaviour until somebody makes it so.
 */
export class CreateTicketStatus {
  constructor(
    private readonly idGenerator: IdGenerator,
    private readonly repository: WorkspaceTicketStatusRepository,
  ) {}

  async execute(props: Props): Promise<WorkspaceTicketStatus> {
    const behaviour = props.behaviour as TicketStatus;
    if (!Object.values(TicketStatus).includes(behaviour) || !isManageableBehaviour(behaviour)) {
      throw new DomainValidationError('Choose what happens to a ticket in this status', 'ticket-status-behaviour-invalid');
    }
    const name = normalizeTicketStatusName(props.name);
    if (!name) throw new DomainValidationError('The name must be 1 to 48 characters', 'ticket-status-name-invalid');
    ensureTicketStatusColor(props.color);

    const existing = await this.repository.findByWorkspaceId(props.workspaceId);
    // Only those the settings show count, so the limit there and here is the same
    if (existing.filter((s) => isManageableBehaviour(s.behaviour)).length >= MAX_TICKET_STATUSES) {
      throw new ConflictError(`A workspace can have up to ${MAX_TICKET_STATUSES} statuses`, 'ticket-status-limit-reached');
    }
    if (isTicketStatusNameTaken(existing, name)) {
      throw new ConflictError('Another status already has this name', 'ticket-status-name-taken');
    }

    const status = new WorkspaceTicketStatus({
      id: this.idGenerator.create(),
      workspaceId: props.workspaceId,
      behaviour,
      name,
      // Written by an admin, in the workspace's language: it reads the same in every language
      nameLanguage: await this.repository.findWorkspaceLanguage(props.workspaceId),
      translations: {},
      color: props.color,
      position: existing.reduce((max, s) => Math.max(max, s.position), -1) + 1,
      isDefault: false,
      isActive: true,
      isSystem: false,
    });
    await this.repository.create(status);
    return status;
  }
}
