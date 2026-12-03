import { TicketStatus } from '../../../../src/ticket/domain/enums/ticket-status.enum';
import {
  isClosedStatus, isDiscardedStatus, isDoneStatus, isQueueStatus, isWorkStatus, pausesSla,
} from '../../../../src/ticket/domain/ticket-status-behaviour';
import { assigneeForStatus, settleAssignment, statusForAssignee } from '../../../../src/ticket/domain/ticket-assignment-rule';

describe('Ticket status behaviours', () => {
  const table: [TicketStatus, { queue: boolean; work: boolean; closed: boolean; done: boolean; discarded: boolean; pauses: boolean }][] = [
    [TicketStatus.OPEN, { queue: true, work: false, closed: false, done: false, discarded: false, pauses: false }],
    [TicketStatus.PENDING, { queue: false, work: true, closed: false, done: false, discarded: false, pauses: false }],
    [TicketStatus.IN_PROGRESS, { queue: false, work: true, closed: false, done: false, discarded: false, pauses: false }],
    [TicketStatus.WAITING, { queue: false, work: true, closed: false, done: false, discarded: false, pauses: true }],
    [TicketStatus.RESOLVED, { queue: false, work: false, closed: true, done: true, discarded: false, pauses: false }],
    [TicketStatus.DISCARDED, { queue: false, work: false, closed: true, done: false, discarded: true, pauses: false }],
  ];

  it.each(table)('%s', (status, expected) => {
    expect({
      queue: isQueueStatus(status),
      work: isWorkStatus(status),
      closed: isClosedStatus(status),
      done: isDoneStatus(status),
      discarded: isDiscardedStatus(status),
      pauses: pausesSla(status),
    }).toEqual(expected);
  });

  it('covers every behaviour', () => {
    expect(table.map(([s]) => s).sort()).toEqual(Object.values(TicketStatus).sort());
  });

  describe('waiting is work: it needs somebody', () => {
    it('left with nobody, it goes back to the queue', () => {
      expect(statusForAssignee(TicketStatus.WAITING, null)).toBe(TicketStatus.OPEN);
      expect(settleAssignment(TicketStatus.WAITING, null)).toBe(TicketStatus.OPEN);
    });

    it('keeps whoever has it, and takes whoever moves it there with nobody', () => {
      expect(statusForAssignee(TicketStatus.WAITING, 'ana')).toBe(TicketStatus.WAITING);
      expect(assigneeForStatus(TicketStatus.WAITING, 'ana', 'bob')).toBe('ana');
      expect(assigneeForStatus(TicketStatus.WAITING, null, 'bob')).toBe('bob');
      expect(() => assigneeForStatus(TicketStatus.WAITING, null, null)).toThrow();
    });
  });
});
