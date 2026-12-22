import { IdGenerator } from '../../../shared/domain/id-generator';
import { AccountRepository } from '../repositories/account.repository';
import { Account } from '../entities/account';
import { CreateAccountForUser } from './account-create-for-user';

interface Props {
  userId: string;
  firstName: string;
}

/**
 * The account a person owns, created the first time they need one: someone who signed in with a
 * provider, or came in by invitation, has none until they create a workspace of their own.
 */
export class FindOrCreateOwnerAccount {
  constructor(
    private readonly idGenerator: IdGenerator,
    private readonly accountRepository: AccountRepository,
  ) {}

  async execute(props: Props): Promise<Account> {
    const existing = await this.accountRepository.findByOwnerId(props.userId);
    if (existing) return existing;
    return new CreateAccountForUser(this.idGenerator, this.accountRepository).execute(props);
  }
}
