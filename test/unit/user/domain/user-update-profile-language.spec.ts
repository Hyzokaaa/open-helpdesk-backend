import { UpdateUserProfile } from '../../../../src/user/domain/services/user-update-profile';
import { User } from '../../../../src/user/domain/entities/user';
import { DomainValidationError } from '../../../../src/shared/domain/errors';
import { MockUserRepository } from '../../../mocks/mock-user.repository';

describe('A person\'s language', () => {
  let users: MockUserRepository;

  beforeEach(() => {
    users = new MockUserRepository();
    users.seed(new User({
      id: 'u-1', email: 'a@acme.com', password: 'hashed:x', firstName: 'A', lastName: 'B',
      isActive: true, isSystemAdmin: false, isEmailVerified: true, language: 'en', theme: 'system',
    }));
  });

  it('changes to any language the app is written in', async () => {
    for (const language of ['en-GB', 'es', 'en']) {
      await new UpdateUserProfile(users).execute({ userId: 'u-1', language });
      expect((await users.findById('u-1'))!.language).toBe(language);
    }
  });

  it('refuses one it is not written in, and keeps the one before', async () => {
    for (const language of ['fr', 'EN-GB', '', '<script>']) {
      await expect(new UpdateUserProfile(users).execute({ userId: 'u-1', language })).rejects.toThrow(DomainValidationError);
    }
    expect((await users.findById('u-1'))!.language).toBe('en');
  });

  it('leaves the language alone when another field changes', async () => {
    await new UpdateUserProfile(users).execute({ userId: 'u-1', theme: 'dark' });
    expect((await users.findById('u-1'))!.language).toBe('en');
  });
});
