/**
 * An email somebody forwarded to the helpdesk, read back as the email it carries: who wrote it,
 * its subject and date, what it says, and the note the forwarder wrote above it.
 *
 * Mail clients forward either inline (a marker line such as "---------- Forwarded message
 * ---------" or "Begin forwarded message:", then a block of From/Date/Subject/To lines, then the
 * message) or as an attached .eml, which the parser reads into `attachedMessage`. Only the subject
 * prefix says it is a forward at all: without one, nothing is read, so a quote in an ordinary
 * email never turns into a forward.
 */
export interface ForwardedEmail {
  fromAddress: string;
  fromName?: string;
  subject: string;
  date?: Date;
  /** What the forwarded email says. */
  body: string;
  /** What the forwarder wrote above it; empty when they wrote nothing. */
  note: string;
  /** Written in the text of the email, or attached to it whole (an .eml). */
  source: 'inline' | 'attachment';
}

interface Incoming {
  subject: string;
  body: string;
  attachedMessage?: { fromAddress: string; fromName?: string; subject: string; date?: Date; body: string };
}

/**
 * Forward prefixes of the usual mail clients and languages: Fw, Fwd, RV (es), TR (fr), WG (de), ENC
 * (pt), Doorst (nl). Not "VS:" nor "I:", which ordinary subjects start with too ("VS: Code crashes").
 */
const FORWARD_PREFIX = /^\s*(?:(?:fwd?|rv|tr|wg|enc|doorst)\s*:\s*)+/i;
/** Reply prefixes that may stand in front of a forward ("Re: Fwd: …"): they say nothing more. */
const REPLY_PREFIX = /^\s*(?:(?:re|aw|sv|rif|r)\s*:\s*)+/i;

/** Whether the subject says the email is a forward. */
export function isForwardSubject(subject: string): boolean {
  return FORWARD_PREFIX.test(subject.replace(REPLY_PREFIX, ''));
}

/** The subject without its forward (and reply) prefixes. */
export function withoutForwardPrefix(subject: string): string {
  let s = subject;
  for (let i = 0; i < 5; i++) {
    const next = s.replace(REPLY_PREFIX, '').replace(FORWARD_PREFIX, '');
    if (next === s) break;
    s = next;
  }
  return s.trim();
}

