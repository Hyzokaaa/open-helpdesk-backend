import { agentAssignees, directAgentIds } from '../../../../src/ticket/domain/ticket-assignees';
import { TransferTicket } from '../../../../src/ticket/domain/services/ticket-transfer';
import { Ticket } from '../../../../src/ticket/domain/entities/ticket';
import { TicketStatus } from '../../../../src/ticket/domain/enums/ticket-status.enum';
import { TicketPriority } from '../../../../src/ticket/domain/enums/ticket-priority.enum';

import { AccessDeniedError } from '../../../../src/shared/domain/errors';
import { MockTicketRepository } from '../../../mocks/mock-ticket.repository';
import { fakeTicketStatusCatalog } from '../../../mocks/mock-workspace-ticket-status.repository';

function makeTicket(overrides: Partial<{ assigneeId: string | null; reporterId: string }> = {}) {
  return new Ticket({
    id: 'ticket-1',
    name: 'Test',
    description: '',
    priority: TicketPriority.MEDIUM,
    status: TicketStatus.IN_PROGRESS,
    statusId: 'status-seeded',
    categoryId: 'cat-issue',
    workspaceId: 'ws-1',
    reporterId: overrides.reporterId ?? 'creator-1',
    assignees: agentAssignees(overrides.assigneeId ?? 'agent-1'),
    ticketNumber: 1,
    tagIds: [],
    customFields: {},
    discardReason: null,
    firstResponseAt: null,
    resolvedAt: null,
    resolvedById: null,
    firstResponseBreached: false,
    resolutionBreached: false,
    createdAt: null,
    deletedAt: null,
  });
}

describe('TransferTicket', () => {
  let repository: MockTicketRepository;
  let service: TransferTicket;

  beforeEach(() => {
    repository = new MockTicketRepository();
    service = new TransferTicket(repository, fakeTicketStatusCatalog());
  });

  it('should transfer when user is the assignee', async () => {
    await repository.create(makeTicket({ assigneeId: 'agent-1' }));

    const result = await service.execute({ ticketId: 'ticket-1', fromUserId: 'agent-1', toUserId: 'agent-2' });

    expect(directAgentIds(result)[0] ?? null).toBe('agent-2');
  });

  it('who created it hands it on: the agent is added, nobody already on it is taken out', async () => {
    await repository.create(makeTicket({ assigneeId: 'agent-1', reporterId: 'creator-1' }));

    const result = await service.execute({ ticketId: 'ticket-1', fromUserId: 'creator-1', toUserId: 'agent-3' });

    expect(directAgentIds(result)).toEqual(['agent-1', 'agent-3']);
  });

  it('an agent who has it only through a team cannot hand it on', async () => {
    const ticket = makeTicket({ assigneeId: null, reporterId: 'creator-1' });
    ticket.assignees = [{ type: 'team', id: 'level-1' }];
    await repository.create(ticket);
    await expect(service.execute({ ticketId: 'ticket-1', fromUserId: 'agent-1', toUserId: 'agent-3' })).rejects.toThrow();
  });

  it('the agent who hands it on is replaced where they were, and the team stays', async () => {
    const ticket = makeTicket({ assigneeId: 'agent-1' });
    ticket.assignees = [{ type: 'team', id: 'level-1' }, ...ticket.assignees];
    await repository.create(ticket);
    const result = await service.execute({ ticketId: 'ticket-1', fromUserId: 'agent-1', toUserId: 'agent-3' });
    expect(result.assignees).toEqual([{ type: 'team', id: 'level-1' }, { type: 'agent', id: 'agent-3' }]);
  });

  it('should throw if user is neither assignee nor creator', async () => {
    await repository.create(makeTicket({ assigneeId: 'agent-1', reporterId: 'creator-1' }));

    await expect(
      service.execute({ ticketId: 'ticket-1', fromUserId: 'random-user', toUserId: 'agent-2' }),
    ).rejects.toThrow(AccessDeniedError);
  });
});
