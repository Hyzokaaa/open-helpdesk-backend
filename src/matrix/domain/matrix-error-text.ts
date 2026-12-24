import { MatrixApiError } from './matrix-client';

const MAX_LENGTH = 300;

/**
 * What went wrong with a notice, fit for the audit log, which a workspace's admins read: the Matrix
 * server's words without access tokens, people's Matrix IDs (theirs to share) or what follows a
 * link's host (the terms link carries a personal signature). Anything that did not come from Matrix
 * is only said to be internal: the server's log has it.
 */
export function auditableMatrixError(error: unknown, token: string | null = null): { error: string; errorCode: string | null } {
  if (!(error instanceof MatrixApiError)) return { error: 'Internal error: see the server log', errorCode: null };
  const text = (token ? error.message.split(token).join('[token]') : error.message)
    .replace(/(https?:\/\/)[^\s/@]+@/gi, '$1')
    .replace(/(https?:\/\/[^\s/?#"'<>]+)[^\s"'<>]*/gi, '$1')
    .replace(/\bBearer\s+\S+/gi, 'Bearer [token]')
    .replace(/\baccess_token\s*[=:]\s*\S+/gi, 'access_token=[token]')
    .replace(/\b(?:syt|syr|mct|mat|mcr)_[\w-]+/g, '[token]')
    .replace(/@[^\s:@]+:[^\s,;)"']+/g, '[Matrix ID]')
    .replace(/[\s\u0000-\u001f\u007f]+/g, ' ')
    .trim();
  return { error: text.length > MAX_LENGTH ? `${text.slice(0, MAX_LENGTH)}…` : text, errorCode: error.errcode };
}
