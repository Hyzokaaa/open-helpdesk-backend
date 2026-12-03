import { UpdateSystemLanguage } from '../../../../src/user/domain/services/system-language-update';
import { CreateUser } from '../../../../src/user/domain/services/user-create';
import { newUserLanguage } from '../../../../src/user/domain/new-user-language';
import { DomainValidationError } from '../../../../src/shared/domain/errors';
import { MockSystemLanguageSettingsRepository } from '../../../mocks/mock-system-language-settings.repository';
import { MockUserRepository } from '../../../mocks/mock-user.repository';
import { FakeIdGenerator } from '../../../mocks/fake-id-generator';

const hasher = { hash: async (p: string) => `hashed:${p}`, compare: async () => true };

describe('The installation default language', () => {
  it('is set, changed and cleared, saying what it was', async () => {
    const settings = new MockSystemLanguageSettingsRepository();
    const update = new UpdateSystemLanguage(new FakeIdGenerator('lang'), settings);

    expect(await update.execute('en-GB')).toEqual({ before: null, after: 'en-GB' });
    expect(await update.execute(null)).toEqual({ before: 'en-GB', after: null });
    expect((await settings.find())!.defaultLanguage).toBeNull();
  });

  it('refuses a language the app is not written in', async () => {
    const update = new UpdateSystemLanguage(new FakeIdGenerator('lang'), new MockSystemLanguageSettingsRepository());
    await expect(update.execute('fr')).rejects.toThrow(DomainValidationError);
  });
});

describe('The language of a new account', () => {
  it('is the one given, else the installation\'s, else English', async () => {
    const british = new MockSystemLanguageSettingsRepository('en-GB');

    expect(await newUserLanguage('es', british)).toBe('es');
    expect(await newUserLanguage(null, british)).toBe('en-GB');
    expect(await newUserLanguage('fr', british)).toBe('en-GB');
    expect(await newUserLanguage(null, new MockSystemLanguageSettingsRepository(null))).toBe('en');
    expect(await newUserLanguage(null)).toBe('en');
  });

  it('reaches CreateUser: a customer made by email starts in the installation\'s', async () => {
    const users = new MockUserRepository();
    const create = new CreateUser(new FakeIdGenerator('u'), users, hasher as any, new MockSystemLanguageSettingsRepository('en-GB'));

    const customer = await create.execute({ email: 'c@acme.com', password: 'Long-enough-1', firstName: 'C', lastName: '' });
    const spanish = await create.execute({ email: 's@acme.com', password: 'Long-enough-1', firstName: 'S', lastName: '', language: 'es' });

    expect(customer.language).toBe('en-GB');
    expect(spanish.language).toBe('es');
  });
});
