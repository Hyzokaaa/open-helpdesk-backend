import { senderAuthenticated } from '../../../src/email-inbound/domain/sender-authentication';
import { isForwardSubject, readForwardedEmail, withoutForwardPrefix } from '../../../src/email-inbound/domain/forwarded-email';

describe('A forwarded email, read back as the email it carries', () => {
  it('is told by the subject alone, in the usual languages, also behind a reply prefix', () => {
    for (const subject of ['Fwd: Printer', 'FW: Printer', 'RV: Impresora', 'TR: Imprimante', 'WG: Drucker', 'Re: Fwd: Printer', 'fwd:fwd: Printer']) {
      expect(isForwardSubject(subject)).toBe(true);
    }
    // "VS:" and "I:" start ordinary subjects too
    for (const subject of ['Printer', 'Re: Printer', 'Fwd Printer', 'Forward planning', 'VS: Code crashes on start', 'I: need help']) expect(isForwardSubject(subject)).toBe(false);
    expect(withoutForwardPrefix('Re: Fwd: FW: Printer broken')).toBe('Printer broken');
  });

  it('reads a Gmail forward: the sender, subject and date, the message, and the note above', () => {
    const forwarded = readForwardedEmail({
      subject: 'Fwd: Printer broken',
      body: [
        'Can someone call her? She is a VIP.',
        '',
        '---------- Forwarded message ---------',
        'From: Carla Pérez <carla@customer.example>',
        'Date: Tue, 14 Oct 2026 at 12:35',
        'Subject: Printer broken',
        'To: Ana <ana@helpdesk.example>',
        '',
        'It prints blank pages since this morning.',
        '',
        'Carla',
      ].join('\n'),
    });
    expect(forwarded).toMatchObject({
      fromAddress: 'carla@customer.example',
      fromName: 'Carla Pérez',
      subject: 'Printer broken',
      body: 'It prints blank pages since this morning.\n\nCarla',
      note: 'Can someone call her? She is a VIP.',
    });
    expect(forwarded?.date?.getUTCDate()).toBe(14);
  });

  it('reads a Gmail forward written in Spanish', () => {
    const forwarded = readForwardedEmail({
      subject: 'RV: La impresora no imprime',
      body: '---------- Mensaje reenviado ---------\nDe: Juan <juan@cliente.example>\nDate: lun, 13 oct 2026, 9:12\nAsunto: La impresora no imprime\nPara: <soporte@helpdesk.example>\n\nNo imprime nada.',
    });
    expect(forwarded).toMatchObject({ fromAddress: 'juan@cliente.example', fromName: 'Juan', subject: 'La impresora no imprime', body: 'No imprime nada.', note: '' });
  });

  it('reads an Outlook forward, which has no marker but a From, Sent, To and Subject block', () => {
    const forwarded = readForwardedEmail({
      subject: 'FW: VPN down',
      body: [
        'Please take this one.',
        '',
        '________________________________',
        'From: Bob Smith <bob@acme.example>',
        'Sent: Monday, October 13, 2026 9:41 AM',
        'To: Support <support@helpdesk.example>',
        'Subject: VPN down',
        '',
        'The VPN does not connect.',
      ].join('\n'),
    });
    expect(forwarded).toMatchObject({ fromAddress: 'bob@acme.example', fromName: 'Bob Smith', subject: 'VPN down', body: 'The VPN does not connect.', note: 'Please take this one.' });
    expect(forwarded?.date?.getFullYear()).toBe(2026);
  });

  it('reads Outlook\'s [mailto:] senders, Apple Mail and Thunderbird markers, and a forward quoted with "> "', () => {
    expect(readForwardedEmail({ subject: 'FW: x', body: 'From: Bob [mailto:bob@acme.example]\nSent: Monday\nSubject: x\n\nHi' }))
      .toMatchObject({ fromAddress: 'bob@acme.example', fromName: 'Bob', body: 'Hi' });
    expect(readForwardedEmail({ subject: 'Fwd: x', body: 'Begin forwarded message:\n\nFrom: Eve <eve@ex.example>\nSubject: x\nDate: 13 October 2026\n\nHello' }))
      .toMatchObject({ fromAddress: 'eve@ex.example', body: 'Hello' });
    expect(readForwardedEmail({ subject: 'Fwd: x', body: '-------- Forwarded Message --------\nSubject: x\nDate: Mon, 13 Oct 2026 09:00:00 +0200\nFrom: Dan <dan@ex.example>\nTo: me@ex.example\n\nBody' }))
      .toMatchObject({ fromAddress: 'dan@ex.example', subject: 'x', body: 'Body' });
    expect(readForwardedEmail({ subject: 'Fwd: x', body: 'See below\n\n> From: Ann <ann@ex.example>\n> Subject: x\n>\n> Quoted text' }))
      .toMatchObject({ fromAddress: 'ann@ex.example', body: 'Quoted text', note: 'See below' });
  });

  it('takes an email attached whole, the text of the email being the note', () => {
    expect(readForwardedEmail({
      subject: 'Fwd: Invoice',
      body: 'For accounting',
      attachedMessage: { fromAddress: 'Vendor@Shop.example', fromName: 'Vendor', subject: 'Invoice 42', date: new Date('2026-10-10'), body: 'Attached invoice.' },
    })).toEqual({ fromAddress: 'vendor@shop.example', fromName: 'Vendor', subject: 'Invoice 42', date: new Date('2026-10-10'), body: 'Attached invoice.', note: 'For accounting', source: 'attachment' });
  });

  it('costs little whatever the body: a flood of From lines is read in a moment', () => {
    const started = Date.now();
    expect(readForwardedEmail({ subject: 'Fwd: hi', body: Array(40000).fill('From: x').join('\n') })).toBeNull();
    expect(Date.now() - started).toBeLessThan(500);
  });

  it('is nothing without a forward subject or without a sender to read', () => {
    const gmail = '---------- Forwarded message ---------\nFrom: Carla <carla@customer.example>\nSubject: x\n\nHi';
    expect(readForwardedEmail({ subject: 'Printer', body: gmail })).toBeNull();
    expect(readForwardedEmail({ subject: 'Fwd: Printer', body: 'Just look at this' })).toBeNull();
    expect(readForwardedEmail({ subject: 'Fwd: Printer', body: '---------- Forwarded message ---------\nFrom: Carla\nSubject: x\n\nHi' })).toBeNull();
  });
});

