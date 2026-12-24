import { EVERY_FEATURE } from '../../../helpers/workspace-features';
import { agentAssignees } from '../../../../src/ticket/domain/ticket-assignees';
import { UpdateTicketCommand } from '../../../../src/ticket/application/commands/update-ticket.command';
import { UpdateTicket } from '../../../../src/ticket/domain/services/ticket-update';
import { EnsureWorkspacePermission } from '../../../../src/workspace/domain/services/workspace-ensure-permission';
import { Ticket } from '../../../../src/ticket/domain/entities/ticket';
import { TicketStatus } from '../../../../src/ticket/domain/enums/ticket-status.enum';
import { TicketPriority } from '../../../../src/ticket/domain/enums/ticket-priority.enum';

import { WorkspaceMember } from '../../../../src/workspace/domain/entities/workspace-member';
import { WorkspaceRole } from '../../../../src/workspace/domain/enums/workspace-role.enum';
import { MockTicketRepository } from '../../../mocks/mock-ticket.repository';
import { MockWorkspaceMemberRepository } from '../../../mocks/mock-workspace-member.repository';
import { AccessDeniedError } from '../../../../src/shared/domain/errors';
import { CreateAuditLogEntry } from '../../../../src/audit-log/domain/services/audit-log-create';
import { ValidateCustomFieldValues } from '../../../../src/custom-field/domain/services/custom-field-validate-values';
import { FakeIdGenerator } from '../../../mocks/fake-id-generator';

describe('UpdateTicketCommand', () => {
  let command: UpdateTicketCommand;
  let ticketRepository: MockTicketRepository;
  let memberRepository: MockWorkspaceMemberRepository;

  const seedTicket = () => {
    const ticket = new Ticket({
      id: 'ticket-1',
      name: 'Original',
      description: 'Original desc',
      priority: TicketPriority.LOW,
      status: TicketStatus.PENDING,
      statusId: 'status-seeded',
      categoryId: 'cat-bug',
      workspaceId: 'ws-1',
      reporterId: 'creator-1',
      assignees: agentAssignees(null),
      resolvedAt: null,
      createdAt: new Date(),
      deletedAt: null,
      tagIds: [],
      resolvedById: null,
      customFields: {},
      discardReason: null,
    });
    ticketRepository.create(ticket);
    return ticket;
  };

  beforeEach(() => {
    ticketRepository = new MockTicketRepository();
    memberRepository = new MockWorkspaceMemberRepository();
    const updateService = new UpdateTicket(ticketRepository);
    const ensurePermission = new EnsureWorkspacePermission(memberRepository);
    const auditLogRepository = { create: async () => {}, findAll: async () => ({ data: [], total: 0, page: 1, limit: 10 }) };
    const createAuditLog = new CreateAuditLogEntry(new FakeIdGenerator(), auditLogRepository as any);
    const customFieldDefRepository = { findByWorkspaceId: async () => [] } as any;
    const validateCustomFields = new ValidateCustomFieldValues(customFieldDefRepository, EVERY_FEATURE);
    command = new UpdateTicketCommand(updateService, ticketRepository, ensurePermission, createAuditLog, validateCustomFields);
  });

  it('should allow admin to update name', async () => {
    seedTicket();
    memberRepository.seed(new WorkspaceMember({ id: 'm-1', workspaceId: 'ws-1', userId: 'admin-1', role: WorkspaceRole.ADMIN }));

    const result = await command.execute({
      ticketId: 'ticket-1',
      workspaceId: 'ws-1',
      workspaceName: 'Workspace',
      workspaceSlug: 'ws',
      userId: 'admin-1',
      isSystemAdmin: false,
      name: 'Updated name',
    });

    expect(result.name).toBe('Updated name');
  });

  it('should ignore name update for agent (no TICKET_EDIT_NAME permission)', async () => {
    seedTicket();
    memberRepository.seed(new WorkspaceMember({ id: 'm-2', workspaceId: 'ws-1', userId: 'agent-1', role: WorkspaceRole.AGENT }));

    const result = await command.execute({
      ticketId: 'ticket-1',
      workspaceId: 'ws-1',
      workspaceName: 'Workspace',
      workspaceSlug: 'ws',
      userId: 'agent-1',
      isSystemAdmin: false,
      name: 'Should be ignored',
      description: 'New desc',
    });

    expect(result.name).toBe('Original');
  });

  it('should throw AccessDeniedError for non-creator reporter editing other tickets', async () => {
    seedTicket();
    memberRepository.seed(new WorkspaceMember({ id: 'm-3', workspaceId: 'ws-1', userId: 'other-reporter', role: WorkspaceRole.USER }));

    await expect(
      command.execute({
        ticketId: 'ticket-1',
        workspaceId: 'ws-1',
      workspaceName: 'Workspace',
      workspaceSlug: 'ws',
        userId: 'other-reporter',
        isSystemAdmin: false,
        description: 'hack',
      }),
    ).rejects.toThrow(AccessDeniedError);
  });
});
