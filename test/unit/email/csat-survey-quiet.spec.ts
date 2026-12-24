import { EVERY_FEATURE } from '../../helpers/workspace-features';
import { CsatSurveyHandler } from '../../../src/email/handlers/csat-survey.handler';
import { StatusChangedEvent } from '../../../src/email/domain/events';

describe('CsatSurveyHandler', () => {
  it('sends no survey for a quiet change, such as tickets moved when their status was deactivated', async () => {
    const lookups: string[] = [];
    const ticketRepository = { findById: async (id: string) => { lookups.push(id); return null; } };
    const config = { get: (_key: string, fallback: string) => fallback };
    const handler = new CsatSurveyHandler(
      {} as any, EVERY_FEATURE, {} as any, ticketRepository as any, {} as any, {} as any, {} as any, config as any, {} as any, {} as any, {} as any, {} as any, { findById: async () => ({}) } as any,
    );
    const event: StatusChangedEvent = {
      ticketId: 't-1', ticketName: 'Printer', oldStatus: 'resolved', newStatus: 'resolved', oldStatusId: 'a', newStatusId: 'b',
      changedById: 'admin', workspaceId: 'ws-1', workspaceName: 'Acme', workspaceSlug: 'acme', quiet: true,
    };

    await handler.handle(event);
    expect(lookups).toEqual([]);

    // The same change told aloud reaches the ticket
    await handler.handle({ ...event, quiet: false });
    expect(lookups).toEqual(['t-1']);
  });
});
