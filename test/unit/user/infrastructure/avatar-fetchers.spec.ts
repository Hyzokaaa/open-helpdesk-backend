import { createHash } from 'crypto';
import { User } from '../../../../src/user/domain/entities/user';
import { AvatarHttpGet, AvatarHttpResponse, downloadAvatar } from '../../../../src/user/infrastructure/avatar/avatar-download';
import { GravatarAvatarFetcher, gravatarUrl } from '../../../../src/user/infrastructure/avatar/gravatar-avatar-fetcher';

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('png-body')]);
const MB = 1024 * 1024;

/** HTTP in memory: URL → answer; records every URL asked and the limits it was asked with. */
function fakeHttp(answers: Record<string, Partial<AvatarHttpResponse> | Error>) {
  const asked: Array<{ url: string; timeoutMs: number; maxBytes: number }> = [];
  const get: AvatarHttpGet = async (url, options) => {
    asked.push({ url, ...options });
    const answer = answers[url];
    if (!answer) return { status: 404, location: null, body: Buffer.alloc(0) };
    if (answer instanceof Error) throw answer;
    return { status: 200, location: null, body: PNG, ...answer };
  };
  return { get, asked };
}

const person = (props: Partial<ConstructorParameters<typeof User>[0]> = {}) => new User({
  id: 'u-1', email: ' Ana@Acme.TEST ', password: 'hashed', firstName: 'Ana', lastName: 'B',
  isActive: true, isSystemAdmin: false, isEmailVerified: true, language: 'en', theme: 'system', ...props,
});

const PICTURE = 'https://pictures.test/a/abc.png';

describe('Downloading an avatar', () => {
  it('asks within 5 seconds and the size given', async () => {
    const http = fakeHttp({ [PICTURE]: {} });
    await expect(downloadAvatar(PICTURE, () => true, MB, http.get)).resolves.toEqual(PNG);
    expect(http.asked).toEqual([{ url: PICTURE, timeoutMs: 5000, maxBytes: MB }]);
  });

  it('is none when the service has no such picture', async () => {
    const http = fakeHttp({ 'https://a.test/gone': { status: 410 } });
    await expect(downloadAvatar('https://a.test/missing', () => true, MB, http.get)).resolves.toBeNull();
    await expect(downloadAvatar('https://a.test/gone', () => true, MB, http.get)).resolves.toBeNull();
  });

  it('fails for a network failure, an error status or plain http', async () => {
    const http = fakeHttp({ 'https://a.test/x': new Error('The answer is larger than 1048576 bytes'), 'https://b.test/x': { status: 500 } });
    await expect(downloadAvatar('https://a.test/x', () => true, MB, http.get)).rejects.toThrow('larger');
    await expect(downloadAvatar('https://b.test/x', () => true, MB, http.get)).rejects.toThrow('500');
    await expect(downloadAvatar('http://c.test/x', () => true, MB, http.get)).rejects.toThrow();
    expect(http.asked.map((a) => a.url)).toEqual(['https://a.test/x', 'https://b.test/x']);
  });

  it('follows a redirect only to a host the source allows, and only a couple of times', async () => {
    const allow = (host: string) => host.endsWith('.allowed.test');
    const http = fakeHttp({
      'https://a.allowed.test/1': { status: 302, location: 'https://b.allowed.test/2' },
      'https://b.allowed.test/2': {},
      'https://a.allowed.test/out': { status: 302, location: 'https://169.254.169.254/latest' },
      'https://a.allowed.test/loop': { status: 302, location: '/loop' },
    });
    await expect(downloadAvatar('https://a.allowed.test/1', allow, MB, http.get)).resolves.toEqual(PNG);

    http.asked.length = 0;
    await expect(downloadAvatar('https://a.allowed.test/out', allow, MB, http.get)).rejects.toThrow();
    expect(http.asked.map((a) => a.url)).toEqual(['https://a.allowed.test/out']);

    http.asked.length = 0;
    await expect(downloadAvatar('https://a.allowed.test/loop', allow, MB, http.get)).rejects.toThrow('redirects');
    expect(http.asked).toHaveLength(3);
  });
});

describe('The Gravatar source', () => {
  it('asks by the SHA-256 of the trimmed, lowercased email, for a 404 when there is none', async () => {
    const hash = createHash('sha256').update('ana@acme.test').digest('hex');
    expect(gravatarUrl(' Ana@Acme.TEST ')).toBe(`https://gravatar.com/avatar/${hash}?s=256&d=404`);

    const http = fakeHttp({ [gravatarUrl('ana@acme.test')]: {} });
    await expect(new GravatarAvatarFetcher(http.get).fetch(person(), MB)).resolves.toEqual(PNG);
    await expect(new GravatarAvatarFetcher(http.get).fetch(person({ email: 'nobody@acme.test' }), MB)).resolves.toBeNull();
  });
});
