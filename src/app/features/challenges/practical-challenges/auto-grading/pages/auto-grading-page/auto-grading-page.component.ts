import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  effect,
  inject,
  input,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericSkeleton,
  GenericTitle,
} from '@2026-p4-fe/ui';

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
    GenericCallout,
    GenericEmptyState,
    GenericSkeleton,
    GenericTitle,
    ExecutionLimitsFormComponent,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './auto-grading-page.component.html',
  styleUrl: './auto-grading-page.component.css',
})
export class AutoGradingPageComponent implements OnDestroy, LeaveConfirmable {
  readonly store = inject(AutoGradingStore);

  readonly challengeId = input<string | null>(null);

  constructor() {
    let previousId: string | null | undefined = undefined;

    effect(() => {
      const currentId = this.challengeId();
      if (previousId === undefined) {
        previousId = currentId;
        this.store.reset();
        this.store.loadProfiles();
      } else if (currentId !== previousId) {
        previousId = currentId;
        this.store.reset();
        this.store.loadProfiles();
      }
    });
  }

  ngOnDestroy(): void {
    this.store.reset();
  }

  /**
   * TODO(follow-up): Wire unsaved changes tracking once saving is implemented.
   * The form will read/write `tests/grading.yml` through G05's `template/files` and `template/sync`.
   */
  canLeave(_targetUrl?: string): boolean {
    return true;
  }
}
