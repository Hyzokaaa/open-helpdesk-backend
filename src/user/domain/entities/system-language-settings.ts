interface Props {
  id: string;
  defaultLanguage: string | null;
}

/**
 * The installation's default language: what its main sign-in page starts in, and the language of
 * new users when no workspace picked one. Null leaves it to each visitor's browser, and English for
 * users made without a page.
 */
export class SystemLanguageSettings {
  id: string;
  defaultLanguage: string | null;

  constructor(props: Props) {
    this.id = props.id;
    this.defaultLanguage = props.defaultLanguage ?? null;
  }
}
