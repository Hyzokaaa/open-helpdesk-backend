import { RecipientCheck, SendEmailParams, SendEmailResult } from './email.service';

/**
 * Sends only to the recipients that can receive email. Those whose domain cannot are left out and
 * named in the result; with nobody left nothing is sent, and the result says why (not a failure of
 * the server: no server was asked). Without a check, everyone gets it.
 */
export async function sendToDeliverable<R extends SendEmailResult>(
  check: RecipientCheck | undefined,
  params: SendEmailParams,
  send: (params: SendEmailParams) => Promise<R>,
): Promise<R | SendEmailResult> {
  const recipients = Array.isArray(params.to) ? params.to : [params.to];
  const undeliverable = check ? await check.undeliverable(recipients) : [];
  if (undeliverable.length === 0) return send(params);

  const rest = recipients.filter((recipient) => !undeliverable.includes(recipient));
  if (rest.length === 0) return { success: false, undeliverable };
  const result = await send({ ...params, to: Array.isArray(params.to) ? rest : rest[0] });
  return { ...result, undeliverable };
}

/** A send that did not happen because no recipient could receive it */
export function isUndeliverableOnly(result: SendEmailResult): boolean {
  return !result.success && (result.undeliverable?.length ?? 0) > 0;
}
