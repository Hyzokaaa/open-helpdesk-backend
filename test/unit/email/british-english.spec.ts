import { EMAIL_TRANSLATIONS, dateLocale, t } from '../../../src/email/templates/i18n';
import { BRITISH_MATRIX_TEXTS, ENGLISH_MATRIX_TEXTS, matrixText } from '../../../src/matrix/domain/matrix-notice-texts';
import { CORE_NOTICE_KINDS } from '../../../src/notification/domain/core-notice-kinds';
import { coreChangelog } from '../../../src/changelog/changelog.data';
import { americanWord } from '../../helpers/american-spelling';

describe('British English', () => {
  it('has a British text for every email text with an American spelling', () => {
    const missing = Object.entries(EMAIL_TRANSLATIONS)
      .filter(([, entry]) => americanWord(entry.en) && !entry['en-GB'])
      .map(([key, entry]) => `${key}: ${entry.en}`);
    expect(missing).toEqual([]);
  });

  it('has a British text for every Matrix text with an American spelling', () => {
    const missing = Object.entries(ENGLISH_MATRIX_TEXTS)
      .filter(([key, text]) => americanWord(text) && !BRITISH_MATRIX_TEXTS[key as keyof typeof BRITISH_MATRIX_TEXTS])
      .map(([key, text]) => `${key}: ${text}`);
    expect(missing).toEqual([]);
  });

  it('keeps the British Matrix texts British, with the placeholders of the English ones', () => {
    for (const [key, text] of Object.entries(BRITISH_MATRIX_TEXTS)) {
      const english = ENGLISH_MATRIX_TEXTS[key as keyof typeof ENGLISH_MATRIX_TEXTS];
      expect(text).not.toBe(english);
      expect(americanWord(text!)).toBeUndefined();
      expect(text!.match(/\{\w+\}/g)).toEqual(english.match(/\{\w+\}/g));
    }
  });

  it('has a British text for every changelog text with an American spelling, and only British ones', () => {
    const texts = coreChangelog.flatMap((v) => v.categories.flatMap((c) => [c.title, ...c.features]));
    expect(texts.filter((text) => americanWord(text.en) && !text['en-GB']).map((text) => text.en)).toEqual([]);
    expect(texts.filter((text) => text['en-GB'] && americanWord(text['en-GB'])).map((text) => text['en-GB'])).toEqual([]);
  });

  // Notices have no British texts of their own: their English is written to read the same in both
  it('writes the core notices in an English that is the same in Britain', () => {
    const texts = CORE_NOTICE_KINDS.flatMap((k) => [k.label.en, k.description.en, k.headline.en, k.action.en]);
    expect(texts.filter((text) => americanWord(text))).toEqual([]);
  });

  it('reads British English in Matrix and emails, falling back to English', () => {
    expect(matrixText('en-GB', 'testOrganization', { app: 'OH', name: 'ABC', workspace: 'W' })).toContain('organisation ABC');
    expect(matrixText('en', 'testOrganization', { app: 'OH', name: 'ABC', workspace: 'W' })).toContain('organization ABC');
    expect(matrixText('en-GB', 'open')).toBe('Open ticket');
    expect(t('email.viewTicket', 'en-GB')).toBe('View Ticket');
    expect(t('email.viewTicket', 'es-ES')).toBe('Ver ticket');
  });

  it('writes dates the British way in British English', () => {
    expect(dateLocale('en-GB')).toBe('en-GB');
    expect(dateLocale('en')).toBe('en-US');
    expect(dateLocale(null)).toBe('en-US');
    expect(dateLocale('es')).toBe('es-ES');
  });
});
