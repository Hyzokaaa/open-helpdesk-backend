import { ImapPollingService } from '../../../src/email-inbound/infrastructure/imap/imap-polling.service';
import { INBOUND_MAIL_HOLD } from '../../../src/email-inbound/domain/inbound-mail-hold';

/** Builds the service with only what starting the pollers touches: mailboxes, workspaces and the module reference */
function build(opts: { hold?: { heldWorkspaceIds: () => Promise<string[]> } } = {}) {
  const mailboxes = [
    { getId: () => 'mb-1', workspaceId: 'ws-held', isActive: true, address: 'a@x.com', imapUser: 'a', imapHost: 'h', imapPassUnreadable: false },
    { getId: () => 'mb-2', workspaceId: 'ws-free', isActive: true, address: 'b@x.com', imapUser: 'b', imapHost: 'h', imapPassUnreadable: false },
  ];
  const mailboxRepository = { findAllByType: jest.fn(async () => mailboxes) };
  const workspaceRepository = { findDeleted: jest.fn(async () => []), findSuspendedIds: jest.fn(async () => []) };
  const moduleRef = {
    get: jest.fn((token: string) => {
      if (token === INBOUND_MAIL_HOLD && opts.hold) return opts.hold;
      throw new Error('not found');
    }),
  };
  const args: any[] = new Array(34).fill({});
  args[0] = mailboxRepository;
  args[3] = workspaceRepository;
  args[33] = moduleRef;
  const service: any = new (ImapPollingService as any)(...args);
  const polled: string[] = [];
  service.pollMailbox = jest.fn((mailbox: any) => { polled.push(mailbox.getId()); });
  return { service, mailboxRepository, polled };
}

describe('ImapPollingService start-up', () => {
  it('polls nothing before the application has bootstrapped', async () => {
    const { service, mailboxRepository, polled } = build();
    await service.refreshNow();
    await service.handleMailboxSaved();
    await service.handleWorkspaceSuspension();
    expect(mailboxRepository.findAllByType).not.toHaveBeenCalled();
    expect(polled).toEqual([]);
  });

  it('polls on bootstrap', async () => {
    const { service, polled } = build();
    await service.onApplicationBootstrap();
    service.onModuleDestroy();
    expect(polled.sort()).toEqual(['mb-1', 'mb-2']);
  });

  it('respects a hold from the first poll', async () => {
    const { service, polled } = build({ hold: { heldWorkspaceIds: async () => ['ws-held'] } });
    await service.onApplicationBootstrap();
    service.onModuleDestroy();
    expect(polled).toEqual(['mb-2']);
  });

  it('starts nothing when it was stopped before bootstrap', async () => {
    const { service, mailboxRepository, polled } = build();
    service.onModuleDestroy();
    await service.onApplicationBootstrap();
    expect(mailboxRepository.findAllByType).not.toHaveBeenCalled();
    expect(polled).toEqual([]);
    expect(service.refreshTimer).toBeNull();
  });

  it('bootstrapping twice does not start a second refresh timer', async () => {
    const { service, mailboxRepository } = build();
    await service.onApplicationBootstrap();
    await service.onApplicationBootstrap();
    service.onModuleDestroy();
    expect(mailboxRepository.findAllByType).toHaveBeenCalledTimes(1);
  });
});
