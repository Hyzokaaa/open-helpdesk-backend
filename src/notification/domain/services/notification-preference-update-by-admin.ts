import { DomainValidationError } from '../../../shared/domain/errors';
import { NotificationPreference } from '../entities/notification-preference';
import { UpdateNotificationPreference, UpdatePreferenceProps } from './notification-preference-update';

/**
 * Someone else's notification choices, as an admin changes them. Matrix stays the person's own:
 * an admin may switch the channel off, never on, since only they connected and verified the
 * account it writes to. Who may do this at all is the caller's check.
 */
export class UpdateNotificationPreferenceByAdmin {
  constructor(private readonly update: UpdateNotificationPreference) {}

  async execute(props: UpdatePreferenceProps): Promise<NotificationPreference> {
    if (props.matrixEnabled === true) throw new DomainValidationError('Only the person can turn Matrix on');
    return this.update.execute(props);
  }
}
