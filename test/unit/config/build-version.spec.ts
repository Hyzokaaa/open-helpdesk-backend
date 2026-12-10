import { execFileSync } from 'child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

const { computeVersion } = require('../../../scripts/build-version.js');

describe('build version', () => {
  let dir: string;
  const git = (...args: string[]) =>
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false', ...args], { cwd: dir, stdio: 'pipe' }).toString().trim();
  const commit = (n: number) => git('commit', '--allow-empty', '-qm', `c${n}`);

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'build-version-'));
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'open-helpdesk-core', version: '1.39.0' }));
    git('init', '-q');
    git('add', '.');
    commit(0);
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('is the package.json version when there is no release tag', () => {
    expect(computeVersion(dir)).toBe('1.39.0');
  });

  it('is the release itself on a release tag', () => {
    git('tag', 'v1.39.0');
    expect(computeVersion(dir)).toBe('1.39.0');
  });

  it('is development work towards the next minor after a release, counting commits', () => {
    git('tag', 'v1.42.0');
    commit(1);
    commit(2);
    const sha = git('rev-parse', '--short=7', 'HEAD');
    expect(computeVersion(dir)).toBe(`1.43.0-dev.2+${sha}`);
  });

  it('follows the highest release tag, not the newest one, when one commit carries two', () => {
    git('tag', 'v1.42.0');
    git('tag', 'v1.39.0');
    expect(computeVersion(dir)).toBe('1.42.0');
    commit(1);
    expect(computeVersion(dir)).toMatch(/^1\.43\.0-dev\.1\+/);
  });

  it('ignores tags that are not releases', () => {
    git('tag', 'v1.42.0');
    commit(1);
    git('tag', 'v1.50.0-rc.1');
    git('tag', 'nightly');
    expect(computeVersion(dir)).toMatch(/^1\.43\.0-dev\.1\+/);
  });
});
