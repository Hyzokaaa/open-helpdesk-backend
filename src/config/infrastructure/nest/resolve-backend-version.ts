import { existsSync, readFileSync } from 'fs';
import { join, dirname } from 'path';

const CORE = 'open-helpdesk-core';

function readManifest(path: string): { name?: string; version?: string } | null {
  try {
    return JSON.parse(readFileSync(path, 'utf-8'));
  } catch {
    return null;
  }
}

/** The version worked out from git by the core's own script, when the core runs from its checkout. */
function computeFromCheckout(dir: string): string | null {
  const script = join(dir, 'scripts', 'build-version.js');
  if (!existsSync(script)) return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return (require(script) as { computeVersion: (dir: string) => string }).computeVersion(dir);
  } catch {
    return null;
  }
}

/**
 * The version of this backend:
 * 1. dist/build-version.json, which a build of the core repo writes with the version worked out
 *    from git (a release, or development work after one: scripts/build-version.js);
 * 2. without it (start:dev empties dist), that same computation, when the core runs from its
 *    checkout;
 * 3. else the version in the nearest package.json named open-helpdesk-core above the running code.
 *    Whatever packages the core (its own image, or a product built on top of it) must ship that
 *    manifest alongside the compiled core.
 */
export function resolveBackendVersion(): string {
  let dir = __dirname;
  for (let i = 0; i < 10; i++) {
    const built = join(dir, 'build-version.json');
    if (existsSync(built)) {
      const data = readManifest(built);
      if (data?.name === CORE && data.version) return data.version;
    }
    const pkg = join(dir, 'package.json');
    if (existsSync(pkg)) {
      const data = readManifest(pkg);
      if (data?.name === CORE && data.version) return computeFromCheckout(dir) ?? data.version;
    }
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return '0.0.0';
}
