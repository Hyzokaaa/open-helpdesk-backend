import { Inject, Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { EncryptPlainSecrets } from '../../domain/plain-secrets-encrypt';
import { EnvSecretCipher } from '../aes-secret-cipher';
import { SqlStoredSecretStore } from '../typeorm/sql-stored-secret-store';

/**
 * At start, encrypts the passwords and secrets saved in plain text before 1.41.0. A failure is
 * logged and never stops the start: those values are still read as they are.
 */
@Injectable()
export class StoredSecretsEncryptionService implements OnApplicationBootstrap {
  private readonly logger = new Logger(StoredSecretsEncryptionService.name);

  constructor(
    private readonly dataSource: DataSource,
    @Inject() private readonly cipher: EnvSecretCipher,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    try {
      const encrypted = await new EncryptPlainSecrets(new SqlStoredSecretStore(this.dataSource), this.cipher).execute();
      if (encrypted > 0) this.logger.log(`Encrypted ${encrypted} password(s) and secret(s) saved in plain text`);
    } catch (error) {
      this.logger.error(`Could not encrypt the saved passwords and secrets: ${(error as Error).message}`);
    }
  }
}
