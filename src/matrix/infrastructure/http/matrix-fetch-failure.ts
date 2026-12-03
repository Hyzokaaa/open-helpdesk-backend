import { connectionErrorDetail } from '../../../shared/infrastructure/connection-error-detail';

const CERTIFICATE = /CERT|SSL|TLS|SELF_SIGNED|UNABLE_TO_VERIFY/;

/**
 * Why a request to a Matrix server got no answer, in words a person can act on. Node's fetch says
 * only "fetch failed" and keeps the reason in `cause`.
 */
export function matrixFetchFailure(url: string, error: unknown): string {
  const host = hostOf(url);
  const cause = (error as { cause?: unknown })?.cause ?? error;
  const code = String((cause as { code?: unknown })?.code ?? '');
  const message = String((cause as { message?: unknown })?.message ?? '');
  const name = String((error as { name?: unknown })?.name ?? '');

  if (/redirect/i.test(message)) return `${host} redirects to another address, so it is not the Matrix server itself: type the server's address`;
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') return `the name ${host} was not found (DNS)`;
  if (code === 'ECONNREFUSED') return `${host} refused the connection`;
  if (code === 'ECONNRESET') return `${host} closed the connection`;
  if (code === 'ETIMEDOUT' || name === 'TimeoutError' || /No answer within/.test(message)) return `${host} did not answer in time`;
  if (CERTIFICATE.test(code)) return `the certificate of ${host} is not valid (${code})`;
  return `${host} did not answer: ${connectionErrorDetail(cause)}`;
}

function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}
