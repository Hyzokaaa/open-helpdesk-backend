import { AccessDeniedError, EntityNotFoundError } from '../../../shared/domain/errors';
import { User } from '../entities/user';
import { UserRepository } from '../repositories/user.repository';

interface SetUserEmailsProps {
  targetUserId: string;
  disabled: boolean;
  requestingUserIsAdmin: boolean;
}

/**
 * The installation's admins stop (or resume) every email to a person, from any workspace (an
 * address that bounces back, someone who asked). Password resets and account security still go.
 */
export class SetUserEmails {
  constructor(private readonly repository: UserRepository) {}

  async execute(props: SetUserEmailsProps): Promise<{ user: User; changed: boolean }> {
    if (!props.requestingUserIsAdmin) throw new AccessDeniedError('Only system admins can do this');
    const user = await this.repository.findById(props.targetUserId);
    if (!user) throw new EntityNotFoundError('User not found');
    if (user.emailsDisabled === props.disabled) return { user, changed: false };
    user.emailsDisabled = props.disabled;
    await this.repository.update(user);
    return { user, changed: true };
  }
}
