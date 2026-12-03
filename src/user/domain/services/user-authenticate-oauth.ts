import { AccessDeniedError } from '../../../shared/domain/errors';
import { IdGenerator } from '../../../shared/domain/id-generator';
import { PasswordHasher } from '../../../shared/domain/password-hasher';
import { User } from '../entities/user';
import { UserSignupMethod } from '../enums/user-signup-method.enum';
import { normalizeUserName } from '../user-name';
import { normalizeSignupSource, RawSignupSource } from '../user-signup-source';
import { UserRepository } from '../repositories/user.repository';
import { SystemLanguageSettingsRepository } from '../repositories/system-language-settings.repository';
import { newUserLanguage } from '../new-user-language';

interface AuthenticateOAuthProps {
  email: string;
  firstName: string;
  lastName: string;
  authProvider: string;
  /** Whether the provider itself vouches that the address belongs to the person signing in. */
  emailVerified: boolean;
  /** Where the person came from; only kept when this sign-in creates the account */
  signupSource?: RawSignupSource | null;
}

export class AuthenticateOAuth {
  constructor(
    private readonly idGenerator: IdGenerator,
    private readonly repository: UserRepository,
    private readonly passwordHasher: PasswordHasher,
    /** The installation's default language, for the accounts it makes */
    private readonly languageSettings?: SystemLanguageSettingsRepository,
  ) {}

  async execute(props: AuthenticateOAuthProps): Promise<User> {
    const existing = await this.repository.findByEmail(props.email);

    if (existing) {
      if (!existing.isActive) {
        throw new Error('Account is deactivated');
      }
      // Only a provider that vouches for the address may open an account registered with it
      if (!props.emailVerified) {
        throw new AccessDeniedError(
          'This email is already registered. Sign in with your password instead.',
        );
      }
      if (props.emailVerified && !existing.isEmailVerified) {
        existing.isEmailVerified = true;
        await this.repository.update(existing);
      }
      return existing;
    }

    const randomPassword = Array.from({ length: 32 }, () =>
      Math.random().toString(36).charAt(2),
    ).join('');
    const hashedPassword = await this.passwordHasher.hash(randomPassword);

    const user = new User({
      id: this.idGenerator.create(),
      email: props.email,
      password: hashedPassword,
      firstName: normalizeUserName(props.firstName),
      lastName: normalizeUserName(props.lastName),
      isActive: true,
      isSystemAdmin: false,
      // Unverified addresses go through the usual email verification before the account is usable
      isEmailVerified: props.emailVerified,
      language: await newUserLanguage(null, this.languageSettings),
      theme: 'system',
      autoCreated: false,
      authProvider: props.authProvider,
      signupMethod: props.authProvider === 'google' ? UserSignupMethod.GOOGLE : null,
      signupSource: normalizeSignupSource(props.signupSource),
    });

    await this.repository.create(user);
    return user;
  }
}
