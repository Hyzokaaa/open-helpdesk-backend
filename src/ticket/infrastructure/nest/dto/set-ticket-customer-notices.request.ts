import { IsDefined } from 'class-validator';

/**
 * Which emails the customer side of a ticket does not get: `'all'` or a list of
 * TicketCustomerNotice values; `[]` turns everything on. The kinds are checked by the domain.
 */
export class SetTicketCustomerNoticesRequest {
  @IsDefined()
  muted!: unknown;
}
