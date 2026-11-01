import { CanDeactivateFn } from '@angular/router';
import {
  LeaveConfirmable as CoreLeaveConfirmable,
  unsavedChangesGuard as coreUnsavedChangesGuard,
} from '../../../core/guards/unsaved-changes.guard';

/** A page that can hold corrections not yet published and asks before losing them. */
export type CorrectionsLeaveConfirmable = CoreLeaveConfirmable;

/**
 * Holds back any navigation away from a run with corrections not yet published: the sidebar, the
 * navbar and the browser's Back button, not only the page's own links.
 *
 * Re-exports the unified unsavedChangesGuard from core for backward compatibility.
 */
export const pendingCorrectionsGuard: CanDeactivateFn<CorrectionsLeaveConfirmable> =
  coreUnsavedChangesGuard;
