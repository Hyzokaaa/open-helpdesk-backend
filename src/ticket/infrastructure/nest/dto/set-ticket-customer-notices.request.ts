import { IsDefined, IsOptional } from 'class-validator';

/**
 * Which emails the customer side of a ticket does not get: `'all'` or a list of
 * TicketCustomerNotice values; `[]` turns everything on. `mutedChannels` are the ways that are off
 * for every kind (inApp, email): sent, what is muted is muted in the app too; left out, only emails
 * are. Checked by the domain.
 */
export class SetTicketCustomerNoticesRequest {
  @IsDefined()
  muted!: unknown;

  @IsOptional()
  mutedChannels?: unknown;
}
