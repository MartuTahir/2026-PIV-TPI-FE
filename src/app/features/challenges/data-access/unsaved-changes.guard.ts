import { CanDeactivateFn } from '@angular/router';
import {
  LeaveConfirmable as CoreLeaveConfirmable,
  unsavedChangesGuard as coreUnsavedChangesGuard,
} from '../../../core/guards/unsaved-changes.guard';

/** A page that can hold unsaved work and knows how to ask before losing it. */
export type LeaveConfirmable = CoreLeaveConfirmable;

/**
 * Holds back any navigation away from a page with unsaved work: the sidebar,
 * the navbar and the browser's Back button, not only the page's own actions.
 *
 * Re-exports the unified unsavedChangesGuard from core for backward compatibility.
 */
export const unsavedChangesGuard: CanDeactivateFn<LeaveConfirmable> = coreUnsavedChangesGuard;
