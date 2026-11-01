import { CanDeactivateFn } from '@angular/router';
import {
  LeaveConfirmable as CoreLeaveConfirmable,
  unsavedChangesGuard as coreUnsavedChangesGuard,
} from '../../../../../core/guards/unsaved-changes.guard';

/** A page that can hold unsaved settings and knows how to ask before losing them. */
export type LeaveConfirmable = CoreLeaveConfirmable;

/**
 * Holds back any navigation away from the settings while they have unsaved changes: the
 * sidebar, the tabs and the browser's Back button, not only the page's own actions.
 *
 * Re-exports the unified unsavedChangesGuard from core for backward compatibility.
 */
export const unsavedSettingsGuard: CanDeactivateFn<LeaveConfirmable> = coreUnsavedChangesGuard;
