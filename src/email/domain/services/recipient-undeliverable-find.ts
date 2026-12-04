/**
 * What a domain publishes for mail: true when it can receive email, false when it says it cannot,
 * null when DNS gave no answer (a timeout, a failing server). Only a sure "cannot" stops a send.
 */
export interface MailDomainLookup {
  canReceiveMail(domain: string): Promise<boolean | null>;
}

/**
 * The recipients whose domain cannot receive email: no MX and no address to fall back to (RFC 5321),
 * or a null MX (RFC 7505), as a domain with no mail server answers. Sending to them only brings a
 * bounce back, as a phishing sender's made-up domain did. Each domain is asked once; an address
 * without a domain is left to the mail server to judge.
 */
export class FindUndeliverableRecipients {
  constructor(private readonly lookup: MailDomainLookup) {}

  async execute(addresses: string[]): Promise<string[]> {
    const answers = new Map<string, Promise<boolean | null>>();
    const deliverable = await Promise.all(addresses.map(async (address) => {
      const domain = domainOf(address);
      if (!domain) return true;
      if (!answers.has(domain)) answers.set(domain, this.lookup.canReceiveMail(domain));
      return (await answers.get(domain)) !== false;
    }));
    return addresses.filter((_, i) => !deliverable[i]);
  }
}

/** The domain of an address, also written with a name ("Ana <ana@example.org>"), in lower case. */
export function domainOf(address: string): string | null {
  const bracketed = /<([^>]+)>/.exec(address);
  const plain = (bracketed ? bracketed[1] : address).trim();
  const at = plain.lastIndexOf('@');
  if (at < 1) return null;
  const domain = plain.slice(at + 1).toLowerCase().replace(/\.$/, '');
  return domain || null;
}
