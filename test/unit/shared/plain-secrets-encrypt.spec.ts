import { EncryptPlainSecrets, STORED_SECRET_COLUMNS, StoredSecretColumn, StoredSecretStore } from '../../../src/shared/domain/plain-secrets-encrypt';
import { AesSecretCipher } from '../../../src/shared/infrastructure/aes-secret-cipher';
import { readStoredSecret } from '../../../src/shared/domain/stored-secret';

/** Rows in memory, by "table.column"; a hook can change a row between reading and writing. */
class MemoryStore implements StoredSecretStore {
  rows: Record<string, Record<string, string>> = {};
  beforeReplace: (key: string, id: string) => void = () => undefined;

  async values(t: StoredSecretColumn) {
    return Object.entries(this.rows[`${t.table}.${t.column}`] ?? {}).map(([id, value]) => ({ id, value }));
  }

  async replace(t: StoredSecretColumn, id: string, from: string, to: string) {
    const key = `${t.table}.${t.column}`;
    this.beforeReplace(key, id);
    if (this.rows[key][id] !== from) return false;
    this.rows[key][id] = to;
    return true;
  }
}

describe('Encrypting the passwords saved in plain text', () => {
  const cipher = new AesSecretCipher('test-key');
  let store: MemoryStore;

  beforeEach(() => {
    store = new MemoryStore();
    store.rows = {
      'mailboxes.imapPass': { m1: 'imap-secret', m2: cipher.encrypt('already') },
      'workspace_email_senders.smtpPass': { s1: 'smtp-secret' },
      'system_email_settings.smtpPass': { x: 'system-secret' },
      'webhooks.secret': { w1: 'whsec_abc' },
    };
  });

  it('encrypts every plain value of the four columns, and leaves the encrypted ones', async () => {
    const already = store.rows['mailboxes.imapPass'].m2;
    expect(await new EncryptPlainSecrets(store, cipher).execute()).toBe(4);

    expect(store.rows['mailboxes.imapPass'].m2).toBe(already);
    const read = (key: string, id: string) => readStoredSecret(cipher, store.rows[key][id]).value;
    expect(read('mailboxes.imapPass', 'm1')).toBe('imap-secret');
    expect(read('workspace_email_senders.smtpPass', 's1')).toBe('smtp-secret');
    expect(read('system_email_settings.smtpPass', 'x')).toBe('system-secret');
    expect(read('webhooks.secret', 'w1')).toBe('whsec_abc');
    expect(JSON.stringify(store.rows)).not.toMatch(/imap-secret|smtp-secret|system-secret|whsec_abc/);
  });

  it('changes nothing the second time', async () => {
    await new EncryptPlainSecrets(store, cipher).execute();
    const before = JSON.stringify(store.rows);
    expect(await new EncryptPlainSecrets(store, cipher).execute()).toBe(0);
    expect(JSON.stringify(store.rows)).toBe(before);
  });

  it('leaves a row someone saved meanwhile', async () => {
    const saved = cipher.encrypt('new-password');
    store.beforeReplace = (key, id) => { if (key === 'mailboxes.imapPass' && id === 'm1') store.rows[key][id] = saved; };
    expect(await new EncryptPlainSecrets(store, cipher).execute(STORED_SECRET_COLUMNS.slice(0, 1))).toBe(0);
    expect(store.rows['mailboxes.imapPass'].m1).toBe(saved);
  });
});
