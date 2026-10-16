import { InjectionToken } from '@angular/core';

/**
 * Whether the arcade presentation (HU74) is offered. It is off for now: the professor composes
 * every quiz in the classic view and the student never gets the arcade scene, even for a
 * content saved as `ARCADE`. The arcade code stays as it is: providing `true` brings it back,
 * which is what the arcade specs do.
 */
export const ARCADE_ENABLED = new InjectionToken<boolean>('ARCADE_ENABLED', {
  providedIn: 'root',
  factory: (): boolean => false,
});
