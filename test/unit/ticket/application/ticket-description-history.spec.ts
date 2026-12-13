import { AccessDeniedError, EntityNotFoundError } from '../../../../src/shared/domain/errors';
import { WorkspaceRole } from '../../../../src/workspace/domain/enums/workspace-role.enum';
import { TicketStatus } from '../../../../src/ticket/domain/enums/ticket-status.enum';
import { TicketDescriptionEdit } from '../../../../src/ticket/domain/entities/ticket-description-edit';
import { GetTicketDescriptionHistoryQuery } from '../../../../src/ticket/application/queries/get-ticket-description-history.query';
import { MockTicketDescriptionEditRepository } from '../../../mocks/mock-ticket-description-edit.repository';
import { TicketWorld, WS_A, WS_B, makeTicket } from './ticket-security-fixtures';

describe('Description history', () => {
  let w: TicketWorld;
  let edits: MockTicketDescriptionEditRepository;

  beforeEach(async () => {
    w = new TicketWorld();
    edits = new MockTicketDescriptionEditRepository();
    await w.tickets.create(makeTicket({ id: 'ticket-a', reporterId: 'reporter-a', status: TicketStatus.PENDING }));
    edits.seed(new TicketDescriptionEdit({ id: 'e-1', ticketId: 'ticket-a', content: 'the old, private wording', editedById: 'reporter-a' }));
    w.member('agent-a', WorkspaceRole.AGENT);
    w.member('supervisor-a', WorkspaceRole.SUPERVISOR);
    w.member('reporter-a', WorkspaceRole.USER);
    w.member('other-user-a', WorkspaceRole.USER);
    w.member('admin-b', WorkspaceRole.ADMIN, WS_B);
  });

  describe('description history', () => {
    const query = () => new GetTicketDescriptionHistoryQuery(edits, w.ensureTicketAccess());

    it('another user of the workspace cannot read earlier versions of a ticket they cannot see', async () => {
      await expect(query().execute({ ticketId: 'ticket-a', workspaceId: WS_A, userId: 'other-user-a', isSystemAdmin: false }))
        .rejects.toThrow(AccessDeniedError);
    });

    it('a member of workspace B cannot read it either', async () => {
      await expect(query().execute({ ticketId: 'ticket-a', workspaceId: WS_B, userId: 'admin-b', isSystemAdmin: false }))
        .rejects.toThrow(EntityNotFoundError);
    });

    it('the reporter reads the history of their own ticket', async () => {
      const result = await query().execute({ ticketId: 'ticket-a', workspaceId: WS_A, userId: 'reporter-a', isSystemAdmin: false });
      expect(result.map((e) => e.content)).toEqual(['the old, private wording']);
    });
  });
});
