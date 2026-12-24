import { ToggleUserActiveCommand } from '../../../../src/user/application/commands/toggle-user-active.command';
import { ToggleUserActive } from '../../../../src/user/domain/services/user-toggle-active';
import { ReactivateUser, SuspendUser } from '../../../../src/user/domain/services/user-suspension';
import { SuspendUserCommand } from '../../../../src/workspace/application/commands/suspend-user.command';
import { ReactivateUserCommand } from '../../../../src/workspace/application/commands/reactivate-user.command';
import { USER_ACTIVATION_CHANGED_EVENT } from '../../../../src/user/domain/user-events';
import { User } from '../../../../src/user/domain/entities/user';
import { CreateAuditLogEntry } from '../../../../src/audit-log/domain/services/audit-log-create';
import { MockUserRepository } from '../../../mocks/mock-user.repository';
import { MockAccountRepository } from '../../../mocks/mock-account.repository';
import { MockWorkspaceRepository } from '../../../mocks/mock-workspace.repository';
import { MockAuditLogRepository } from '../../../mocks/mock-audit-log.repository';
import { FakeIdGenerator } from '../../../mocks/fake-id-generator';
import { FakeEventPublisher } from '../../../mocks/fake-event-publisher';

describe('Events of a person whose account is deactivated or activated', () => {
  let users: MockUserRepository;
  let events: FakeEventPublisher;
  const audit = () => new CreateAuditLogEntry(new FakeIdGenerator(), new MockAuditLogRepository());
  const admin = { requestingUserId: 'admin', requestingUserIsAdmin: true };
  const published = () => events.events.filter((e) => e.event === USER_ACTIVATION_CHANGED_EVENT).map((e) => e.data);

  beforeEach(() => {
    users = new MockUserRepository();
    events = new FakeEventPublisher();
    users.seed(new User({
      id: 'ann', email: 'ann@acme.test', password: 'hashed', firstName: 'Ann', lastName: 'Test',
      isActive: true, isSystemAdmin: false, isEmailVerified: true, language: 'en', theme: 'system',
    } as ConstructorParameters<typeof User>[0]));
  });

  const toggle = (isActive: boolean) => new ToggleUserActiveCommand(new ToggleUserActive(users), audit(), undefined, events)
    .execute({ targetUserId: 'ann', isActive, ...admin });
  const suspend = () => new SuspendUserCommand(
    new SuspendUser(users, new MockAccountRepository(), new MockWorkspaceRepository(), { execute: async () => undefined } as never), audit(), events,
  ).execute({ userId: 'ann', reason: 'Abuse', ...admin });
  const reactivate = () => new ReactivateUserCommand(new ReactivateUser(users, new MockAccountRepository(), new MockWorkspaceRepository()), audit(), events)
    .execute({ userId: 'ann', ...admin });

  it('says so when it changes, and nothing when it stays as it was', async () => {
    await toggle(false);
    await toggle(false);
    await toggle(true);
    await toggle(true);
    expect(published()).toEqual([
      { userId: 'ann', active: false, actorId: 'admin' },
      { userId: 'ann', active: true, actorId: 'admin' },
    ]);
  });

  it('a suspension deactivates and its end activates again', async () => {
    await suspend();
    await reactivate();
    expect(published()).toEqual([
      { userId: 'ann', active: false, actorId: 'admin' },
      { userId: 'ann', active: true, actorId: 'admin' },
    ]);
  });

  it('someone deactivated before being suspended publishes nothing more', async () => {
    await toggle(false);
    await suspend();
    await reactivate();
    expect(published()).toHaveLength(1);
  });
});
