import { Workspace } from './entities/workspace';

/**
 * The language a workspace sets for its portal, its sign-in page on its own domain and the users
 * created in it (customers by email or the portal, people joining it), or null for the visitor's
 * own: only once an admin picked it, as one set by itself from the creator's language was never chosen.
 */
export function workspaceLanguage(workspace: Pick<Workspace, 'defaultLanguage' | 'defaultLanguageChosen'> | null | undefined): string | null {
  if (!workspace?.defaultLanguageChosen) return null;
  return workspace.defaultLanguage ?? null;
}
