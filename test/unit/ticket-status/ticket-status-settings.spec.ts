import { TicketStatus } from '../../../src/ticket/domain/enums/ticket-status.enum';
import { WorkspaceTicketStatus } from '../../../src/ticket-status/domain/entities/workspace-ticket-status';
import { SeedDefaultTicketStatuses } from '../../../src/ticket-status/domain/services/ticket-status-seed';
import { CreateTicketStatus } from '../../../src/ticket-status/domain/services/ticket-status-create';
import { UpdateTicketStatus } from '../../../src/ticket-status/domain/services/ticket-status-update';
import { ReorderTicketStatuses } from '../../../src/ticket-status/domain/services/ticket-status-reorder';
import { DeactivateTicketStatus } from '../../../src/ticket-status/domain/services/ticket-status-deactivate';
import { ActivateTicketStatus } from '../../../src/ticket-status/domain/services/ticket-status-activate';
import { DeleteTicketStatus } from '../../../src/ticket-status/domain/services/ticket-status-delete';
import { MAX_TICKET_STATUSES } from '../../../src/ticket-status/domain/ticket-status-rules';
import { TICKET_STATUS_COLORS } from '../../../src/ticket-status/domain/ticket-status-colors';
import { DEFAULT_TICKET_STATUSES } from '../../../src/ticket-status/domain/default-ticket-statuses';
import { ConflictError, DomainValidationError, EntityNotFoundError } from '../../../src/shared/domain/errors';
import { MockWorkspaceTicketStatusRepository } from '../../mocks/mock-workspace-ticket-status.repository';
import { FakeIdGenerator } from '../../mocks/fake-id-generator';

// ws-1 starts with the six seeded statuses ("seeded-1" open ... "seeded-4" waiting ... "seeded-6" discarded)
const OPEN = 'seeded-1';
const IN_PROGRESS = 'seeded-3';
const WAITING = 'seeded-4';
const RESOLVED = 'seeded-5';

