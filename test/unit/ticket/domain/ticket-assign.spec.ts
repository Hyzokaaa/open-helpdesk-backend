import { agentAssignees, directAgentIds } from '../../../../src/ticket/domain/ticket-assignees';
import { AssignTicket } from '../../../../src/ticket/domain/services/ticket-assign';
import { Ticket } from '../../../../src/ticket/domain/entities/ticket';
import { TicketStatus } from '../../../../src/ticket/domain/enums/ticket-status.enum';
import { TicketPriority } from '../../../../src/ticket/domain/enums/ticket-priority.enum';

import { MockTicketRepository } from '../../../mocks/mock-ticket.repository';
import { fakeTicketStatusCatalog } from '../../../mocks/mock-workspace-ticket-status.repository';
import { EntityNotFoundError } from '../../../../src/shared/domain/errors';

describe('AssignTicket', () => {
  let service: AssignTicket;
  let repository: MockTicketRepository;

  beforeEach(() => {
    repository = new MockTicketRepository();
    service = new AssignTicket(repository, fakeTicketStatusCatalog());

    repository.create(new Ticket({
      id: 'ticket-1', name: 'T', description: '', priority: TicketPriority.LOW,
      status: TicketStatus.PENDING, statusId: 'status-seeded', categoryId: 'cat-bug', workspaceId: 'ws-1',
      reporterId: 'u-1', assignees: agentAssignees(null), resolvedAt: null, resolvedById: null, createdAt: new Date(), deletedAt: null, tagIds: [],
      customFields: {}, discardReason: null,
    }));
  });

  it('should assign a user to the ticket', async () => {
    const result = await service.execute({ ticketId: 'ticket-1', assignees: agentAssignees('agent-1')});
    expect(directAgentIds(result)[0] ?? null).toBe('agent-1');
  });

  it('should allow unassigning (null)', async () => {
    await service.execute({ ticketId: 'ticket-1', assignees: agentAssignees('agent-1')});
    const result = await service.execute({ ticketId: 'ticket-1', assignees: agentAssignees(null)});
    expect(directAgentIds(result)[0] ?? null).toBeNull();
  });

  it('should throw EntityNotFoundError when ticket does not exist', async () => {
    await expect(service.execute({ ticketId: 'nope', assignees: agentAssignees('x')})).rejects.toThrow(EntityNotFoundError);
  });
});
