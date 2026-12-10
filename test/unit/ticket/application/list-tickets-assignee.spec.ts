import { ListTicketsQuery } from '../../../../src/ticket/application/queries/list-tickets.query';
import { Ticket } from '../../../../src/ticket/domain/entities/ticket';
import { TicketPriority } from '../../../../src/ticket/domain/enums/ticket-priority.enum';
import { TicketStatus } from '../../../../src/ticket/domain/enums/ticket-status.enum';
import { WorkspaceMember } from '../../../../src/workspace/domain/entities/workspace-member';
import { WorkspaceRole } from '../../../../src/workspace/domain/enums/workspace-role.enum';
import { EnsureWorkspacePermission } from '../../../../src/workspace/domain/services/workspace-ensure-permission';
import { SummarizeUsersWithPhoto } from '../../../../src/user/domain/services/user-summarize-with-photo';
import { MockTicketRepository } from '../../../mocks/mock-ticket.repository';
import { MockWorkspaceMemberRepository } from '../../../mocks/mock-workspace-member.repository';
import { MockUserRepository } from '../../../mocks/mock-user.repository';
import { FakeS3Storage } from '../../../mocks/fake-s3-storage';
import { makeUser } from './ticket-security-fixtures';

const ticket = (id: string, assigneeId: string | null, reporterId = 'customer') => new Ticket({
  id, name: id, description: '', priority: TicketPriority.MEDIUM, status: TicketStatus.PENDING, statusId: 'status-seeded',
  categoryId: 'cat', workspaceId: 'ws-1', reporterId, assigneeId, ticketNumber: 1,
  tagIds: [], customFields: {}, discardReason: null, resolvedAt: null, resolvedById: null, createdAt: null, deletedAt: null,
});

describe('The ticket list carries its assignee', () => {
  let query: ListTicketsQuery;
  let storage: FakeS3Storage;

  beforeEach(async () => {
    const tickets = new MockTicketRepository();
    for (const t of [ticket('t1', 'agent'), ticket('t2', 'agent'), ticket('t3', null)]) await tickets.create(t);
    const members = new MockWorkspaceMemberRepository();
    members.seed(new WorkspaceMember({ id: 'm1', workspaceId: 'ws-1', userId: 'agent', role: WorkspaceRole.AGENT }));
    members.seed(new WorkspaceMember({ id: 'm2', workspaceId: 'ws-1', userId: 'customer', role: WorkspaceRole.USER }));
    const users = new MockUserRepository();
    const agent = makeUser('agent');
    agent.avatarKey = 'users/agent/avatar.png';
    users.seed(agent);
    storage = new FakeS3Storage();
    jest.spyOn(storage, 'getPresignedUrl');
    query = new ListTicketsQuery(tickets, new EnsureWorkspacePermission(members), undefined, undefined, new SummarizeUsersWithPhoto(users, storage));
  });

  it('gives the team the assignee\'s name and photo, signing each photo once per page', async () => {
    const page = await query.execute({ workspaceId: 'ws-1', userId: 'agent', filters: {}, page: 1, limit: 20 } as any);

    const byId = Object.fromEntries(page.items.map((t) => [t.id, t.assignee]));
    expect(byId.t1).toMatchObject({ id: 'agent', avatarUrl: 'https://fake-s3.com/users/agent/avatar.png' });
    expect(byId.t1).not.toHaveProperty('email');
    expect(byId.t3).toBeNull();
    expect(storage.getPresignedUrl).toHaveBeenCalledTimes(1);
  });

  it('does not tell a customer who works on their tickets', async () => {
    const page = await query.execute({ workspaceId: 'ws-1', userId: 'customer', filters: {}, page: 1, limit: 20 } as any);
    expect(page.items.length).toBeGreaterThan(0);
    expect(page.items[0]).not.toHaveProperty('assignee');
  });
});
