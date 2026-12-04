interface Props {
  id: string;
  checkRecipientDomain: boolean;
}

/**
 * How the installation sends every email, whoever's server it goes through. For now, whether a
 * recipient's domain is checked first: one that cannot receive email (no MX, no address) is left out.
 */
export class SystemEmailDeliverySettings {
  id: string;
  checkRecipientDomain: boolean;

  constructor(props: Props) {
    this.id = props.id;
    this.checkRecipientDomain = props.checkRecipientDomain;
  }

  /** Before an administrator chose anything: recipients are checked. */
  static defaults(id: string): SystemEmailDeliverySettings {
    return new SystemEmailDeliverySettings({ id, checkRecipientDomain: true });
  }
}
