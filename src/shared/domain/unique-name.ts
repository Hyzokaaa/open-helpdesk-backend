/**
 * Names that must not repeat inside a workspace (teams, departments) are compared as people read
 * them: without the spaces around them and in any case. "Level 1" and " level 1 " are the same.
 */
export function sameName(a: string, b: string): boolean {
  return a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();
}

/** The name as it is when nobody uses it, else with the first free number: "Level 1 (2)", "(3)"… */
export function freeName(name: string, taken: readonly string[]): string {
  if (!taken.some((t) => sameName(t, name))) return name;
  for (let n = 2; ; n++) {
    const candidate = `${name.trim()} (${n})`;
    if (!taken.some((t) => sameName(t, candidate))) return candidate;
  }
}
