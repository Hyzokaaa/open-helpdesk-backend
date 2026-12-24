import { Workspace } from '../entities/workspace';
import { WorkspaceFeature } from '../workspace-features';
import { TrackWorkspaceFeaturePause } from './workspace-feature-pause-track';

/** How long the domain of a workspace that no longer has custom domains leads to the installation's address. */
export const CUSTOM_DOMAIN_REDIRECT_DAYS = 90;

export type CustomDomainState =
  /** Its workspace is served on it. */
  | { kind: 'serves' }
  /** Its addresses only lead to the same page on the installation's own, until that moment. */
  | { kind: 'redirects'; until: Date }
  /** Not verified, or its redirects ended: as an address nobody set up. */
  | { kind: 'off' };

/** What answers on a workspace's custom domain now. */
export class FindCustomDomainState {
  constructor(private readonly track: TrackWorkspaceFeaturePause) {}

  async execute(workspace: Workspace, now: Date = new Date()): Promise<CustomDomainState> {
    if (!workspace.customDomain || !workspace.customDomainVerified) return { kind: 'off' };
    const pause = await this.track.execute(workspace.getId(), WorkspaceFeature.CUSTOM_DOMAIN, now);
    if (!pause) return { kind: 'serves' };
    const until = new Date(pause.startedAt.getTime() + CUSTOM_DOMAIN_REDIRECT_DAYS * 24 * 60 * 60 * 1000);
    return now < until ? { kind: 'redirects', until } : { kind: 'off' };
  }
}

/** For the services that only need to know whether a domain is in use. */
export interface CustomDomainStates {
  stateOf(workspace: Workspace, now?: Date): Promise<CustomDomainState>;
}
