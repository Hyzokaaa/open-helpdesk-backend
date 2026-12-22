import { mentionedIds, mentionMarkup, replaceMentions } from '../../../../src/comment/domain/mention-markup';
import { ExtractMentions } from '../../../../src/comment/domain/services/comment-extract-mentions';
import { commentPreview } from '../../../../src/comment/domain/comment-preview';
import { commentEmailBody } from '../../../../src/email/domain/comment-email-body';

describe('Mention markup', () => {
  it('escapes ] and \\ in a name, so a team called "Level 2 [EU]" is still one mention', () => {
    const markup = mentionMarkup('Level 2 [EU]', 'team:t-1');
    expect(markup).toBe('@[Level 2 [EU\\]](team:t-1)');
    expect(mentionedIds(`ask ${markup} now`)).toEqual(['team:t-1']);
    expect(replaceMentions(`ask ${markup} now`, (name, id) => `<${name}|${id}>`)).toBe('ask <Level 2 [EU]|team:t-1> now');
    expect(replaceMentions(mentionMarkup('back\\slash', 'u-1'), (name) => name)).toBe('back\\slash');
  });

  it('reads comments written before escapes the same', () => {
    const old = 'cc @[Bob B](u-bob) and @[Level 1](team:t-1)';
    expect(mentionedIds(old)).toEqual(['u-bob', 'team:t-1']);
    expect(replaceMentions(old, (name) => `@${name}`)).toBe('cc @Bob B and @Level 1');
  });

  it('is read the same everywhere: mentions, previews and emails', () => {
    const content = `<p>ask ${mentionMarkup('Level 2 [EU]', 'team:t-1')}</p>`;
    expect(new ExtractMentions().execute(content)).toEqual(['team:t-1']);
    expect(commentPreview(content)).toBe('ask @Level 2 [EU]');
    expect(commentEmailBody(content)).toBe('<p>ask @Level 2 [EU]</p>');
  });
});
