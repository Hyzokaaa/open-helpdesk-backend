/** Which tickets a Matrix room hears of. */
export enum MatrixRoomScope {
  WORKSPACE = 'workspace',
  DEPARTMENT = 'department',
  /** The tickets assigned to a team. */
  TEAM = 'team',
  PROJECT = 'project',
  ORGANIZATION = 'organization',
}
