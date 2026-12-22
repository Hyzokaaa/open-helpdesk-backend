const mockImapClient = {
  connect: jest.fn(async () => undefined),
  list: jest.fn(),
  logout: jest.fn(async () => undefined),
  on: jest.fn(),
};
jest.mock('imapflow', () => ({ ImapFlow: jest.fn(() => mockImapClient) }));

import { MailboxController } from '../../../src/mailbox/infrastructure/nest/controllers/mailbox.controller';
import { Mailbox } from '../../../src/mailbox/domain/entities/mailbox';
import { MailboxType } from '../../../src/mailbox/domain/enums/mailbox-type.enum';
import { MailboxSendMode } from '../../../src/mailbox/domain/enums/mailbox-send-mode.enum';
import { Workspace } from '../../../src/workspace/domain/entities/workspace';
import { WorkspaceMember } from '../../../src/workspace/domain/entities/workspace-member';
import { WorkspaceRole } from '../../../src/workspace/domain/enums/workspace-role.enum';
import { AuditAction } from '../../../src/audit-log/domain/enums/audit-action.enum';
import { AuthUser } from '../../../src/shared/nest/strategies/jwt.strategy';
import { MockMailboxRepository } from '../../mocks/mock-mailbox.repository';
import { MockTicketRepository } from '../../mocks/mock-ticket.repository';
import { MockWorkspaceRepository } from '../../mocks/mock-workspace.repository';
import { MockWorkspaceMemberRepository } from '../../mocks/mock-workspace-member.repository';
import { MockAuditLogRepository } from '../../mocks/mock-audit-log.repository';
import { FakeIdGenerator } from '../../mocks/fake-id-generator';
import { FakeEventPublisher } from '../../mocks/fake-event-publisher';

const WS = 'ws-1';
const MAILBOX = 'mb-1';
const admin: AuthUser = { userId: 'admin', email: 'admin@example.com', isSystemAdmin: false, isEmailVerified: true };
const failedAt = new Date('2026-11-28T10:00:05.000Z');

describe('MailboxController: the copy of what a mailbox sends', () => {
  let mailboxes: MockMailboxRepository;
  let audit: MockAuditLogRepository;
  let controller: MailboxController;

  beforeEach(async () => {
    mockImapClient.list.mockReset();
    mailboxes = new MockMailboxRepository();
    mailboxes.seed(new Mailbox({
      id: MAILBOX, address: 'abuse@example.com', workspaceId: WS, isActive: true, type: MailboxType.IMAP,
      imapHost: 'imap.example.com', imapPort: 993, imapUser: 'u', imapPass: 'p', imapFolder: 'INBOX',
      sendMode: MailboxSendMode.OWN_SMTP, smtpHost: 'imap.example.com', smtpPort: 465, saveSentCopy: true, sentFolder: 'Sent Items',
      lastSentCopyError: 'No Sent folder found: choose one', lastSentCopyErrorAt: failedAt,
    }));
    const workspaces = new MockWorkspaceRepository();
    await workspaces.create(new Workspace({ id: WS, name: 'Acme', slug: 'acme', description: '' }));
    const members = new MockWorkspaceMemberRepository();
    members.seed(new WorkspaceMember({ id: 'm-admin', workspaceId: WS, userId: 'admin', role: WorkspaceRole.ADMIN }));
    audit = new MockAuditLogRepository();
    controller = new MailboxController(
      mailboxes as any, workspaces as any, members as any, new FakeIdGenerator() as any, audit as any, new FakeEventPublisher() as any,
      { findByWorkspaceId: async () => null } as any, new MockTicketRepository() as any,
    );
  });

  it('lists whether each mailbox saves a copy, its folder and its last copy failure', async () => {
    const [listed] = await controller.list('acme', admin);
    expect(listed).toMatchObject({
      saveSentCopy: true,
      sentFolder: 'Sent Items',
      lastSentCopyError: 'No Sent folder found: choose one',
      lastSentCopyErrorAt: failedAt,
    });
  });

  it('creates a mailbox with the default when it is not said, and with the choice when it is', async () => {
    const base = { address: 'billing@example.com', imapHost: 'imap.example.com', imapPort: 993, imapUser: 'b', imapPass: 'p' };
    const byDefault = await controller.create('acme', { ...base, sendMode: 'own-smtp', smtpHost: 'imap.example.com', smtpPort: 465 }, admin);
    expect((await mailboxes.findById(byDefault.id))!.saveSentCopy).toBe(true);

    const chosen = await controller.create('acme', { ...base, address: 'sales@example.com', sendMode: 'own-smtp', smtpHost: 'imap.example.com', smtpPort: 465, saveSentCopy: false, sentFolder: 'Sent' }, admin);
    const saved = (await mailboxes.findById(chosen.id))!;
    expect(saved.saveSentCopy).toBe(false);
    expect(saved.sentFolder).toBe('Sent');
    const created = audit.entries.filter((e) => e.action === AuditAction.MAILBOX_CREATED);
    expect(created[1].metadata).toMatchObject({ saveSentCopy: false, sentFolder: 'Sent' });
  });

  it('saves an edit of the copy settings and records it before and after', async () => {
    await controller.update('acme', MAILBOX, { saveSentCopy: false, sentFolder: null }, admin);
    const saved = (await mailboxes.findById(MAILBOX))!;
    expect(saved.saveSentCopy).toBe(false);
    expect(saved.sentFolder).toBeNull();
    const entry = audit.entries.find((e) => e.action === AuditAction.MAILBOX_UPDATED)!;
    expect((entry.metadata as any).before).toMatchObject({ saveSentCopy: true, sentFolder: 'Sent Items' });
    expect((entry.metadata as any).after).toMatchObject({ saveSentCopy: false, sentFolder: null });
  });

  it('refuses the folder it reads as Sent folder', async () => {
    await expect(controller.update('acme', MAILBOX, { sentFolder: 'Inbox' }, admin)).rejects.toThrow('The Sent folder cannot be the folder this mailbox reads');
    expect((await mailboxes.findById(MAILBOX))!.sentFolder).toBe('Sent Items');
  });

  it('the connection test says which folder the server marks as Sent', async () => {
    mockImapClient.list.mockResolvedValueOnce([
      { path: 'INBOX', specialUse: '\\Inbox', specialUseSource: 'name' },
      { path: 'Sent Messages', specialUse: '\\Sent', specialUseSource: 'name' },
      { path: 'Gesendet', specialUse: '\\Sent', specialUseSource: 'extension' },
    ]);
    const result = await controller.testConnection('acme', { imapHost: 'imap.example.com', imapPort: 993, imapUser: 'u', imapPass: 'p' }, admin);
    expect(result).toEqual({ success: true, folders: ['INBOX', 'Sent Messages', 'Gesendet'], sentFolder: 'Gesendet' });
  });

  it('the connection test says null when the server marks no Sent folder, and when it fails', async () => {
    mockImapClient.list.mockResolvedValueOnce([{ path: 'INBOX' }, { path: 'Sent' }]);
    const none = await controller.testConnection('acme', { imapHost: 'imap.example.com', imapPort: 993, imapUser: 'u', imapPass: 'p' }, admin);
    expect(none).toEqual({ success: true, folders: ['INBOX', 'Sent'], sentFolder: null });

    mockImapClient.list.mockRejectedValueOnce(new Error('Command failed'));
    const failed = await controller.testConnection('acme', { imapHost: 'imap.example.com', imapPort: 993, imapUser: 'u', imapPass: 'p' }, admin);
    expect(failed).toMatchObject({ success: false, folders: [], sentFolder: null });
  });
});
