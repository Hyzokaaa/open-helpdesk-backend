import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateMailboxRequest } from '../../../src/mailbox/infrastructure/nest/dto/create-mailbox.request';
import { ResumeMailboxRequest, UpdateMailboxRequest } from '../../../src/mailbox/infrastructure/nest/dto/update-mailbox.request';

const CREATE_BASE = { address: 'abuse@example.com', imapHost: 'imap.example.com', imapPort: 993, imapUser: 'u', imapPass: 'p' };

async function failingProperties<T extends object>(cls: new () => T, body: Record<string, unknown>): Promise<string[]> {
  const errors = await validate(plainToInstance(cls, body), { whitelist: true });
  return errors.map((e) => e.property);
}

describe.each([
  ['UpdateMailboxRequest', UpdateMailboxRequest as new () => object, {}],
  ['CreateMailboxRequest', CreateMailboxRequest as new () => object, CREATE_BASE],
])('%s: how often a mailbox is read', (_name, cls, base) => {
  it.each([30, 31, 300, 3599, 3600])('accepts %p seconds', async (pollInterval) => {
    expect(await failingProperties(cls, { ...base, pollInterval })).toEqual([]);
  });

  it.each([29, 3601, 0, -30, 30.5, '60', 'abc', true])('refuses %p', async (pollInterval) => {
    expect(await failingProperties(cls, { ...base, pollInterval })).toEqual(['pollInterval']);
  });

  it('lets it be left out', async () => {
    expect(await failingProperties(cls, { ...base })).toEqual([]);
  });

  it('takes "read from" as an ISO instant or null, and refuses anything else', async () => {
    expect(await failingProperties(cls, { ...base, readFrom: '2026-11-28T10:15:00.000Z' })).toEqual([]);
    expect(await failingProperties(cls, { ...base, readFrom: null })).toEqual([]);
    expect(await failingProperties(cls, { ...base, readFrom: 'yesterday' })).toEqual(['readFrom']);
  });

  it('takes the customer emails as an object, refusing a bare string', async () => {
    expect(await failingProperties(cls, { ...base, customerNotices: { muted: 'all' } })).toEqual([]);
    expect(await failingProperties(cls, { ...base, customerNotices: 'all' })).toEqual(['customerNotices']);
  });
});

describe('CreateMailboxRequest takes how it sends in the same request', () => {
  it('keeps every sending field and "start paused" through the whitelist', async () => {
    const dto = plainToInstance(CreateMailboxRequest, {
      ...CREATE_BASE, sendMode: 'own-smtp', smtpHost: 'smtp.example.com', smtpPort: 587, smtpUser: 'out', smtpPass: 'secret',
      smtpEncryption: 'starttls', fromName: 'Abuse desk', replyFromAlias: false, startPaused: true,
    });
    expect(await validate(dto, { whitelist: true })).toEqual([]);
    expect(dto).toMatchObject({
      sendMode: 'own-smtp', smtpHost: 'smtp.example.com', smtpPort: 587, smtpUser: 'out', smtpPass: 'secret',
      smtpEncryption: 'starttls', fromName: 'Abuse desk', replyFromAlias: false, startPaused: true,
    });
  });

  it('refuses an SMTP port out of range and a non-boolean "start paused"', async () => {
    expect(await failingProperties(CreateMailboxRequest, { ...CREATE_BASE, smtpPort: 70000 })).toEqual(['smtpPort']);
    expect(await failingProperties(CreateMailboxRequest, { ...CREATE_BASE, startPaused: 'yes' })).toEqual(['startPaused']);
  });
});

describe('UpdateMailboxRequest: applying to open tickets', () => {
  it('takes a boolean only', async () => {
    expect(await failingProperties(UpdateMailboxRequest, { applyToOpenTickets: true })).toEqual([]);
    expect(await failingProperties(UpdateMailboxRequest, { applyToOpenTickets: 'true' })).toEqual(['applyToOpenTickets']);
  });
});

describe('ResumeMailboxRequest', () => {
  it('takes a moment, null, "since paused" or nothing', async () => {
    expect(await failingProperties(ResumeMailboxRequest, {})).toEqual([]);
    expect(await failingProperties(ResumeMailboxRequest, { readFrom: null, sincePaused: true })).toEqual([]);
    expect(await failingProperties(ResumeMailboxRequest, { readFrom: '2026-11-28T10:15:00.000Z' })).toEqual([]);
    expect(await failingProperties(ResumeMailboxRequest, { readFrom: 'soon' })).toEqual(['readFrom']);
    expect(await failingProperties(ResumeMailboxRequest, { sincePaused: 1 })).toEqual(['sincePaused']);
  });
});

describe.each([
  ['UpdateMailboxRequest', UpdateMailboxRequest as new () => object, {}],
  ['CreateMailboxRequest', CreateMailboxRequest as new () => object, CREATE_BASE],
])('%s: the copy of what it sends', (_name, cls, base) => {
  it('keeps saveSentCopy and sentFolder through the whitelist; null folder detects it', async () => {
    const dto = plainToInstance(cls, { ...base, saveSentCopy: true, sentFolder: 'Sent Items' });
    expect(await validate(dto, { whitelist: true })).toEqual([]);
    expect(dto).toMatchObject({ saveSentCopy: true, sentFolder: 'Sent Items' });
    expect(await failingProperties(cls, { ...base, saveSentCopy: false, sentFolder: null })).toEqual([]);
  });

  it('refuses a non-boolean saveSentCopy and a non-text folder', async () => {
    expect(await failingProperties(cls, { ...base, saveSentCopy: 'yes' })).toEqual(['saveSentCopy']);
    expect(await failingProperties(cls, { ...base, sentFolder: 42 })).toEqual(['sentFolder']);
  });
});
