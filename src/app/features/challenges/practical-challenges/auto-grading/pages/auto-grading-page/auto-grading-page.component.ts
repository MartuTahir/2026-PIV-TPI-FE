import { ChangeDetectionStrategy, Component, OnInit, inject } from '@angular/core';

import { GenericButton, GenericEmptyState, GenericSpinner, GenericTitle } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../../core/i18n/t.pipe';
import { LeaveConfirmable } from '../../../../data-access/unsaved-changes.guard';
import { AutoGradingStore } from '../../data-access/auto-grading.store';
import { ExecutionLimitsFormComponent } from '../../ui/execution-limits-form/execution-limits-form.component';

/**
 * Container page for the "Ejecución y límites" step of practical challenge authoring (HU-8.1).
 *
 * Coordinates loading and error states from `AutoGradingStore` and passes domain data
 * down to the presentational `ExecutionLimitsFormComponent`.
 */
@Component({
  selector: 'app-auto-grading-page',
  standalone: true,
  imports: [
    GenericButton,
    GenericEmptyState,
    GenericSpinner,
    GenericTitle,
    ExecutionLimitsFormComponent,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './auto-grading-page.component.html',
  styleUrl: './auto-grading-page.component.css',
})
export class AutoGradingPageComponent implements OnInit, LeaveConfirmable {
  readonly store = inject(AutoGradingStore);

  ngOnInit(): void {
    this.store.loadProfiles();
  }

  /**
   * Returns true because there is no save contract (PUT grading-config) closed with G05 yet;
   * once saving is introduced, unsaved changes tracking will be wired here.
   */
  canLeave(_targetUrl?: string): boolean {
    return true;
  }
}
