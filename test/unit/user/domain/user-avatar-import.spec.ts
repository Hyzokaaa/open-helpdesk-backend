import { User } from '../../../../src/user/domain/entities/user';
import { AvatarFetcher } from '../../../../src/user/domain/avatar-fetcher';
import { UserAvatarSource } from '../../../../src/user/domain/enums/user-avatar-source.enum';
import { ImportUserAvatar } from '../../../../src/user/domain/services/user-avatar-import';
import { SetUserAvatar } from '../../../../src/user/domain/services/user-avatar-set';
import { detectAvatarType } from '../../../../src/user/domain/user-avatar';
import { DomainValidationError, EntityNotFoundError } from '../../../../src/shared/domain/errors';
import { MockUserRepository } from '../../../mocks/mock-user.repository';
import { FakeS3Storage } from '../../../mocks/fake-s3-storage';

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('png-body')]);
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('jpeg-body')]);
const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.from([0, 0, 0, 0]), Buffer.from('WEBPVP8 ')]);
const GIF = Buffer.from('GIF89a-gif-body');

/** A service in memory: answers what the test gives it, and counts how often it was asked. */
class FakeFetcher implements AvatarFetcher {
  calls: number[] = [];
  constructor(readonly source: UserAvatarSource, public answer: Buffer | null | Error, public isLinked = true) {}

  async linked(): Promise<boolean> {
    return this.isLinked;
  }

  async fetch(_user: User, maxBytes: number): Promise<Buffer | null> {
    this.calls.push(maxBytes);
    if (this.answer instanceof Error) throw this.answer;
    return this.answer;
  }
}

const person = (props: Partial<ConstructorParameters<typeof User>[0]> = {}) => new User({
  id: 'u-1', email: 'ana@acme.test', password: 'hashed', firstName: 'Ana', lastName: 'B',
  isActive: true, isSystemAdmin: false, isEmailVerified: true, language: 'en', theme: 'system', ...props,
});

