import { agentAssignees, directAgentIds } from '../../../../src/ticket/domain/ticket-assignees';
import { PickupTicket } from '../../../../src/ticket/domain/services/ticket-pickup';
import { Ticket } from '../../../../src/ticket/domain/entities/ticket';
import { TicketStatus } from '../../../../src/ticket/domain/enums/ticket-status.enum';
import { TicketPriority } from '../../../../src/ticket/domain/enums/ticket-priority.enum';

import { DomainValidationError } from '../../../../src/shared/domain/errors';
import { MockTicketRepository } from '../../../mocks/mock-ticket.repository';
import { fakeTicketStatusCatalog } from '../../../mocks/mock-workspace-ticket-status.repository';

function makeTicket(overrides: Partial<{ status: TicketStatus; assigneeId: string | null }> = {}) {
  return new Ticket({
    id: 'ticket-1',
    name: 'Test',
    description: '',
    priority: TicketPriority.MEDIUM,
    status: overrides.status ?? TicketStatus.OPEN,
    statusId: 'status-seeded',
    categoryId: 'cat-issue',
    workspaceId: 'ws-1',
    reporterId: 'creator-1',
    assignees: agentAssignees(overrides.assigneeId ?? null),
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

describe('PickupTicket', () => {
  let repository: MockTicketRepository;
  let service: PickupTicket;

  beforeEach(() => {
    repository = new MockTicketRepository();
    service = new PickupTicket(repository, fakeTicketStatusCatalog());
  });

  it('should assign the user and set status to pending', async () => {
    await repository.create(makeTicket());

    const { ticket: result } = await service.execute({ ticketId: 'ticket-1', workspaceId: 'ws-1', userId: 'agent-1' });

    expect(directAgentIds(result)[0] ?? null).toBe('agent-1');
    expect(result.status).toBe(TicketStatus.PENDING);
  });

  it('should assign and set status to in-progress when specified', async () => {
    await repository.create(makeTicket());

    const { ticket: result } = await service.execute({ ticketId: 'ticket-1', workspaceId: 'ws-1', userId: 'agent-1', status: TicketStatus.IN_PROGRESS });

    expect(directAgentIds(result)[0] ?? null).toBe('agent-1');
    expect(result.status).toBe(TicketStatus.IN_PROGRESS);
  });

  it('should assign and set status to resolved when specified', async () => {
    await repository.create(makeTicket());

    const { ticket: result } = await service.execute({ ticketId: 'ticket-1', workspaceId: 'ws-1', userId: 'agent-1', status: TicketStatus.RESOLVED });

    expect(directAgentIds(result)[0] ?? null).toBe('agent-1');
    expect(result.status).toBe(TicketStatus.RESOLVED);
  });

  it('should throw if target status is discarded', async () => {
    await repository.create(makeTicket());

    await expect(
      service.execute({ ticketId: 'ticket-1', workspaceId: 'ws-1', userId: 'agent-1', status: TicketStatus.DISCARDED }),
    ).rejects.toThrow(DomainValidationError);
  });

  it('should throw if target status is open', async () => {
    await repository.create(makeTicket());

    await expect(
      service.execute({ ticketId: 'ticket-1', workspaceId: 'ws-1', userId: 'agent-1', status: TicketStatus.OPEN }),
    ).rejects.toThrow(DomainValidationError);
  });

  it('should throw if ticket is not open', async () => {
    await repository.create(makeTicket({ status: TicketStatus.PENDING }));

    await expect(
      service.execute({ ticketId: 'ticket-1', workspaceId: 'ws-1', userId: 'agent-1' }),
    ).rejects.toThrow(DomainValidationError);
  });
});
