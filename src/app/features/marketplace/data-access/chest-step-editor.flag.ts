import { InjectionToken } from '@angular/core';

import { environment } from '../../../../environments/environment';

/**
 * Whether the chest create and edit pages may open the step editor instead of the legacy form.
 * It reads `environment.chestStepEditorEnabled`; a spec provides its own value.
 */
export const CHEST_STEP_EDITOR_ENABLED = new InjectionToken<boolean>('CHEST_STEP_EDITOR_ENABLED', {
  providedIn: 'root',
  factory: (): boolean => environment.chestStepEditorEnabled,
});

/**
 * Reads the `wizard` query param bound to the page input: only `?wizard=true` asks for the step
 * editor, so `?wizard=false` or a bare `?wizard` keep the legacy form.
 */
export function wizardRequested(value: unknown): boolean {
  return value === true || value === 'true';
}
