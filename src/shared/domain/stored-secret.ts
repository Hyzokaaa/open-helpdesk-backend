import { SecretCipher } from './secret-cipher';

/** The shape SecretCipher.encrypt writes: `v1:<iv>:<tag>:<ciphertext>` in base64url. */
const ENCRYPTED = /^v1:[A-Za-z0-9_-]+:[A-Za-z0-9_-]+:[A-Za-z0-9_-]*$/;

export function isEncryptedSecret(stored: string): boolean {
  return ENCRYPTED.test(stored);
}

export interface ReadSecret {
  value: string | null;
  /** It was saved encrypted but cannot be read now: the key changed, so it has to be entered again. */
  unreadable: boolean;
}

/**
 * A password or secret as the database keeps it. Values saved before they were encrypted are
 * still plain text until the startup pass encrypts them, and are read as they are.
 */
export function readStoredSecret(cipher: SecretCipher, stored: string | null): ReadSecret {
  if (!stored || !isEncryptedSecret(stored)) return { value: stored, unreadable: false };
  const value = cipher.decrypt(stored);
  return value === null ? { value: null, unreadable: true } : { value, unreadable: false };
}

export function writeStoredSecret(cipher: SecretCipher, plain: string | null): string | null {
  return plain ? cipher.encrypt(plain) : plain;
}
