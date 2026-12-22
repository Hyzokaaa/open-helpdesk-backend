import { AddressOwner, isExactSpecificity, mailboxSpecificity } from '../../mailbox/domain/mailbox-address-match';

/**
 * How an inbound email's sender is one of the helpdesk's own addresses: `exact` for the main
 * address of the mailbox that read it, one of its exact aliases, or the From the workspace sender
 * sends with; `wildcard` when it only falls under one of that mailbox's wildcard aliases.
 */
export type OwnAddressMatch = 'exact' | 'wildcard';

/** The address inside a From header ("Acme Support <support@acme.example>" or the address alone), lower-cased. */
export function addressOfFromHeader(from: string): string {
  const angle = /<([^>]*)>/.exec(from);
  return (angle ? angle[1] : from).trim().toLowerCase();
}

/**
 * Whether the sender is the helpdesk itself: what it sent coming back (a copy, a loop between two
 * of its own addresses) must never become a ticket or a reply. The mailboxes are the ones that read
 * the email; the sender's From is the workspace sender's, when it has one; `sendsAs` are the
 * addresses the workspace's mailboxes send as when not their own. The mailbox's own sends go out
 * from its main address or an exact alias (never from a wildcard), all covered here.
 */
export function ownAddressMatch(fromAddress: string, mailboxes: AddressOwner[], workspaceSenderFrom?: string | null, sendsAs: string[] = []): OwnAddressMatch | null {
  const from = fromAddress.trim().toLowerCase();
  if (!from) return null;
  if (workspaceSenderFrom && addressOfFromHeader(workspaceSenderFrom) === from) return 'exact';
  // The addresses the workspace's mailboxes send as, when not their own (a noreply…)
  if (sendsAs.some((a) => a.trim().toLowerCase() === from)) return 'exact';
  let match: OwnAddressMatch | null = null;
  for (const mailbox of mailboxes) {
    const specificity = mailboxSpecificity(mailbox, from);
    if (specificity === null) continue;
    if (isExactSpecificity(specificity)) return 'exact';
    match = 'wildcard';
  }
  return match;
}
