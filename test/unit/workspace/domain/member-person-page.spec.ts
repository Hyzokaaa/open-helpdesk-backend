import { SetMemberCustomerNotices } from '../../../../src/workspace/domain/services/workspace-member-set-customer-notices';
import { UpdateMemberNotes, MEMBER_NOTES_MAX } from '../../../../src/workspace/domain/services/workspace-member-update-notes';
import { EnsureWorkspaceManagesMember } from '../../../../src/workspace/domain/services/workspace-member-ensure-managed';
import { WorkspaceMember } from '../../../../src/workspace/domain/entities/workspace-member';
import { WorkspaceRole } from '../../../../src/workspace/domain/enums/workspace-role.enum';
import { EmailOptOuts } from '../../../../src/email/domain/services/email-opt-outs';
import { TicketCustomerNotice as Notice } from '../../../../src/ticket/domain/enums/ticket-customer-notice.enum';
import { UpdateNotificationPreferenceByAdmin } from '../../../../src/notification/domain/services/notification-preference-update-by-admin';
import { UpdateNotificationPreference } from '../../../../src/notification/domain/services/notification-preference-update';
import { User } from '../../../../src/user/domain/entities/user';
import { AccessDeniedError, DomainValidationError, EntityNotFoundError } from '../../../../src/shared/domain/errors';
import { MockWorkspaceMemberRepository } from '../../../mocks/mock-workspace-member.repository';
import { MockUserRepository } from '../../../mocks/mock-user.repository';
import { MockNotificationPreferenceRepository } from '../../../mocks/mock-notification-preference.repository';
import { FakeIdGenerator } from '../../../mocks/fake-id-generator';

const member = (workspaceId: string, role: WorkspaceRole, userId: string) =>
  new WorkspaceMember({ id: `${workspaceId}-${userId}`, workspaceId, userId, role });

const person = (id: string, isSystemAdmin = false) => new User({
  id, email: `${id}@example.com`, password: 'x', firstName: id, lastName: '', isActive: true, isSystemAdmin,
  isEmailVerified: true, language: 'en', theme: 'system',
});

describe('The kinds of customer email a workspace stops for a contact', () => {
  let members: MockWorkspaceMemberRepository;

  beforeEach(async () => {
    members = new MockWorkspaceMemberRepository();
    await members.create(member('ws-1', WorkspaceRole.USER, 'contact'));
    await members.create(member('ws-1', WorkspaceRole.AGENT, 'agent'));
  });

  it('keeps each kind once, in the catalogue order, and says what it was before', async () => {
    const service = new SetMemberCustomerNotices(members);
    const result = await service.execute({ workspaceId: 'ws-1', userId: 'contact', muted: [Notice.SATISFACTION_SURVEY, Notice.REPLY, Notice.REPLY] });
    expect(result).toEqual({ before: [], after: [Notice.REPLY, Notice.SATISFACTION_SURVEY] });
    expect((await members.findByWorkspaceAndUser('ws-1', 'contact'))?.mutedCustomerNotices).toEqual([Notice.REPLY, Notice.SATISFACTION_SURVEY]);
  });

  it('refuses unknown kinds, the team, and people not in the workspace', async () => {
    const service = new SetMemberCustomerNotices(members);
    await expect(service.execute({ workspaceId: 'ws-1', userId: 'contact', muted: ['newsletter'] })).rejects.toThrow(DomainValidationError);
    await expect(service.execute({ workspaceId: 'ws-1', userId: 'agent', muted: [Notice.REPLY] })).rejects.toThrow(DomainValidationError);
    await expect(service.execute({ workspaceId: 'ws-1', userId: 'nobody', muted: [] })).rejects.toThrow(EntityNotFoundError);
  });

  it('stops only that kind, only for the contact, only in that workspace', async () => {
    const contact = await members.findByWorkspaceAndUser('ws-1', 'contact');
    contact!.mutedCustomerNotices = [Notice.STATUS_CHANGED];
    await members.update(contact!);
    await members.create(member('ws-2', WorkspaceRole.USER, 'contact'));
    const optOuts = new EmailOptOuts(members);
    const user = person('contact');

    expect(await optOuts.allows('ws-1', user, null, Notice.STATUS_CHANGED)).toBe(false);
    expect(await optOuts.allows('ws-1', user, null, Notice.REPLY)).toBe(true);
    expect(await optOuts.allows('ws-2', user, null, Notice.STATUS_CHANGED)).toBe(true);
  });
});

describe('The team notes about a member', () => {
  it('are trimmed, cleared when empty, and kept within the limit', async () => {
    const members = new MockWorkspaceMemberRepository();
    await members.create(member('ws-1', WorkspaceRole.USER, 'contact'));
    const service = new UpdateMemberNotes(members);

    expect(await service.execute({ workspaceId: 'ws-1', userId: 'contact', notes: '  Prefers phone calls  ' })).toBe('Prefers phone calls');
    expect(await service.execute({ workspaceId: 'ws-1', userId: 'contact', notes: '   ' })).toBeNull();
    await expect(service.execute({ workspaceId: 'ws-1', userId: 'contact', notes: 'x'.repeat(MEMBER_NOTES_MAX + 1) })).rejects.toThrow(DomainValidationError);
    await expect(service.execute({ workspaceId: 'ws-1', userId: 'nobody', notes: 'x' })).rejects.toThrow(EntityNotFoundError);
  });
});

describe('Who may change what is the person own', () => {
  it('stops a workspace admin for someone with a say elsewhere, never an installation admin', async () => {
    const members = new MockWorkspaceMemberRepository();
    const users = new MockUserRepository();
    await members.create(member('ws-1', WorkspaceRole.AGENT, 'shared'));
    await members.create(member('ws-2', WorkspaceRole.AGENT, 'shared'));
    await users.create(person('shared'));
    const ensure = new EnsureWorkspaceManagesMember(members, users);

    await expect(ensure.execute({ workspaceId: 'ws-1', userId: 'shared' })).rejects.toThrow(AccessDeniedError);
    await expect(ensure.execute({ workspaceId: 'ws-1', userId: 'shared', actorIsSystemAdmin: true })).resolves.toMatchObject({ email: 'shared@example.com' });
    // Still only someone of that workspace
    await expect(ensure.execute({ workspaceId: 'ws-3', userId: 'shared', actorIsSystemAdmin: true })).rejects.toThrow(EntityNotFoundError);
  });
});

describe('An admin changing someone else notification choices', () => {
  it('may turn Matrix off but never on', async () => {
    const service = new UpdateNotificationPreferenceByAdmin(new UpdateNotificationPreference(new FakeIdGenerator('pref-1'), new MockNotificationPreferenceRepository()));
    await expect(service.execute({ userId: 'u-1', matrixEnabled: true })).rejects.toThrow(DomainValidationError);
    await expect(service.execute({ userId: 'u-1', matrixEnabled: false, emailTicketCreated: false })).resolves.toMatchObject({ matrixEnabled: false, emailTicketCreated: false });
  });
});
