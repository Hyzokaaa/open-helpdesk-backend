import { IsDefined, IsOptional } from 'class-validator';

/**
 * What the team does not hear of a ticket: `muted` is `'all'` or the events that are off
 * (created, customer-reply, team-comment, assignment, mention, status-changed, reopened, transfer,
 * sla-breached); `mutedChannels` the ways that are off for every event (inApp, email, matrix,
 * rooms). Both empty turns everything on. Checked by the domain.
 */
export class SetTicketTeamNoticesRequest {
  @IsDefined()
  muted!: unknown;

  @IsOptional()
  mutedChannels?: unknown;
}