describe('Ticket status settings', () => {
  let repository: MockWorkspaceTicketStatusRepository;
  let create: CreateTicketStatus;
  let update: UpdateTicketStatus;

  beforeEach(async () => {
    repository = new MockWorkspaceTicketStatusRepository();
    await new SeedDefaultTicketStatuses(new FakeIdGenerator('seeded'), repository).execute('ws-1');
    await new SeedDefaultTicketStatuses(new FakeIdGenerator('other'), repository).execute('ws-2');
    create = new CreateTicketStatus(new FakeIdGenerator('new'), repository);
    update = new UpdateTicketStatus(repository);
  });

  const byId = (id: string) => repository.statuses.find((s) => s.getId() === id)!;
  const add = (behaviour: TicketStatus, name: string) => create.execute({ workspaceId: 'ws-1', behaviour, name, color: 'teal' });

  describe('palette', () => {
    it('holds the colours of the seeded statuses', () => {
      for (const s of DEFAULT_TICKET_STATUSES) expect(TICKET_STATUS_COLORS).toContain(s.color);
    });
  });

  describe('CreateTicketStatus', () => {
    it('adds a status after the others, active, not default and not seeded, with the name trimmed', async () => {
      const status = await create.execute({ workspaceId: 'ws-1', behaviour: TicketStatus.IN_PROGRESS, name: '  Awaiting deployment ', color: 'orange' });

      expect(status).toMatchObject({
        workspaceId: 'ws-1', behaviour: TicketStatus.IN_PROGRESS, name: 'Awaiting deployment', color: 'orange',
        position: 6, isDefault: false, isActive: true, isSystem: false,
      });
      expect(await repository.findById(status.getId())).toEqual(status);
    });

    it('creates statuses that wait on the customer or a third party', async () => {
      expect((await add(TicketStatus.WAITING, 'Awaiting approval')).behaviour).toBe(TicketStatus.WAITING);
    });

    it('refuses an unknown behaviour', async () => {
      await expect(add('closed' as TicketStatus, 'Closed')).rejects.toThrow(DomainValidationError);
    });

    it('needs a name of 1 to 48 characters', async () => {
      await expect(add(TicketStatus.OPEN, '   ')).rejects.toMatchObject({ code: 'ticket-status-name-invalid' });
      await expect(add(TicketStatus.OPEN, 'x'.repeat(49))).rejects.toMatchObject({ code: 'ticket-status-name-invalid' });
      await expect(add(TicketStatus.OPEN, 'x'.repeat(48))).resolves.toBeDefined();
    });

    it('needs a colour of the palette', async () => {
      await expect(create.execute({ workspaceId: 'ws-1', behaviour: TicketStatus.OPEN, name: 'Triage', color: '#ff0000' }))
        .rejects.toMatchObject({ code: 'ticket-status-color-invalid' });
    });

    it('refuses a name another status of the workspace has, whatever the case', async () => {
      await add(TicketStatus.OPEN, 'Triage');
      await expect(add(TicketStatus.RESOLVED, ' TRIAGE ')).rejects.toMatchObject({ code: 'ticket-status-name-taken' });
      await expect(create.execute({ workspaceId: 'ws-2', behaviour: TicketStatus.OPEN, name: 'Triage', color: 'red' })).resolves.toBeDefined();
    });

    it('stops at 50 statuses, counting the seeded and inactive ones', async () => {
      for (let i = repository.statuses.filter((s) => s.workspaceId === 'ws-1').length; i < MAX_TICKET_STATUSES; i++) {
        await add(TicketStatus.IN_PROGRESS, `Status ${i}`);
      }
      await expect(add(TicketStatus.IN_PROGRESS, 'One too many')).rejects.toMatchObject({ code: 'ticket-status-limit-reached' });
    });
  });

  describe('UpdateTicketStatus', () => {
    it('renames and recolours, reporting before and after', async () => {
      const { status, before, after } = await update.execute({ workspaceId: 'ws-1', id: OPEN, name: ' New ', color: 'pink' });

      expect(status).toMatchObject({ name: 'New', color: 'pink' });
      expect(before).toEqual({ name: 'Open', color: 'yellow', isDefault: true });
      expect(after).toEqual({ name: 'New', color: 'pink', isDefault: true });
    });

    it('drops the translations of a renamed status: it reads the same in every language', async () => {
      repository.languages.set('ws-1', 'es');
      expect(byId(OPEN).translations).toMatchObject({ en: 'Open', es: 'Abierto' });

      await update.execute({ workspaceId: 'ws-1', id: OPEN, name: 'Nuevo' });

      expect(byId(OPEN)).toMatchObject({ name: 'Nuevo', nameLanguage: 'es', translations: {} });
    });

    it('keeps the translations when the name saved is the same', async () => {
      await update.execute({ workspaceId: 'ws-1', id: OPEN, name: 'Open', color: 'pink' });
      expect(byId(OPEN)).toMatchObject({ name: 'Open', color: 'pink', translations: { en: 'Open', es: 'Abierto' } });
    });

    it('gives a seeded status back its built-in name, in every language, when the name is emptied', async () => {
      repository.languages.set('ws-1', 'es');
      await update.execute({ workspaceId: 'ws-1', id: OPEN, name: 'New' });
      await update.execute({ workspaceId: 'ws-1', id: OPEN, name: '' });
      expect(byId(OPEN)).toMatchObject({ name: 'Abierto', nameLanguage: 'es', translations: { en: 'Open', es: 'Abierto' } });
      await update.execute({ workspaceId: 'ws-1', id: OPEN, name: 'New' });
      await update.execute({ workspaceId: 'ws-1', id: OPEN, name: null });
      expect(byId(OPEN).name).toBe('Abierto');
    });

    it('writes a new status in the workspace\'s language, with no translations', async () => {
      repository.languages.set('ws-1', 'es');
      const mine = await add(TicketStatus.WAITING, 'Pendiente de aprobación');
      expect(mine).toMatchObject({ nameLanguage: 'es', translations: {} });
    });

    it('needs a name on a status the workspace made', async () => {
      const mine = await add(TicketStatus.OPEN, 'Triage');
      await expect(update.execute({ workspaceId: 'ws-1', id: mine.getId(), name: ' ' })).rejects.toMatchObject({ code: 'ticket-status-name-invalid' });
      await expect(update.execute({ workspaceId: 'ws-1', id: mine.getId(), name: null })).rejects.toMatchObject({ code: 'ticket-status-name-invalid' });
    });

    it('refuses a name another status has, but keeps its own in another case', async () => {
      const mine = await add(TicketStatus.OPEN, 'Triage');
      await add(TicketStatus.OPEN, 'Inbox');
      await expect(update.execute({ workspaceId: 'ws-1', id: mine.getId(), name: 'inbox' })).rejects.toThrow(ConflictError);
      await expect(update.execute({ workspaceId: 'ws-1', id: mine.getId(), name: 'TRIAGE' })).resolves.toBeDefined();
    });

    it('refuses a colour outside the palette', async () => {
      await expect(update.execute({ workspaceId: 'ws-1', id: OPEN, color: 'black' })).rejects.toMatchObject({ code: 'ticket-status-color-invalid' });
    });

    it('makes a status the default, taking it from the previous one of its behaviour only', async () => {
      const mine = await add(TicketStatus.IN_PROGRESS, 'Working');
      await update.execute({ workspaceId: 'ws-1', id: mine.getId(), isDefault: true });

      expect(byId(mine.getId()).isDefault).toBe(true);
      expect(byId(IN_PROGRESS).isDefault).toBe(false);
      expect(byId(OPEN).isDefault).toBe(true);
      expect(repository.statuses.filter((s) => s.workspaceId === 'ws-1' && s.behaviour === TicketStatus.IN_PROGRESS && s.isDefault)).toHaveLength(1);
      expect((await repository.findDefault('ws-2', TicketStatus.IN_PROGRESS))!.isDefault).toBe(true);
    });

    it('does not leave a behaviour without a default', async () => {
      await expect(update.execute({ workspaceId: 'ws-1', id: OPEN, isDefault: false })).rejects.toMatchObject({ code: 'ticket-status-default-required' });
      expect(byId(OPEN).isDefault).toBe(true);
    });

    it('does not make an inactive status the default', async () => {
      const mine = await add(TicketStatus.OPEN, 'Triage');
      await new DeactivateTicketStatus(repository).execute({ workspaceId: 'ws-1', id: mine.getId() });
      await expect(update.execute({ workspaceId: 'ws-1', id: mine.getId(), isDefault: true })).rejects.toMatchObject({ code: 'ticket-status-default-inactive' });
    });

    it('does not reach a status of another workspace', async () => {
      await expect(update.execute({ workspaceId: 'ws-2', id: OPEN, name: 'Hijack' })).rejects.toThrow(EntityNotFoundError);
      await expect(update.execute({ workspaceId: 'ws-1', id: WAITING, name: 'Awaiting approval' })).resolves.toBeDefined();
    });
  });

  describe('ReorderTicketStatuses', () => {
    const shownIds = () => repository.statuses
      .filter((s) => s.workspaceId === 'ws-1')
      .sort((a, b) => a.position - b.position)
      .map((s) => s.getId());

    it('puts the statuses in the new order', async () => {
      const ids = shownIds().reverse();
      await new ReorderTicketStatuses(repository).execute({ workspaceId: 'ws-1', ids });

      const ordered = (await repository.findByWorkspaceId('ws-1')).map((s) => s.getId());
      expect(ordered).toEqual(['seeded-6', 'seeded-5', WAITING, 'seeded-3', 'seeded-2', 'seeded-1']);
      expect((await repository.findByWorkspaceId('ws-1')).map((s) => s.position)).toEqual([0, 1, 2, 3, 4, 5]);
    });

    it('needs every shown status once, and none of another workspace', async () => {
      const reorder = new ReorderTicketStatuses(repository);
      const ids = shownIds();
      for (const wrong of [ids.slice(1), [...ids, ids[0]], [...ids.slice(1), 'other-1']]) {
        await expect(reorder.execute({ workspaceId: 'ws-1', ids: wrong })).rejects.toMatchObject({ code: 'ticket-status-order-invalid' });
      }
    });
  });

  describe('DeactivateTicketStatus and ActivateTicketStatus', () => {
    it('takes a status out of use and back', async () => {
      const mine = await add(TicketStatus.OPEN, 'Triage');
      expect((await new DeactivateTicketStatus(repository).execute({ workspaceId: 'ws-1', id: mine.getId() })).status.isActive).toBe(false);
      expect((await new ActivateTicketStatus(repository).execute({ workspaceId: 'ws-1', id: mine.getId() })).isActive).toBe(true);
    });

    it('does not deactivate the default of a behaviour', async () => {
      await expect(new DeactivateTicketStatus(repository).execute({ workspaceId: 'ws-1', id: RESOLVED })).rejects.toMatchObject({ code: 'ticket-status-is-default' });
    });

    it('does not deactivate the last active status of a behaviour', async () => {
      // A behaviour whose default is somehow inactive: the other status is still its last active one
      const mine = await add(TicketStatus.RESOLVED, 'Done');
      byId(RESOLVED).isActive = false;
      await expect(new DeactivateTicketStatus(repository).execute({ workspaceId: 'ws-1', id: mine.getId() })).rejects.toMatchObject({ code: 'ticket-status-last-active' });
    });

    it('does not reach a status of another workspace', async () => {
      await expect(new ActivateTicketStatus(repository).execute({ workspaceId: 'ws-1', id: 'other-1' })).rejects.toThrow(EntityNotFoundError);
    });
  });

  describe('DeleteTicketStatus', () => {
    let remove: DeleteTicketStatus;
    beforeEach(() => { remove = new DeleteTicketStatus(repository); });

    it('deletes a status no ticket uses', async () => {
      const mine = await add(TicketStatus.RESOLVED, 'Deployed');
      await expect(remove.execute({ workspaceId: 'ws-1', id: mine.getId() })).resolves.toMatchObject({ moved: [], movedTo: null });
      expect(await repository.findById(mine.getId())).toBeNull();
    });

    it('never deletes a seeded status nor a default', async () => {
      const mine = await add(TicketStatus.RESOLVED, 'Deployed');
      await update.execute({ workspaceId: 'ws-1', id: mine.getId(), isDefault: true });
      await expect(remove.execute({ workspaceId: 'ws-1', id: RESOLVED })).rejects.toMatchObject({ code: 'ticket-status-system' });
      await expect(remove.execute({ workspaceId: 'ws-1', id: mine.getId() })).rejects.toMatchObject({ code: 'ticket-status-is-default' });
    });

    it('moves the tickets of a status in use to another of the same behaviour, then deletes it', async () => {
      const mine = await add(TicketStatus.RESOLVED, 'Deployed');
      repository.tickets.push(
        { id: 't-1', workspaceId: 'ws-1', statusId: mine.getId() },
        { id: 't-2', workspaceId: 'ws-1', statusId: mine.getId() },
        { id: 't-3', workspaceId: 'ws-1', statusId: OPEN },
      );

      const result = await remove.execute({ workspaceId: 'ws-1', id: mine.getId(), moveTo: RESOLVED });

      expect(result.moved.map((t) => t.id)).toEqual(['t-1', 't-2']);
      expect(result.movedTo!.getId()).toBe(RESOLVED);
      expect(repository.tickets.map((t) => t.statusId)).toEqual([RESOLVED, RESOLVED, OPEN]);
      expect(await repository.findById(mine.getId())).toBeNull();
    });

    it('asks where the tickets of a status in use go', async () => {
      const mine = await add(TicketStatus.RESOLVED, 'Deployed');
      repository.tickets.push({ id: 't-1', workspaceId: 'ws-1', statusId: mine.getId() });
      await expect(remove.execute({ workspaceId: 'ws-1', id: mine.getId() })).rejects.toMatchObject({ code: 'ticket-status-move-required' });
      expect(await repository.findById(mine.getId())).not.toBeNull();
    });

    it('moves tickets only to another active status of the same behaviour and workspace', async () => {
      const mine = await add(TicketStatus.RESOLVED, 'Deployed');
      const inactive = await add(TicketStatus.RESOLVED, 'Shipped');
      await new DeactivateTicketStatus(repository).execute({ workspaceId: 'ws-1', id: inactive.getId() });
      repository.tickets.push({ id: 't-1', workspaceId: 'ws-1', statusId: mine.getId() });

      for (const moveTo of [OPEN, inactive.getId(), mine.getId(), 'other-5', 'missing']) {
        await expect(remove.execute({ workspaceId: 'ws-1', id: mine.getId(), moveTo })).rejects.toMatchObject({ code: 'ticket-status-move-invalid' });
      }
      expect(repository.tickets[0].statusId).toBe(mine.getId());
    });

    it('does not reach a status of another workspace', async () => {
      const theirs = await create.execute({ workspaceId: 'ws-2', behaviour: TicketStatus.OPEN, name: 'Theirs', color: 'red' });
      await expect(remove.execute({ workspaceId: 'ws-1', id: theirs.getId() })).rejects.toThrow(EntityNotFoundError);
    });
  });
  describe('changes at the same time', () => {
    // A request reads a status, another one changes it, then the first one writes: what it read is stale

    it('does not deactivate a status that became the default meanwhile', async () => {
      const mine = await add(TicketStatus.IN_PROGRESS, 'Working');
      const stale = (await repository.findById(mine.getId()))!;
      await update.execute({ workspaceId: 'ws-1', id: mine.getId(), isDefault: true });

      await expect(repository.deactivate(stale)).rejects.toMatchObject({ code: 'ticket-status-is-default' });
      expect(byId(mine.getId())).toMatchObject({ isActive: true, isDefault: true });
    });

    it('does not make default a status deactivated meanwhile', async () => {
      const mine = await add(TicketStatus.IN_PROGRESS, 'Working');
      const stale = (await repository.findById(mine.getId()))!;
      await new DeactivateTicketStatus(repository).execute({ workspaceId: 'ws-1', id: mine.getId() });

      await expect(repository.makeDefault(stale)).rejects.toMatchObject({ code: 'ticket-status-default-inactive' });
      expect(byId(IN_PROGRESS).isDefault).toBe(true);
    });

    it('writes only what changes, so a rename does not bring back what another request changed', async () => {
      const mine = await add(TicketStatus.IN_PROGRESS, 'Working');
      const stale = (await repository.findById(mine.getId()))!;
      await new DeactivateTicketStatus(repository).execute({ workspaceId: 'ws-1', id: mine.getId() });
      await repository.updatePositions([Object.assign((await repository.findById(mine.getId()))!, { position: 0 })]);

      await repository.updateAppearance(stale, { name: { name: 'Renamed', nameLanguage: 'en', translations: {} } });

      expect(byId(mine.getId())).toMatchObject({ name: 'Renamed', color: 'teal', isActive: false, position: 0, isDefault: false });
    });

    it('does not move tickets to a status deactivated or deleted meanwhile', async () => {
      const mine = await add(TicketStatus.RESOLVED, 'Deployed');
      const destination = await add(TicketStatus.RESOLVED, 'Shipped');
      repository.tickets.push({ id: 't-1', workspaceId: 'ws-1', statusId: mine.getId() });
      const stale = (await repository.findById(mine.getId()))!;
      await new DeactivateTicketStatus(repository).execute({ workspaceId: 'ws-1', id: destination.getId() });

      await expect(repository.delete(stale, destination.getId())).rejects.toMatchObject({ code: 'ticket-status-move-unavailable' });
      await expect(repository.delete(stale, 'other-5')).rejects.toMatchObject({ code: 'ticket-status-move-unavailable' });
      expect(repository.tickets[0].statusId).toBe(mine.getId());
      expect(await repository.findById(mine.getId())).not.toBeNull();
    });

    it('does not delete a status that became the default meanwhile', async () => {
      const mine = await add(TicketStatus.RESOLVED, 'Deployed');
      const stale = (await repository.findById(mine.getId()))!;
      await update.execute({ workspaceId: 'ws-1', id: mine.getId(), isDefault: true });

      await expect(repository.delete(stale, null)).rejects.toMatchObject({ code: 'ticket-status-is-default' });
    });
  });

  it('keeps one default per behaviour through every change', async () => {
    const a = await add(TicketStatus.OPEN, 'A');
    const b = await add(TicketStatus.OPEN, 'B');
    await update.execute({ workspaceId: 'ws-1', id: a.getId(), isDefault: true });
    await update.execute({ workspaceId: 'ws-1', id: b.getId(), isDefault: true });
    await new DeleteTicketStatus(repository).execute({ workspaceId: 'ws-1', id: a.getId() });

    const defaults = repository.statuses.filter((s: WorkspaceTicketStatus) => s.workspaceId === 'ws-1' && s.isDefault);
    expect(defaults.map((s) => s.behaviour).sort()).toEqual(Object.values(TicketStatus).sort());
    expect(defaults.find((s) => s.behaviour === TicketStatus.OPEN)!.getId()).toBe(b.getId());
  });
});
