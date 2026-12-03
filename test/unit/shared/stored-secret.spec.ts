import { isEncryptedSecret, readStoredSecret, writeStoredSecret } from '../../../src/shared/domain/stored-secret';
import { AesSecretCipher } from '../../../src/shared/infrastructure/aes-secret-cipher';

describe('A password as the database keeps it', () => {
  const cipher = new AesSecretCipher('key-one');

  it('is written encrypted and read back', () => {
    const stored = writeStoredSecret(cipher, 'p@ss:word')!;
    expect(isEncryptedSecret(stored)).toBe(true);
    expect(stored).not.toContain('p@ss');
    expect(readStoredSecret(cipher, stored)).toEqual({ value: 'p@ss:word', unreadable: false });
  });

  it('keeps nothing as nothing', () => {
    expect(writeStoredSecret(cipher, null)).toBeNull();
    expect(writeStoredSecret(cipher, '')).toBe('');
    expect(readStoredSecret(cipher, null)).toEqual({ value: null, unreadable: false });
  });

  it('reads a value saved before encryption as it is, even one with colons', () => {
    expect(readStoredSecret(cipher, 'old-plain')).toEqual({ value: 'old-plain', unreadable: false });
    expect(readStoredSecret(cipher, 'v1:looks:like:it but has spaces')).toEqual({ value: 'v1:looks:like:it but has spaces', unreadable: false });
  });

  it('says so when the key changed, instead of using the ciphertext as the password', () => {
    const stored = writeStoredSecret(new AesSecretCipher('key-two'), 'secret')!;
    expect(readStoredSecret(cipher, stored)).toEqual({ value: null, unreadable: true });
  });
});
