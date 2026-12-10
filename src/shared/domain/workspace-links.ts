/**
 * The links a workspace's emails and chat notices carry. On its own (verified) domain its pages
 * sit at the root with no slug (https://helpdesk.customer.com/tickets/123); on the installation's
 * address, where every workspace lives, under /dashboard/workspaces/<slug>. A customer's private
 * ticket link is /portal/tickets/<token> on either. The client follows the same shapes
 * (workspace-path.ts); old long links still lead there.
 */
export class WorkspaceLinks {
  constructor(
    /** The address the links start at, without a trailing slash. */
    readonly base: string,
    private readonly slug: string,
    /** The base is the workspace's own domain, not the installation's address. */
    readonly ownDomain: boolean,
  ) {}

  /** One of the team's pages, like "tickets/123" or "settings/general". */
  team(page: string): string {
    const tail = page.replace(/^\/+/, '');
    return this.ownDomain ? `${this.base}/${tail}` : `${this.base}/dashboard/workspaces/${this.slug}/${tail}`;
  }

  /**
   * One of the app's own paths about this workspace, as it reads on the links' address: on its own
   * domain the team's long paths and its portal's move to the root; anything else as is.
   */
  page(path: string): string {
    if (this.ownDomain) {
      const team = `/dashboard/workspaces/${this.slug}`;
      if (path === team || path.startsWith(`${team}/`) || path.startsWith(`${team}?`)) {
        const rest = path.slice(team.length).replace(/^\//, '');
        return this.team(!rest || rest.startsWith('?') ? `tickets${rest}` : rest);
      }
      const portal = `/portal/${this.slug}`;
      if (path === portal || path.startsWith(`${portal}/`)) return `${this.base}/${path.slice(portal.length).replace(/^\//, '')}`;
    }
    return `${this.base}${path}`;
  }

  /** A customer's own ticket, reached by its private link: the same path on any address. */
  portalTicket(token: string): string {
    return `${this.base}/portal/tickets/${token}`;
  }
}
