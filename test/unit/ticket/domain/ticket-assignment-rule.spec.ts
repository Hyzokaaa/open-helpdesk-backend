import { agentAssignees } from '../../../../src/ticket/domain/ticket-assignees';
import { TicketStatus } from '../../../../src/ticket/domain/enums/ticket-status.enum';
import { NEEDS_ASSIGNEE_MESSAGE, assigneesForStatus, ensureAssignmentFits, settleAssignment, statusForAssignee } from '../../../../src/ticket/domain/ticket-assignment-rule';
import { DomainValidationError } from '../../../../src/shared/domain/errors';

describe('How status and assignee fit together', () => {
  it('keeps work with somebody to do it', () => {
    expect(settleAssignment(TicketStatus.PENDING, agentAssignees('carlos'))).toBe(TicketStatus.PENDING);
    expect(settleAssignment(TicketStatus.IN_PROGRESS, agentAssignees('carlos'))).toBe(TicketStatus.IN_PROGRESS);
  });

  it('sends work with nobody to do it to the queue', () => {
    expect(settleAssignment(TicketStatus.PENDING, agentAssignees())).toBe(TicketStatus.OPEN);
    expect(settleAssignment(TicketStatus.IN_PROGRESS, agentAssignees())).toBe(TicketStatus.OPEN);
  });

  it('refuses the queue with somebody assigned', () => {
    expect(settleAssignment(TicketStatus.OPEN, agentAssignees())).toBe(TicketStatus.OPEN);
    expect(() => settleAssignment(TicketStatus.OPEN, agentAssignees('carlos'))).toThrow(DomainValidationError);
  });

  it('leaves closed tickets alone, with or without an assignee', () => {
    expect(settleAssignment(TicketStatus.RESOLVED, agentAssignees())).toBe(TicketStatus.RESOLVED);
    expect(settleAssignment(TicketStatus.DISCARDED, agentAssignees('carlos'))).toBe(TicketStatus.DISCARDED);
  });
});

describe('When only one of the two changes, the other follows', () => {
  it('only the assignee: somebody takes a queued ticket to Pending, nobody sends work to the queue', () => {
    expect(statusForAssignee(TicketStatus.OPEN, agentAssignees('carlos'))).toBe(TicketStatus.PENDING);
    expect(statusForAssignee(TicketStatus.IN_PROGRESS, agentAssignees())).toBe(TicketStatus.OPEN);
    expect(statusForAssignee(TicketStatus.IN_PROGRESS, agentAssignees('carlos'))).toBe(TicketStatus.IN_PROGRESS);
    expect(statusForAssignee(TicketStatus.RESOLVED, agentAssignees())).toBe(TicketStatus.RESOLVED);
  });

  it('only the status: the queue lets go, work with nobody takes whoever moved it, or is refused', () => {
    expect(assigneesForStatus(TicketStatus.OPEN, agentAssignees('carlos'), 'stephen')).toEqual([]);
    expect(assigneesForStatus(TicketStatus.PENDING, agentAssignees(), 'stephen')).toEqual(agentAssignees('stephen'));
    expect(assigneesForStatus(TicketStatus.IN_PROGRESS, agentAssignees('carlos'), 'stephen')).toEqual(agentAssignees('carlos'));
    expect(assigneesForStatus(TicketStatus.RESOLVED, agentAssignees(), null)).toEqual([]);
    expect(() => assigneesForStatus(TicketStatus.IN_PROGRESS, agentAssignees(), null)).toThrow(NEEDS_ASSIGNEE_MESSAGE);
  });

  it('both asked for at once must fit', () => {
    expect(() => ensureAssignmentFits(TicketStatus.OPEN, agentAssignees('carlos'))).toThrow(DomainValidationError);
    expect(() => ensureAssignmentFits(TicketStatus.PENDING, agentAssignees())).toThrow(NEEDS_ASSIGNEE_MESSAGE);
    expect(() => ensureAssignmentFits(TicketStatus.IN_PROGRESS, agentAssignees('carlos'))).not.toThrow();
    expect(() => ensureAssignmentFits(TicketStatus.OPEN, agentAssignees())).not.toThrow();
    expect(() => ensureAssignmentFits(TicketStatus.RESOLVED, agentAssignees())).not.toThrow();
  });
});
