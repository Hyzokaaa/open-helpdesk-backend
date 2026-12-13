import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UserModel } from '../../user/infrastructure/typeorm/models/user.model';
import { AccountModel } from '../../account/infrastructure/typeorm/models/account.model';
import { BcryptPasswordHasher } from './bcrypt-password-hasher';
import { UlidGenerator } from './ulid-generator';
import { firstAdminCredentialsProblem } from '../../user/domain/services/user-first-admin-credentials';

@Injectable()
export class SeederService implements OnModuleInit {
  private readonly logger = new Logger(SeederService.name);

  constructor(
    @InjectRepository(UserModel)
    private readonly userRepository: Repository<UserModel>,
    @InjectRepository(AccountModel)
    private readonly accountRepository: Repository<AccountModel>,
    private readonly config: ConfigService,
    private readonly passwordHasher: BcryptPasswordHasher,
    private readonly idGenerator: UlidGenerator,
  ) {}

  async onModuleInit() {
    await this.seedAdmin();
  }

  /**
   * Creates the first system administrator from ADMIN_EMAIL and ADMIN_PASSWORD, only while the
   * installation has none: after that they are not read, so the administrator can change their
   * email and password in the app without a second one appearing on the next start. On a new
   * installation (no people yet), missing credentials stop the start, instead of falling back to a
   * default anyone could try.
   */
  private async seedAdmin() {
    const email = this.config.get<string>('ADMIN_EMAIL')?.trim();
    const password = this.config.get<string>('ADMIN_PASSWORD');

    if (await this.userRepository.countBy({ isSystemAdmin: true })) {
      if (email) await this.ensureAdminAccount(email);
      return;
    }

    const problem = firstAdminCredentialsProblem(email, password)
      ?? (email && (await this.userRepository.findOneBy({ email }))
        ? `ADMIN_EMAIL ${email} belongs to an account that is not a system administrator: choose another one`
        : null);
    if (problem || !email || !password) {
      // A new installation does not start without its administrator. One that already has people
      // keeps running after an update, and creates the administrator once the variables are set
      if (!(await this.userRepository.count())) throw new Error(problem ?? 'ADMIN_EMAIL and ADMIN_PASSWORD are needed');
      this.logger.error(`No system administrator: ${problem}`);
      return;
    }

    const hashedPassword = await this.passwordHasher.hash(password);
    const user = new UserModel();
    user.id = this.idGenerator.create();
    user.email = email;
    user.password = hashedPassword;
    user.firstName = 'System';
    user.lastName = 'Admin';
    user.isActive = true;
    user.isSystemAdmin = true;
    user.isEmailVerified = true;
    user.language = 'en';
    user.theme = 'system';

    await this.userRepository.save(user);

    const account = new AccountModel();
    account.id = this.idGenerator.create();
    account.ownerId = user.id;
    account.name = `${user.firstName}'s Account`;
    await this.accountRepository.save(account);

    this.logger.log(`Admin user created: ${email}`);
  }

  /** An administrator seeded before accounts existed gets one. */
  private async ensureAdminAccount(email: string) {
    const existing = await this.userRepository.findOneBy({ email });
    if (!existing) return;
    const hasAccount = await this.accountRepository.findOneBy({ ownerId: existing.id });
    if (hasAccount) return;
    const account = new AccountModel();
    account.id = this.idGenerator.create();
    account.ownerId = existing.id;
    account.name = `${existing.firstName}'s Account`;
    await this.accountRepository.save(account);
    this.logger.log(`Account created for existing admin: ${email}`);
  }
}
