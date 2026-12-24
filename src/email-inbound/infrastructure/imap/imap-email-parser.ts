import { senderAuthenticated } from '../../domain/sender-authentication';
import { extractThreadIds, ThreadIds } from '../../../email/domain/ticket-email-thread';
import { SENT_BY_HELPDESK_HEADER } from '../../../email/domain/auto-submitted';
import { htmlToText } from '../../domain/email-reply-html-rules';
import { automaticEmailReason, readEmailHeaders } from '../../domain/automatic-email';
import { AutomaticEmailReason } from '../../domain/enums/automatic-email-reason.enum';

export interface ParsedInboundEmail {
  fromAddress: string;
  fromName?: string;
  toAddresses: string[];
  subject: string;
  /**
   * The whole email as plain text, quote and signature included: telling what the sender wrote
   * apart from the quote is the domain's job, and only for replies (see ExtractEmailReply).
   */
  body: string;
  /** The HTML part, when the email has one: the quote is found by its structure first. */
  html?: string;
  /** Ticket and comment ids of the thread the email replies to; empty for a new conversation. */
  thread: ThreadIds;
  attachments: ParsedAttachment[];
  mailboxId?: string;
  date?: Date;
  /** Received while the workspace was suspended, taken in quietly: no confirmation to the customer. */
  withoutCustomerEmails?: boolean;
  /** Not mail that just came in: an admin asked to import it, or it arrived before its mailbox was connected. Its department's agents are not told of each ticket. */
  oldMail?: boolean;
  /**
   * Why a machine wrote it (an out-of-office reply, a bounce, a list, a robot), when one did; null
   * when a person did. It still reaches a ticket, but the helpdesk never answers it.
   */
  automatic?: AutomaticEmailReason | null;
  /** It carries the helpdesk's own marker (see SENT_BY_HELPDESK_HEADER): an email it sent */
  sentByHelpdesk?: boolean;
  /**
   * An email attached whole to this one (forwarded "as attachment", an .eml): its sender, subject,
   * date, text and files. The .eml stays in `attachments` too: only an agent's forward, once taken as
   * one, puts the email's own files in its place.
   */
  attachedMessage?: AttachedMessage;
  /** The receiving server vouches for the From (DMARC or the From's own DKIM passed): see senderAuthenticated. */
  senderAuthenticated?: boolean;
}

export interface AttachedMessage {
  fromAddress: string;
  fromName?: string;
  subject: string;
  date?: Date;
  body: string;
  attachments: ParsedAttachment[];
}

export interface ParsedAttachment {
  filename: string;
  mimeType: string;
  size: number;
  content: Buffer;
  /** Shown inside the text rather than attached (a signature's logo): not one of the email's files. */
  inline?: boolean;
}

export class ImapEmailParser {
  async parse(envelope: ImapEnvelope, rawMime: string): Promise<ParsedInboundEmail> {
    const fromAddress = (envelope.from ?? '').toLowerCase();
    const toAddresses = [
      ...(envelope.to ?? []),
      ...(envelope.cc ?? []),
    ].map((a) => a.toLowerCase());
    const subject = envelope.subject || '(No subject)';

    const { body, html, attachments, inReplyTo, references, attachedMessage } = await this.parseRawMime(rawMime);
    // The answered message is in In-Reply-To; References holds the rest of the thread
    const thread = extractThreadIds(envelope.inReplyTo, inReplyTo, references);

    const headers = readEmailHeaders(rawMime);
    return {
      fromAddress,
      fromName: envelope.fromName || undefined,
      toAddresses,
      subject,
      body: body || '(No content)',
      ...(html ? { html } : {}),
      thread,
      attachments,
      date: envelope.date ?? undefined,
      automatic: automaticEmailReason(headers, fromAddress),
      sentByHelpdesk: headers.has(SENT_BY_HELPDESK_HEADER.toLowerCase()),
      senderAuthenticated: senderAuthenticated(headers, fromAddress),
      ...(attachedMessage && { attachedMessage }),
    };
  }

  private async parseRawMime(raw: string): Promise<{
    body: string;
    html?: string;
    attachments: ParsedAttachment[];
    inReplyTo?: string;
    references?: string | string[];
    attachedMessage?: AttachedMessage;
  }> {
    try {
      const { simpleParser } = require('mailparser');
      const parsed = await simpleParser(raw);

      const html = typeof parsed.html === 'string' && parsed.html.trim() ? parsed.html : undefined;
      const body = this.cleanBody(parsed.text || (html ? htmlToText(html) : raw));
      const toAttachment = (att: any): ParsedAttachment => ({
        filename: att.filename || 'attachment',
        mimeType: att.contentType || 'application/octet-stream',
        size: att.size || att.content?.length || 0,
        content: att.content,
        ...((att.related || att.contentDisposition === 'inline') && { inline: true }),
      });
      // The first email attached whole is also read as a message; every attachment stays a file
      let attachedMessage: AttachedMessage | undefined;
      const attachments: ParsedAttachment[] = [];
      for (const att of parsed.attachments ?? []) {
        attachments.push(toAttachment(att));
        if (!attachedMessage && att.contentType === 'message/rfc822' && att.content) {
          const inner = await simpleParser(att.content).catch(() => null);
          const from = inner?.from?.value?.[0];
          if (inner && from?.address) {
            const innerHtml = typeof inner.html === 'string' && inner.html.trim() ? inner.html : undefined;
            attachedMessage = {
              fromAddress: String(from.address).toLowerCase(),
              ...(from.name && { fromName: String(from.name) }),
              subject: inner.subject || '',
              ...(inner.date && { date: inner.date }),
              body: this.cleanBody(inner.text || (innerHtml ? htmlToText(innerHtml) : '')),
              attachments: (inner.attachments ?? []).map(toAttachment),
            };
          }
        }
      }

      return { body, html, attachments, inReplyTo: parsed.inReplyTo, references: parsed.references, attachedMessage };
    } catch {
      return { body: this.cleanBody(raw), attachments: [] };
    }
  }

  /** Line endings and blank lines tidied; nothing the sender wrote or quoted is removed. */
  private cleanBody(text: string): string {
    if (!text) return '';
    const plain = /<(html|body|div|p)[\s>]/i.test(text) ? htmlToText(text) : text;
    return plain
      .replace(/\r\n?/g, '\n')
      // Trailing spaces go, except the one of the signature separator "-- " (RFC 3676)
      .replace(/^(?!-- $)(.*?)[ \t]+$/gm, '$1')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }
}

export interface ImapEnvelope {
  from: string;
  fromName?: string;
  to: string[];
  cc: string[];
  subject: string;
  messageId: string;
  inReplyTo?: string;
  date?: Date;
}
