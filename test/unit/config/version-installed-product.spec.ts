import { parseClientVersion, findInstalledProduct, compareVersions, isPreRelease } from '../../../src/config/domain/services/version-installed-product';

const releases = [
  { product: '1.24.0', components: { backend: '1.21.0', client: '1.21.0' } },
  { product: '1.23.2', components: { backend: '1.20.10', client: '1.20.11' } },
  { product: '1.23.1', components: { backend: '1.20.10', client: '1.20.11' } },
  { product: '1.23.0', components: { backend: '1.20.9', client: '1.20.11' } },
];

describe('findInstalledProduct', () => {
  it('finds the product whose components match the installed ones', () => {
    expect(findInstalledProduct(releases, '1.21.0', '1.21.0')).toBe('1.24.0');
  });

  it('picks the newest product when several ship the same components', () => {
    expect(findInstalledProduct(releases, '1.20.10', '1.20.11')).toBe('1.23.2');
  });

  it('returns null for components that no release ships together', () => {
    expect(findInstalledProduct(releases, '1.21.0', '1.20.11')).toBeNull();
    expect(findInstalledProduct(releases, '1.22.0', '1.22.0')).toBeNull();
  });

  it('returns null when the client version is unknown', () => {
    expect(findInstalledProduct(releases, '1.21.0', null)).toBeNull();
  });

  it('recognises the latest release while the manifest has not caught up with it yet', () => {
    const latest = { product: '1.25.0', components: { backend: '1.22.0', client: '1.22.0' } };
    expect(findInstalledProduct(releases, '1.22.0', '1.22.0', latest)).toBe('1.25.0');
    expect(findInstalledProduct(releases, '1.22.0', '1.21.0', latest)).toBeNull();
  });
});

describe('parseClientVersion', () => {
  it('accepts a real X.Y.Z version, so the installed product can be recognised', () => {
    expect(parseClientVersion('1.22.1')).toBe('1.22.1');
    expect(parseClientVersion(' 10.0.12 ')).toBe('10.0.12');
  });
  it('accepts development work, which matches no release but is still the version the browser runs', () => {
    expect(parseClientVersion('1.43.0-dev.48+5116502')).toBe('1.43.0-dev.48+5116502');
    expect(findInstalledProduct(releases, '1.43.0-dev.48+5116502', '1.43.0-dev.48+5116502')).toBeNull();
  });
  it('rejects anything else', () => {
    for (const bad of [undefined, null, '', 'dev', '1.22', 'v1.22.1', '1.22.1-', 'd.d.d', '1x22x1', '1.2.3 <script>']) {
      expect(parseClientVersion(bad)).toBeNull();
    }
  });
});

describe('compareVersions', () => {
  const sorted = ['1.42.0', '1.43.0-dev.1+aaaaaaa', '1.43.0-dev.9+bbbbbbb', '1.43.0-dev.48+5116502', '1.43.0', '1.43.1', '1.44.0-dev.2+ccccccc', '2.0.0'];

  it('orders releases and the development work between them as semver does', () => {
    const shuffled = [...sorted].reverse();
    expect(shuffled.sort(compareVersions)).toEqual(sorted);
  });

  it('puts development work before the release it leads to, and after the one it follows', () => {
    expect(compareVersions('1.43.0-dev.48+5116502', '1.43.0')).toBeLessThan(0);
    expect(compareVersions('1.43.0-dev.48+5116502', '1.42.0')).toBeGreaterThan(0);
  });

  it('ignores build metadata and a leading v', () => {
    expect(compareVersions('1.43.0-dev.5+aaaaaaa', '1.43.0-dev.5+bbbbbbb')).toBe(0);
    expect(compareVersions('v1.39.0', '1.39.0')).toBe(0);
  });
});

describe('isPreRelease', () => {
  it('tells development work from releases', () => {
    expect(isPreRelease('1.43.0-dev.48+5116502')).toBe(true);
    expect(isPreRelease('1.43.0')).toBe(false);
    expect(isPreRelease('1.43.0+5116502')).toBe(false);
  });
});