describe('Importing an avatar from another service', () => {
  let users: MockUserRepository;
  let storage: FakeS3Storage;
  let gravatar: FakeFetcher;
  let matrix: FakeFetcher;
  const importer = () => new ImportUserAvatar(users, new SetUserAvatar(users, storage), [gravatar, matrix]);

  beforeEach(() => {
    users = new MockUserRepository();
    storage = new FakeS3Storage();
    gravatar = new FakeFetcher(UserAvatarSource.GRAVATAR, JPEG);
    matrix = new FakeFetcher(UserAvatarSource.MATRIX, PNG);
  });

  it('keeps the picture as their own avatar, where an upload goes, typed by its bytes', async () => {
    users.seed(person());

    const user = await importer().execute({ userId: 'u-1', source: UserAvatarSource.GRAVATAR });

    expect(user.avatarKey).toBe('users/u-1/avatar.jpg');
    expect(storage.read('users/u-1/avatar.jpg')).toEqual(JPEG);
    expect((await users.findById('u-1'))!.avatarKey).toBe('users/u-1/avatar.jpg');
    expect(gravatar.calls).toEqual([1024 * 1024]);
  });

  it('replaces the avatar they had when they ask for it, removing the old file', async () => {
    users.seed(person({ avatarKey: 'users/u-1/avatar.jpg' }));
    await storage.upload(JPEG, 'users/u-1/avatar.jpg', 'image/jpeg');

    const user = await importer().execute({ userId: 'u-1', source: UserAvatarSource.MATRIX });

    expect(user.avatarKey).toBe('users/u-1/avatar.png');
    expect(storage.hasFile('users/u-1/avatar.jpg')).toBe(false);
  });

  it('never replaces an avatar on its own, nor asks the service then', async () => {
    users.seed(person({ avatarKey: 'users/u-1/avatar.webp' }));

    const user = await importer().execute({ userId: 'u-1', source: UserAvatarSource.GRAVATAR, onlyIfMissing: true });

    expect(user.avatarKey).toBe('users/u-1/avatar.webp');
    expect(gravatar.calls).toEqual([]);
  });

  it('lets a photo uploaded while the picture downloaded win', async () => {
    users.seed(person());
    gravatar.fetch = async () => {
      const current = (await users.findById('u-1'))!;
      current.avatarKey = 'users/u-1/avatar.webp';
      await users.update(current);
      return JPEG;
    };

    const user = await importer().execute({ userId: 'u-1', source: UserAvatarSource.GRAVATAR, onlyIfMissing: true });

    expect(user.avatarKey).toBe('users/u-1/avatar.webp');
    expect(storage.keys()).toEqual([]);
  });

  it('says so when they have no account there, without asking it', async () => {
    users.seed(person());
    matrix.isLinked = false;

    await expect(importer().execute({ userId: 'u-1', source: UserAvatarSource.MATRIX }))
      .rejects.toMatchObject({ constructor: DomainValidationError, code: 'avatar-source-not-linked' });
    // A service without a fetcher at all counts as not linked too
    await expect(new ImportUserAvatar(users, new SetUserAvatar(users, storage), [matrix]).execute({ userId: 'u-1', source: UserAvatarSource.GRAVATAR }))
      .rejects.toMatchObject({ code: 'avatar-source-not-linked' });
    expect(matrix.calls).toEqual([]);
  });

  it('says so when the service has no picture, could not be reached or sent no usable image, keeping the avatar', async () => {
    users.seed(person({ avatarKey: 'users/u-1/avatar.webp' }));

    gravatar.answer = null;
    await expect(importer().execute({ userId: 'u-1', source: UserAvatarSource.GRAVATAR }))
      .rejects.toMatchObject({ constructor: EntityNotFoundError, code: 'avatar-source-empty' });

    gravatar.answer = new Error('timeout');
    await expect(importer().execute({ userId: 'u-1', source: UserAvatarSource.GRAVATAR }))
      .rejects.toMatchObject({ constructor: DomainValidationError, code: 'avatar-source-unreachable' });

    for (const answer of [GIF, Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'), Buffer.concat([PNG, Buffer.alloc(1024 * 1024)])]) {
      gravatar.answer = answer;
      await expect(importer().execute({ userId: 'u-1', source: UserAvatarSource.GRAVATAR }))
        .rejects.toMatchObject({ code: 'avatar-source-unusable' });
    }

    expect((await users.findById('u-1'))!.avatarKey).toBe('users/u-1/avatar.webp');
    expect(storage.keys()).toEqual([]);
  });

  it('reads PNG, JPEG and WebP from their bytes, and nothing else', () => {
    expect([PNG, JPEG, WEBP, GIF].map((b) => detectAvatarType(b))).toEqual(['image/png', 'image/jpeg', 'image/webp', null]);
  });
});

describe('Setting an avatar', () => {
  it('takes PNG, JPEG or WebP of up to 1 MB, as an upload does', async () => {
    const users = new MockUserRepository();
    users.seed(person());
    const set = new SetUserAvatar(users, new FakeS3Storage());

    await expect(set.execute({ userId: 'u-1', bytes: GIF, mimeType: 'image/gif' })).rejects.toMatchObject({ code: 'avatar-invalid-type' });
    await expect(set.execute({ userId: 'u-1', bytes: Buffer.alloc(1024 * 1024 + 1), mimeType: 'image/png' })).rejects.toMatchObject({ code: 'avatar-too-large' });
    await expect(set.execute({ userId: 'missing', bytes: PNG, mimeType: 'image/png' })).rejects.toThrow(EntityNotFoundError);
    await expect(set.execute({ userId: 'u-1', bytes: WEBP, mimeType: 'image/webp' })).resolves.toMatchObject({ avatarKey: 'users/u-1/avatar.webp' });
  });
});
