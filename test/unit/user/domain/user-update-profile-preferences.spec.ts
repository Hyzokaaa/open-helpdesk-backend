import { UpdateUserProfile } from '../../../../src/user/domain/services/user-update-profile';
import { User } from '../../../../src/user/domain/entities/user';
import { DomainValidationError } from '../../../../src/shared/domain/errors';
import { MockUserRepository } from '../../../mocks/mock-user.repository';

describe('A person\'s theme, date format and time zone', () => {
  let users: MockUserRepository;
  const update = (props: { theme?: string; dateFormat?: string; timezone?: string }) =>
    new UpdateUserProfile(users).execute({ userId: 'u-1', ...props });

  beforeEach(() => {
    users = new MockUserRepository();
    users.seed(new User({
      id: 'u-1', email: 'a@acme.com', password: 'hashed:x', firstName: 'A', lastName: 'B',
      isActive: true, isSystemAdmin: false, isEmailVerified: true, language: 'en', theme: 'system',
    }));
  });

  it('change to the ones the app offers', async () => {
    for (const theme of ['light', 'light-border', 'dark', 'dark-deep', 'system']) await update({ theme });
    for (const dateFormat of ['MM/DD/YYYY', 'YYYY-MM-DD', 'DD/MM/YYYY']) await update({ dateFormat });
    for (const timezone of ['Europe/London', 'America/Havana', 'UTC', 'auto']) await update({ timezone });

    const user = (await users.findById('u-1'))!;
    expect([user.theme, user.dateFormat, user.timezone]).toEqual(['system', 'DD/MM/YYYY', 'auto']);
  });

  it('refuse anything else and keep the ones before', async () => {
    for (const theme of ['blue', '', '<script>']) await expect(update({ theme })).rejects.toThrow(DomainValidationError);
    for (const dateFormat of ['DD-MM-YY', '']) await expect(update({ dateFormat })).rejects.toThrow(DomainValidationError);
    for (const timezone of ['Mars/Olympus', '', 'x'.repeat(100)]) await expect(update({ timezone })).rejects.toThrow(DomainValidationError);

    const user = (await users.findById('u-1'))!;
    expect([user.theme, user.dateFormat, user.timezone]).toEqual(['system', 'DD/MM/YYYY', 'auto']);
  });
});
