import { agentAssignees } from '../../../../src/ticket/domain/ticket-assignees';
import { UploadAttachmentCommand } from '../../../../src/attachment/application/commands/upload-attachment.command';
import { CreateAttachment } from '../../../../src/attachment/domain/services/attachment-create';
import { IsWorkspaceTeamMember } from '../../../../src/workspace/domain/services/workspace-is-team-member';
import { GetEmailQuoteQuery } from '../../../../src/ticket/application/queries/get-email-quote.query';
import { EmailQuote } from '../../../../src/ticket/domain/entities/email-quote';
import { MockEmailQuoteRepository } from '../../../mocks/mock-email-quote.repository';
import { Attachment } from '../../../../src/attachment/domain/entities/attachment';
import { EnsureAttachmentAccess } from '../../../../src/attachment/domain/services/attachment-ensure-access';
import { GetAttachmentQuery } from '../../../../src/attachment/application/queries/get-attachment.query';
import { ListTicketAttachmentsQuery } from '../../../../src/attachment/application/queries/list-ticket-attachments.query';
import { CreateAuditLogEntry } from '../../../../src/audit-log/domain/services/audit-log-create';
import { Comment } from '../../../../src/comment/domain/entities/comment';
import { CommentEditRepository } from '../../../../src/comment/domain/repositories/comment-edit.repository';
import { CreateComment } from '../../../../src/comment/domain/services/comment-create';
import { CreateCommentCommand } from '../../../../src/comment/application/commands/create-comment.command';
import { ListTicketCommentsQuery } from '../../../../src/comment/application/queries/list-ticket-comments.query';
import { GetCommentHistoryQuery } from '../../../../src/comment/application/queries/get-comment-history.query';
import { Ticket } from '../../../../src/ticket/domain/entities/ticket';
import { EnsureTicketAccess } from '../../../../src/ticket/domain/services/ticket-ensure-access';
import { TicketPriority } from '../../../../src/ticket/domain/enums/ticket-priority.enum';
import { TicketStatus } from '../../../../src/ticket/domain/enums/ticket-status.enum';
import { Workspace } from '../../../../src/workspace/domain/entities/workspace';
import { WorkspaceMember } from '../../../../src/workspace/domain/entities/workspace-member';
import { WorkspaceRole } from '../../../../src/workspace/domain/enums/workspace-role.enum';
import { EnsureWorkspacePermission } from '../../../../src/workspace/domain/services/workspace-ensure-permission';
import { AccessDeniedError, EntityNotFoundError } from '../../../../src/shared/domain/errors';
import { SummarizeUsers } from '../../../../src/user/domain/services/user-summarize';
import { MockAttachmentRepository } from '../../../mocks/mock-attachment.repository';
import { MockCommentRepository } from '../../../mocks/mock-comment.repository';
import { MockTicketRepository } from '../../../mocks/mock-ticket.repository';
import { MockTicketParticipantRepository } from '../../../mocks/mock-ticket-participant.repository';
import { MockWorkspaceMemberRepository } from '../../../mocks/mock-workspace-member.repository';
import { MockWorkspaceRepository } from '../../../mocks/mock-workspace.repository';
import { MockUserRepository } from '../../../mocks/mock-user.repository';
import { FakeIdGenerator } from '../../../mocks/fake-id-generator';
import { FakeS3Storage } from '../../../mocks/fake-s3-storage';
import { makeUser } from '../../ticket/application/ticket-security-fixtures';

const WS = 'ws-1';
const caller = (userId: string) => ({ userId, isSystemAdmin: false });

