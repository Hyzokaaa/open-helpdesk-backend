/**
 * Why an inbound email was written by a machine and not by a person: an out-of-office reply, a
 * bounce, a mailing list, a robot's report (see automaticEmailReason).
 */
export enum AutomaticEmailReason {
  /** `Auto-Submitted` other than `no` (RFC 3834). */
  AUTO_SUBMITTED = 'auto-submitted',
  /** `Precedence: bulk`, `junk`, `list` or `auto_reply`. */
  PRECEDENCE = 'precedence',
  /** `X-Autoreply` or `X-Autorespond`, as some servers mark their automatic replies. */
  X_AUTOREPLY = 'x-autoreply',
  /** An empty `Return-Path` (`<>`): a bounce or another message nothing may answer (RFC 5321). */
  NULL_RETURN_PATH = 'null-return-path',
  /** Sent by `mailer-daemon@` or `postmaster@`: the mail system itself. */
  MAIL_SYSTEM = 'mail-system',
}
