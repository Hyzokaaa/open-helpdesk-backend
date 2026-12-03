/** How to reach a mailbox's IMAP server, as its settings (or a connection test) give it. */
export interface ImapConnectionSettings {
  host: string;
  /** Absent: 993 with TLS, 143 without. */
  port?: number | null;
  user: string;
  pass: string;
  /** 'tls', 'tls-insecure', 'starttls' or 'none'; absent, `tls` decides (false: none). */
  encryption?: string | null;
  tls?: boolean | null;
}

/**
 * The ImapFlow options for these settings: one place for every IMAP connection (polling, moving
 * read emails, the connection test, folder checks, the copy saved in Sent).
 */
export function imapConnectionOptions(settings: ImapConnectionSettings) {
  const encryption = settings.encryption ?? (settings.tls === false ? 'none' : 'tls');
  const secure = encryption === 'tls' || encryption === 'tls-insecure';
  const tlsOptions = encryption === 'tls-insecure' ? { rejectUnauthorized: false } : undefined;
  return {
    host: settings.host,
    port: settings.port ?? (secure ? 993 : 143),
    secure,
    ...(tlsOptions && { tls: tlsOptions }),
    auth: { user: settings.user, pass: settings.pass },
    logger: false as const,
  };
}