/** Lines that open an inline forward, in the languages mail clients write them. */
const MARKERS = [
  /^-{2,}\s*(?:Forwarded message|Mensaje reenviado|Message transf[ée]r[ée]|Weitergeleitete Nachricht|Mensagem encaminhada|Messaggio inoltrato|Doorgestuurd bericht)\s*-{2,}\s*$/i,
  /^(?:Begin forwarded message|Inicio del mensaje reenviado|Début du message réexpédié|Anfang der weitergeleiteten Nachricht|Início da mensagem reencaminhada)\s*:\s*$/i,
  /^-{2,}\s*(?:Original Message|Mensaje original|Message d'origine|Ursprüngliche Nachricht|Mensagem original|Messaggio originale)\s*-{2,}\s*$/i,
  /^-{5,}\s*(?:Forwarded Message|Mensaje reenviado)\s*-{5,}\s*$/i,
  /^_{10,}\s*$/,
];

const HEADER_KEYS: Record<string, 'from' | 'date' | 'subject' | 'other'> = {
  from: 'from', de: 'from', von: 'from', van: 'from', da: 'from', 'från': 'from', fra: 'from',
  date: 'date', sent: 'date', fecha: 'date', enviado: 'date', envoyé: 'date', datum: 'date', gesendet: 'date', data: 'date', inviato: 'date', verzonden: 'date', skickat: 'date', sendt: 'date',
  subject: 'subject', asunto: 'subject', objet: 'subject', betreff: 'subject', assunto: 'subject', oggetto: 'subject', onderwerp: 'subject', ämne: 'subject', emne: 'subject',
  to: 'other', para: 'other', 'à': 'other', an: 'other', a: 'other', aan: 'other', till: 'other', til: 'other', cc: 'other', 'reply-to': 'other', 'responder a': 'other',
};

/** The email in the forward, or null when it is not one or the original sender cannot be read. */
export function readForwardedEmail(email: Incoming): ForwardedEmail | null {
  if (!isForwardSubject(email.subject)) return null;

  const attached = email.attachedMessage;
  if (attached?.fromAddress) {
    return {
      fromAddress: attached.fromAddress.toLowerCase(),
      ...(attached.fromName && { fromName: attached.fromName }),
      subject: withoutForwardPrefix(attached.subject || email.subject),
      ...(attached.date && { date: attached.date }),
      body: attached.body.trim(),
      note: email.body.trim(),
      source: 'attachment',
    };
  }

  return readInline(email);
}

/** How much of a body is searched for the forward: the block sits near the top, and no input may cost more than this. */
const MAX_LINES = 400;
/** A header block is a handful of lines (From, Sent, To, Cc, Subject…); longer is not one. */
const MAX_HEADER_LINES = 15;

function readInline(email: Incoming): ForwardedEmail | null {
  const all = email.body.replace(/\r\n?/g, '\n').split('\n');
  const lines = all.slice(0, MAX_LINES);
  for (let i = 0; i < lines.length; i++) {
    // A marker line, or straight a From line (Outlook writes the block with no marker)
    const marked = MARKERS.some((m) => m.test(lines[i].trim()));
    const start = marked ? i + 1 : i;
    if (!marked && headerKey(lines[i]) !== 'from') continue;

    const block = readHeaderBlock(lines, start);
    // What was looked at is not looked at again: every line is read a bounded number of times
    if (!block) continue;
    const from = senderOf(block.from);
    if (!from) { i = Math.max(i, block.end - 1); continue; }

    const date = block.date ? dateOf(block.date) : undefined;
    return {
      fromAddress: from.address,
      ...(from.name && { fromName: from.name }),
      subject: withoutForwardPrefix(block.subject ?? email.subject),
      ...(date && { date }),
      body: unquoted(all.slice(block.end)).trim(),
      note: lines.slice(0, i).join('\n').trim(),
      source: 'inline',
    };
  }
  return null;
}

/** The header lines from `start` until the first blank line after them; null without a From. */
function readHeaderBlock(lines: string[], start: number): { from?: string; date?: string; subject?: string; end: number } | null {
  const found: { from?: string; date?: string; subject?: string } = {};
  let i = start;
  // Blank lines between the marker and the block are skipped
  while (i < lines.length && !lines[i].trim()) i++;
  let read = 0;
  const stop = Math.min(lines.length, i + MAX_HEADER_LINES);
  for (; i < stop; i++) {
    const line = unquoteLine(lines[i]);
    if (!line.trim()) break;
    const key = headerKey(line);
    if (!key) {
      // A long value wrapped onto the next line belongs to the header before it
      if (read > 0 && /^\s/.test(lines[i])) continue;
      break;
    }
    read++;
    const value = line.slice(line.indexOf(':') + 1).trim();
    if (key !== 'other' && found[key] === undefined) found[key] = value;
  }
  if (!found.from || read < 2) return null;
  return { ...found, end: i };
}

function headerKey(line: string): 'from' | 'date' | 'subject' | 'other' | null {
  const m = /^\s*(?:\*\s*)?([A-Za-zÀ-ÿ -]{1,20}?)\s*(?:\*\s*)?:\s*\S/.exec(unquoteLine(line));
  return m ? HEADER_KEYS[m[1].trim().toLowerCase()] ?? null : null;
}

/** "Name <a@b.c>", "Name [mailto:a@b.c]", "<a@b.c>" or "a@b.c". */
function senderOf(value: string | undefined): { address: string; name?: string } | null {
  if (!value) return null;
  const address = /[A-Za-z0-9._%+'-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.exec(value)?.[0];
  if (!address) return null;
  const name = value.slice(0, value.indexOf(address)).replace(/[<[("']|mailto:/gi, '').replace(/\s+/g, ' ').trim().replace(/["']$/, '').trim();
  return { address: address.toLowerCase(), ...(name && name.toLowerCase() !== address.toLowerCase() && { name }) };
}

/** The date as mail clients write it; undefined when it cannot be read for sure. */
function dateOf(value: string): Date | undefined {
  const cleaned = value.replace(/\s+at\s+/i, ' ').replace(/,(?=\s*\d{1,2}:\d{2})/, '');
  const time = Date.parse(cleaned);
  return Number.isNaN(time) ? undefined : new Date(time);
}

/** A forward quoted with "> " (some clients do) loses the marks. */
function unquoted(lines: string[]): string {
  const quoted = lines.filter((l) => l.trim()).every((l) => /^\s*>/.test(l));
  return (quoted ? lines.map(unquoteLine) : lines).join('\n');
}

function unquoteLine(line: string): string {
  return line.replace(/^\s*>\s?/, '');
}
