/**
 * Where a ticket opens from the list and the board: in a panel over the list, or on a page of its
 * own. Chosen by the installation, each workspace and each person, the closest choice winning.
 */
export enum TicketOpenMode {
  PANEL = 'panel',
  PAGE = 'page',
}

/** What an installation that never chose does: the ticket's own page, which uses the whole screen. */
export const DEFAULT_TICKET_OPEN_MODE = TicketOpenMode.PAGE;