describe('An email forwarded as an attachment, as the parser reads it', () => {
  it('reads the attached .eml as a message and keeps its own files, not the .eml', async () => {
    const { ImapEmailParser } = await import('../../../src/email-inbound/infrastructure/imap/imap-email-parser');
    const inner = [
      'From: Carla <carla@customer.example>',
      'To: ana@company.com',
      'Subject: Printer broken',
      'Date: Tue, 14 Oct 2026 12:35:00 +0000',
      'MIME-Version: 1.0',
      'Content-Type: multipart/mixed; boundary="in"',
      '',
      '--in',
      'Content-Type: text/plain',
      '',
      'It prints blank pages.',
      '--in',
      'Content-Type: image/png; name="photo.png"',
      'Content-Disposition: attachment; filename="photo.png"',
      'Content-Transfer-Encoding: base64',
      '',
      'iVBORw0KGgo=',
      '--in--',
    ].join('\r\n');
    const raw = [
      'From: Ana <ana@company.com>',
      'To: support@company.com',
      'Subject: Fwd: Printer broken',
      'MIME-Version: 1.0',
      'Content-Type: multipart/mixed; boundary="out"',
      '',
      '--out',
      'Content-Type: text/plain',
      '',
      'Call her first.',
      '--out',
      'Content-Type: message/rfc822',
      'Content-Disposition: attachment; filename="original.eml"',
      '',
      inner,
      '--out--',
    ].join('\r\n');
    const parsed = await new ImapEmailParser().parse({ from: 'ana@company.com', to: ['support@company.com'], cc: [], subject: 'Fwd: Printer broken', messageId: '<f@company.com>' }, raw);

    expect(parsed.attachedMessage).toMatchObject({ fromAddress: 'carla@customer.example', fromName: 'Carla', subject: 'Printer broken', body: 'It prints blank pages.' });
    expect(parsed.attachedMessage?.date?.toISOString()).toBe('2026-10-14T12:35:00.000Z');
    // The .eml stays one of the email's files: only an agent's forward, once taken, swaps it for its own
    expect(parsed.attachments.map((a) => a.filename)).toEqual(['original.eml']);
    expect(parsed.attachedMessage?.attachments.map((a) => a.filename)).toEqual(['photo.png']);
    expect(readForwardedEmail(parsed)).toMatchObject({ fromAddress: 'carla@customer.example', note: 'Call her first.' });
  });
});

describe('Whether the receiving server vouches for the sender', () => {
  const headers = (...results: string[]) => new Map([['authentication-results', results]]);

  it('trusts DMARC passed, or a DKIM signature of the From\'s own domain, in the topmost result only', () => {
    expect(senderAuthenticated(headers('mx.company.com; spf=pass smtp.mailfrom=company.com; dmarc=pass (p=reject) header.from=company.com'), 'ana@company.com')).toBe(true);
    expect(senderAuthenticated(headers('mx.company.com; dkim=pass header.d=company.com header.s=s1; dmarc=none'), 'ana@company.com')).toBe(true);
    expect(senderAuthenticated(headers('mx.company.com; dkim=pass header.d=company.com'), 'ana@mail.company.com')).toBe(true);
    // A signature of another domain, SPF alone, failures, or nothing at all: not vouched for
    expect(senderAuthenticated(headers('mx; dkim=pass header.d=evil.example; dmarc=fail'), 'ana@company.com')).toBe(false);
    expect(senderAuthenticated(headers('mx; spf=pass smtp.mailfrom=company.com'), 'ana@company.com')).toBe(false);
    expect(senderAuthenticated(new Map(), 'ana@company.com')).toBe(false);
    // What a sender writes below the receiving server's own result does not count
    expect(senderAuthenticated(headers('mx.company.com; dmarc=fail', 'forged; dmarc=pass'), 'ana@company.com')).toBe(false);
  });
});
