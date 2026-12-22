import { mentionedIds } from '../mention-markup';

/** How a team is mentioned: @[Level 1](team:<id>). People are mentioned by their user id. */
export const TEAM_MENTION = 'team:';

export class ExtractMentions {
  execute(content: string): string[] {
    return mentionedIds(content);
  }
}
