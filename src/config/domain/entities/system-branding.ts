import { AvatarStyle } from '../enums/avatar-style.enum';

interface Props {
  id: string;
  appName: string | null;
  appSubtitle: string | null;
  logo: string | null;
  icon: string | null;
  avatarStyle?: AvatarStyle | null;
}

export class SystemBranding {
  id: string;
  appName: string | null;
  appSubtitle: string | null;
  logo: string | null;
  icon: string | null;
  /** How people without a photo are drawn; null until an admin chooses (the default style). */
  avatarStyle: AvatarStyle | null;

  constructor(props: Props) {
    this.id = props.id;
    this.appName = props.appName ?? null;
    this.appSubtitle = props.appSubtitle ?? null;
    this.logo = props.logo ?? null;
    this.icon = props.icon ?? null;
    this.avatarStyle = props.avatarStyle ?? null;
  }
}
