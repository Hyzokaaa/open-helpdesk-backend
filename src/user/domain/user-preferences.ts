/** The themes the app draws: "system" follows the device's light or dark mode */
export const USER_THEMES = ['system', 'light', 'light-border', 'dark', 'dark-deep'] as const;

export const USER_DATE_FORMATS = ['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD'] as const;

export function isUserTheme(value: unknown): boolean {
  return typeof value === 'string' && (USER_THEMES as readonly string[]).includes(value);
}

export function isUserDateFormat(value: unknown): boolean {
  return typeof value === 'string' && (USER_DATE_FORMATS as readonly string[]).includes(value);
}

/** "auto" (the browser's) or a time zone the runtime knows, such as "Europe/London" */
export function isUserTimezone(value: unknown): boolean {
  if (value === 'auto') return true;
  if (typeof value !== 'string' || value.length === 0 || value.length > 64) return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}
