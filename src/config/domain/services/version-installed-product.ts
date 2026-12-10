export interface ProductRelease {
  product: string;
  components: { backend?: string | null; client?: string | null };
}

const VERSION = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;

/**
 * Orders versions as semver does: a pre-release such as development work (1.43.0-dev.48+5116502)
 * comes before the release it leads to (1.43.0), build metadata (+5116502) does not count, and
 * pre-release parts compare as numbers when both are numeric (dev.9 before dev.48).
 */
export function compareVersions(a: string, b: string): number {
  const ma = a.trim().match(VERSION);
  const mb = b.trim().match(VERSION);
  if (!ma || !mb) return 0;
  for (let i = 1; i <= 3; i++) {
    const diff = Number(ma[i]) - Number(mb[i]);
    if (diff !== 0) return diff;
  }
  return comparePreRelease(ma[4], mb[4]);
}

function comparePreRelease(a: string | undefined, b: string | undefined): number {
  if (a === undefined || b === undefined) return a === b ? 0 : a === undefined ? 1 : -1;
  const pa = a.split('.');
  const pb = b.split('.');
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    if (pa[i] === undefined) return -1;
    if (pb[i] === undefined) return 1;
    const na = /^\d+$/.test(pa[i]) ? Number(pa[i]) : null;
    const nb = /^\d+$/.test(pb[i]) ? Number(pb[i]) : null;
    if (na !== null && nb !== null) {
      if (na !== nb) return na - nb;
    } else if (na !== null || nb !== null) {
      return na !== null ? -1 : 1;
    } else if (pa[i] !== pb[i]) {
      return pa[i] < pb[i] ? -1 : 1;
    }
  }
  return 0;
}

/** Whether a version is development work (or any pre-release) rather than a release. */
export function isPreRelease(version: string): boolean {
  return VERSION.exec(version.trim())?.[4] !== undefined;
}

/**
 * The product version an installation runs, deduced from its component versions: products are
 * only defined in the release manifest, as a mapping to components. When several releases ship
 * the same components (e.g. a re-release), the newest wins; null when none matches, as with a
 * build from a branch or components from different releases.
 */
export function findInstalledProduct(
  releases: ProductRelease[],
  backend: string,
  client: string | null,
  latest: ProductRelease | null = null,
): string | null {
  if (!client) return null;
  // The manifest is served through a CDN that can lag a fresh release by minutes, while the latest
  // release comes straight from the GitHub API; counting it too keeps the two from disagreeing
  const candidates = latest ? [...releases, latest] : releases;
  const matches = candidates
    .filter((r) => r.components.backend === backend && r.components.client === client)
    .map((r) => r.product);
  if (matches.length === 0) return null;
  return matches.sort(compareVersions)[matches.length - 1];
}

/** The client version the browser reports, kept only when it is a well-formed version (a release or development work). */
export function parseClientVersion(value: string | undefined | null): string | null {
  const version = value?.trim();
  return version && VERSION.test(version) && !version.startsWith('v') ? version : null;
}
