import { IdGenerator } from '../../../shared/domain/id-generator';
import { DomainValidationError } from '../../../shared/domain/errors';
import { AbuseAlertLimits, SystemSafetySettings } from '../entities/system-safety-settings';
import { MailWhileSuspended } from '../enums/mail-while-suspended.enum';
import { SystemSafetySettingsRepository } from '../repositories/system-safety-settings.repository';

export interface UpdateSystemSafetyProps {
  /** Left out keeps it */
  mailWhileSuspended?: unknown;
  /** Only what is given changes; the rest is kept */
  abuseAlerts?: Partial<Record<keyof AbuseAlertLimits, unknown>>;
}

export interface SystemSafetySnapshot {
  mailWhileSuspended: MailWhileSuspended;
  abuseAlerts: AbuseAlertLimits;
}

const MODES = Object.values(MailWhileSuspended) as string[];

export const MIN_ABUSE_LIMIT = 1;
export const MAX_ABUSE_LIMIT = 100000;
const LIMIT_KEYS = ['ticketsPerHour', 'customerEmailsPerHour', 'newWorkspaceTicketsPerHour', 'newWorkspaceCustomerEmailsPerHour'] as const;

const snapshot = (s: SystemSafetySettings): SystemSafetySnapshot => ({ mailWhileSuspended: s.mailWhileSuspended, abuseAlerts: { ...s.abuseAlerts } });

/** Changes how the installation protects itself from misuse; the request is checked before anything is saved. */
export class UpdateSystemSafety {
  constructor(
    private readonly idGenerator: IdGenerator,
    private readonly repository: SystemSafetySettingsRepository,
  ) {}

  async execute(props: UpdateSystemSafetyProps): Promise<{ before: SystemSafetySnapshot; after: SystemSafetySnapshot }> {
    if (props.mailWhileSuspended !== undefined && !MODES.includes(props.mailWhileSuspended as string)) {
      throw new DomainValidationError(`mailWhileSuspended must be one of: ${MODES.join(', ')}`);
    }
    const alerts = props.abuseAlerts ?? {};
    if (alerts.enabled !== undefined && typeof alerts.enabled !== 'boolean') {
      throw new DomainValidationError('abuseAlerts.enabled must be true or false');
    }
    for (const key of LIMIT_KEYS) {
      const value = alerts[key];
      if (value !== undefined && (typeof value !== 'number' || !Number.isInteger(value) || value < MIN_ABUSE_LIMIT || value > MAX_ABUSE_LIMIT)) {
        throw new DomainValidationError(`abuseAlerts.${key} must be a whole number from ${MIN_ABUSE_LIMIT} to ${MAX_ABUSE_LIMIT}`);
      }
    }

    const settings = (await this.repository.find()) ?? SystemSafetySettings.defaults(this.idGenerator.create());
    const before = snapshot(settings);
    if (props.mailWhileSuspended !== undefined) settings.mailWhileSuspended = props.mailWhileSuspended as MailWhileSuspended;
    if (alerts.enabled !== undefined) settings.abuseAlerts.enabled = alerts.enabled as boolean;
    for (const key of LIMIT_KEYS) if (alerts[key] !== undefined) settings.abuseAlerts[key] = alerts[key] as number;
    await this.repository.save(settings);
    return { before, after: snapshot(settings) };
  }
}
