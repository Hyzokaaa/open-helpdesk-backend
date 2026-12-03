const REFERENCE_CODE_PATTERN = /^[A-Z0-9]{1,10}$/;

/**
 * A short code as stored and shown (a ticket reference prefix, an organization's reference):
 * 1 to 10 letters or digits, upper case. Null when invalid.
 */
export function normalizeReferenceCode(value: string | null | undefined): string | null {
  const code = String(value ?? '').trim().toUpperCase();
  return REFERENCE_CODE_PATTERN.test(code) ? code : null;
}
