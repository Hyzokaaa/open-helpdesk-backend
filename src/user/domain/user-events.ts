/**
 * Published when a person's account is deactivated or activated again (by an administrator, on its own
 * or with a suspension), once it is saved; not when it stays as it was. What depends on who can work in
 * a workspace follows it: their memberships and roles do not change.
 */
export const USER_ACTIVATION_CHANGED_EVENT = 'user.activation-changed';

export interface UserActivationChangedEvent {
  userId: string;
  active: boolean;
  /** Who changed it. */
  actorId: string;
}
