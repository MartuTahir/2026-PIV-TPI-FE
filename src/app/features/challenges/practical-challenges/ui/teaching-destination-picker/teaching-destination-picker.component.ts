import { ChangeDetectionStrategy, Component, computed, input, model, output } from '@angular/core';

import { GenericButton, GenericEmptyState, GenericSelect, GenericSpinner } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../core/i18n';

import { TeachingDestination, TeachingOptions } from '../../../data-access/teaching-options.models';

/** Shared presentational picker: no network calls and no implicit submission on selection. */
@Component({
  selector: 'app-teaching-destination-picker',
  imports: [GenericButton, GenericEmptyState, GenericSelect, GenericSpinner, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <fieldset [disabled]="disabled()" [attr.aria-busy]="loading()">
      <legend>{{ 'teachingDestination.title' | t }}</legend>
      @if (loading()) {
        <generic-spinner [label]="'teachingDestination.loading' | t" />
      } @else if (failed()) {
        <generic-empty-state
          role="status"
          [title]="'teachingDestination.failed' | t"
          [description]="'teachingDestination.failedHint' | t"
        />
        <generic-button variant="ghost" type="button" (click)="retry.emit()">
          {{ 'teachingDestination.retry' | t }}
        </generic-button>
      } @else if (!options().cohorts.length) {
        <generic-empty-state
          [title]="'teachingDestination.empty' | t"
          [description]="'teachingDestination.emptyHint' | t"
        />
      } @else {
        <generic-select
          [label]="'teachingDestination.cohort' | t"
          [placeholder]="'teachingDestination.chooseCohort' | t"
          [options]="options().cohorts"
          [value]="selection()?.cohortId ?? ''"
          [required]="true"
          [disabled]="disabled()"
          (valueChange)="chooseCohort($event)"
        />
        <p aria-live="polite">{{ 'teachingDestination.preview' | t: { destination: label() } }}</p>
      }
    </fieldset>
  `,
  styles: `
    fieldset {
      display: grid;
      gap: 1rem;
      min-width: 0;
      margin: 0;
      padding: 0;
      border: 0;
    }
    legend {
      font-weight: 600;
      margin-bottom: 1rem;
    }
    p {
      margin: 0;
      color: var(--tpi-text-secondary);
      overflow-wrap: anywhere;
    }
  `,
})
export class TeachingDestinationPickerComponent {
  readonly options = input.required<TeachingOptions>();
  readonly loading = input(false);
  readonly failed = input(false);
  readonly disabled = input(false);
  readonly selection = model<TeachingDestination | undefined>();
  readonly retry = output<void>();
  readonly label = computed(
    () =>
      this.options().cohorts.find(cohort => cohort.value === this.selection()?.cohortId)?.label ??
      this.options().courses.find(course => course.value === this.selection()?.courseId)?.label ??
      '',
  );

  chooseCohort(cohortId: string): void {
    const cohort = this.options().cohorts.find(option => option.value === cohortId);
    this.selection.set(cohort ? { courseId: cohort.courseId, cohortId: cohort.value } : undefined);
  }
}
