/**
 * Where a page of notifications ends: the moment and the id of its last one. Two notifications of
 * the same moment are told apart by the id, so loading more never skips or repeats one.
 */
export interface NotificationCursor {
  createdAt: Date;
  id: string;
}

/** A cursor as the client carries it: "2026-12-02T20:01:02.000Z|01M8…". */
export function encodeNotificationCursor(cursor: NotificationCursor): string {
  return `${cursor.createdAt.toISOString()}|${cursor.id}`;
}

/** Null for anything that is not a cursor this server made, so a bad one reads as the first page. */
export function decodeNotificationCursor(value: string | null | undefined): NotificationCursor | null {
  if (typeof value !== 'string') return null;
  const [at, id] = value.split('|');
  const createdAt = new Date(at ?? '');
  if (!id || Number.isNaN(createdAt.getTime()) || !/^[0-9A-Za-z]{1,64}$/.test(id)) return null;
  return { createdAt, id };
}
