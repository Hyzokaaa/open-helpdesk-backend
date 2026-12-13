import { isPasswordAcceptable, PASSWORD_MIN_LENGTH } from '../password-policy';

const EMAIL = /^[^\s@]+@[^\s@]+$/;

/**
 * Whether ADMIN_EMAIL and ADMIN_PASSWORD can create the first system administrator: says what is
 * wrong, or null when they can. The password follows the rule of every password in the app. They
 * are only read while the installation has no system administrator.
 */
export function firstAdminCredentialsProblem(email: string | undefined, password: string | undefined): string | null {
  if (!email?.trim() || !password) {
    return 'There is no system administrator yet: set ADMIN_EMAIL and ADMIN_PASSWORD to create the first one';
  }
  if (!EMAIL.test(email.trim())) return 'ADMIN_EMAIL is not an email address';
  if (!isPasswordAcceptable(password)) {
    return `ADMIN_PASSWORD must be at least ${PASSWORD_MIN_LENGTH} characters`;
  }
  return null;
}
