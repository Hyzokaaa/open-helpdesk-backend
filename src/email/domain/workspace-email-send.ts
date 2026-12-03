import { Logger } from '@nestjs/common';
import { outgoingHeaders } from './auto-submitted';
import * as nodemailer from 'nodemailer';
import { SmtpConfig } from '../../workspace/domain/entities/workspace-email-sender';
import { SendEmailParams, SendEmailResult } from './email.service';
import { connectionErrorDetail } from '../../shared/infrastructure/connection-error-detail';
import { connectionErrorKind } from '../../shared/infrastructure/connection-error-kind';
import { smtpSendOutcome } from '../infrastructure/smtp-send-outcome';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const MailComposer = require('nodemailer/lib/mail-composer');

const logger = new Logger('WorkspaceEmailSend');

/** The message exactly as it went out: the same bytes can be saved in the Sent folder. */
export interface SentMessage {
  raw: Buffer;
  messageId: string;
  sentAt: Date;
}

/** A send through an SMTP server; on success it carries the message that was sent. */
export interface SmtpSendResult extends SendEmailResult {
  sentMessage?: SentMessage;
}

/** The SMTP connection for these settings: the one sending uses and the one a settings test checks. */
export function createSmtpTransport(config: Omit<SmtpConfig, 'from'>) {
  const encryption = config.encryption ?? 'tls';
  const tls = encryption === 'tls-insecure' ? { rejectUnauthorized: false } :
              encryption === 'none' ? { rejectUnauthorized: false } : { rejectUnauthorized: true };
  return nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: { user: config.user, pass: config.pass },
    tls,
    ...((encryption === 'none') && { ignoreTLS: true }),
    family: 4,
    connectionTimeout: 10000,
    greetingTimeout: 10000,
  } as any);
}

/**
 * The message built once (headers, Message-ID, Date and boundaries fixed), with its envelope: what
 * is sent is these bytes, and a copy saved in the Sent folder is byte for byte the same.
 */
export async function composeMessage(params: SendEmailParams & { from: string }, sentAt: Date): Promise<{ raw: Buffer; messageId: string; envelope: { from: string | false; to: string[] } }> {
  const recipient = Array.isArray(params.to) ? params.to.join(', ') : params.to;
  const node = new MailComposer({
    from: params.from,
    to: recipient,
    subject: params.subject,
    html: params.html,
    date: sentAt,
    ...(params.replyTo && { replyTo: params.replyTo }),
    ...(params.messageId && { messageId: params.messageId }),
    ...(params.inReplyTo && { inReplyTo: params.inReplyTo }),
    ...(params.references && { references: params.references }),
    headers: outgoingHeaders(params.headers),
  }).compile();
  const messageId: string = node.messageId();
  const envelope = node.getEnvelope();
  const raw: Buffer = await node.build();
  return { raw, messageId, envelope: { from: envelope.from, to: envelope.to } };
}

export async function sendViaWorkspaceSmtp(config: SmtpConfig, params: SendEmailParams): Promise<SmtpSendResult> {
  const transporter = createSmtpTransport(config);
  const recipient = Array.isArray(params.to) ? params.to.join(', ') : params.to;

  try {
    const sentAt = new Date();
    const message = await composeMessage({ ...params, from: params.from || config.from }, sentAt);
    // The raw message with its own Message-ID, or nodemailer would report a new random one
    const info = await transporter.sendMail({ envelope: message.envelope, raw: message.raw, messageId: message.messageId } as any);
    logger.log(`Email sent via workspace SMTP to ${recipient}: ${params.subject}`);
    return {
      success: true,
      ...smtpSendOutcome(info),
      messageId: message.messageId,
      sentMessage: { raw: message.raw, messageId: message.messageId, sentAt },
    };
  } catch (error) {
    const msg = connectionErrorDetail(error);
    logger.error(`Workspace SMTP send failed for ${recipient}: ${msg}`);
    return { success: false, error: msg, errorCode: connectionErrorKind(error) };
  }
}
