jest.mock('nodemailer', () => ({ createTransport: jest.fn() }));

import * as nodemailer from 'nodemailer';
import { sendViaWorkspaceSmtp } from '../../../src/email/domain/workspace-email-send';

const createTransport = nodemailer.createTransport as unknown as jest.Mock;

const config = {
  host: 'mail.itss.example', port: 465, user: 'abuse@itss.example', pass: 'secret', secure: true, encryption: 'tls',
  from: 'Abuse desk <abuse@itss.example>',
};

describe('sendViaWorkspaceSmtp: the message is built once and sent as built', () => {
  let sendMail: jest.Mock;
  beforeEach(() => {
    sendMail = jest.fn(async (mail: { messageId: string }) => ({ messageId: mail.messageId, response: '250 2.0.0 Ok: queued as 4F2A1', rejected: [] }));
    createTransport.mockReset();
    createTransport.mockReturnValue({ sendMail });
  });

  it('sends the raw bytes with their own Message-ID and envelope, and hands the same bytes back for the Sent folder', async () => {
    const result = await sendViaWorkspaceSmtp(config, {
      to: ['customer@example.com', 'cc@example.com'], subject: 'Re: abuse', html: '<p>Hello</p>',
      messageId: '<ticket-1.comment-2@itss.example>', inReplyTo: '<ticket-1@itss.example>', references: '<ticket-1@itss.example>',
      replyTo: 'abuse@itss.example',
    });

    expect(result.success).toBe(true);
    expect(sendMail).toHaveBeenCalledTimes(1);
    const [mail] = sendMail.mock.calls[0];
    expect(Object.keys(mail).sort()).toEqual(['envelope', 'messageId', 'raw']);
    expect(mail.messageId).toBe('<ticket-1.comment-2@itss.example>');
    expect(mail.envelope).toEqual({ from: 'abuse@itss.example', to: ['customer@example.com', 'cc@example.com'] });
    expect(Buffer.isBuffer(mail.raw)).toBe(true);
    expect(result.sentMessage!.raw).toBe(mail.raw);
    expect(result.sentMessage!.messageId).toBe('<ticket-1.comment-2@itss.example>');
    expect(result.messageId).toBe('<ticket-1.comment-2@itss.example>');
    expect(result.response).toBe('250 2.0.0 Ok: queued as 4F2A1');

    const text = mail.raw.toString();
    expect(text).toMatch(/^Message-ID: <ticket-1\.comment-2@itss\.example>\r$/m);
    expect(text).toContain(`Date: ${result.sentMessage!.sentAt.toUTCString().replace(/GMT/, '+0000')}\r\n`);
    expect(text).toMatch(/^In-Reply-To: <ticket-1@itss\.example>\r$/m);
    expect(text).toMatch(/^Subject: Re: abuse\r$/m);
    expect(text).toMatch(/^From: .*abuse@itss\.example/m);
    expect(text).toMatch(/^Reply-To: abuse@itss\.example\r$/m);
    expect(text).toContain('<p>Hello</p>');
  });

  it('without a Message-ID of its own, the one generated is the one sent and reported', async () => {
    const result = await sendViaWorkspaceSmtp(config, { to: 'customer@example.com', subject: 'Hi', html: '<p>x</p>' });

    const [mail] = sendMail.mock.calls[0];
    expect(result.messageId).toMatch(/^<.+@.+>$/);
    expect(mail.messageId).toBe(result.messageId);
    expect(result.sentMessage!.messageId).toBe(result.messageId);
    expect(mail.raw.toString()).toContain(`Message-ID: ${result.messageId}\r\n`);
  });

  it('a failed send carries no message to save', async () => {
    sendMail.mockRejectedValueOnce(Object.assign(new Error('Invalid login'), { responseText: '535 5.7.8 Authentication failed' }));

    const result = await sendViaWorkspaceSmtp(config, { to: 'customer@example.com', subject: 'Hi', html: '<p>x</p>' });

    expect(result.success).toBe(false);
    expect(result.error).toBe('Invalid login: 535 5.7.8 Authentication failed');
    expect(result.sentMessage).toBeUndefined();
  });
});
