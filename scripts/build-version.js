#!/usr/bin/env node
/**
 * The version a build of this repo carries, worked out from git:
 * - on a release tag (vX.Y.Z): that version, a stable release;
 * - anywhere else: the next minor after the newest release tag behind it, marked as development
 *   work: `1.43.0-dev.48+5116502` is 48 commits after v1.42.0, at commit 5116502;
 * - without the repo's own git history (a Docker build, a shallow or foreign checkout): the
 *   package.json version, which on a release is that release.
 *
 * Run after `npm run build` (postbuild): writes dist/build-version.json, which the backend reads
 * before its package.json. Nothing is committed, so there is no bump between releases.
 */
const { execFileSync } = require('child_process');
const { existsSync, readFileSync, writeFileSync, realpathSync } = require('fs');
const { join } = require('path');

const RELEASE_TAG = /^v(\d+)\.(\d+)\.(\d+)$/;

function git(dir, args) {
  // Builds often run as another user than the one owning the checkout (sudo, a service account):
  // git would refuse to read it, and the version would fall back to package.json
  return execFileSync('git', ['-c', `safe.directory=${dir}`, ...args], { cwd: dir, stdio: ['ignore', 'pipe', 'ignore'] })
    .toString()
    .trim();
}

function byVersionDesc(a, b) {
  const pa = a.match(RELEASE_TAG).slice(1).map(Number);
  const pb = b.match(RELEASE_TAG).slice(1).map(Number);
  for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pb[i] - pa[i];
  return 0;
}

function computeVersion(dir) {
  const pkgVersion = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf-8')).version;
  try {
    // Only this repo's own history counts: not a parent repo, and not a shallow clone, whose
    // tags and commit counts are incomplete
    if (realpathSync(git(dir, ['rev-parse', '--show-toplevel'])) !== realpathSync(dir)) return pkgVersion;
    if (git(dir, ['rev-parse', '--is-shallow-repository']) === 'true') return pkgVersion;

    const tags = git(dir, ['tag', '--merged', 'HEAD', '--list', 'v*'])
      .split('\n')
      .filter((t) => RELEASE_TAG.test(t))
      .sort(byVersionDesc);
    if (tags.length === 0) return pkgVersion;

    const latest = tags[0];
    const commits = Number(git(dir, ['rev-list', '--count', `${latest}..HEAD`]));
    const [major, minor] = latest.match(RELEASE_TAG).slice(1).map(Number);
    if (commits === 0) return latest.slice(1);
    const sha = git(dir, ['rev-parse', '--short=7', 'HEAD']);
    return `${major}.${minor + 1}.0-dev.${commits}+${sha}`;
  } catch {
    return pkgVersion;
  }
}

module.exports = { computeVersion };

if (require.main === module) {
  const root = join(__dirname, '..');
  const out = join(root, 'dist', 'build-version.json');
  if (!existsSync(join(root, 'dist'))) {
    console.error('build-version: no dist/ to write to; run it after the build');
    process.exit(1);
  }
  const version = computeVersion(root);
  writeFileSync(out, JSON.stringify({ name: 'open-helpdesk-core', version }) + '\n');
  console.log(`build-version: ${version}`);
}
