import { SecretCipher } from './secret-cipher';
import { isEncryptedSecret } from './stored-secret';

/** A column that keeps a password or secret for another service. */
export interface StoredSecretColumn {
  table: string;
  column: string;
}

/** The passwords and secrets kept for other services: encrypted since 1.41.0. */
export const STORED_SECRET_COLUMNS: StoredSecretColumn[] = [
  { table: 'mailboxes', column: 'imapPass' },
  { table: 'workspace_email_senders', column: 'smtpPass' },
  { table: 'system_email_settings', column: 'smtpPass' },
  { table: 'webhooks', column: 'secret' },
];

export interface StoredSecretStore {
  /** The rows of that column that hold a value. */
  values(target: StoredSecretColumn): Promise<Array<{ id: string; value: string }>>;
  /** Writes the new value only if the row still holds the old one; answers whether it did. */
  replace(target: StoredSecretColumn, id: string, from: string, to: string): Promise<boolean>;
}

/**
 * Encrypts the passwords and secrets still saved in plain text, from before they were encrypted.
 * Run at every start: once all are encrypted it changes nothing. A row changed meanwhile (someone
 * saved a new password) is left alone, since what was saved is already encrypted.
 */
export class EncryptPlainSecrets {
  constructor(
    private readonly store: StoredSecretStore,
    private readonly cipher: SecretCipher,
  ) {}

  async execute(columns: StoredSecretColumn[] = STORED_SECRET_COLUMNS): Promise<number> {
    let encrypted = 0;
    for (const target of columns) {
      for (const { id, value } of await this.store.values(target)) {
        if (!value || isEncryptedSecret(value)) continue;
        if (await this.store.replace(target, id, value, this.cipher.encrypt(value))) encrypted++;
      }
    }
    return encrypted;
  }
}
