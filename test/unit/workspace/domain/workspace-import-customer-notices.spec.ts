import { importedMailboxNotices, importedTeamNotices, importedTicketNotices } from '../../../../src/workspace/domain/workspace-import-customer-notices';
import { TicketCustomerNotice as Notice } from '../../../../src/ticket/domain/enums/ticket-customer-notice.enum';

const NOW = new Date('2026-11-28T10:15:00.000Z');

describe('importedMailboxNotices: a mailbox of an export file', () => {
  it('takes customerNotices when the file has it, without anyone who set it and without unknown kinds', () => {
    expect(importedMailboxNotices({ customerNotices: { muted: 'all' } })).toEqual({ muted: 'all' });
    expect(importedMailboxNotices({ customerNotices: { muted: ['reply', 'gone', 'received'], setBy: { by: 'agent', at: 'x' } } }))
      .toEqual({ muted: [Notice.RECEIVED, Notice.REPLY] });
  });

  it('wins over the older autoReply when both are there', () => {
    expect(importedMailboxNotices({ customerNotices: { muted: [] }, autoReply: false })).toEqual({ muted: [] });
  });

  it('reads an older file: autoReply false mutes only the confirmation, true or absent mutes nothing', () => {
    expect(importedMailboxNotices({ autoReply: false })).toEqual({ muted: [Notice.RECEIVED] });
    expect(importedMailboxNotices({ autoReply: true })).toEqual({ muted: [] });
    expect(importedMailboxNotices({})).toEqual({ muted: [] });
  });
});

describe('importedTicketNotices: a ticket of an export file', () => {
  it('keeps who set it (kind, name, time) but never the id of the source installation', () => {
    expect(importedTicketNotices({ customerNotices: { muted: 'all', setBy: { by: 'rule', label: 'Robots', id: 'r-src', at: '2026-01-01T00:00:00.000Z' } } }, NOW))
      .toEqual({ muted: 'all', setBy: { by: 'rule', label: 'Robots', at: '2026-01-01T00:00:00.000Z' } });
  });

  it('says the import set it when the file does not say who', () => {
    expect(importedTicketNotices({ customerNotices: { muted: ['satisfaction-survey'] } }, NOW))
      .toEqual({ muted: [Notice.SATISFACTION_SURVEY], setBy: { by: 'import', at: NOW.toISOString() } });
  });

  it('carries nothing muted as nothing muted, with no "set by"', () => {
    expect(importedTicketNotices({ customerNotices: { muted: [] } }, NOW)).toEqual({ muted: [] });
  });

  it('keeps an agent who turned everything on, so the mailbox never overrides it later', () => {
    const at = '2026-11-01T00:00:00.000Z';
    expect(importedTicketNotices({ customerNotices: { muted: [], setBy: { by: 'agent', label: 'Ana', id: 'u-1', at } } }, NOW))
      .toEqual({ muted: [], setBy: { by: 'agent', label: 'Ana', at } });
    // The mailbox's own choice with nothing muted is the same as nothing set
    expect(importedTicketNotices({ customerNotices: { muted: [], setBy: { by: 'mailbox', label: 'a@b.c', id: 'm-1', at } } }, NOW))
      .toEqual({ muted: [] });
  });

  it('reads an older file: emailsDisabled true is everything muted by a rule, else nothing', () => {
    expect(importedTicketNotices({ emailsDisabled: true }, NOW)).toEqual({ muted: 'all', setBy: { by: 'rule', at: NOW.toISOString() } });
    expect(importedTicketNotices({ emailsDisabled: false }, NOW)).toEqual({ muted: [] });
    expect(importedTicketNotices({}, NOW)).toEqual({ muted: [] });
  });

  it('prefers customerNotices over emailsDisabled', () => {
    expect(importedTicketNotices({ customerNotices: { muted: [] }, emailsDisabled: true }, NOW)).toEqual({ muted: [] });
  });
});

describe('importedTeamNotices: what the team of a ticket does not hear, from an export file', () => {
  it('keeps the events, the ways, and who set it by kind, name and time, never by their source id', () => {
    expect(importedTeamNotices({
      teamNotices: {
        muted: ['created', 'paged'], mutedChannels: ['email', 'sms'],
        setBy: { by: 'rule', label: 'Backups', id: 'r-src', at: '2026-01-01T00:00:00.000Z' },
      },
    })).toEqual({ muted: ['created'], mutedChannels: ['email'], setBy: { by: 'rule', label: 'Backups', at: '2026-01-01T00:00:00.000Z' } });
  });

  it('turns nothing off for a file made before 1.44, or a broken value', () => {
    expect(importedTeamNotices({})).toEqual({ muted: [], mutedChannels: [] });
    expect(importedTeamNotices({ teamNotices: { muted: 'loud', mutedChannels: 'none' } })).toEqual({ muted: [], mutedChannels: [] });
  });
});
