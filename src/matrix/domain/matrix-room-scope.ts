import { TicketAssignee } from '../../ticket/domain/ticket-assignees';
import { Ticket } from '../../ticket/domain/entities/ticket';
import { MatrixRoom } from './entities/matrix-room';
import { MatrixRoomScope } from './enums/matrix-room-scope.enum';

export interface MatrixRoomScopeOf {
  scope: MatrixRoomScope;
  /** The department, team, project or organization; null for the whole workspace. */
  scopeId: string | null;
}

/** Which tickets a room hears of. */
export function matrixRoomScope(room: MatrixRoom): MatrixRoomScopeOf {
  if (room.departmentId) return { scope: MatrixRoomScope.DEPARTMENT, scopeId: room.departmentId };
  if (room.teamId) return { scope: MatrixRoomScope.TEAM, scopeId: room.teamId };
  if (room.projectId) return { scope: MatrixRoomScope.PROJECT, scopeId: room.projectId };
  if (room.organizationId) return { scope: MatrixRoomScope.ORGANIZATION, scopeId: room.organizationId };
  return { scope: MatrixRoomScope.WORKSPACE, scopeId: null };
}

/** The room's columns for a scope: at most one of them is set. */
export function matrixRoomScopeColumns(scope: MatrixRoomScopeOf): Pick<MatrixRoom, 'departmentId' | 'teamId' | 'projectId' | 'organizationId'> {
  return {
    departmentId: scope.scope === MatrixRoomScope.DEPARTMENT ? scope.scopeId : null,
    teamId: scope.scope === MatrixRoomScope.TEAM ? scope.scopeId : null,
    projectId: scope.scope === MatrixRoomScope.PROJECT ? scope.scopeId : null,
    organizationId: scope.scope === MatrixRoomScope.ORGANIZATION ? scope.scopeId : null,
  };
}

/**
 * Whether the ticket is one the room hears of. A team's room hears of the tickets assigned to it,
 * and of the change that takes one off it (`leaving`: who had it before).
 */
export function matrixRoomCovers(room: MatrixRoom, ticket: Ticket, leaving: readonly TicketAssignee[] = []): boolean {
  const { scope, scopeId } = matrixRoomScope(room);
  switch (scope) {
    case MatrixRoomScope.DEPARTMENT: return ticket.departmentId === scopeId;
    case MatrixRoomScope.TEAM: return [...ticket.assignees, ...leaving].some((a) => a.type === 'team' && a.id === scopeId);
    case MatrixRoomScope.PROJECT: return ticket.projectId === scopeId;
    case MatrixRoomScope.ORGANIZATION: return ticket.organizationId === scopeId;
    default: return true;
  }
}

/**
 * Of the rooms that would tell of a ticket, the ones that do: all of them, except a room for the
 * whole workspace that leaves out the tickets another room already tells of.
 */
export function matrixRoomsToTell(rooms: MatrixRoom[]): MatrixRoom[] {
  const others = rooms.some((r) => matrixRoomScope(r).scope !== MatrixRoomScope.WORKSPACE);
  return rooms.filter((r) => !(others && r.onlyTicketsWithoutOtherRoom && matrixRoomScope(r).scope === MatrixRoomScope.WORKSPACE));
}