// ticket-1 of ws-1 (slug "acme") was opened by the contact "reporter" and is assigned to "agent"
describe('Internal notes', () => {
  let comments: MockCommentRepository;
  let tickets: MockTicketRepository;
  let members: MockWorkspaceMemberRepository;
  let workspaces: MockWorkspaceRepository;
  let users: MockUserRepository;
  let attachments: MockAttachmentRepository;
  const participants = new MockTicketParticipantRepository();

  const ensurePermission = () => new EnsureWorkspacePermission(members);
  const ensureTicketAccess = () => new EnsureTicketAccess(tickets, ensurePermission(), participants);
  const noEdits: CommentEditRepository = { create: async () => {}, findByCommentId: async () => [] };

  beforeEach(async () => {
    comments = new MockCommentRepository();
    tickets = new MockTicketRepository();
    members = new MockWorkspaceMemberRepository();
    workspaces = new MockWorkspaceRepository();
    users = new MockUserRepository();
    attachments = new MockAttachmentRepository();

    await workspaces.create(new Workspace({ id: WS, name: 'Acme', slug: 'acme', description: '' }));
    for (const [userId, role] of [['agent', WorkspaceRole.AGENT], ['admin', WorkspaceRole.ADMIN], ['reporter', WorkspaceRole.USER]] as const) {
      members.seed(new WorkspaceMember({ id: `m-${userId}`, workspaceId: WS, userId, role }));
      await users.create(makeUser(userId));
    }
    await tickets.create(new Ticket({
      id: 'ticket-1', name: 'Printer', description: '', priority: TicketPriority.MEDIUM, status: TicketStatus.WAITING, statusId: 'waiting',
      categoryId: 'cat', workspaceId: WS, reporterId: 'reporter', assignees: agentAssignees('agent'), ticketNumber: 1,
      tagIds: [], customFields: {}, discardReason: null, resolvedAt: null, resolvedById: null, createdAt: null, deletedAt: null,
    }));
    await comments.create(new Comment({ id: 'reply', content: 'We are on it', ticketId: 'ticket-1', authorId: 'agent' }));
    await comments.create(new Comment({ id: 'note', content: 'The key is in the comment', ticketId: 'ticket-1', authorId: 'agent', internal: true }));
    const file = (id: string, commentId: string) => new Attachment({
      id, fileName: 'f.png', originalName: 'f.png', mimeType: 'image/png', size: 1, s3Key: `attachments/${id}/f.png`,
      ticketId: 'ticket-1', commentId, uploadedById: 'agent', token: null, stagedAt: null,
    });
    attachments.seed(file('reply-file', 'reply'));
    attachments.seed(file('note-file', 'note'));
  });

  describe('writing one', () => {
    const create = (events: { emit: jest.Mock }, recordReply = { execute: jest.fn() }) => new CreateCommentCommand(
      new CreateComment(new FakeIdGenerator('c'), comments),
      ensureTicketAccess(), tickets, workspaces, users, events,
      new CreateAuditLogEntry(new FakeIdGenerator(), { create: async () => {} } as never),
      undefined, undefined, undefined, recordReply as never,
    );

    it('is for the team: a customer who can write on their ticket cannot hide a note, and nothing is stored', async () => {
      await expect(create({ emit: jest.fn() }).execute({ content: 'secret', ticketId: 'ticket-1', authorId: 'reporter', workspaceSlug: 'acme', isSystemAdmin: false, internal: true }))
        .rejects.toThrow(AccessDeniedError);
      expect(comments.getAll()).toHaveLength(2);
    });

    it('is not an answer: no first response and no status change, and its event says it is internal', async () => {
      const events = { emit: jest.fn() };
      const recordReply = { execute: jest.fn() };
      const result = await create(events, recordReply).execute({ content: 'Called him', ticketId: 'ticket-1', authorId: 'agent', workspaceSlug: 'acme', isSystemAdmin: false, internal: true });

      expect(result.internal).toBe(true);
      expect(comments.getAll().find((c) => c.getId() === result.id)?.internal).toBe(true);
      expect(recordReply.execute).not.toHaveBeenCalled();
      expect(events.emit).toHaveBeenCalledWith('comment.created', expect.objectContaining({ commentId: result.id, internal: true }));

      // A reply still is one
      await create(events, recordReply).execute({ content: 'Fixed', ticketId: 'ticket-1', authorId: 'agent', workspaceSlug: 'acme', isSystemAdmin: false });
      expect(recordReply.execute).toHaveBeenCalledTimes(1);
    });

    it('makes only the agents it mentions follow the ticket, never a customer it names', async () => {
      const follow = { execute: jest.fn() };
      const command = new CreateCommentCommand(
        new CreateComment(new FakeIdGenerator('c'), comments),
        ensureTicketAccess(), tickets, workspaces, users, { emit: jest.fn() },
        new CreateAuditLogEntry(new FakeIdGenerator(), { create: async () => {} } as never),
        follow as never, undefined, undefined, { execute: jest.fn() } as never,
        new IsWorkspaceTeamMember(members, users),
      );
      const mention = (id: string) => `@[${id}](${id})`;
      await command.execute({ content: `<p>${mention('admin')} ${mention('reporter')} look</p>`, ticketId: 'ticket-1', authorId: 'agent', workspaceSlug: 'acme', isSystemAdmin: false, internal: true });

      // In a note the agent mentioned collaborates (they read the notes); a customer named is left alone
      const calls = follow.execute.mock.calls.map(([p]) => p).filter((p: { reason: string }) => p.reason === 'note-mention');
      expect(calls.map((p: { userId: string }) => p.userId)).toEqual(['admin']);
      expect(calls[0].role).toBe('collaborator');
    });

    it('tells the staff of a team mentioned in a note, except who asked for the ticket; of a team it cannot add, nobody', async () => {
      Object.assign((await tickets.findById('ticket-1'))!, { reporterId: 'agent', assignees: agentAssignees('admin') });
      const events = { emit: jest.fn() };
      const staff: Record<string, string[]> = { l2: ['agent', 'admin'], deleted: ['ghost'] };
      const teams = {
        participate: { execute: async ({ teamId }: { teamId: string }) => { if (teamId === 'deleted') throw new Error('no such team'); return true; } },
        people: { execute: async (list: { id: string }[]) => list.flatMap((t) => staff[t.id]) },
      };
      const command = new CreateCommentCommand(
        new CreateComment(new FakeIdGenerator('c'), comments), ensureTicketAccess(), tickets, workspaces, users, events,
        new CreateAuditLogEntry(new FakeIdGenerator(), { create: async () => {} } as never),
        undefined, undefined, undefined, { execute: jest.fn() } as never, new IsWorkspaceTeamMember(members, users), teams as never,
      );
      members.seed(new WorkspaceMember({ id: 'm-boss', workspaceId: WS, userId: 'boss', role: WorkspaceRole.ADMIN }));
      await users.create(makeUser('boss'));
      const told = async (content: string, internal: boolean) => {
        await command.execute({ content, ticketId: 'ticket-1', authorId: 'boss', workspaceSlug: 'acme', isSystemAdmin: false, internal });
        return events.emit.mock.calls.filter(([name]) => name === 'comment.created').pop()![1].mentionedUserIds;
      };
      expect(await told('@[L2](team:l2) @[Old](team:deleted)', true)).toEqual(['admin']);
      expect(await told('@[L2](team:l2)', false)).toEqual(['agent', 'admin']);
    });
  });

  describe('reading them', () => {
    const list = (userId: string) => new ListTicketCommentsQuery(comments, ensureTicketAccess())
      .execute({ ticketId: 'ticket-1', workspaceId: WS, ...caller(userId), page: 1, limit: 20 });

    it('shows them to the team, marked, and never to the customer', async () => {
      expect((await list('agent')).items.map((c) => [c.id, c.internal])).toEqual([['reply', false], ['note', true]]);
      const theirs = await list('reporter');
      expect(theirs.items.map((c) => c.id)).toEqual(['reply']);
      expect(theirs.total).toBe(1);
    });

    it('does not show a customer even the earlier versions of a note', async () => {
      const history = (userId: string) => new GetCommentHistoryQuery(comments, ensureTicketAccess(), noEdits)
        .execute({ commentId: 'note', ticketId: 'ticket-1', workspaceId: WS, ...caller(userId) });
      await expect(history('reporter')).rejects.toThrow(EntityNotFoundError);
      await expect(history('agent')).resolves.toEqual([]);
    });

    it('keeps the files of a note from the customer, in the list and when asked for one by id', async () => {
      const listFiles = (userId: string) => new ListTicketAttachmentsQuery(attachments, new FakeS3Storage() as never, ensureTicketAccess(), ensurePermission(), new SummarizeUsers(users), comments)
        .execute({ ticketId: 'ticket-1', workspaceId: WS, ...caller(userId) });
      expect((await listFiles('reporter')).map((a) => a.id)).toEqual(['reply-file']);
      expect((await listFiles('agent')).map((a) => a.id).sort()).toEqual(['note-file', 'reply-file']);

      const get = (attachmentId: string, userId: string) => new GetAttachmentQuery(
        new EnsureAttachmentAccess(attachments, tickets, comments, ensureTicketAccess(), ensurePermission()), new FakeS3Storage() as never,
      ).execute({ attachmentId, ...caller(userId) });
      await expect(get('note-file', 'reporter')).rejects.toThrow(EntityNotFoundError);
      await expect(get('note-file', 'agent')).resolves.toMatchObject({ id: 'note-file' });
      await expect(get('reply-file', 'reporter')).resolves.toMatchObject({ id: 'reply-file' });
    });

    it('does not let a customer add files to a note, nor count a note as the closing comment', async () => {
      const upload = (userId: string) => new UploadAttachmentCommand(
        new CreateAttachment(new FakeIdGenerator('a'), attachments, new FakeS3Storage() as never),
        ensureTicketAccess(), ensurePermission(), comments, new CreateAuditLogEntry(new FakeIdGenerator(), { create: async () => {} } as never),
      ).execute({ ticketId: 'ticket-1', commentId: 'note', workspaceId: WS, ...caller(userId), buffer: Buffer.from('x'), originalName: 'x.txt', mimeType: 'text/plain', size: 1 });
      await expect(upload('reporter')).rejects.toThrow(EntityNotFoundError);
      await expect(upload('agent')).resolves.toBeDefined();

      const from = new Date(Date.now() - 60_000), to = new Date(Date.now() + 60_000);
      const closing = new MockCommentRepository();
      await closing.create(new Comment({ id: 'n', content: 'resolved, see vault', ticketId: 'ticket-1', authorId: 'agent', internal: true, createdAt: new Date() }));
      expect(await closing.hasCommentBy('ticket-1', 'agent', from, to)).toBe(false);
      await closing.create(new Comment({ id: 'r', content: 'Fixed, it prints again', ticketId: 'ticket-1', authorId: 'agent', createdAt: new Date() }));
      expect(await closing.hasCommentBy('ticket-1', 'agent', from, to)).toBe(true);
    });

    it('keeps from the customer the text a note quotes, as answered by email', async () => {
      const quotes = new MockEmailQuoteRepository();
      await quotes.create(new EmailQuote({ id: 'q-note', ticketId: 'ticket-1', commentId: 'note', content: '> the key is 1234', method: 'text' as never }));
      await quotes.create(new EmailQuote({ id: 'q-reply', ticketId: 'ticket-1', commentId: 'reply', content: '> thanks', method: 'text' as never }));
      const quote = (commentId: string, userId: string) => new GetEmailQuoteQuery(ensureTicketAccess(), quotes, comments)
        .execute({ ticketId: 'ticket-1', commentId, workspaceId: WS, ...caller(userId) });

      await expect(quote('note', 'reporter')).rejects.toThrow(EntityNotFoundError);
      await expect(quote('note', 'agent')).resolves.toMatchObject({ content: '> the key is 1234' });
      await expect(quote('reply', 'reporter')).resolves.toMatchObject({ content: '> thanks' });
    });
  });
});
