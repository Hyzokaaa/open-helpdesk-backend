import { WorkspaceFeature } from './workspace-features';

/** What a workspace has set up, or uses, of a feature. */
export interface WorkspaceFeatureUse {
  feature: WorkspaceFeature;
  /** How many of them (keys, webhooks, fields, texts); 1 for what is one thing or none. */
  count: number;
  /** Its custom domain, and how many days it leads to the installation's address once it has no custom domains. */
  domain?: { name: string; verified: boolean; redirectDays: number };
  /** Some of its API keys sign people in. */
  signsPeopleIn?: boolean;
}
