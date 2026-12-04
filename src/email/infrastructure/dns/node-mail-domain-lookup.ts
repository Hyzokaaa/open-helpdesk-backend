import { Injectable } from '@nestjs/common';
import { Resolver } from 'dns/promises';
import { MailDomainLookup } from '../../domain/services/recipient-undeliverable-find';

/** The answers that mean the name has no such records: the domain does not exist, or has none of that kind. */
const NO_RECORDS = new Set(['ENOTFOUND', 'ENODATA']);
/** How long an answer is kept, so the emails of a busy ticket do not ask DNS each time */
const CACHE_MS = 10 * 60 * 1000;

/**
 * MailDomainLookup on the system's DNS servers. A domain receives mail through its MX hosts or,
 * without MX, at its own address (RFC 5321); a single empty MX ("0 .") says it takes none (RFC 7505).
 * Any other DNS error (a timeout, a failing server) gives no answer: the email is sent and the mail
 * server decides, so a DNS problem never keeps an email from a real customer.
 */
@Injectable()
export class NodeMailDomainLookup implements MailDomainLookup {
  private readonly resolver = new Resolver({ timeout: 3000, tries: 2 });
  private readonly cache = new Map<string, { answer: boolean; at: number }>();

  async canReceiveMail(domain: string): Promise<boolean | null> {
    const cached = this.cache.get(domain);
    if (cached && Date.now() - cached.at < CACHE_MS) return cached.answer;
    const answer = await this.lookUp(domain);
    if (answer !== null) this.cache.set(domain, { answer, at: Date.now() });
    return answer;
  }

  private async lookUp(domain: string): Promise<boolean | null> {
    const mx = await this.records(() => this.resolver.resolveMx(domain));
    if (mx === null) return null;
    if (mx.length > 0) return !isNullMx(mx);

    const [v4, v6] = await Promise.all([
      this.records(() => this.resolver.resolve4(domain)),
      this.records(() => this.resolver.resolve6(domain)),
    ]);
    if ((v4?.length ?? 0) > 0 || (v6?.length ?? 0) > 0) return true;
    if (v4 === null || v6 === null) return null;
    return false;
  }

  /** The records, none when the name has none, or null when DNS did not answer */
  private async records<T>(query: () => Promise<T[]>): Promise<T[] | null> {
    try {
      return await query();
    } catch (error) {
      return NO_RECORDS.has((error as { code?: string })?.code ?? '') ? [] : null;
    }
  }
}

/** "0 ." alone: the domain says it receives no email */
function isNullMx(mx: { exchange: string }[]): boolean {
  return mx.length === 1 && (mx[0].exchange === '' || mx[0].exchange === '.');
}
