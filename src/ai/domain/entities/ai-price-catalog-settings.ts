import { Id } from '../../../shared/domain/id';

/** Where the published prices in use came from. */
export enum AiPriceListOrigin {
  /** The list shipped with the installed version. */
  RELEASE = 'release',
  /** Downloaded from the source since. */
  DOWNLOADED = 'downloaded',
}

interface Props {
  id: string;
  autoRefresh: boolean;
  /** The date of the list in use, YYYY-MM-DD; null before any was loaded. */
  listVersion: string | null;
  origin: AiPriceListOrigin | null;
  fetchedAt: Date | null;
  lastAttemptAt: Date | null;
  lastError: string | null;
}

/**
 * Whether the installation downloads the published AI prices every day (off by default: it calls a
 * third party), and which list is in use.
 */
export class AiPriceCatalogSettings {
  readonly id: Id;
  autoRefresh: boolean;
  listVersion: string | null;
  origin: AiPriceListOrigin | null;
  fetchedAt: Date | null;
  lastAttemptAt: Date | null;
  /** Why the last download failed; null after one that worked. */
  lastError: string | null;

  constructor(props: Props) {
    this.id = new Id(props.id);
    this.autoRefresh = props.autoRefresh;
    this.listVersion = props.listVersion;
    this.origin = props.origin;
    this.fetchedAt = props.fetchedAt;
    this.lastAttemptAt = props.lastAttemptAt;
    this.lastError = props.lastError;
  }

  getId(): string {
    return this.id.get();
  }
}
