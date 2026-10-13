import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  model,
  output,
  signal,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericInput,
  GenericModal,
  GenericSelect,
  GenericSelectOption,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { CoursesService } from '../../../courses/data-access/courses.service';
import { MyCohortSummary } from '../../../courses/data-access/course-cohort.models';
import { Challenge } from '../../types/challenge-response';

@Component({
  selector: 'app-select-course-attempts-modal',
  standalone: true,
  imports: [
    OverlayFocusDirective,
    GenericModal,
    GenericButton,
    GenericCallout,
    GenericInput,
    GenericSelect,
    GenericSpinner,
    TPipe,
  ],
  templateUrl: './select-course-attempts-modal.component.html',
  styleUrl: './select-course-attempts-modal.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SelectCourseAttemptsModalComponent {
  private readonly coursesService = inject(CoursesService);
  private readonly i18n = inject(I18nPort);

  /** Controls modal visibility */
  readonly open = model(false);

  /** Target challenge whose attempts we want to view */
  readonly challenge = input<Challenge | null>(null);

  /** Emitted when course is selected and confirmed */
  readonly courseSelected = output<{ challenge: Challenge; courseId: string }>();

  /** Emitted when cancelled */
  readonly cancelled = output<void>();

  readonly isLoadingCohorts = signal(false);
  readonly cohortsError = signal<string | null>(null);
  readonly cohorts = signal<MyCohortSummary[]>([]);
  readonly selectedCourseId = signal<string>('');
  readonly manualCourseId = signal<string>('');
  readonly isManualMode = signal<boolean>(false);

  readonly effectiveCourseId = computed(() => {
    if (this.isManualMode() || this.cohorts().length === 0) {
      return this.manualCourseId().trim();
    }
    return this.selectedCourseId().trim();
  });

  constructor() {
    effect(() => {
      if (this.open()) {
        this.loadCohorts();
      }
    });
  }

  get courseOptions(): GenericSelectOption[] {
    return this.cohorts().map(cohort => ({
      value: cohort.id,
      label: cohort.courseBaseName ? `${cohort.courseBaseName} (${cohort.status})` : cohort.id,
    }));
  }

  loadCohorts(): void {
    this.isLoadingCohorts.set(true);
    this.cohortsError.set(null);
    this.selectedCourseId.set('');
    this.manualCourseId.set('');
    this.isManualMode.set(false);

    this.coursesService.getMyCohorts().subscribe({
      next: items => {
        this.isLoadingCohorts.set(false);
        this.cohorts.set(items);
        if (items.length > 0) {
          this.selectedCourseId.set(items[0].id);
        }
      },
      error: () => {
        this.isLoadingCohorts.set(false);
        this.cohortsError.set(this.i18n.t('studentAttempts.modal.loadError'));
      },
    });
  }

  onCourseChange(value: string): void {
    this.selectedCourseId.set(value);
  }

  onConfirm(): void {
    const ch = this.challenge();
    const cId = this.effectiveCourseId();
    if (!ch || !cId) {
      return;
    }
    this.open.set(false);
    this.courseSelected.emit({ challenge: ch, courseId: cId });
  }

  onCancel(): void {
    this.open.set(false);
    this.cancelled.emit();
  }
}
