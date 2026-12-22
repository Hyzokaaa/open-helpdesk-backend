import { DomainValidationError } from '../../../shared/domain/errors';
import { PasswordHasher } from '../../../shared/domain/password-hasher';
import { UserRepository } from '../repositories/user.repository';
import { EntityNotFoundError } from '../../../shared/domain/errors';
import { ensurePasswordAcceptable } from '../password-policy';

/** The error code of a wrong current password. */
export const WRONG_CURRENT_PASSWORD = 'wrong-current-password';

interface ChangePasswordProps {
  userId: string;
  currentPassword: string;
  newPassword: string;
}

export class ChangePassword {
  constructor(
    private readonly repository: UserRepository,
    private readonly passwordHasher: PasswordHasher,
  ) {}

  async execute(props: ChangePasswordProps): Promise<void> {
    const user = await this.repository.findById(props.userId);
    if (!user) throw new EntityNotFoundError('User not found');

    const isValid = await this.passwordHasher.compare(props.currentPassword, user.password);
    if (!isValid) {
      // A field of the form, not the session: a 400, so the client does not take it for an expired session
      throw new DomainValidationError('Current password is incorrect', WRONG_CURRENT_PASSWORD);
    }

    ensurePasswordAcceptable(props.newPassword);
    user.password = await this.passwordHasher.hash(props.newPassword);
    await this.repository.update(user);
  }
}
