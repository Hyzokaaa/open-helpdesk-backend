import { IdGenerator } from '../../../shared/domain/id-generator';
import { SystemInterfaceSettings } from '../entities/system-interface-settings';
import { SystemInterfaceSettingsRepository } from '../repositories/system-interface-settings.repository';
import { TicketOpenMode } from '../enums/ticket-open-mode.enum';
import { parseTicketOpenMode } from './ticket-open-mode-parse';

export interface UpdateSystemInterfaceProps {
  /** Left out keeps it; null goes back to the default. */
  ticketOpenMode?: unknown;
}

/** Changes how the installation's app behaves for everyone; the request is checked before anything is saved. */
export class UpdateSystemInterface {
  constructor(
    private readonly idGenerator: IdGenerator,
    private readonly repository: SystemInterfaceSettingsRepository,
  ) {}

  async execute(props: UpdateSystemInterfaceProps): Promise<{ before: TicketOpenMode | null; after: TicketOpenMode | null }> {
    const ticketOpenMode = props.ticketOpenMode === undefined ? undefined : parseTicketOpenMode(props.ticketOpenMode);
    const settings = (await this.repository.find()) ?? new SystemInterfaceSettings({ id: this.idGenerator.create(), ticketOpenMode: null });
    const before = settings.ticketOpenMode;
    if (ticketOpenMode !== undefined) settings.ticketOpenMode = ticketOpenMode;
    await this.repository.save(settings);
    return { before, after: settings.ticketOpenMode };
  }
}
